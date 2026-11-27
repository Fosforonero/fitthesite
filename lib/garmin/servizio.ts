/**
 * GARMIN-01: logica del collegamento (avvio, callback, completamento, stato,
 * rinnovo, verifica permessi, scollegamento, cancellazione account).
 *
 * Nessuna funzione qui restituisce o registra token, codici, state, verifier,
 * ID Garmin grezzo o corpi Garmin. Gli errori sono `ErroreGarmin` con un codice
 * dell'enum chiuso.
 */
import {
  GARMIN_APP_RETURN_URI,
  GARMIN_AUTHORIZE_URL,
  GARMIN_REDIRECT_URI,
  POLITICA,
  margineRinnovoS,
  type GarminConfig,
} from "./config";
import {
  classificaErroreRinnovo,
  ErroreUpstream,
  leggiPermessi,
  leggiUserId,
  revocaRegistrazione,
  rinnovaToken,
  scambiaCodice,
  type CredenzialiClient,
  type EsitoRevocaRemota,
  type InsiemeToken,
} from "./client-oauth";
import { accountRef, challengeS256, cifra, decifra, RE_HANDLE_43, sha256Hex } from "./cripto";
import type { DepositoGarmin, NuoviToken, RigaStato } from "./deposito";
import { ErroreGarmin, isCodiceErroreGarmin, type CodiceErroreGarmin } from "./errori";
import { logGarmin } from "./registro";
import type { TrasportoGarmin } from "./trasporto";

export type ConfigCompleta = Extract<GarminConfig, { completa: true }>;

export type DipendenzeServizio = {
  config: ConfigCompleta;
  deposito: DepositoGarmin;
  trasporto: TrasportoGarmin;
  ora: () => Date;
  casuale: () => string;
  uuid: () => string;
};

export type StatoConnessione =
  | "non_disponibile" | "non_collegato" | "in_corso" | "collegato" | "permessi_parziali"
  | "permessi_assenti" | "scollegamento_in_corso" | "scollegamento_incerto" | "revocato";

export type Connessione = {
  stato: StatoConnessione;
  permessi: { health: boolean; activity: boolean };
  generazione: number;
  accountRef: string | null;
  collegatoIl: string | null;
  permessiVerificatiIl: string | null;
  primoDatoRicevutoIl: string | null;
  ultimoDatoRicevutoIl: string | null;
  transazione: { scadeIl: string } | null;
  riautorizzazioneNecessaria: boolean;
  ultimoErrore: CodiceErroreGarmin | null;
};

export const CONNESSIONE_NON_DISPONIBILE: Connessione = Object.freeze({
  stato: "non_disponibile", permessi: { health: false, activity: false }, generazione: 0,
  accountRef: null, collegatoIl: null, permessiVerificatiIl: null, primoDatoRicevutoIl: null,
  ultimoDatoRicevutoIl: null, transazione: null, riautorizzazioneNecessaria: false, ultimoErrore: null,
}) as Connessione;

const isoN = (d: Date | null) => (d ? d.toISOString() : null);
const piu = (d: Date, s: number) => new Date(d.getTime() + s * 1000);

function cred(c: ConfigCompleta): CredenzialiClient {
  return { clientId: c.clientId, clientSecret: c.clientSecret, metodo: c.tokenAuthMethod };
}

/** Deriva lo stato del contratto dalla riga del deposito. */
export function derivaConnessione(
  riga: RigaStato | null,
  transazioneScadeIl: Date | null,
  ora: Date,
): Connessione {
  const base: Connessione = {
    ...CONNESSIONE_NON_DISPONIBILE,
    stato: "non_collegato",
    permessi: { health: false, activity: false },
    generazione: riga?.generazione ?? 0,
    ultimoErrore: riga && isCodiceErroreGarmin(riga.ultimoErrore) ? riga.ultimoErrore : null,
  };
  if (!riga || riga.stato === "chiusa") {
    if (transazioneScadeIl) {
      return { ...base, stato: "in_corso", transazione: { scadeIl: transazioneScadeIl.toISOString() } };
    }
    return base;
  }
  if (riga.stato === "revocata") {
    return { ...base, stato: "revocato", riautorizzazioneNecessaria: true };
  }
  const health = riga.permessi.includes("HEALTH_EXPORT");
  const activity = riga.permessi.includes("ACTIVITY_EXPORT");
  const comune: Connessione = {
    ...base,
    permessi: { health, activity },
    accountRef: riga.accountRef,
    collegatoIl: isoN(riga.collegataIl),
    permessiVerificatiIl: isoN(riga.permessiVerificatiIl),
    primoDatoRicevutoIl: isoN(riga.primoDatoIl),
    ultimoDatoRicevutoIl: isoN(riga.ultimoDatoIl),
  };
  if (riga.stato === "scollegamento_incerto") return { ...comune, stato: "scollegamento_incerto" };
  if (riga.stato === "scollegamento_in_corso") {
    const vecchio = !riga.scollegamentoIniziatoIl ||
      riga.scollegamentoIniziatoIl.getTime() <= ora.getTime() - POLITICA.stalloScollegamentoS * 1000;
    return { ...comune, stato: vecchio ? "scollegamento_incerto" : "scollegamento_in_corso" };
  }
  const stato: StatoConnessione = health && activity ? "collegato"
    : health || activity ? "permessi_parziali" : "permessi_assenti";
  return { ...comune, stato };
}

/** Per leggere lo stato bastano deposito e orologio (anche a integrazione spenta). */
export type DipendenzeLettura = Pick<DipendenzeServizio, "deposito" | "ora">;

export async function leggiStato(d: DipendenzeLettura, owner: string): Promise<Connessione> {
  const ora = d.ora();
  const { riga, transazioneScadeIl } = await d.deposito.connLeggi(owner, ora);
  return derivaConnessione(riga, transazioneScadeIl, ora);
}

