/**
 * GARMIN-01: deposito IN MEMORIA, solo per i test delle route e del servizio.
 *
 * NON e' una prova della persistenza ne' dell'atomicita' del database: riproduce
 * la semantica delle funzioni SQL in un singolo processo JavaScript. La stessa
 * suite di contratto (lib/garmin/deposito.contratto.ts) gira anche contro il
 * deposito SQL su container isolato: e' quella che lega le due implementazioni.
 */
import { randomUUID } from "node:crypto";

import type {
  DepositoGarmin, DepositoRevoche, EsitoChiusuraRevoca, Lease, NuoviToken, RevocaPresa, RigaStato, StatoCodaRevoche, StatoRiga,
  TokenCifrati,
} from "./deposito";

type Tx = {
  id: string; owner: string; stateHash: string; verifier: string | null; codice: string | null;
  ritornoHash: string | null; stato: string; scadeIl: Date; ritornoScadeIl: Date | null;
};

type Conn = {
  userId: string; stato: StatoRiga; generazione: number; garminUserId: string | null;
  accountRef: string | null; access: string | null; refresh: string | null; chiaveId: string | null;
  accessScadeIl: Date | null; accessDurataS: number | null; refreshScadeIl: Date | null;
  versioneToken: number; leaseId: string | null; leaseScadeIl: Date | null; permessi: string[];
  permessiVerificatiIl: Date | null; collegataIl: Date | null; scollegamentoIniziatoIl: Date | null;
  tentativi: number; ultimoErrore: string | null;
};

const ATTIVI: ReadonlySet<StatoRiga> = new Set(["attiva", "scollegamento_in_corso", "scollegamento_incerto"]);
const piu = (d: Date, s: number) => new Date(d.getTime() + s * 1000);

/** Riga della coda delle revoche: nessun campo dell'account FitMesh. */
export type RigaRevoca = {
  riga: string; garminUserId: string; access: string; refresh: string; chiaveId: string;
  accessScadeIl: Date; accessDurataS: number; refreshScadeIl: Date; versione: number; scadeIl: Date;
  tentativi: number; prossimoIl: Date; ultimoEsito: string | null; leaseId: string | null; leaseScadeIl: Date | null;
};

export class DepositoMemoria implements DepositoGarmin, DepositoRevoche {
  readonly tx: Tx[] = [];
  readonly conn = new Map<string, Conn>();
  /** Utenti con cancellazione account richiesta e ora della richiesta (simula privacy_consents.data_deletion_requested_at). */
  readonly cancellazioniRichieste = new Map<string, Date>();

  private chiudiAperte(owner: string, stato: string) {
    for (const t of this.tx) {
      if (t.owner === owner && (t.stato === "in_attesa" || t.stato === "autorizzata")) {
        t.stato = stato; t.verifier = null; t.codice = null;
      }
    }
  }

  async txAvvia(owner: string, stateHash: string, verifier: string, ora: Date, ttlS: number) {
    const c = this.conn.get(owner);
    if (c?.stato === "attiva") return { esito: "gia_collegato" as const };
    if (c && (c.stato === "scollegamento_in_corso" || c.stato === "scollegamento_incerto")) {
      return { esito: "scollegamento_in_sospeso" as const };
    }
    if (this.tx.some((t) => t.stateHash === stateHash)) throw new Error("state_duplicato");
    this.chiudiAperte(owner, "superata");
    const scadeIl = piu(ora, ttlS);
    this.tx.push({ id: randomUUID(), owner, stateHash, verifier, codice: null, ritornoHash: null,
      stato: "in_attesa", scadeIl, ritornoScadeIl: null });
    return { esito: "ok" as const, scadeIl };
  }

  async txAnnulla(owner: string) {
    const n = this.tx.filter((t) => t.owner === owner && (t.stato === "in_attesa" || t.stato === "autorizzata")).length;
    this.chiudiAperte(owner, "annullata");
    return n;
  }

