/**
 * Archivio in memoria: SOLO prove. Stessa semantica delle operazioni atomiche
 * del contratto (codice sincrono: in JS un blocco senza await e' atomico).
 */
import { STATI_ACCOUNT_ATTIVO, type StatoConnessione } from "./costanti";
import type {
  CampiConnessione,
  CodaRevoche,
  VoceRevoca,
  EsitoConsumo,
  EsitoTransizione,
  PolarStore,
  RigaConnessione,
  StatoTransazione,
} from "./store";

interface Tx {
  userId: string;
  stateHash: string;
  scadeIl: Date;
  stato: StatoTransazione;
  codiceCifrato: string | null;
  ritornoHash: string | null;
  validoFinoA: Date | null;
}

export class StoreMemoria implements PolarStore, CodaRevoche {
  readonly connessioni = new Map<string, RigaConnessione>();
  readonly transazioni: Tx[] = [];
  /** Come la tabella polar_revoche_pendenti. */
  readonly revoche: (VoceRevoca & { ultimoErrore: string | null; ultimoTentativoIl: Date | null; creataIl: Date })[] = [];
  private prossimaRevoca = 1;

  async leggiConnessione(userId: string): Promise<RigaConnessione | null> {
    const r = this.connessioni.get(userId);
    return r ? { ...r } : null;
  }
  async salvaConnessione(riga: RigaConnessione): Promise<void> {
    this.connessioni.set(riga.userId, { ...riga });
  }
  async inserisciSeAssente(riga: RigaConnessione): Promise<boolean> {
    if (this.connessioni.has(riga.userId)) return false;
    this.connessioni.set(riga.userId, { ...riga });
    return true;
  }
  async aggiornaSeInvariata(
    userId: string,
    attesa: { generazione: number; stato: StatoConnessione },
    campi: CampiConnessione,
  ): Promise<boolean> {
    const r = this.connessioni.get(userId);
    if (!r || r.generazione !== attesa.generazione || r.stato !== attesa.stato) return false;
    this.connessioni.set(userId, { ...r, ...campi, userId });
    return true;
  }
  async eliminaConnessione(userId: string): Promise<void> {
    // Come il trigger BEFORE DELETE della migration: una riga con token lascia
    // una revoca da fare (vale anche per la cascata da auth.users).
    const r = this.connessioni.get(userId);
    if (r?.tokenCifrato && r.polarUserIdCifrato) this.accodaRevoca(r);
    this.connessioni.delete(userId);
  }
  /** Simula la cancellazione dell'account (cascata da auth.users). */
  async cancellaAccount(userId: string): Promise<void> {
    await this.eliminaConnessione(userId);
    for (let k = this.transazioni.length - 1; k >= 0; k--) {
      if (this.transazioni[k].userId === userId) this.transazioni.splice(k, 1);
    }
  }
  private accodaRevoca(r: RigaConnessione) {
    this.revoche.push({
      id: `rev-${this.prossimaRevoca++}`,
      userId: r.userId,
      tokenCifrato: r.tokenCifrato!,
      polarUserIdCifrato: r.polarUserIdCifrato!,
      tentativi: 0,
      ultimoErrore: null,
      ultimoTentativoIl: null,
      creataIl: new Date(),
    });
  }
  async revochePendenti(quante: number): Promise<VoceRevoca[]> {
    return this.revoche.slice(0, quante).map((v) => ({
      id: v.id,
      userId: v.userId,
      tokenCifrato: v.tokenCifrato,
      polarUserIdCifrato: v.polarUserIdCifrato,
      tentativi: v.tentativi,
    }));
  }
  async revocaChiusa(id: string): Promise<void> {
    const k = this.revoche.findIndex((v) => v.id === id);
    if (k >= 0) this.revoche.splice(k, 1);
  }
  async revocaRinviata(voce: VoceRevoca, a: { adesso: Date; errore: string }): Promise<void> {
    const v = this.revoche.find((x) => x.id === voce.id);
    if (!v) return;
    v.tentativi = voce.tentativi + 1;
    v.ultimoErrore = a.errore;
    v.ultimoTentativoIl = a.adesso;
  }
  async cancellaRevocheScadute(primaDi: Date): Promise<number> {
    let n = 0;
    for (let k = this.revoche.length - 1; k >= 0; k--) {
      if (this.revoche[k].creataIl.getTime() < primaDi.getTime()) {
        this.revoche.splice(k, 1);
        n++;
      }
    }
    return n;
  }
  async accountPolarUsatoDaAltri(accountRef: string, userId: string): Promise<boolean> {
    for (const r of this.connessioni.values()) {
      if (
        r.userId !== userId &&
        r.accountRef === accountRef &&
        (STATI_ACCOUNT_ATTIVO as readonly string[]).includes(r.stato)
      ) {
        return true;
      }
    }
    return false;
  }