// ── Avvio e annullamento ────────────────────────────────────────────────────

export async function avviaCollegamento(d: DipendenzeServizio, owner: string) {
  const ora = d.ora();
  const state = d.casuale();
  const verifier = d.casuale();
  const challenge = challengeS256(verifier);
  const { chiave, chiaveId, clientId } = d.config;

  const r = await d.deposito.txAvvia(
    owner, sha256Hex(state), cifra(chiave, chiaveId, "verifier", owner, verifier),
    ora, POLITICA.transazioneTtlS,
  );
  if (r.esito === "gia_collegato") throw new ErroreGarmin("garmin_gia_collegato");
  if (r.esito === "scollegamento_in_sospeso") throw new ErroreGarmin("scollegamento_in_sospeso");

  const u = new URL(GARMIN_AUTHORIZE_URL);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("redirect_uri", GARMIN_REDIRECT_URI);
  u.searchParams.set("state", state);

  logGarmin("transazione_avviata");
  return { authorizeUrl: u.toString(), scadeIl: r.scadeIl.toISOString(), connessione: await leggiStato(d, owner) };
}

export async function annullaCollegamento(d: DipendenzeServizio, owner: string) {
  const annullate = await d.deposito.txAnnulla(owner, d.ora());
  logGarmin("transazioni_annullate", { annullate });
  return { annullate, connessione: await leggiStato(d, owner) };
}

// ── Callback (browser, senza JWT) ───────────────────────────────────────────

export type EsitoCallback = "autorizzata" | "rifiutata" | "scaduta" | "non_valida" | "non_disponibile";

/** Deep link FISSO: solo `esito` e, se autorizzata, l'handle monouso `ritorno`. */
export function deepLinkRitorno(esito: EsitoCallback, ritorno?: string): string {
  const u = new URL(GARMIN_APP_RETURN_URI);
  u.searchParams.set("esito", esito);
  if (esito === "autorizzata" && ritorno && RE_HANDLE_43.test(ritorno)) u.searchParams.set("ritorno", ritorno);
  return u.toString();
}

const RE_CODICE_OAUTH = /^[\x21-\x7e]{1,2048}$/;

export async function gestisciCallback(
  d: DipendenzeServizio,
  q: { state: string | null; code: string | null; error: string | null },
): Promise<{ esito: EsitoCallback; ritorno?: string }> {
  if (!q.state || !RE_HANDLE_43.test(q.state)) {
    logGarmin("callback_respinta", { motivo: "state_malformato" });
    return { esito: "non_valida" };
  }
  const ora = d.ora();
  const stateHash = sha256Hex(q.state);
  const rifiuto = q.error !== null || !q.code || !RE_CODICE_OAUTH.test(q.code);

  if (rifiuto) {
    const r = await d.deposito.txCallback(stateHash, "rifiutata", null, null, ora, POLITICA.ritornoTtlS);
    logGarmin("callback_rifiutata", { esito: r });
    if (r === "rifiutata") return { esito: "rifiutata" };
    return { esito: r === "scaduta" ? "scaduta" : "non_valida" };
  }

  // Qui il proprietario non e' noto (niente JWT): il codice si cifra legato
  // all'hash del `ritorno`, che il completamento ricalcola dall'handle.
  const ritorno = d.casuale();
  const ritornoHash = sha256Hex(ritorno);
  const codiceCifrato = cifra(d.config.chiave, d.config.chiaveId, "codice", ritornoHash, q.code as string);
  const r = await d.deposito.txCallback(
    stateHash, "autorizzata", codiceCifrato, ritornoHash, ora, POLITICA.ritornoTtlS,
  );
  logGarmin("callback_ricevuta", { esito: r });
  if (r === "autorizzata") return { esito: "autorizzata", ritorno };
  return { esito: r === "scaduta" ? "scaduta" : "non_valida" };
}

// ── Completamento ───────────────────────────────────────────────────────────

function mappaUpstream(e: unknown, http: CodiceErroreGarmin, riprovabile = false): ErroreGarmin {
  if (e instanceof ErroreUpstream) {
    if (e.categoria === "timeout" || e.categoria === "rete") {
      return new ErroreGarmin("garmin_non_raggiungibile", riprovabile);
    }
    if (e.categoria === "risposta_non_valida") return new ErroreGarmin("risposta_garmin_non_valida", riprovabile);
    return new ErroreGarmin(http, riprovabile);
  }
  return new ErroreGarmin("errore_interno");
}

function preparaToken(d: DipendenzeServizio, owner: string, t: InsiemeToken, ora: Date): NuoviToken {
  const { chiave, chiaveId } = d.config;
  return {
    accessCifrato: cifra(chiave, chiaveId, "access", owner, t.accessToken),
    refreshCifrato: cifra(chiave, chiaveId, "refresh", owner, t.refreshToken),
    chiaveId,
    accessScadeIl: piu(ora, t.expiresIn),
    accessDurataS: t.expiresIn,
    refreshScadeIl: piu(ora, t.refreshExpiresIn),
  };
}