  async txCallback(stateHash: string, esito: "autorizzata" | "rifiutata", codice: string | null,
    ritornoHash: string | null, ora: Date, ritornoTtlS: number) {
    const t = this.tx.find((x) => x.stateHash === stateHash);
    if (!t) return "sconosciuta" as const;
    if (t.stato !== "in_attesa") return "gia_usata" as const;
    if (t.scadeIl <= ora) { t.stato = "fallita"; t.verifier = null; return "scaduta" as const; }
    t.stato = esito;
    if (esito === "autorizzata") {
      t.codice = codice; t.ritornoHash = ritornoHash; t.ritornoScadeIl = piu(ora, ritornoTtlS);
    } else {
      t.verifier = null;
    }
    return esito;
  }

  async txReclama(owner: string, ritornoHash: string, ora: Date) {
    const t = this.tx.find((x) => x.ritornoHash === ritornoHash);
    if (!t) return { esito: "sconosciuta" as const };
    if (t.stato === "superata" || t.stato === "annullata") return { esito: "superata" as const };
    if (t.stato !== "autorizzata") return { esito: "gia_usata" as const };
    const chiudi = (stato: string) => { t.stato = stato; t.verifier = null; t.codice = null; };
    if (t.owner !== owner) { chiudi("fallita"); return { esito: "altro_utente" as const }; }
    if ((t.ritornoScadeIl as Date) <= ora || piu(t.scadeIl, 300) <= ora) {
      chiudi("fallita"); return { esito: "scaduta" as const };
    }
    const out = { esito: "ok" as const, transazioneId: t.id, verifierCifrato: t.verifier as string,
      codiceCifrato: t.codice as string };
    chiudi("consumata");
    return out;
  }

  async connAttiva(owner: string, garminUserId: string, accountRef: string, k: NuoviToken,
    permessi: string[], ora: Date) {
    for (const c of this.conn.values()) {
      if (c.garminUserId === garminUserId && c.userId !== owner && ATTIVI.has(c.stato)) {
        return { esito: "account_garmin_gia_collegato" as const };
      }
    }
    const prima = this.conn.get(owner);
    if (prima && ATTIVI.has(prima.stato)) return { esito: "gia_collegato" as const };
    const generazione = (prima?.generazione ?? 0) + 1;
    this.conn.set(owner, {
      userId: owner, stato: "attiva", generazione, garminUserId, accountRef,
      access: k.accessCifrato, refresh: k.refreshCifrato, chiaveId: k.chiaveId,
      accessScadeIl: k.accessScadeIl, accessDurataS: k.accessDurataS, refreshScadeIl: k.refreshScadeIl,
      versioneToken: (prima?.versioneToken ?? 0) + 1, leaseId: null, leaseScadeIl: null,
      permessi: [...permessi], permessiVerificatiIl: ora, collegataIl: ora,
      scollegamentoIniziatoIl: null, tentativi: 0, ultimoErrore: null,
    });
    return { esito: "ok" as const, generazione };
  }


  async connLeggi(owner: string, ora: Date) {
    const c = this.conn.get(owner);
    const riga: RigaStato | null = c ? {
      stato: c.stato, generazione: c.generazione,
      accountRef: ATTIVI.has(c.stato) ? c.accountRef : null,
      permessi: [...c.permessi], permessiVerificatiIl: c.permessiVerificatiIl,
      collegataIl: c.collegataIl, scollegamentoIniziatoIl: c.scollegamentoIniziatoIl,
      primoDatoIl: null, ultimoDatoIl: null, ultimoErrore: c.ultimoErrore,
    } : null;
    let tx: Date | null = null;
    for (const t of this.tx) {
      const aperta = t.owner === owner && ((t.stato === "in_attesa" && t.scadeIl > ora) ||
        (t.stato === "autorizzata" && (t.ritornoScadeIl as Date) > ora));
      if (aperta && (!tx || t.scadeIl > tx)) tx = t.scadeIl;
    }
    return { riga, transazioneScadeIl: tx };
  }