  async transazioneAperta(userId: string, adesso: Date): Promise<boolean> {
    return this.transazioni.some(
      (t) =>
        t.userId === userId &&
        (t.stato === "in_attesa" || t.stato === "autorizzata") &&
        adesso.getTime() < t.scadeIl.getTime(),
    );
  }

  async annullaAperte(userId: string): Promise<number> {
    let n = 0;
    for (const t of this.transazioni) {
      if (t.userId === userId && (t.stato === "in_attesa" || t.stato === "autorizzata")) {
        t.stato = "superata";
        t.codiceCifrato = null; // il codice custodito si distrugge senza scambio
        n++;
      }
    }
    return n;
  }
  async creaTransazione(t: { userId: string; stateHash: string; scadeIl: Date }): Promise<boolean> {
    // Come l'indice unico parziale polar_transazioni_una_aperta.
    if (this.transazioni.some((x) => x.userId === t.userId && (x.stato === "in_attesa" || x.stato === "autorizzata"))) {
      return false;
    }
    this.transazioni.push({
      ...t,
      stato: "in_attesa",
      codiceCifrato: null,
      ritornoHash: null,
      validoFinoA: null,
    });
    return true;
  }

  private perState(stateHash: string): Tx | undefined {
    return this.transazioni.find((t) => t.stateHash === stateHash);
  }

  async autorizzaPerState(a: {
    stateHash: string;
    adesso: Date;
    codiceCifrato: string;
    ritornoHash: string;
    validoFinoA: Date;
  }): Promise<EsitoTransizione> {
    const t = this.perState(a.stateHash);
    if (!t || t.stato !== "in_attesa") return "non_valida";
    if (a.adesso.getTime() >= t.scadeIl.getTime()) {
      t.stato = "scaduta";
      return "scaduta";
    }
    t.stato = "autorizzata";
    t.codiceCifrato = a.codiceCifrato;
    t.ritornoHash = a.ritornoHash;
    // Mai oltre la scadenza della transazione (i 10 minuti di Polar).
    t.validoFinoA = new Date(Math.min(a.validoFinoA.getTime(), t.scadeIl.getTime()));
    return "ok";
  }

  async rifiutaPerState(r: { stateHash: string; adesso: Date }): Promise<EsitoTransizione> {
    const t = this.perState(r.stateHash);
    if (!t || t.stato !== "in_attesa") return "non_valida";
    if (r.adesso.getTime() >= t.scadeIl.getTime()) {
      t.stato = "scaduta";
      return "scaduta";
    }
    t.stato = "rifiutata";
    return "ok";
  }

  async consumaPerRitorno(c: {
    ritornoHash: string;
    adesso: Date;
    userId: string;
  }): Promise<EsitoConsumo> {
    const t = this.transazioni.find((x) => x.ritornoHash === c.ritornoHash);
    if (!t) return { esito: "non_valida" };
    if (t.stato === "consumata" || t.stato === "fallita") return { esito: "usata" };
    if (t.stato === "superata") return { esito: "superata" };
    if (t.stato === "rifiutata") return { esito: "rifiutata" };
    if (t.stato === "scaduta") return { esito: "scaduta" };
    if (t.stato !== "autorizzata" || t.codiceCifrato === null) return { esito: "non_valida" };
    if (t.validoFinoA && c.adesso.getTime() >= t.validoFinoA.getTime()) {
      t.stato = "scaduta";
      t.codiceCifrato = null;
      return { esito: "scaduta" };
    }
    if (t.userId !== c.userId) {
      t.stato = "fallita";
      t.codiceCifrato = null;
      return { esito: "altro_utente" };
    }
    const codice = t.codiceCifrato;
    t.stato = "consumata";
    t.codiceCifrato = null;
    return { esito: "ok", codiceCifrato: codice, stateHash: t.stateHash };
  }
}