export async function completaCollegamento(d: DipendenzeServizio, owner: string, ritorno: unknown) {
  if (typeof ritorno !== "string" || !RE_HANDLE_43.test(ritorno)) throw new ErroreGarmin("ritorno_non_valido");
  const ritornoHash = sha256Hex(ritorno);
  const rec = await d.deposito.txReclama(owner, ritornoHash, d.ora());
  switch (rec.esito) {
    case "sconosciuta": throw new ErroreGarmin("ritorno_non_valido");
    case "superata": throw new ErroreGarmin("transazione_superata");
    case "gia_usata": throw new ErroreGarmin("transazione_gia_usata");
    case "altro_utente":
      logGarmin("completamento_respinto", { motivo: "altro_utente" });
      throw new ErroreGarmin("transazione_di_altro_utente");
    case "scaduta": throw new ErroreGarmin("transazione_scaduta");
  }
  const { chiave, chiaveId } = d.config;
  let verifier: string;
  let codice: string;
  try {
    verifier = decifra(chiave, chiaveId, "verifier", owner, rec.verifierCifrato);
    codice = decifra(chiave, chiaveId, "codice", ritornoHash, rec.codiceCifrato);
  } catch {
    logGarmin("completamento_fallito", { motivo: "segreti_illeggibili" });
    throw new ErroreGarmin("errore_interno", false);
  }

  let token: InsiemeToken;
  try {
    token = await scambiaCodice(d.trasporto, cred(d.config), codice, verifier);
  } catch (e) {
    logGarmin("scambio_fallito", { categoria: e instanceof ErroreUpstream ? e.categoria : "locale" });
    throw mappaUpstream(e, "scambio_token_fallito");
  }
  const oraToken = d.ora();

  let garminUserId: string;
  try {
    garminUserId = await leggiUserId(d.trasporto, token.accessToken);
  } catch (e) {
    logGarmin("identita_non_letta", { categoria: e instanceof ErroreUpstream ? e.categoria : "locale" });
    if (e instanceof ErroreUpstream && (e.categoria === "http" || e.categoria === "risposta_non_valida")) {
      throw new ErroreGarmin("identita_garmin_non_disponibile");
    }
    throw mappaUpstream(e, "identita_garmin_non_disponibile");
  }

  let permessi: string[];
  try {
    permessi = await leggiPermessi(d.trasporto, token.accessToken);
  } catch (e) {
    logGarmin("permessi_non_letti", { categoria: e instanceof ErroreUpstream ? e.categoria : "locale" });
    throw mappaUpstream(e, "risposta_garmin_non_valida");
  }

  const ora = d.ora();
  const r = await d.deposito.connAttiva(
    owner, garminUserId, accountRef(chiave, garminUserId), preparaToken(d, owner, token, oraToken),
    permessi, ora,
  );
  if (r.esito === "account_garmin_gia_collegato") {
    // I token appena ottenuti vengono scartati qui (mai salvati). Nessuna
    // revoca remota: la registrazione dell'altro utente non va toccata.
    logGarmin("completamento_respinto", { motivo: "account_garmin_gia_collegato" });
    throw new ErroreGarmin("account_garmin_gia_collegato");
  }
  if (r.esito === "gia_collegato") throw new ErroreGarmin("garmin_gia_collegato");
  logGarmin("collegamento_attivo", {
    generazione: r.generazione,
    health: permessi.includes("HEALTH_EXPORT"),
    activity: permessi.includes("ACTIVITY_EXPORT"),
  });
  return { connessione: await leggiStato(d, owner) };
}

// ── Access token valido, con rinnovo serializzato ───────────────────────────

const STATI_CON_TOKEN = new Set(["attiva", "scollegamento_in_corso", "scollegamento_incerto"]);

function fresco(scadeIl: Date, durataS: number, ora: Date): boolean {
  return ora.getTime() < scadeIl.getTime() - margineRinnovoS(durataS) * 1000;
}

/**
 * Revisione R2 (27/11/2026): stato condiviso dalle operazioni di UN lotto del
 * cron delle cancellazioni: scadenza unica, interruttore dei rifiuti del
 * client e conteggi. Le route HTTP non lo passano, quindi per loro nessun
 * controllo in piu'.
 */
export type ControlloCron = {
  scadenza?: ScadenzaCron;
  interruttore?: InterruttoreClient;
  conti: { conferme_perse: number; rifiuti_client: number };
};

/**
 * Revisione R2 m4: interruttore dei rifiuti del CLIENT (401, invalid_client,
 * ...: RFC 6749 §5.2) di un lotto. Conta solo le chiamate al token endpoint,
 * l'unico che usa le credenziali del client: una DELETE col Bearer non dice
 * niente sul client e non azzera il conto. Dopo
 * `POLITICA.rifiutiClientPerFermare` rifiuti consecutivi e' aperto: nessuna
 * altra chiamata al token endpoint in quel lotto.
 */
export class InterruttoreClient {
  private consecutivi = 0;
  get aperto(): boolean {
    return this.consecutivi >= POLITICA.rifiutiClientPerFermare;
  }
  get rifiuti(): number {
    return this.consecutivi;
  }
  /** Esito di UNA chiamata al token endpoint. */
  registra(rifiutoClient: boolean): void {
    this.consecutivi = rifiutoClient ? this.consecutivi + 1 : 0;
  }
}

/**
 * Una chiamata a Garmin NON e' partita per una regola del lotto: `tempo` (il
 * residuo del budget non la copre) o `client_rifiutato` (interruttore aperto).
 * Nessuna richiesta e' uscita.
 */
export class ChiamataNonTentata extends Error {
  constructor(public readonly motivo: "tempo" | "client_rifiutato") {
    super(`chiamata_non_tentata_${motivo}`);
    this.name = "ChiamataNonTentata";
  }
}

/**
 * Restituisce un access token utilizzabile, rinnovandolo se entra nel margine.
 * Solo chi ottiene la lease chiama il token endpoint; chi la trova occupata
 * riceve `rinnovo_in_corso` (riprovabile) e NON usa il refresh token.
 *
 * `cc` e `chiamateDopo`: solo dal cron delle cancellazioni. Il residuo del
 * budget si controlla SUBITO prima della chiamata al token endpoint (dopo
 * lettura e lease, che possono essere lente) e deve coprire il rinnovo piu' le
 * `chiamateDopo` chiamate che il chiamante fara' (la DELETE: 1). Se non le
 * copre: lease rilasciata, nessuna chiamata, `ChiamataNonTentata("tempo")`.
 */