  async tokenLeggi(owner: string): Promise<TokenCifrati | null> {
    const c = this.conn.get(owner);
    if (!c) return null;
    return { stato: c.stato, generazione: c.generazione, accessCifrato: c.access, chiaveId: c.chiaveId,
      accessScadeIl: c.accessScadeIl, accessDurataS: c.accessDurataS, refreshScadeIl: c.refreshScadeIl,
      versioneToken: c.versioneToken };
  }

  async rinnovoAcquisisci(owner: string, lease: string, ora: Date, leaseS: number) {
    const c = this.conn.get(owner);
    if (!c || !ATTIVI.has(c.stato)) return { esito: "non_attiva" as const };
    if (c.leaseId && (c.leaseScadeIl as Date) > ora) return { esito: "occupato" as const };
    c.leaseId = lease; c.leaseScadeIl = piu(ora, leaseS);
    const l: Lease = { refreshCifrato: c.refresh as string, chiaveId: c.chiaveId as string,
      versioneToken: c.versioneToken, refreshScadeIl: c.refreshScadeIl as Date,
      accessCifrato: c.access as string, accessScadeIl: c.accessScadeIl as Date,
      accessDurataS: c.accessDurataS as number };
    return { esito: "ok" as const, ...l };
  }

  async rinnovoConferma(owner: string, lease: string, versione: number, k: NuoviToken) {
    const c = this.conn.get(owner);
    if (!c || c.leaseId !== lease || c.versioneToken !== versione || !ATTIVI.has(c.stato)) {
      return "lease_persa" as const;
    }
    Object.assign(c, { access: k.accessCifrato, refresh: k.refreshCifrato, chiaveId: k.chiaveId,
      accessScadeIl: k.accessScadeIl, accessDurataS: k.accessDurataS, refreshScadeIl: k.refreshScadeIl,
      versioneToken: c.versioneToken + 1, leaseId: null, leaseScadeIl: null, ultimoErrore: null });
    return "ok" as const;
  }

  async rinnovoRilascia(owner: string, lease: string, revoca: boolean, errore: string | null) {
    const c = this.conn.get(owner);
    if (!c || c.leaseId !== lease) return "lease_persa" as const;
    c.leaseId = null; c.leaseScadeIl = null; c.ultimoErrore = errore;
    if (revoca && c.stato === "attiva") { c.stato = "revocata"; c.access = null; c.refresh = null; }
    return "ok" as const;
  }

  async permessiAggiorna(owner: string, generazione: number, permessi: string[], ora: Date) {
    const c = this.conn.get(owner);
    if (!c || c.stato !== "attiva" || c.generazione !== generazione) return "non_attiva" as const;
    c.permessi = [...permessi]; c.permessiVerificatiIl = ora;
    return "ok" as const;
  }

  async scollegaInizia(owner: string, ora: Date, stalloS: number) {
    this.chiudiAperte(owner, "annullata");
    const c = this.conn.get(owner);
    if (!c || c.stato === "chiusa") return { esito: "nessuna_connessione" as const };
    if (c.stato === "revocata") {
      c.stato = "chiusa"; c.generazione += 1; c.leaseId = null; c.leaseScadeIl = null;
      return { esito: "chiusa_senza_token" as const };
    }
    if (c.stato === "scollegamento_in_corso" && c.scollegamentoIniziatoIl &&
        c.scollegamentoIniziatoIl > piu(ora, -stalloS)) {
      return { esito: "gia_in_corso" as const };
    }
    c.stato = "scollegamento_in_corso"; c.scollegamentoIniziatoIl = ora; c.tentativi += 1;
    return { esito: "ok" as const, generazione: c.generazione, tentativo: c.tentativi };
  }

  async scollegaEsito(owner: string, generazione: number,
    esito: "confermata" | "non_confermabile" | "incerta", errore: string | null) {
    const c = this.conn.get(owner);
    if (!c || c.generazione !== generazione ||
        (c.stato !== "scollegamento_in_corso" && c.stato !== "scollegamento_incerto")) {
      return "superata" as const;
    }
    c.leaseId = null; c.leaseScadeIl = null;
    if (esito === "incerta") { c.stato = "scollegamento_incerto"; c.ultimoErrore = errore; }
    else {
      c.stato = "chiusa"; c.generazione += 1; c.access = null; c.refresh = null;
      c.ultimoErrore = esito === "non_confermabile" ? errore : null;
    }
    return "ok" as const;
  }

