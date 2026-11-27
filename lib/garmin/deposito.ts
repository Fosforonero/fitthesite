/**
 * GARMIN-01: interfaccia del deposito e implementazione SQL.
 *
 * L'implementazione SQL e' un involucro sottile sulle funzioni della migrazione
 * 20261027100000_garmin_collegamento_diretto.sql: tutta l'atomicita' sta li'.
 * L'esecutore e' iniettato: in produzione `admin.rpc(fn, args)` (service_role),
 * nella prova su database isolato `select public.fn(...)` via psql. Lo stesso
 * codice di mappatura gira in entrambi i casi.
 */

export type StatoRiga =
  | "attiva"
  | "scollegamento_in_corso"
  | "scollegamento_incerto"
  | "revocata"
  | "chiusa";

export type RigaStato = {
  stato: StatoRiga;
  generazione: number;
  accountRef: string | null;
  permessi: string[];
  permessiVerificatiIl: Date | null;
  collegataIl: Date | null;
  scollegamentoIniziatoIl: Date | null;
  primoDatoIl: Date | null;
  ultimoDatoIl: Date | null;
  ultimoErrore: string | null;
};

export type TokenCifrati = {
  stato: StatoRiga;
  generazione: number;
  accessCifrato: string | null;
  chiaveId: string | null;
  accessScadeIl: Date | null;
  accessDurataS: number | null;
  refreshScadeIl: Date | null;
  versioneToken: number;
};

export type NuoviToken = {
  accessCifrato: string;
  refreshCifrato: string;
  chiaveId: string;
  accessScadeIl: Date;
  accessDurataS: number;
  refreshScadeIl: Date;
};

export type Lease = {
  refreshCifrato: string;
  chiaveId: string;
  versioneToken: number;
  refreshScadeIl: Date;
  accessCifrato: string;
  accessScadeIl: Date;
  accessDurataS: number;
};

export interface DepositoGarmin {
  txAvvia(owner: string, stateHash: string, verifierCifrato: string, ora: Date, ttlS: number):
    Promise<{ esito: "ok"; scadeIl: Date } | { esito: "gia_collegato" } | { esito: "scollegamento_in_sospeso" }>;
  txAnnulla(owner: string, ora: Date): Promise<number>;
  txCallback(stateHash: string, esito: "autorizzata" | "rifiutata", codiceCifrato: string | null,
    ritornoHash: string | null, ora: Date, ritornoTtlS: number):
    Promise<"autorizzata" | "rifiutata" | "sconosciuta" | "scaduta" | "gia_usata">;
  txReclama(owner: string, ritornoHash: string, ora: Date): Promise<
    | { esito: "ok"; transazioneId: string; verifierCifrato: string; codiceCifrato: string }
    | { esito: "sconosciuta" } | { esito: "superata" } | { esito: "gia_usata" } | { esito: "altro_utente" } | { esito: "scaduta" }>;
  connAttiva(owner: string, garminUserId: string, accountRef: string, t: NuoviToken,
    permessi: string[], ora: Date):
    Promise<{ esito: "ok"; generazione: number } | { esito: "account_garmin_gia_collegato" } | { esito: "gia_collegato" }>;
  connLeggi(owner: string, ora: Date): Promise<{ riga: RigaStato | null; transazioneScadeIl: Date | null }>;
  tokenLeggi(owner: string): Promise<TokenCifrati | null>;
  rinnovoAcquisisci(owner: string, lease: string, ora: Date, leaseS: number):
    Promise<({ esito: "ok" } & Lease) | { esito: "occupato" } | { esito: "non_attiva" }>;
  rinnovoConferma(owner: string, lease: string, versione: number, t: NuoviToken, ora: Date):
    Promise<"ok" | "lease_persa">;
  rinnovoRilascia(owner: string, lease: string, revoca: boolean, errore: string | null, ora: Date):
    Promise<"ok" | "lease_persa">;
  permessiAggiorna(owner: string, generazione: number, permessi: string[], ora: Date):
    Promise<"ok" | "non_attiva">;
  scollegaInizia(owner: string, ora: Date, stalloS: number): Promise<
    | { esito: "ok"; generazione: number; tentativo: number }
    | { esito: "nessuna_connessione" } | { esito: "chiusa_senza_token" } | { esito: "gia_in_corso" }>;
  scollegaEsito(owner: string, generazione: number, esito: "confermata" | "non_confermabile" | "incerta",
    errore: string | null, ora: Date): Promise<"ok" | "superata">;
  /**
   * Utenti con la cancellazione dell'account richiesta (privacy_consents) e una
   * connessione non chiusa, in ordine di richiesta. Revisione R2 (27/11 notte):
   * con l'ora della richiesta, da cui parte la scadenza della coda.
   */
  cancellazioniDaRevocare(limite: number): Promise<{ userId: string; richiestaIl: Date }[]>;
  /**
   * 27/11: connessioni `attiva` con refresh che scade entro `sogliaS` da `ora`
   * (gia' scaduti compresi) e senza lease viva, le piu' vicine alla scadenza
   * per prime. Solo ID FitMesh: nessun token esce da qui.
   */
  rinnoviInScadenza(ora: Date, sogliaS: number, limite: number): Promise<string[]>;
}