export async function accessTokenValido(
  d: DipendenzeServizio,
  owner: string,
  cc?: ControlloCron,
  chiamateDopo = 0,
): Promise<{ access: string; generazione: number }> {
  const { chiave, chiaveId } = d.config;
  const t = await d.deposito.tokenLeggi(owner);
  if (t?.stato === "revocata") throw new ErroreGarmin("riautorizzazione_necessaria");
  if (!t || !STATI_CON_TOKEN.has(t.stato) || !t.accessCifrato || !t.accessScadeIl || !t.accessDurataS) {
    throw new ErroreGarmin("non_collegato");
  }
  const ora = d.ora();
  if (fresco(t.accessScadeIl, t.accessDurataS, ora)) {
    return { access: decifra(chiave, chiaveId, "access", owner, t.accessCifrato), generazione: t.generazione };
  }

  const lease = d.uuid();
  const acq = await d.deposito.rinnovoAcquisisci(owner, lease, ora, POLITICA.leaseRinnovoS);
  if (acq.esito === "occupato") throw new ErroreGarmin("rinnovo_in_corso");
  if (acq.esito === "non_attiva") throw new ErroreGarmin("non_collegato");

  // Qualcun altro ha appena rinnovato: niente seconda chiamata.
  if (fresco(acq.accessScadeIl, acq.accessDurataS, ora)) {
    await d.deposito.rinnovoRilascia(owner, lease, false, null, ora);
    return { access: decifra(chiave, chiaveId, "access", owner, acq.accessCifrato), generazione: t.generazione };
  }
  if (acq.refreshScadeIl.getTime() <= ora.getTime()) {
    await d.deposito.rinnovoRilascia(owner, lease, true, "riautorizzazione_necessaria", ora);
    logGarmin("rinnovo_impossibile", { motivo: "refresh_scaduto" });
    throw new ErroreGarmin("riautorizzazione_necessaria");
  }
  if (cc?.interruttore?.aperto) {
    // Revisione R2 m4: con le credenziali del client rifiutate due volte di
    // fila, nessun'altra chiamata al token endpoint in questo lotto.
    await d.deposito.rinnovoRilascia(owner, lease, false, null, d.ora());
    throw new ChiamataNonTentata("client_rifiutato");
  }
  if (!residuoCopre(cc?.scadenza, 1 + chiamateDopo)) {
    await d.deposito.rinnovoRilascia(owner, lease, false, null, d.ora());
    throw new ChiamataNonTentata("tempo");
  }

  let nuovo: InsiemeToken;
  try {
    nuovo = await rinnovaToken(d.trasporto, cred(d.config),
      decifra(chiave, chiaveId, "refresh", owner, acq.refreshCifrato));
    cc?.interruttore?.registra(false);
  } catch (e) {
    // Revisione I1 (27/11): solo 400 + invalid_grant (RFC 6749 §5.2) vuol dire
    // «refresh morto». Un 401 o un errore del client NON tocca i token.
    const classe = classificaErroreRinnovo(e);
    cc?.interruttore?.registra(classe === "client_rifiutato");
    if (cc && classe === "client_rifiutato") cc.conti.rifiuti_client += 1;
    if (classe === "refresh_rifiutato") {
      await d.deposito.rinnovoRilascia(owner, lease, true, "riautorizzazione_necessaria", d.ora());
      logGarmin("rinnovo_rifiutato", { status: (e as ErroreUpstream).status, codice_oauth: "invalid_grant" });
      throw new ErroreGarmin("riautorizzazione_necessaria");
    }
    const errore = mappaUpstream(e, "risposta_garmin_non_valida", true);
    await d.deposito.rinnovoRilascia(owner, lease, false, errore.codice, d.ora());
    if (classe === "conferma_persa") {
      // Revisione R2 m2: 200 con corpo illeggibile = refresh emesso e perso.
      if (cc) cc.conti.conferme_perse += 1;
      logGarmin("rinnovo_conferma_persa", { motivo: "risposta_illeggibile", status: (e as ErroreUpstream).status });
    } else {
      logGarmin("rinnovo_fallito", { ...campiErrore(e), classe });
    }
    throw errore;
  }

  // Da qui Garmin ha emesso un refresh NUOVO: si salva subito, senza controlli
  // di tempo. Se il salvataggio non riesce il refresh e' perso: si registra
  // come conferma persa (revisione R2 m3) e l'errore risale come prima.
  const oraNuovo = d.ora();
  let ok: "ok" | "lease_persa";
  try {
    ok = await d.deposito.rinnovoConferma(owner, lease, acq.versioneToken,
      preparaToken(d, owner, nuovo, oraNuovo), oraNuovo);
  } catch (e) {
    if (cc) cc.conti.conferme_perse += 1;
    logGarmin("rinnovo_conferma_persa", { motivo: "errore_salvataggio" });
    throw e;
  }
  if (ok === "lease_persa") {
    if (cc) cc.conti.conferme_perse += 1;
    logGarmin("rinnovo_conferma_persa", { motivo: "lease_persa" });
    throw new ErroreGarmin("rinnovo_in_corso");
  }
  logGarmin("rinnovo_riuscito", { durata_s: nuovo.expiresIn });
  return { access: nuovo.accessToken, generazione: t.generazione };
}

/** Campi di log di un errore di rinnovo: categoria, status e codice OAuth normalizzato. Mai corpi. */
function campiErrore(e: unknown): Record<string, string | number | null> {
  if (!(e instanceof ErroreUpstream)) return { categoria: "locale" };
  return { categoria: e.categoria, status: e.status, codice_oauth: e.codiceOAuth };
}