  async cancellazioniDaRevocare(limite: number) {
    return [...this.cancellazioniRichieste]
      .filter(([u]) => { const c = this.conn.get(u); return !!c && c.stato !== "chiusa"; })
      .sort((a, b) => a[1].getTime() - b[1].getTime())
      .slice(0, limite)
      .map(([userId, richiestaIl]) => ({ userId, richiestaIl }));
  }

  // ── Coda delle revoche (27/11/2026), stessa semantica della migrazione
  // 20261127200000_garmin_revoche_pendenti.sql ──

  readonly revoche = new Map<string, RigaRevoca>();
  /** Conteggi per esito (simula garmin_privato.revoche_esiti, senza il giorno). */
  readonly esiti = new Map<string, number>();

  private conta(esito: string, n = 1) {
    if (n > 0) this.esiti.set(esito, (this.esiti.get(esito) ?? 0) + n);
  }

  /**
   * Simula l'upsert del sito su privacy_consents (data_deletion_requested_at =
   * `richiestaIl`) e il trigger: richiesta registrata, connessione fuori da `attiva`.
   */
  richiediCancellazione(owner: string, richiestaIl: Date) {
    this.cancellazioniRichieste.set(owner, richiestaIl);
    this.chiudiAperte(owner, "annullata");
    const c = this.conn.get(owner);
    if (c?.stato === "attiva") { c.stato = "scollegamento_incerto"; c.ultimoErrore = "cancellazione_richiesta"; }
  }

  /** Simula la cascata da auth.users (delete_current_user, gdpr_process_deletions). */
  cancellaUtente(owner: string) {
    const c = this.conn.get(owner);
    if (c?.refresh) this.conta("persa_in_cascata");
    this.conn.delete(owner);
    this.cancellazioniRichieste.delete(owner);
    for (let i = this.tx.length - 1; i >= 0; i -= 1) if (this.tx[i].owner === owner) this.tx.splice(i, 1);
  }

  async revocaApri(owner: string, lease: string, versioneToken: number, riga: string, t: NuoviToken,
    scadeIl: Date, ora: Date) {
    const c = this.conn.get(owner);
    if (!c || c.stato !== "scollegamento_in_corso" || c.leaseId !== lease || c.versioneToken !== versioneToken ||
        !c.garminUserId) {
      return "superata" as const;
    }
    this.revoche.set(riga, {
      riga, garminUserId: c.garminUserId, access: t.accessCifrato, refresh: t.refreshCifrato, chiaveId: t.chiaveId,
      accessScadeIl: t.accessScadeIl, accessDurataS: t.accessDurataS, refreshScadeIl: t.refreshScadeIl,
      versione: 0, scadeIl, tentativi: 0, prossimoIl: ora, ultimoEsito: null, leaseId: null, leaseScadeIl: null,
    });
    Object.assign(c, { stato: "chiusa", generazione: c.generazione + 1, access: null, refresh: null,
      leaseId: null, leaseScadeIl: null, ultimoErrore: "revoca_in_coda" });
    return "ok" as const;
  }

  async revocaPrendi(riga: string | null, lease: string, ora: Date, leaseS: number): Promise<RevocaPresa | null> {
    const r = [...this.revoche.values()]
      .filter((v) => (riga === null || v.riga === riga) && v.prossimoIl <= ora && v.scadeIl > ora &&
        (v.leaseId === null || (v.leaseScadeIl as Date) <= ora))
      .sort((a, b) => a.prossimoIl.getTime() - b.prossimoIl.getTime() || (a.riga < b.riga ? -1 : 1))[0];
    if (!r) return null;
    r.leaseId = lease; r.leaseScadeIl = piu(ora, leaseS);
    const superata = [...this.conn.values()].some((c) => c.garminUserId === r.garminUserId && c.stato === "attiva");
    return {
      riga: r.riga, accessCifrato: r.access, refreshCifrato: r.refresh, chiaveId: r.chiaveId,
      accessScadeIl: r.accessScadeIl, accessDurataS: r.accessDurataS, refreshScadeIl: r.refreshScadeIl,
      versione: r.versione, tentativi: r.tentativi, scadeIl: r.scadeIl, superata,
    };
  }