// ── 27/11/2026: coda delle revoche alla cancellazione dell'account ─────────

/** Come si e' conclusa una revoca pendente (la riga si cancella). */
export type EsitoChiusuraRevoca =
  | "confermata" | "gia_deregistrata" | "refresh_morto" | "refresh_scaduto" | "superata_nuovo_collegamento";

/** Una riga della coda presa in carico. Nessun ID FitMesh: la riga non ne ha. */
export type RevocaPresa = {
  riga: string;
  accessCifrato: string;
  refreshCifrato: string;
  chiaveId: string;
  accessScadeIl: Date;
  accessDurataS: number;
  refreshScadeIl: Date;
  versione: number;
  tentativi: number;
  scadeIl: Date;
  /** L'account Garmin ha di nuovo una connessione attiva: niente DELETE. */
  superata: boolean;
};

export type StatoCodaRevoche = {
  pendenti: number;
  scadono_entro_24h: number;
  esiti_30_giorni: Record<string, number>;
};

/**
 * Funzioni della migrazione 20261127200000_garmin_revoche_pendenti.sql. Le
 * righe non portano l'account FitMesh: dopo `revocaApri` nessuna di queste
 * funzioni riceve o restituisce un ID FitMesh.
 */
export interface DepositoRevoche {
  /** Connessione `scollegamento_in_corso` con questa lease e versione -> riga in coda e connessione chiusa. */
  revocaApri(owner: string, lease: string, versioneToken: number, riga: string, t: NuoviToken,
    scadeIl: Date, ora: Date): Promise<"ok" | "superata">;
  revocaPrendi(riga: string | null, lease: string, ora: Date, leaseS: number): Promise<RevocaPresa | null>;
  revocaRinnovata(riga: string, lease: string, versione: number, t: NuoviToken, ora: Date): Promise<"ok" | "lease_persa">;
  revocaChiudi(riga: string, lease: string, esito: EsitoChiusuraRevoca, ora: Date): Promise<"ok" | "lease_persa">;
  revocaRinvia(riga: string, lease: string, errore: string, prossimoIl: Date, conta: boolean, ora: Date):
    Promise<"ok" | "lease_persa">;
  /** Cancella le righe scadute; restituisce quante. */
  revocheScadute(ora: Date): Promise<number>;
  /** Cancella le righe di questi utenti Garmin (deregistrazione ricevuta); restituisce quante. */
  revocheDeregistrate(garminUserIds: string[], ora: Date): Promise<number>;
  revocheStato(ora: Date): Promise<StatoCodaRevoche>;
  /**
   * 28/11/2026 (revisione R2, m4): revoche perse nella cascata non ancora
   * segnalate (oggi e ieri, UTC); da qui risultano segnalate. Solo un numero.
   */
  revochePerseDaSegnalare(ora: Date): Promise<number>;
}