// ── Rinnovo programmato (27/11/2026) ────────────────────────────────────────

/**
 * Scadenza UNICA di un'esecuzione del cron (revisione I2, 27/11/2026):
 * `fineMs` = inizio della richiesta + `POLITICA.budgetCronMs`, letta con
 * `adessoMs` (monotono in produzione: `performance.now`). Vale per le
 * cancellazioni e per i rinnovi della stessa esecuzione.
 */
export type ScadenzaCron = { adessoMs: () => number; fineMs: number };

/**
 * Il residuo copre `chiamate` chiamate a Garmin (ciascuna al massimo
 * `timeoutHttpMs`, imposto dal trasporto reale) piu' le scritture?
 * Senza scadenza (chiamate fuori dal cron): sempre si'.
 */
export function residuoCopre(s: ScadenzaCron | undefined, chiamate: number): boolean {
  if (!s) return true;
  return s.fineMs - s.adessoMs() >= chiamate * POLITICA.timeoutHttpMs + POLITICA.margineSalvataggioMs;
}

/**
 * Esito del rinnovo programmato di UNA connessione.
 * - `rinnovato`: nuovo access + refresh salvati insieme (rotazione, §3);
 * - `non_necessario`: con la lease in mano il refresh risulta gia' lontano
 *   dalla soglia (un'altra esecuzione l'ha appena rinnovato): nessuna chiamata;
 * - `occupato`: un altro rinnovo (cron o route) ha la lease: nessuna chiamata;
 * - `non_attiva`: la connessione non e' piu' `attiva`: nessuna chiamata;
 * - `riautorizzazione`: refresh gia' scaduto, oppure Garmin risponde 400 con
 *   `error=invalid_grant` (RFC 6749 §5.2, l'UNICO rifiuto che lo dice morto):
 *   connessione `revocata`, token distrutti, esce dall'elenco (nessun loop);
 * - `rifiuto_client`: 401 o errore del client/della richiesta (RFC 6749 §5.2:
 *   `invalid_client`, `unauthorized_client`, `invalid_request`, ...): resta
 *   attiva coi suoi token, la lease si rilascia; e' la configurazione da
 *   correggere (per esempio il client secret ruotato nel portale Garmin);
 * - `errore`: guasto transitorio o non attribuibile (rete, timeout, 5xx, 429,
 *   corpo illeggibile, risposta non valida): resta attiva coi suoi token, la
 *   lease si rilascia, si riprova all'esecuzione successiva;
 * - `rinviato`: con la lease in mano il residuo del budget non copre la
 *   chiamata + il salvataggio: nessuna chiamata, lease rilasciata, domani;
 * - `conferma_persa`: Garmin ha risposto 200 ma il nuovo token non e' stato
 *   salvato: lease persa, errore del database, oppure (revisione R2 m2) corpo
 *   del 200 interrotto o non valido. Il refresh nuovo e' perso; quello vecchio
 *   puo' non valere piu' (§3 non lo dice).
 */
export type EsitoRinnovoProgrammato =
  | "rinnovato" | "non_necessario" | "occupato" | "non_attiva" | "riautorizzazione" | "rifiuto_client" | "errore"
  | "rinviato" | "conferma_persa";

/**
 * Rinnova il refresh token di `owner` se scade entro `sogliaS`, anche se
 * l'access token e' ancora valido. Stessa lease di `accessTokenValido`:
 * mai due chiamate al token endpoint con lo stesso refresh token.
 *
 * Ordine garantito (revisione I2): il controllo del tempo sta SUBITO prima
 * della chiamata al token endpoint (dopo la lease, che puo' essere lenta) e
 * richiede timeout HTTP + margine di salvataggio. Dopo una risposta 200 NON
 * c'e' nessun controllo di tempo ne' altra attesa prima di `rinnovoConferma`.
 */
export async function rinnovaRefreshInScadenza(
  d: DipendenzeServizio,
  owner: string,
  sogliaS: number,
  scadenza?: ScadenzaCron,
): Promise<EsitoRinnovoProgrammato> {
  const t = await d.deposito.tokenLeggi(owner);
  if (!t || t.stato !== "attiva") return "non_attiva";
  const ora = d.ora();
  const lease = d.uuid();
  const acq = await d.deposito.rinnovoAcquisisci(owner, lease, ora, POLITICA.leaseRinnovoS);
  if (acq.esito === "occupato") return "occupato";
  if (acq.esito === "non_attiva") return "non_attiva";

  // Ricontrollo con la lease in mano: l'elenco puo' essere stato letto prima
  // che un'altra esecuzione rinnovasse.
  if (acq.refreshScadeIl.getTime() > ora.getTime() + sogliaS * 1000) {
    await d.deposito.rinnovoRilascia(owner, lease, false, null, ora);
    return "non_necessario";
  }
  if (acq.refreshScadeIl.getTime() <= ora.getTime()) {
    await d.deposito.rinnovoRilascia(owner, lease, true, "riautorizzazione_necessaria", ora);
    return "riautorizzazione";
  }
  if (!residuoCopre(scadenza, 1)) {
    await d.deposito.rinnovoRilascia(owner, lease, false, null, d.ora());
    return "rinviato";
  }

  const { chiave, chiaveId } = d.config;
  let nuovo: InsiemeToken;
  try {
    nuovo = await rinnovaToken(d.trasporto, cred(d.config),
      decifra(chiave, chiaveId, "refresh", owner, acq.refreshCifrato));
  } catch (e) {
    const classe = classificaErroreRinnovo(e);
    if (classe === "refresh_rifiutato") {
      await d.deposito.rinnovoRilascia(owner, lease, true, "riautorizzazione_necessaria", d.ora());
      return "riautorizzazione";
    }
    await d.deposito.rinnovoRilascia(owner, lease, false, mappaUpstream(e, "risposta_garmin_non_valida", true).codice, d.ora());
    if (classe === "conferma_persa") {
      // Revisione R2 m2: Garmin ha risposto 200 ma il corpo non si legge.
      logGarmin("rinnovo_conferma_persa", {
        motivo: "risposta_illeggibile", status: (e as ErroreUpstream).status, programmato: true,
      });
      return "conferma_persa";
    }
    logGarmin("rinnovo_programmato_fallito", { ...campiErrore(e), classe });
    return classe === "client_rifiutato" ? "rifiuto_client" : "errore";
  }
  // Da qui Garmin ha emesso un refresh NUOVO: si salva subito, senza guardare
  // il budget (il tempo per farlo e' stato riservato prima della chiamata).
  const oraNuovo = d.ora();
  let ok: "ok" | "lease_persa";
  try {
    ok = await d.deposito.rinnovoConferma(owner, lease, acq.versioneToken,
      preparaToken(d, owner, nuovo, oraNuovo), oraNuovo);
  } catch {
    logGarmin("rinnovo_conferma_persa", { motivo: "errore_salvataggio", programmato: true });
    return "conferma_persa";
  }
  if (ok !== "ok") {
    logGarmin("rinnovo_conferma_persa", { motivo: "lease_persa", programmato: true });
    return "conferma_persa";
  }
  return "rinnovato";
}