  async revocaRinnovata(riga: string, lease: string, versione: number, t: NuoviToken, ora: Date) {
    const r = this.revoche.get(riga);
    if (!r || r.leaseId !== lease || r.versione !== versione || (r.leaseScadeIl as Date) <= ora) return "lease_persa" as const;
    Object.assign(r, { access: t.accessCifrato, refresh: t.refreshCifrato, chiaveId: t.chiaveId,
      accessScadeIl: t.accessScadeIl, accessDurataS: t.accessDurataS, refreshScadeIl: t.refreshScadeIl,
      versione: r.versione + 1 });
    return "ok" as const;
  }

  async revocaChiudi(riga: string, lease: string, esito: EsitoChiusuraRevoca) {
    const r = this.revoche.get(riga);
    if (!r || r.leaseId !== lease) return "lease_persa" as const;
    this.revoche.delete(riga);
    this.conta(esito);
    return "ok" as const;
  }

  async revocaRinvia(riga: string, lease: string, errore: string, prossimoIl: Date, conta: boolean) {
    const r = this.revoche.get(riga);
    if (!r || r.leaseId !== lease) return "lease_persa" as const;
    if (!/^[a-z_]{1,64}$/.test(errore)) throw new Error("codice_non_ammesso");
    Object.assign(r, { tentativi: r.tentativi + (conta ? 1 : 0), prossimoIl, ultimoEsito: errore,
      leaseId: null, leaseScadeIl: null });
    return "ok" as const;
  }

  async revocheScadute(ora: Date) {
    let n = 0;
    for (const r of [...this.revoche.values()]) {
      if (r.scadeIl <= ora && (r.leaseId === null || (r.leaseScadeIl as Date) <= ora)) { this.revoche.delete(r.riga); n += 1; }
    }
    this.conta("esaurita", n);
    return n;
  }

  async revocheDeregistrate(garminUserIds: string[], _ora?: Date) {
    let n = 0;
    for (const r of [...this.revoche.values()]) {
      if (garminUserIds.includes(r.garminUserId)) { this.revoche.delete(r.riga); n += 1; }
    }
    this.conta("deregistrazione_ricevuta", n);
    return n;
  }

  /** Perse gia' segnalate (simula `persa_segnalata`, senza il giorno). */
  private perseSegnalate = 0;

  async revochePerseDaSegnalare(_ora: Date) {
    const perse = this.esiti.get("persa_in_cascata") ?? 0;
    const nuove = Math.max(0, perse - this.perseSegnalate);
    this.perseSegnalate = Math.max(perse, this.perseSegnalate);
    return nuove;
  }

  async revocheStato(ora: Date): Promise<StatoCodaRevoche> {
    const entro = piu(ora, 86_400);
    return {
      pendenti: this.revoche.size,
      scadono_entro_24h: [...this.revoche.values()].filter((r) => r.scadeIl <= entro).length,
      esiti_30_giorni: Object.fromEntries(this.esiti),
    };
  }

  async rinnoviInScadenza(ora: Date, sogliaS: number, limite: number) {
    const entro = piu(ora, sogliaS).getTime();
    return [...this.conn.values()]
      .filter((c) => c.stato === "attiva" && c.refreshScadeIl !== null && c.refreshScadeIl.getTime() <= entro &&
        (c.leaseId === null || (c.leaseScadeIl as Date) <= ora))
      .sort((a, b) => (a.refreshScadeIl as Date).getTime() - (b.refreshScadeIl as Date).getTime())
      .slice(0, Math.max(0, limite))
      .map((c) => c.userId);
  }
}