export type DepositoGarminCompleto = DepositoGarmin & DepositoRevoche;

export type EsecutoreRpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>;

type J = Record<string, unknown>;

function obj(v: unknown): J {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("deposito_risposta_non_valida");
  return v as J;
}
function data(v: unknown): Date | null {
  if (v === null || v === undefined) return null;
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new Error("deposito_data_non_valida");
  return d;
}
function dataObbl(v: unknown): Date {
  const d = data(v);
  if (!d) throw new Error("deposito_data_mancante");
  return d;
}
function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}
function strObbl(v: unknown): string {
  if (typeof v !== "string") throw new Error("deposito_campo_mancante");
  return v;
}
function num(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error("deposito_numero_non_valido");
  return v;
}
function esito(j: J): string {
  if (typeof j.esito !== "string") throw new Error("deposito_esito_mancante");
  return j.esito;
}
const iso = (d: Date) => d.toISOString();

function argsToken(t: NuoviToken) {
  return {
    p_access_cifrato: t.accessCifrato,
    p_refresh_cifrato: t.refreshCifrato,
    p_chiave_id: t.chiaveId,
    p_access_scade_il: iso(t.accessScadeIl),
    p_access_durata_s: t.accessDurataS,
    p_refresh_scade_il: iso(t.refreshScadeIl),
  };
}

const STATI_RIGA: ReadonlySet<string> = new Set([
  "attiva", "scollegamento_in_corso", "scollegamento_incerto", "revocata", "chiusa",
]);
function statoRiga(v: unknown): StatoRiga {
  if (typeof v !== "string" || !STATI_RIGA.has(v)) throw new Error("deposito_stato_non_valido");
  return v as StatoRiga;
}

export class DepositoSql implements DepositoGarmin, DepositoRevoche {
  constructor(private readonly rpc: EsecutoreRpc) {}

  private async chiama(fn: string, args: Record<string, unknown>): Promise<J> {
    return obj(await this.rpc(fn, args));
  }

  async txAvvia(owner: string, stateHash: string, verifierCifrato: string, ora: Date, ttlS: number) {
    const j = await this.chiama("garmin_tx_avvia", {
      p_owner: owner, p_state_hash: stateHash, p_verifier_cifrato: verifierCifrato,
      p_ora: iso(ora), p_ttl_s: ttlS,
    });
    const e = esito(j);
    if (e === "ok") return { esito: "ok" as const, scadeIl: dataObbl(j.scade_il) };
    if (e === "gia_collegato") return { esito: "gia_collegato" as const };
    if (e === "scollegamento_in_sospeso") return { esito: "scollegamento_in_sospeso" as const };
    throw new Error("deposito_esito_inatteso");
  }

  async txAnnulla(owner: string, ora: Date) {
    const j = await this.chiama("garmin_tx_annulla", { p_owner: owner, p_ora: iso(ora) });
    return num(j.annullate);
  }

  async txCallback(stateHash: string, e: "autorizzata" | "rifiutata", codiceCifrato: string | null,
    ritornoHash: string | null, ora: Date, ritornoTtlS: number) {
    const j = await this.chiama("garmin_tx_callback", {
      p_state_hash: stateHash, p_esito: e, p_codice_cifrato: codiceCifrato,
      p_ritorno_hash: ritornoHash, p_ora: iso(ora), p_ritorno_ttl_s: ritornoTtlS,
    });
    const r = esito(j);
    if (["autorizzata", "rifiutata", "sconosciuta", "scaduta", "gia_usata"].includes(r)) {
      return r as "autorizzata" | "rifiutata" | "sconosciuta" | "scaduta" | "gia_usata";
    }
    throw new Error("deposito_esito_inatteso");
  }