export type ContiRinnovoProgrammato = {
  candidati: number; rinnovati: number; non_necessari: number; occupati: number;
  non_attive: number; riautorizzazione: number; rifiuti_client: number; errori: number;
  conferme_perse: number; rinviati: number;
  /** Perche' il lotto si e' fermato prima della fine dell'elenco. */
  interruzione: "nessuna" | "tempo" | "client_rifiutato";
};

/**
 * Passo del cron giornaliero: rinnova chi ha il refresh in scadenza, dentro
 * la `scadenza` unica dell'esecuzione. Log e risultato: solo conteggi (mai
 * ID, token o corpi). Chi non entra nel tempo e' `rinviato` al giorno dopo:
 * con la soglia di 14 giorni ci sono circa 14 esecuzioni prima dei 90.
 */
/**
 * Revisione R2 m1: il verso dell'elenco si alterna ogni giorno (UTC). Giorno
 * pari: dal refresh piu' vicino alla scadenza; giorno dispari: al contrario.
 * Il rifiuto non cambia `refresh_scade_il`, quindi con l'ordine fisso due
 * utenti rifiutati per conto loro (non documentato da Garmin, non escluso) in
 * testa all'elenco aprirebbero l'interruttore OGNI giorno e chi viene dopo
 * non verrebbe mai rinnovato. Col verso alternato ogni riga e' davanti alle
 * righe rifiutate almeno un giorno su due (circa 7 tentativi nei 14 giorni
 * della soglia). Con le credenziali sbagliate per tutti l'interruttore si apre
 * comunque dopo due chiamate, in tutti e due i versi.
 */
export function ordineDelGiorno<T>(elenco: readonly T[], ora: Date): T[] {
  const giorno = Math.floor(ora.getTime() / 86_400_000);
  return giorno % 2 === 0 ? [...elenco] : [...elenco].reverse();
}

export async function rinnovaGarminInScadenza(
  d: DipendenzeServizio,
  opz: { sogliaS?: number; limite?: number; scadenza?: ScadenzaCron } = {},
): Promise<ContiRinnovoProgrammato> {
  const sogliaS = opz.sogliaS ?? POLITICA.sogliaRinnovoRefreshS;
  const c: ContiRinnovoProgrammato = {
    candidati: 0, rinnovati: 0, non_necessari: 0, occupati: 0, non_attive: 0,
    riautorizzazione: 0, rifiuti_client: 0, errori: 0, conferme_perse: 0, rinviati: 0, interruzione: "nessuna",
  };
  // Nessun residuo nemmeno per leggere l'elenco: niente database, niente Garmin.
  if (!residuoCopre(opz.scadenza, 0)) {
    c.interruzione = "tempo";
    logGarmin("rinnovo_programmato", { ...c });
    return c;
  }
  const oraElenco = d.ora();
  const elenco = await d.deposito.rinnoviInScadenza(oraElenco, sogliaS, opz.limite ?? POLITICA.rinnoviPerCron);
  const utenti = ordineDelGiorno(elenco, oraElenco);
  c.candidati = utenti.length;
  const chiave: Record<EsitoRinnovoProgrammato, Exclude<keyof ContiRinnovoProgrammato, "interruzione">> = {
    rinnovato: "rinnovati", non_necessario: "non_necessari", occupato: "occupati", non_attiva: "non_attive",
    riautorizzazione: "riautorizzazione", rifiuto_client: "rifiuti_client", errore: "errori",
    rinviato: "rinviati", conferma_persa: "conferme_perse",
  };
  // Interruttore del lotto (revisione I1): con credenziali del client
  // sbagliate ogni chiamata fallisce uguale. Al secondo rifiuto del client
  // CONSECUTIVO (due utenti diversi) il cron smette di chiamare Garmin; un
  // rifiuto isolato non ferma gli altri.
  let rifiutiConsecutivi = 0;
  for (const u of utenti) {
    if (c.interruzione !== "nessuna") {
      c.rinviati += 1;
      continue;
    }
    if (!residuoCopre(opz.scadenza, 1)) {
      c.interruzione = "tempo";
      c.rinviati += 1;
      continue;
    }
    let esito: EsitoRinnovoProgrammato;
    try {
      esito = await rinnovaRefreshInScadenza(d, u, sogliaS, opz.scadenza);
    } catch {
      esito = "errore";
    }
    c[chiave[esito]] += 1;
    if (esito === "rinviato") c.interruzione = "tempo";
    rifiutiConsecutivi = esito === "rifiuto_client" ? rifiutiConsecutivi + 1 : 0;
    if (rifiutiConsecutivi >= POLITICA.rifiutiClientPerFermare) {
      c.interruzione = "client_rifiutato";
      logGarmin("rinnovo_programmato_interrotto", { motivo: "credenziali_client_rifiutate", rifiuti: rifiutiConsecutivi });
    }
  }
  logGarmin("rinnovo_programmato", { ...c });
  return c;
}