  async txReclama(owner: string, ritornoHash: string, ora: Date) {
    const j = await this.chiama("garmin_tx_reclama", {
      p_owner: owner, p_ritorno_hash: ritornoHash, p_ora: iso(ora),
    });
    const e = esito(j);
    if (e === "ok") {
      return {
        esito: "ok" as const,
        transazioneId: strObbl(j.transazione_id),
        verifierCifrato: strObbl(j.verifier_cifrato),
        codiceCifrato: strObbl(j.codice_cifrato),
      };
    }
    if (["sconosciuta", "superata", "gia_usata", "altro_utente", "scaduta"].includes(e)) {
      return { esito: e as "sconosciuta" | "superata" | "gia_usata" | "altro_utente" | "scaduta" };
    }
    throw new Error("deposito_esito_inatteso");
  }

  async connAttiva(owner: string, garminUserId: string, ref: string, t: NuoviToken,
    permessi: string[], ora: Date) {
    const j = await this.chiama("garmin_conn_attiva", {
      p_owner: owner, p_garmin_user_id: garminUserId, p_account_ref: ref,
      ...argsToken(t), p_permessi: permessi, p_ora: iso(ora),
    });
    const e = esito(j);
    if (e === "ok") return { esito: "ok" as const, generazione: num(j.generazione) };
    if (e === "account_garmin_gia_collegato") return { esito: "account_garmin_gia_collegato" as const };
    if (e === "gia_collegato") return { esito: "gia_collegato" as const };
    throw new Error("deposito_esito_inatteso");
  }

  async connLeggi(owner: string, ora: Date) {
    const j = await this.chiama("garmin_conn_leggi", { p_owner: owner, p_ora: iso(ora) });
    const c = j.connessione;
    const riga: RigaStato | null = c == null ? null : (() => {
      const o = obj(c);
      const permessi = Array.isArray(o.permessi) ? o.permessi.filter((x): x is string => typeof x === "string") : [];
      return {
        stato: statoRiga(o.stato),
        generazione: num(o.generazione),
        accountRef: str(o.account_ref),
        permessi,
        permessiVerificatiIl: data(o.permessi_verificati_il),
        collegataIl: data(o.collegata_il),
        scollegamentoIniziatoIl: data(o.scollegamento_iniziato_il),
        primoDatoIl: data(o.primo_dato_il),
        ultimoDatoIl: data(o.ultimo_dato_il),
        ultimoErrore: str(o.ultimo_errore),
      };
    })();
    return { riga, transazioneScadeIl: data(j.transazione_scade_il) };
  }

  async tokenLeggi(owner: string) {
    const v = await this.rpc("garmin_token_leggi", { p_owner: owner });
    if (v == null) return null;
    const o = obj(v);
    return {
      stato: statoRiga(o.stato),
      generazione: num(o.generazione),
      accessCifrato: str(o.access_cifrato),
      chiaveId: str(o.chiave_id),
      accessScadeIl: data(o.access_scade_il),
      accessDurataS: typeof o.access_durata_s === "number" ? o.access_durata_s : null,
      refreshScadeIl: data(o.refresh_scade_il),
      versioneToken: num(o.versione_token),
    };
  }

  async rinnovoAcquisisci(owner: string, lease: string, ora: Date, leaseS: number) {
    const j = await this.chiama("garmin_rinnovo_acquisisci", {
      p_owner: owner, p_lease: lease, p_ora: iso(ora), p_lease_s: leaseS,
    });
    const e = esito(j);
    if (e === "ok") {
      return {
        esito: "ok" as const,
        refreshCifrato: strObbl(j.refresh_cifrato),
        chiaveId: strObbl(j.chiave_id),
        versioneToken: num(j.versione_token),
        refreshScadeIl: dataObbl(j.refresh_scade_il),
        accessCifrato: strObbl(j.access_cifrato),
        accessScadeIl: dataObbl(j.access_scade_il),
        accessDurataS: num(j.access_durata_s),
      };
    }
    if (e === "occupato") return { esito: "occupato" as const };
    if (e === "non_attiva") return { esito: "non_attiva" as const };
    throw new Error("deposito_esito_inatteso");
  }

  async rinnovoConferma(owner: string, lease: string, versione: number, t: NuoviToken, ora: Date) {
    const j = await this.chiama("garmin_rinnovo_conferma", {
      p_owner: owner, p_lease: lease, p_versione: versione, ...argsToken(t), p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "lease_persa" as const;
  }

  async rinnovoRilascia(owner: string, lease: string, revoca: boolean, errore: string | null, ora: Date) {
    const j = await this.chiama("garmin_rinnovo_rilascia", {
      p_owner: owner, p_lease: lease, p_revoca: revoca, p_errore: errore, p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "lease_persa" as const;
  }

  async permessiAggiorna(owner: string, generazione: number, permessi: string[], ora: Date) {
    const j = await this.chiama("garmin_permessi_aggiorna", {
      p_owner: owner, p_generazione: generazione, p_permessi: permessi, p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "non_attiva" as const;
  }

  async scollegaInizia(owner: string, ora: Date, stalloS: number) {
    const j = await this.chiama("garmin_scollega_inizia", {
      p_owner: owner, p_ora: iso(ora), p_stallo_s: stalloS,
    });
    const e = esito(j);
    if (e === "ok") {
      return { esito: "ok" as const, generazione: num(j.generazione), tentativo: num(j.tentativo) };
    }
    if (e === "nessuna_connessione") return { esito: "nessuna_connessione" as const };
    if (e === "chiusa_senza_token") return { esito: "chiusa_senza_token" as const };
    if (e === "gia_in_corso") return { esito: "gia_in_corso" as const };
    throw new Error("deposito_esito_inatteso");
  }

  async scollegaEsito(owner: string, generazione: number,
    e: "confermata" | "non_confermabile" | "incerta", errore: string | null, ora: Date) {
    const j = await this.chiama("garmin_scollega_esito", {
      p_owner: owner, p_generazione: generazione, p_esito: e, p_errore: errore, p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "superata" as const;
  }

  async cancellazioniDaRevocare(limite: number) {
    const j = await this.chiama("garmin_cancellazioni_da_revocare", { p_limite: limite });
    const u = j.utenti;
    if (!Array.isArray(u)) throw new Error("deposito_risposta_non_valida");
    return u.map((v) => {
      const o = obj(v);
      return { userId: strObbl(o.user_id), richiestaIl: dataObbl(o.richiesta_il) };
    });
  }

  async rinnoviInScadenza(ora: Date, sogliaS: number, limite: number) {
    const j = await this.chiama("garmin_rinnovi_in_scadenza", {
      p_ora: iso(ora), p_soglia_s: sogliaS, p_limite: limite,
    });
    if (esito(j) !== "ok") throw new Error("deposito_esito_inatteso");
    const u = j.utenti;
    if (!Array.isArray(u)) throw new Error("deposito_risposta_non_valida");
    return u.map(strObbl);
  }

  // ── Coda delle revoche (27/11/2026) ──

  async revocaApri(owner: string, lease: string, versioneToken: number, riga: string, t: NuoviToken,
    scadeIl: Date, ora: Date) {
    const j = await this.chiama("garmin_revoca_apri", {
      p_owner: owner, p_lease: lease, p_versione: versioneToken, p_riga: riga, ...argsToken(t),
      p_scade_il: iso(scadeIl), p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "superata" as const;
  }

  async revocaPrendi(riga: string | null, lease: string, ora: Date, leaseS: number): Promise<RevocaPresa | null> {
    const j = await this.chiama("garmin_revoca_prendi", {
      p_riga: riga, p_lease: lease, p_ora: iso(ora), p_lease_s: leaseS,
    });
    const e = esito(j);
    if (e === "nessuna") return null;
    if (e !== "ok") throw new Error("deposito_esito_inatteso");
    return {
      riga: strObbl(j.riga),
      accessCifrato: strObbl(j.access_cifrato),
      refreshCifrato: strObbl(j.refresh_cifrato),
      chiaveId: strObbl(j.chiave_id),
      accessScadeIl: dataObbl(j.access_scade_il),
      accessDurataS: num(j.access_durata_s),
      refreshScadeIl: dataObbl(j.refresh_scade_il),
      versione: num(j.versione_token),
      tentativi: num(j.tentativi),
      scadeIl: dataObbl(j.scade_il),
      superata: j.superata === true,
    };
  }

  async revocaRinnovata(riga: string, lease: string, versione: number, t: NuoviToken, ora: Date) {
    const j = await this.chiama("garmin_revoca_rinnovata", {
      p_riga: riga, p_lease: lease, p_versione: versione, ...argsToken(t), p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "lease_persa" as const;
  }

  async revocaChiudi(riga: string, lease: string, e: EsitoChiusuraRevoca, ora: Date) {
    const j = await this.chiama("garmin_revoca_chiudi", { p_riga: riga, p_lease: lease, p_esito: e, p_ora: iso(ora) });
    return esito(j) === "ok" ? "ok" as const : "lease_persa" as const;
  }

  async revocaRinvia(riga: string, lease: string, errore: string, prossimoIl: Date, conta: boolean, ora: Date) {
    const j = await this.chiama("garmin_revoca_rinvia", {
      p_riga: riga, p_lease: lease, p_errore: errore, p_prossimo: iso(prossimoIl), p_conta: conta, p_ora: iso(ora),
    });
    return esito(j) === "ok" ? "ok" as const : "lease_persa" as const;
  }

  async revocheScadute(ora: Date) {
    const j = await this.chiama("garmin_revoche_scadute", { p_ora: iso(ora) });
    if (esito(j) !== "ok") throw new Error("deposito_esito_inatteso");
    return num(j.chiuse);
  }

  async revocheDeregistrate(garminUserIds: string[], ora: Date) {
    const ids = garminUserIds.filter((g) => /^[A-Za-z0-9-]{1,128}$/.test(g));
    if (ids.length === 0) return 0;
    const j = await this.chiama("garmin_revoche_deregistrate", { p_garmin_ids: ids, p_ora: iso(ora) });
    if (esito(j) !== "ok") throw new Error("deposito_esito_inatteso");
    return num(j.chiuse);
  }

  async revochePerseDaSegnalare(ora: Date) {
    const j = await this.chiama("garmin_revoche_perse_da_segnalare", { p_ora: iso(ora) });
    if (esito(j) !== "ok") throw new Error("deposito_esito_inatteso");
    return num(j.nuove);
  }

  async revocheStato(ora: Date): Promise<StatoCodaRevoche> {
    const j = await this.chiama("garmin_revoche_stato", { p_ora: iso(ora) });
    if (esito(j) !== "ok") throw new Error("deposito_esito_inatteso");
    const e = j.esiti_30_giorni && typeof j.esiti_30_giorni === "object" ? j.esiti_30_giorni as Record<string, unknown> : {};
    const esiti: Record<string, number> = {};
    for (const [k, v] of Object.entries(e)) if (typeof v === "number") esiti[k] = v;
    return { pendenti: num(j.pendenti), scadono_entro_24h: num(j.scadono_entro_24h), esiti_30_giorni: esiti };
  }
}

/**
 * Esecutore di produzione: client Supabase con service_role (l'UNICO ruolo con
 * EXECUTE sulle funzioni garmin_*). Gli errori PostgREST diventano un codice
 * generico: il messaggio del database non risale verso l'app.
 */
export function esecutoreSupabase(admin: {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
}): EsecutoreRpc {
  return async (fn, args) => {
    const { data: d, error } = await admin.rpc(fn, args);
    if (error) throw new Error("deposito_errore_rpc");
    return d;
  };
}