// ── Verifica permessi ───────────────────────────────────────────────────────

export async function verificaPermessi(d: DipendenzeServizio, owner: string) {
  const t = await d.deposito.tokenLeggi(owner);
  if (t?.stato === "scollegamento_in_corso" || t?.stato === "scollegamento_incerto") {
    throw new ErroreGarmin("scollegamento_in_sospeso");
  }
  const { access, generazione } = await accessTokenValido(d, owner);
  let permessi: string[];
  try {
    permessi = await leggiPermessi(d.trasporto, access);
  } catch (e) {
    if (e instanceof ErroreUpstream && e.categoria === "http" && (e.status === 401 || e.status === 403)) {
      // Token non piu' accettato (consenso ritirato su Garmin): la connessione
      // diventa revocata, i token vengono distrutti.
      const lease = d.uuid();
      const acq = await d.deposito.rinnovoAcquisisci(owner, lease, d.ora(), POLITICA.leaseRinnovoS);
      if (acq.esito === "ok") {
        await d.deposito.rinnovoRilascia(owner, lease, true, "riautorizzazione_necessaria", d.ora());
      }
      logGarmin("permessi_token_rifiutato", { status: e.status });
      throw new ErroreGarmin("riautorizzazione_necessaria");
    }
    throw mappaUpstream(e, "risposta_garmin_non_valida", true);
  }
  await d.deposito.permessiAggiorna(owner, generazione, permessi, d.ora());
  logGarmin("permessi_verificati", {
    health: permessi.includes("HEALTH_EXPORT"), activity: permessi.includes("ACTIVITY_EXPORT"),
  });
  return { connessione: await leggiStato(d, owner) };
}

// ── Scollegamento e cancellazione account ───────────────────────────────────

export type EsitoScollegamento = EsitoRevocaRemota | "nessuna_connessione";
export type MotivoScollegamento = "utente" | "cancellazione_account";

/**
 * Scollega: la connessione esce subito da `attiva` (l'ingestione futura la
 * scarta), poi revoca remota. `incerta` lancia `revoca_remota_incerta`: il
 * chiamante NON deve mostrare «scollegato».
 */
export async function scollega(
  d: DipendenzeServizio,
  owner: string,
  motivo: MotivoScollegamento,
  cc?: ControlloCron,
): Promise<{ esitoRevoca: EsitoScollegamento; connessione: Connessione }> {
  const ini = await d.deposito.scollegaInizia(owner, d.ora(), POLITICA.stalloScollegamentoS);
  if (ini.esito === "nessuna_connessione") {
    return { esitoRevoca: "nessuna_connessione", connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "chiusa_senza_token") {
    logGarmin("scollegamento_senza_token", { motivo });
    return { esitoRevoca: "non_confermabile", connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "gia_in_corso") throw new ErroreGarmin("scollegamento_gia_in_corso");

  let esito: EsitoRevocaRemota;
  let nonTentata: ChiamataNonTentata | null = null;
  try {
    // Dal cron (cc): il rinnovo parte solo se il residuo copre anche la DELETE.
    const { access } = await accessTokenValido(d, owner, cc, 1);
    // Revisione R2 m3: secondo controllo SUBITO prima della DELETE (dopo le
    // letture e l'eventuale rinnovo, gia' salvato).
    if (!residuoCopre(cc?.scadenza, 1)) throw new ChiamataNonTentata("tempo");
    esito = await revocaRegistrazione(d.trasporto, access);
  } catch (e) {
    if (e instanceof ChiamataNonTentata) nonTentata = e;
    esito = e instanceof ErroreGarmin && e.codice === "riautorizzazione_necessaria"
      ? "non_confermabile"
      : "incerta";
  }

  // Una chiamata non tentata lascia la connessione `scollegamento_incerto`
  // coi suoi token: resta fra le cancellazioni da revocare.
  await d.deposito.scollegaEsito(owner, ini.generazione, esito,
    esito === "incerta" ? "revoca_remota_incerta" : null, d.ora());
  logGarmin("scollegamento", { motivo, esito, tentativo: ini.tentativo,
    ...(nonTentata ? { non_tentata: nonTentata.motivo } : {}) });
  if (nonTentata) throw nonTentata;
  if (esito === "incerta") throw new ErroreGarmin("revoca_remota_incerta");
  return { esitoRevoca: esito, connessione: await leggiStato(d, owner) };
}

/**
 * 193 (24/11): esito della revoca presso Garmin per lo scollegamento a
 * integrazione spenta. «eseguita» = Garmin ha confermato; «non_necessaria» =
 * Garmin non accetta piu' il nostro token (consenso gia' ritirato,
 * registrazione assente) o non c'erano token; «non_eseguita» = credenziali
 * del client assenti oppure tentativo fallito (rete, 5xx, token illeggibile).
 */
export type RevocaFornitore = "eseguita" | "non_eseguita" | "non_necessaria";
export type ModoSpento = "flag_spento" | "configurazione_incompleta";

export type DipendenzeScollegamentoSpento = DipendenzeLettura &
  Pick<DipendenzeServizio, "trasporto" | "uuid"> & {
    /** Credenziali del client lette ignorando il flag; `null` = nessun tentativo presso Garmin. */
    credenziali: ConfigCompleta | null;
  };

/**
 * Scollegamento a integrazione spenta (flag spento o configurazione
 * incompleta). Stesse funzioni del deposito del DELETE normale
 * (`scollegaInizia`, `scollegaEsito`), ma la connessione si CHIUDE sempre
 * qui, token compresi: la revoca presso Garmin e' un tentativo, non una
 * condizione (a integrazione spenta non ci sarebbe un secondo giro). Il
 * chiamante ha gia' verificato che una connessione esiste.
 */
export async function scollegaIntegrazioneSpenta(
  d: DipendenzeScollegamentoSpento,
  owner: string,
  motivo: MotivoScollegamento,
  modo: ModoSpento,
): Promise<{ esitoRevoca: EsitoScollegamento; revocaFornitore: RevocaFornitore; connessione: Connessione }> {
  const ini = await d.deposito.scollegaInizia(owner, d.ora(), POLITICA.stalloScollegamentoS);
  if (ini.esito === "nessuna_connessione") {
    return { esitoRevoca: "nessuna_connessione", revocaFornitore: "non_necessaria", connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "chiusa_senza_token") {
    logGarmin("scollegamento_integrazione_spenta", { motivo, modalita: modo, revoca: "non_necessaria", tentata: false });
    return { esitoRevoca: "non_confermabile", revocaFornitore: "non_necessaria", connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "gia_in_corso") throw new ErroreGarmin("scollegamento_gia_in_corso");

  let revoca: RevocaFornitore = "non_eseguita";
  const tentata = d.credenziali !== null;
  if (d.credenziali) {
    const sd: DipendenzeServizio = { ...d, config: d.credenziali, casuale: () => "" };
    try {
      const { access } = await accessTokenValido(sd, owner);
      const e = await revocaRegistrazione(d.trasporto, access);
      revoca = e === "confermata" ? "eseguita" : e === "non_confermabile" ? "non_necessaria" : "non_eseguita";
    } catch (e) {
      revoca = e instanceof ErroreGarmin && e.codice === "riautorizzazione_necessaria" ? "non_necessaria" : "non_eseguita";
    }
  }
  const errore = revoca !== "non_eseguita" ? null
    : tentata ? "revoca_remota_incerta" : "garmin_configurazione_incompleta";
  await d.deposito.scollegaEsito(owner, ini.generazione, revoca === "eseguita" ? "confermata" : "non_confermabile",
    errore, d.ora());
  logGarmin("scollegamento_integrazione_spenta", { motivo, modalita: modo, revoca, tentata, tentativo: ini.tentativo });
  return {
    esitoRevoca: revoca === "eseguita" ? "confermata" : "non_confermabile",
    revocaFornitore: revoca,
    connessione: await leggiStato(d, owner),
  };
}

/**
 * Da agganciare a un cron PRIMA della scadenza delle 24 h di
 * gdpr_process_deletions (agganciamento = operazione esterna da approvare).
 */
export async function revocaGarminPerCancellazioniInSospeso(
  d: DipendenzeServizio,
  limite = 50,
  scadenza?: ScadenzaCron,
) {
  const conteggi = {
    confermata: 0, non_confermabile: 0, incerta: 0, nessuna_connessione: 0, errori: 0, rinviati: 0,
    /** Revisione R2 m4: cancellazioni il cui rinnovo non e' partito per l'interruttore aperto (incerte, da rifare). */
    fermate_client: 0,
  };
  const cc: ControlloCron = {
    scadenza, interruttore: new InterruttoreClient(), conti: { conferme_perse: 0, rifiuti_client: 0 },
  };
  const utenti = await d.deposito.cancellazioniDaRevocare(limite);
  for (const u of utenti) {
    // Revisione I2: una cancellazione puo' chiamare Garmin due volte (rinnovo
    // dell'access + DELETE registration). Parte solo se il residuo del budget
    // le copre entrambe col salvataggio; altrimenti la riga resta nell'elenco,
    // nulla e' stato toccato. Revisione R2 m3: il residuo si ricontrolla
    // anche subito prima di ciascuna delle due chiamate (vedi scollega).
    // ATTENZIONE (revisione R2, punto A, decisione di Matteo): il cron gira
    // una volta al giorno e gdpr_process_deletions cancella l'account dopo
    // 24 ore, quindi per una cancellazione rinviata un «giorno dopo» di
    // solito non c'e'. Vedi GARMIN-POLAR.md, «Decisione per Matteo».
    if (!residuoCopre(scadenza, 2)) {
      conteggi.rinviati += 1;
      continue;
    }
    try {
      const r = await scollega(d, u, "cancellazione_account", cc);
      conteggi[r.esitoRevoca] += 1;
    } catch (e) {
      if (e instanceof ChiamataNonTentata) {
        if (e.motivo === "tempo") conteggi.rinviati += 1;
        else conteggi.fermate_client += 1;
      }
      else if (e instanceof ErroreGarmin && e.codice === "revoca_remota_incerta") conteggi.incerta += 1;
      else conteggi.errori += 1;
    }
  }
  const esito = { ...conteggi, ...cc.conti };
  if (cc.interruttore?.aperto) {
    logGarmin("cancellazioni_garmin_interrotte", {
      motivo: "credenziali_client_rifiutate", rifiuti: cc.interruttore.rifiuti,
    });
  }
  logGarmin("cancellazioni_garmin", { utenti: utenti.length, ...esito });
  return esito;
}
