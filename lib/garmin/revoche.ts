/**
 * 193 (27/11/2026, mandato di Matteo): revoca Garmin alla RICHIESTA di
 * cancellazione dell'account, con una coda di revoche pendenti.
 *
 * Perche' [DOC Garmin OAuth2 PKCE 2.0 §6]: «This endpoint must be called if
 * the 3rd party website or application provides a "Delete My Account" or
 * "Disconnect" mechanism». La cascata da auth.users cancella la connessione
 * coi token (app: `delete_current_user`, subito; sito: `gdpr_process_deletions`
 * dopo 24 ore). Se Garmin non risponde in quel momento la revoca andrebbe persa.
 *
 * Come:
 *  1. STOP. La connessione esce da `attiva` (ingestione e rinnovi ordinari la
 *     scartano): `scollegaInizia`, e per il sito anche il trigger su
 *     privacy_consents della migrazione 20261127200000.
 *  2. PASSAGGIO ALLA CODA, PRIMA della chiamata a Garmin: i token si
 *     ricifrano legati all'ID della riga (non all'account) e la connessione si
 *     chiude nella stessa transazione. Cosi' la riga sopravvive alla cascata,
 *     anche se l'app chiama `delete_current_user` mentre la revoca e' in volo.
 *  3. PRIMO TENTATIVO subito, poi tentativi automatici dal cron orario
 *     `garmin-revoche` con backoff (1, 2, 4, 8, 16 ore, poi ogni 24) fino a una
 *     scadenza esplicita: 165 ore DALLA REGISTRAZIONE DELLA RICHIESTA (7 giorni
 *     meno due cron orari e un margine: cosi' i dati di revoca si cancellano
 *     entro 7 giorni dalla registrazione della richiesta di cancellazione, come
 *     dicono i testi pubblici; revisione R2: non dal passaggio alla coda), o
 *     prima se i token muoiono prima. Richiesta gia' oltre le 165 ore quando la
 *     coda la vede: un solo tentativo, nessun ritentativo. Base:
 *     la finestra in cui Garmin stesso ritenta le sue consegne
 *     [DOC Health API 2.1 §4 «Re-try logic»: «once per hour for up to 7 days»].
 *  4. CONCLUSIONE: riuscita (2xx), registrazione gia' assente (401/403/404),
 *     refresh morto (400 invalid_grant, RFC 6749 §5.2), refresh scaduto,
 *     account Garmin ricollegato, deregistrazione ricevuta, scadenza: la riga
 *     (token compresi) si cancella subito. Alla scadenza: avviso nei log e
 *     conteggio `esaurita` nella riga di stato.
 *
 * Log e risposte: solo codici e conteggi. Mai token, ID Garmin, ID FitMesh o
 * l'ID della riga.
 */
import { POLITICA, margineRinnovoS, type GarminConfig } from "./config";
import { classificaErroreRinnovo, revocaRegistrazioneDettagliata, rinnovaToken, type InsiemeToken } from "./client-oauth";
import { cifra, decifra } from "./cripto";
import type {
  DepositoGarminCompleto, DepositoRevoche, EsitoChiusuraRevoca, NuoviToken, RevocaPresa, StatoCodaRevoche,
} from "./deposito";
import { ErroreGarmin } from "./errori";
import { avvisoGarmin, logGarmin } from "./registro";
import {
  InterruttoreClient, leggiStato, residuoCopre, type Connessione, type DipendenzeServizio, type ScadenzaCron,
} from "./servizio";

export const POLITICA_REVOCHE = {
  /**
   * Giorni scritti nei testi pubblici (informativa §7, /delete-account): i
   * dati di revoca si cancellano ENTRO questi giorni dal momento in cui la
   * richiesta di cancellazione e' registrata. Se cambia, cambiano i testi
   * (lib/content/revoca-garmin-testi.test.ts).
   */
  giorniDichiarati: 7,
  /** Intervallo del cron orario `garmin-revoche` (vercel.json, `7 * * * *`). */
  intervalloCronS: 3_600,
  /**
   * Margine per la durata di un'esecuzione (maxDuration 60 s), la lease della
   * riga (60 s) e l'imprecisione della consegna dei cron di Vercel.
   */
  margineEsecuzioneS: 3_600,
  /**
   * Scadenza massima di una riga. Base: la finestra dei ritentativi di Garmin
   * (Health API 2.1 §4, «once per hour for up to 7 days»). Revisione testi
   * (27/11 notte): 7 giorni MENO due intervalli del cron e il margine, cioe'
   * 165 ore. Nel caso peggiore previsto (richiesta dal sito senza la chiamata
   * del browser, appena dopo un cron) il passaggio alla coda arriva fino a
   * un'ora dopo la richiesta e la pulizia fino a un'ora dopo la scadenza: con
   * 7 giorni pieni la riga restava fino a 169 ore. Con 7 giorni meno 2 ore il
   * conto tornava solo al secondo (senza la durata dell'esecuzione e la lease).
   * Revisione R2 (27/11 notte): la scadenza conta dalla REGISTRAZIONE della
   * richiesta (privacy_consents.data_deletion_requested_at per sito ed email;
   * per l'app la richiesta e' il passaggio stesso), non dal passaggio alla
   * coda: cosi' regge anche se il passaggio ritarda (credenziali assenti, cron
   * saltati, lotto pieno), fino alla cascata delle 24 ore.
   * Prova: lib/garmin/revoca-durata-guasti.test.ts.
   */
  durataMassimaS: 7 * 86_400 - 2 * 3_600 - 3_600,
  /** Primo ritardo dopo un tentativo fallito; poi raddoppia. */
  primoRitardoS: 3_600,
  /** Ritardo massimo fra due tentativi. */
  ritardoMassimoS: 86_400,
  /** L'ultimo tentativo cade almeno un'ora prima della scadenza (il cron e' orario). */
  ultimoTentativoPrimaS: 3_600,
  /** Lease sulla riga: piu' lunga di rinnovo + DELETE (2 x 15 s) + salvataggi. */
  leaseS: 60,
  /** Righe tentate al massimo per esecuzione del cron. */
  righePerCron: 25,
  /** Cancellazioni dal sito passate alla coda al massimo per esecuzione. */
  cancellazioniPerCron: 50,
  /** Guasti di Garmin DI FILA dopo i quali il lotto si ferma (Garmin giu': inutile insistere). */
  guastiPerFermare: 2,
  /**
   * Revisione M2: attesa massima della lease occupata da un rinnovo ordinario
   * alla richiesta di cancellazione. Sotto il tetto di 10 s dell'app 193
   * (`tettoRevocaGarmin`), che poi chiama `delete_current_user`. Revisione R2
   * m3 (28/11): 4 s (era 6 s). Il tetto dell'app comprende rete e avvio a
   * freddo della funzione: con 4 s di attesa restano circa 6 s per quello e
   * per le scritture fino a `garmin_revoca_apri`.
   */
  attesaLeaseMs: 4_000,
  passoAttesaLeaseMs: 500,
} as const;

/** Ritardo dopo il tentativo numero `tentativi` (1 = il primo). */
export function ritardoDopo(tentativi: number): number {
  const n = Math.max(1, Math.floor(tentativi));
  return Math.min(POLITICA_REVOCHE.primoRitardoS * 2 ** (n - 1), POLITICA_REVOCHE.ritardoMassimoS);
}

/** Ultimo istante utile dei token (refresh o access, il piu' lontano): dopo, la DELETE non si autentica piu'. */
const tokenUtiliFino = (t: { refreshScadeIl: Date; accessScadeIl: Date }) =>
  Math.max(t.refreshScadeIl.getTime(), t.accessScadeIl.getTime());

/**
 * Scadenza della riga: `durataMassimaS` (165 ore) dalla REGISTRAZIONE della
 * richiesta (`richiestaIl`; se manca o e' nel futuro, `ora`: per l'app la
 * richiesta e' adesso), ma non oltre l'ultimo token utile. Revisione R2
 * (27/11 notte): prima contava da `ora`, cioe' dal passaggio alla coda.
 */
export function scadenzaRevoca(ora: Date, t: { refreshScadeIl: Date; accessScadeIl: Date }, richiestaIl?: Date): Date {
  const inizio = Math.min(ora.getTime(), richiestaIl ? richiestaIl.getTime() : ora.getTime());
  const massima = inizio + POLITICA_REVOCHE.durataMassimaS * 1000;
  return new Date(Math.min(massima, tokenUtiliFino(t)));
}

function prossimoTentativo(ora: Date, tentativiDopo: number, scadeIl: Date): Date {
  const ultimo = scadeIl.getTime() - POLITICA_REVOCHE.ultimoTentativoPrimaS * 1000;
  const p = Math.min(ora.getTime() + ritardoDopo(tentativiDopo) * 1000, ultimo);
  return new Date(p <= ora.getTime() ? scadeIl.getTime() : p);
}

/**
 * Stato della revoca Garmin per i messaggi all'utente (contratto in
 * GARMIN-POLAR.md, «Revoca alla cancellazione dell'account»):
 *  - `completata`: Garmin ha confermato la DELETE registration;
 *  - `non_necessaria`: nessuna connessione, oppure Garmin dice che la
 *    registrazione non c'e' piu' / non accetta piu' il nostro accesso;
 *  - `non_possibile`: il nostro accesso e' morto (refresh rifiutato o scaduto):
 *    con le nostre credenziali non si puo' revocare, l'utente puo' farlo in
 *    Garmin Connect;
 *  - `in_corso`: non ancora confermata, tentativi automatici fino a
 *    `tentativiAutomaticiFinoAl`;
 *  - `sospesa` (revisione I1, 27/11 sera): credenziali del client assenti,
 *    nessuna chiamata possibile e nessuna riga in coda (senza la chiave non si
 *    ricifra). I token restano sulla connessione (`scollegamento_incerto`):
 *    se le credenziali tornano prima della cascata il cron orario la passa
 *    alla coda; altrimenti la cascata la perde e la conta (`persa_in_cascata`).
 * «Non riuscita entro la scadenza» non arriva mai all'utente: alla scadenza
 * l'account non esiste piu'. Si vede solo nella riga di stato (`esaurita`).
 */
export type StatoRevocaGarmin = "completata" | "non_necessaria" | "non_possibile" | "in_corso" | "sospesa";
export type RevocaGarmin = { stato: StatoRevocaGarmin; tentativiAutomaticiFinoAl: string | null };

export type DipendenzeRevoca = Omit<DipendenzeServizio, "deposito"> & {
  deposito: DepositoGarminCompleto;
  /** Revisione M2: attesa fra due prese della lease occupata. Default `setTimeout`. */
  attendi?: (ms: number) => Promise<void>;
};

type ConfigCompleta = Extract<GarminConfig, { completa: true }>;

/** Stato condiviso di UN'esecuzione (cron) o di una richiesta (route: senza scadenza). */
export type ControlloRevoche = {
  scadenza?: ScadenzaCron;
  interruttore: InterruttoreClient;
  guastiDiFila: number;
  interruzione: "nessuna" | "tempo" | "client_rifiutato" | "garmin_non_raggiungibile";
};

export function nuovoControllo(scadenza?: ScadenzaCron): ControlloRevoche {
  return { scadenza, interruttore: new InterruttoreClient(), guastiDiFila: 0, interruzione: "nessuna" };
}

const fresco = (scadeIl: Date, durataS: number, ora: Date) =>
  ora.getTime() < scadeIl.getTime() - margineRinnovoS(durataS) * 1000;

function cifraPerRiga(c: ConfigCompleta, riga: string, access: string, refresh: string,
  accessScadeIl: Date, accessDurataS: number, refreshScadeIl: Date): NuoviToken {
  return {
    accessCifrato: cifra(c.chiave, c.chiaveId, "revoca_access", riga, access),
    refreshCifrato: cifra(c.chiave, c.chiaveId, "revoca_refresh", riga, refresh),
    chiaveId: c.chiaveId, accessScadeIl, accessDurataS, refreshScadeIl,
  };
}

export type EsitoTentativo =
  | { esito: "nessuna" }
  | { esito: "chiusa"; motivo: EsitoChiusuraRevoca }
  | { esito: "rinviata"; motivo: string; scadeIl: Date }
  | { esito: "non_tentata"; motivo: "tempo" | "client_rifiutato"; scadeIl: Date };

const GUASTI: ReadonlySet<string> = new Set(["garmin_non_raggiungibile", "revoca_incerta"]);

/**
 * Un tentativo su UNA riga: quella indicata (primo tentativo alla richiesta)
 * o la piu' in ritardo fra le dovute (`riga` = null, dal cron).
 */
export async function tentaRevocaPendente(
  d: DipendenzeRevoca, riga: string | null, cc: ControlloRevoche,
): Promise<EsitoTentativo> {
  const ora = d.ora();
  const lease = d.uuid();
  const p = await d.deposito.revocaPrendi(riga, lease, ora, POLITICA_REVOCHE.leaseS);
  if (!p) return { esito: "nessuna" };
  const { chiave, chiaveId } = d.config;

  const chiudi = async (motivo: EsitoChiusuraRevoca): Promise<EsitoTentativo> => {
    const r = await d.deposito.revocaChiudi(p.riga, lease, motivo, d.ora());
    if (r === "lease_persa") logGarmin("revoca_chiusura_persa", { motivo });
    cc.guastiDiFila = 0;
    return { esito: "chiusa", motivo };
  };
  const rinvia = async (motivo: string): Promise<EsitoTentativo> => {
    const adesso = d.ora();
    await d.deposito.revocaRinvia(p.riga, lease, motivo, prossimoTentativo(adesso, p.tentativi + 1, p.scadeIl), true, adesso);
    cc.guastiDiFila = GUASTI.has(motivo) ? cc.guastiDiFila + 1 : 0;
    if (cc.guastiDiFila >= POLITICA_REVOCHE.guastiPerFermare) cc.interruzione = "garmin_non_raggiungibile";
    return { esito: "rinviata", motivo, scadeIl: p.scadeIl };
  };
  const rimanda = async (motivo: "tempo" | "client_rifiutato"): Promise<EsitoTentativo> => {
    const adesso = d.ora();
    await d.deposito.revocaRinvia(p.riga, lease, motivo === "tempo" ? "rinviata_tempo" : "rinviata_client", adesso, false, adesso);
    return { esito: "non_tentata", motivo, scadeIl: p.scadeIl };
  };

  if (p.superata) return chiudi("superata_nuovo_collegamento");

  let access: string | null = null;
  try {
    if (fresco(p.accessScadeIl, p.accessDurataS, ora)) {
      access = decifra(chiave, chiaveId, "revoca_access", p.riga, p.accessCifrato);
    }
  } catch {
    // Chiave cambiata o configurata male: la riga resta (con la chiave giusta
    // si potra' ancora revocare) e conta un tentativo.
    return rinvia("cifrato_illeggibile");
  }

  /**
   * Rinnovo col refresh della RIGA: il refresh nuovo (PKCE 2.0 §3) si salva
   * subito sulla riga. Restituisce l'access nuovo, o come chiudere/rinviare.
   */
  const rinnova = async (): Promise<string | EsitoTentativo> => {
    if (p.refreshScadeIl.getTime() <= d.ora().getTime()) return chiudi("refresh_scaduto");
    if (cc.interruttore.aperto) return rimanda("client_rifiutato");
    if (!residuoCopre(cc.scadenza, 2)) return rimanda("tempo");
    let refresh: string;
    try {
      refresh = decifra(chiave, chiaveId, "revoca_refresh", p.riga, p.refreshCifrato);
    } catch {
      return rinvia("cifrato_illeggibile");
    }
    let nuovo: InsiemeToken;
    try {
      nuovo = await rinnovaToken(d.trasporto, { clientId: d.config.clientId, clientSecret: d.config.clientSecret,
        metodo: d.config.tokenAuthMethod }, refresh);
      cc.interruttore.registra(false);
    } catch (e) {
      const classe = classificaErroreRinnovo(e);
      cc.interruttore.registra(classe === "client_rifiutato");
      if (cc.interruttore.aperto) cc.interruzione = "client_rifiutato";
      if (classe === "refresh_rifiutato") return chiudi("refresh_morto");
      if (classe === "client_rifiutato") return rinvia("client_rifiutato");
      if (classe === "conferma_persa") return rinvia("conferma_persa");
      return rinvia("garmin_non_raggiungibile");
    }
    // Garmin ha emesso un refresh NUOVO (PKCE 2.0 §3): si salva subito sulla riga.
    const oraNuovo = d.ora();
    const t = cifraPerRiga(d.config, p.riga, nuovo.accessToken, nuovo.refreshToken,
      new Date(oraNuovo.getTime() + nuovo.expiresIn * 1000), nuovo.expiresIn,
      new Date(oraNuovo.getTime() + nuovo.refreshExpiresIn * 1000));
    let salvato: "ok" | "lease_persa";
    try {
      salvato = await d.deposito.revocaRinnovata(p.riga, lease, p.versione, t, oraNuovo);
    } catch {
      salvato = "lease_persa";
    }
    if (salvato !== "ok") logGarmin("revoca_rinnovo_non_salvato");
    return nuovo.accessToken;
  };

  let rinnovato = false;
  if (access === null) {
    const n = await rinnova();
    if (typeof n !== "string") return n;
    access = n;
    rinnovato = true;
  }

  if (!residuoCopre(cc.scadenza, 1)) return rimanda("tempo");
  let r = await revocaRegistrazioneDettagliata(d.trasporto, access);
  // Revisione M4 (27/11 sera): Garmin NON documenta le risposte della DELETE
  // registration (OAuth2 PKCE 2.0 §6 da' solo l'endpoint). Un 401 puo' voler
  // dire «registrazione gia' tolta», ma anche «questo access non vale piu'»
  // (per esempio invalidato da una rotazione il cui refresh non si e' potuto
  // salvare). Se l'access non e' gia' stato rinnovato in questo tentativo: un
  // rinnovo col refresh della riga e UN solo nuovo tentativo. Il 404 (e il
  // 403) chiudono subito; un 401 dopo il ritentativo chiude come gia' assente.
  if (r.status === 401 && !rinnovato) {
    logGarmin("revoca_401_rinnovo");
    const n = await rinnova();
    if (typeof n !== "string") return n;
    if (!residuoCopre(cc.scadenza, 1)) return rimanda("tempo");
    r = await revocaRegistrazioneDettagliata(d.trasporto, n);
  }
  if (r.esito === "confermata") return chiudi("confermata");
  // 401 (dopo il ritentativo)/403/404: la registrazione non c'e' piu' o Garmin
  // non accetta piu' questo accesso (consenso gia' ritirato in Garmin Connect).
  if (r.esito === "non_confermabile") return chiudi("gia_deregistrata");
  return rinvia("revoca_incerta");
}

/**
 * Revisione M2 (27/11 sera): presa della lease del rinnovo con attesa. Se un
 * rinnovo ordinario la tiene, si riprova ogni `passoAttesaLeaseMs` per al piu'
 * `attesaLeaseMs` (dentro il tetto di 10 s dell'app) e, dal cron, solo finche'
 * il budget copre anche rinnovo e DELETE. Cosi' i token si leggono dopo il
 * salvataggio del rinnovo ordinario: il refresh ruotato non si perde.
 */
async function prendiLeaseAspettando(d: DipendenzeRevoca, owner: string, lease: string, cc: ControlloRevoche) {
  const attendi = d.attendi ?? ((ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); }));
  const passo = POLITICA_REVOCHE.passoAttesaLeaseMs;
  let acq = await d.deposito.rinnovoAcquisisci(owner, lease, d.ora(), POLITICA.leaseRinnovoS);
  for (let atteso = 0; acq.esito === "occupato" && atteso < POLITICA_REVOCHE.attesaLeaseMs; atteso += passo) {
    if (!residuoCopre(cc.scadenza, 2)) break;
    await attendi(passo);
    acq = await d.deposito.rinnovoAcquisisci(owner, lease, d.ora(), POLITICA.leaseRinnovoS);
  }
  return acq;
}

export type EsitoRevocaCancellazione = {
  esitoRevoca: "confermata" | "non_confermabile" | "nessuna_connessione" | "in_coda" | "sospesa";
  revocaGarmin: RevocaGarmin;
  connessione: Connessione;
};

function daTentativo(t: EsitoTentativo): Pick<EsitoRevocaCancellazione, "esitoRevoca" | "revocaGarmin"> {
  if (t.esito === "chiusa") {
    if (t.motivo === "confermata") return { esitoRevoca: "confermata", revocaGarmin: { stato: "completata", tentativiAutomaticiFinoAl: null } };
    const stato: StatoRevocaGarmin = t.motivo === "gia_deregistrata" || t.motivo === "superata_nuovo_collegamento"
      ? "non_necessaria" : "non_possibile";
    return { esitoRevoca: "non_confermabile", revocaGarmin: { stato, tentativiAutomaticiFinoAl: null } };
  }
  const fino = t.esito === "nessuna" ? null : t.scadeIl.toISOString();
  return { esitoRevoca: "in_coda", revocaGarmin: { stato: "in_corso", tentativiAutomaticiFinoAl: fino } };
}

/**
 * Alla RICHIESTA di cancellazione dell'account (route DELETE con
 * `motivo: "cancellazione_account"`, cron per le richieste dal sito): stop,
 * passaggio alla coda, primo tentativo (`tentare` = false: solo passaggio).
 * `richiestaIl`: ora di registrazione della richiesta (privacy_consents, sito
 * ed email); senza, la richiesta e' adesso (app). La scadenza parte da li'.
 */
export async function revocaPerCancellazioneAccount(
  d: DipendenzeRevoca, owner: string, cc: ControlloRevoche = nuovoControllo(), tentare = true, richiestaIl?: Date,
): Promise<EsitoRevocaCancellazione> {
  const ini = await d.deposito.scollegaInizia(owner, d.ora(), POLITICA.stalloScollegamentoS);
  if (ini.esito === "nessuna_connessione") {
    return { esitoRevoca: "nessuna_connessione", revocaGarmin: { stato: "non_necessaria", tentativiAutomaticiFinoAl: null },
      connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "chiusa_senza_token") {
    logGarmin("revoca_cancellazione", { esito: "senza_token" });
    return { esitoRevoca: "non_confermabile", revocaGarmin: { stato: "non_possibile", tentativiAutomaticiFinoAl: null },
      connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "gia_in_corso") throw new ErroreGarmin("scollegamento_gia_in_corso");

  const lease = d.uuid();
  const incerta = async (motivo: string): Promise<never> => {
    await d.deposito.scollegaEsito(owner, ini.generazione, "incerta", "revoca_remota_incerta", d.ora());
    logGarmin("revoca_cancellazione", { esito: "non_accodata", motivo });
    throw new ErroreGarmin("revoca_remota_incerta");
  };
  const acq = await prendiLeaseAspettando(d, owner, lease, cc);
  if (acq.esito === "occupato") {
    // Revisione M2 (27/11 sera): un rinnovo ordinario tiene ancora la lease.
    // NON si azzera (scollegaEsito lo farebbe): quel rinnovo deve poter
    // salvare il refresh ruotato da Garmin. La connessione resta
    // `scollegamento_in_corso` coi token: dal sito il cron la riprende
    // (dopo lo stallo di 60 s), dall'app la cascata la conta (`persa_in_cascata`).
    logGarmin("revoca_cancellazione", { esito: "non_accodata", motivo: "lease_occupata" });
    throw new ErroreGarmin("revoca_remota_incerta");
  }
  if (acq.esito !== "ok") return incerta(acq.esito);
  // I token si leggono qui, DOPO l'eventuale salvataggio del rinnovo ordinario.
  const ora = d.ora();

  if (tokenUtiliFino(acq) <= ora.getTime()) {
    // Access e refresh entrambi scaduti: con le nostre credenziali non si
    // puo' piu' revocare. Si chiude senza chiamare Garmin.
    await d.deposito.scollegaEsito(owner, ini.generazione, "non_confermabile", "riautorizzazione_necessaria", d.ora());
    logGarmin("revoca_cancellazione", { esito: "token_scaduti" });
    return { esitoRevoca: "non_confermabile", revocaGarmin: { stato: "non_possibile", tentativiAutomaticiFinoAl: null },
      connessione: await leggiStato(d, owner) };
  }
  let scadeIl = scadenzaRevoca(ora, acq, richiestaIl);
  if (scadeIl.getTime() <= ora.getTime()) {
    // Revisione R2 (27/11 notte): richiesta gia' oltre la durata quando la
    // coda la vede (cron e cascata fermi per giorni). Scelta: UN solo
    // tentativo, adesso (Garmin chiede la DELETE registration, OAuth2 PKCE 2.0
    // §6), nessun ritentativo: la riga vive solo il tempo della lease e la
    // pulizia del cron dopo la cancella, revoca riuscita o no.
    scadeIl = new Date(Math.min(ora.getTime() + POLITICA_REVOCHE.leaseS * 1000, tokenUtiliFino(acq)));
    logGarmin("revoca_cancellazione", { esito: "oltre_la_durata" });
  }

  const riga = d.uuid();
  let t: NuoviToken;
  try {
    const { chiave, chiaveId } = d.config;
    t = cifraPerRiga(d.config, riga,
      decifra(chiave, chiaveId, "access", owner, acq.accessCifrato),
      decifra(chiave, chiaveId, "refresh", owner, acq.refreshCifrato),
      acq.accessScadeIl, acq.accessDurataS, acq.refreshScadeIl);
  } catch {
    await d.deposito.rinnovoRilascia(owner, lease, false, null, d.ora());
    return incerta("cifrato_illeggibile");
  }
  const ap = await d.deposito.revocaApri(owner, lease, acq.versioneToken, riga, t, scadeIl, d.ora());
  if (ap !== "ok") {
    await d.deposito.rinnovoRilascia(owner, lease, false, null, d.ora());
    return incerta("superata");
  }
  logGarmin("revoca_accodata", { tentativo: ini.tentativo });

  const esito: EsitoTentativo = tentare && cc.interruzione === "nessuna"
    ? await tentaRevocaPendente(d, riga, cc)
    : { esito: "non_tentata", motivo: "tempo", scadeIl };
  const out = daTentativo(esito);
  logGarmin("revoca_cancellazione", { esito: out.revocaGarmin.stato });
  return { ...out, connessione: await leggiStato(d, owner) };
}

/**
 * Revisione I1 (27/11 sera): richiesta di cancellazione a integrazione spenta
 * SENZA credenziali del client. Nessuna chiamata a Garmin e nessuna riga in
 * coda (senza la chiave i token non si ricifrano sulla riga). La connessione
 * esce da `attiva` e resta `scollegamento_incerto` COI SUOI TOKEN: nel
 * percorso del sito il cron orario la passa alla coda appena le credenziali
 * tornano (prima della cascata delle 24 ore) e intanto la conta
 * (`senza_credenziali.cancellazioni_in_sospeso`); nel percorso dell'app la
 * cascata di `delete_current_user` la cancella e il trigger la conta
 * (`persa_in_cascata`).
 */
export async function sospendiRevocaSenzaCredenziali(
  d: Pick<DipendenzeServizio, "deposito" | "ora">, owner: string,
): Promise<EsitoRevocaCancellazione> {
  const ini = await d.deposito.scollegaInizia(owner, d.ora(), POLITICA.stalloScollegamentoS);
  if (ini.esito === "nessuna_connessione") {
    return { esitoRevoca: "nessuna_connessione", revocaGarmin: { stato: "non_necessaria", tentativiAutomaticiFinoAl: null },
      connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "chiusa_senza_token") {
    logGarmin("revoca_cancellazione", { esito: "senza_token" });
    return { esitoRevoca: "non_confermabile", revocaGarmin: { stato: "non_possibile", tentativiAutomaticiFinoAl: null },
      connessione: await leggiStato(d, owner) };
  }
  if (ini.esito === "gia_in_corso") throw new ErroreGarmin("scollegamento_gia_in_corso");
  await d.deposito.scollegaEsito(owner, ini.generazione, "incerta", "garmin_configurazione_incompleta", d.ora());
  logGarmin("revoca_cancellazione", { esito: "sospesa", motivo: "credenziali_assenti" });
  return { esitoRevoca: "sospesa", revocaGarmin: { stato: "sospesa", tentativiAutomaticiFinoAl: null },
    connessione: await leggiStato(d, owner) };
}

export type ContiCoda = {
  prese: number; confermate: number; gia_deregistrate: number; refresh_morti: number;
  refresh_scaduti: number; superate: number; rinviate: number; non_tentate: number;
};

const CHIAVE_CHIUSURA: Record<EsitoChiusuraRevoca, keyof ContiCoda> = {
  confermata: "confermate", gia_deregistrata: "gia_deregistrate", refresh_morto: "refresh_morti",
  refresh_scaduto: "refresh_scaduti", superata_nuovo_collegamento: "superate",
};

/**
 * Fase del cron che gira SEMPRE (revisione M1, 27/11 sera), anche senza
 * credenziali del client: serve solo il database. Cancella le righe scadute
 * (token cifrati e ID Garmin: minimizzazione) e avvisa.
 */
export async function chiudiRevocheScadute(d: { deposito: DepositoRevoche; ora: () => Date }): Promise<number> {
  const n = await d.deposito.revocheScadute(d.ora());
  if (n > 0) avvisoGarmin("revoche_garmin_esaurite", { righe: n });
  return n;
}

/** Passo del cron: tenta le righe dovute (le scadute le chiude `chiudiRevocheScadute`, prima). */
export async function svuotaRevochePendenti(
  d: DipendenzeRevoca, cc: ControlloRevoche = nuovoControllo(), limite: number = POLITICA_REVOCHE.righePerCron,
): Promise<ContiCoda> {
  const c: ContiCoda = { prese: 0, confermate: 0, gia_deregistrate: 0, refresh_morti: 0,
    refresh_scaduti: 0, superate: 0, rinviate: 0, non_tentate: 0 };
  for (let i = 0; i < limite && cc.interruzione === "nessuna"; i += 1) {
    if (!residuoCopre(cc.scadenza, 2)) { cc.interruzione = "tempo"; break; }
    const t = await tentaRevocaPendente(d, null, cc);
    if (t.esito === "nessuna") break;
    c.prese += 1;
    if (t.esito === "chiusa") c[CHIAVE_CHIUSURA[t.motivo]] += 1;
    else if (t.esito === "rinviata") c.rinviate += 1;
    else {
      c.non_tentate += 1;
      if (cc.interruzione === "nessuna") cc.interruzione = t.motivo;
      break;
    }
  }
  return c;
}

export type ContiCancellazioni = {
  richieste: number; completate: number; non_necessarie: number; non_possibili: number; in_coda: number; errori: number;
};

/**
 * Passo del cron per le richieste fatte dal SITO (privacy_consents) che non
 * sono ancora passate dalla route: passaggio alla coda e primo tentativo,
 * entro le 24 ore prima della cascata (circa 24 esecuzioni orarie).
 */
export async function accodaCancellazioniInSospeso(
  d: DipendenzeRevoca, cc: ControlloRevoche = nuovoControllo(),
): Promise<ContiCancellazioni> {
  const c: ContiCancellazioni = { richieste: 0, completate: 0, non_necessarie: 0, non_possibili: 0, in_coda: 0, errori: 0 };
  const utenti = await d.deposito.cancellazioniDaRevocare(POLITICA_REVOCHE.cancellazioniPerCron);
  c.richieste = utenti.length;
  for (const u of utenti) {
    // Revisione R2 m5 (28/11): tentare chiede il residuo di due chiamate a
    // Garmin (rinnovo e DELETE). Se non c'e' piu', non si tenta, ma il solo
    // passaggio alla coda (scritture nel database, nessuna chiamata) continua
    // finche' il residuo copre il margine delle scritture: cosi' la richiesta
    // sopravvive alla cascata delle 24 ore anche con Garmin lento o giu'.
    if (cc.interruzione === "nessuna" && !residuoCopre(cc.scadenza, 2)) cc.interruzione = "tempo";
    if (!residuoCopre(cc.scadenza, cc.interruzione === "nessuna" ? 2 : 0)) break;
    try {
      const r = await revocaPerCancellazioneAccount(d, u.userId, cc, cc.interruzione === "nessuna", u.richiestaIl);
      const s = r.revocaGarmin.stato;
      if (s === "completata") c.completate += 1;
      else if (s === "non_necessaria") c.non_necessarie += 1;
      else if (s === "non_possibile") c.non_possibili += 1;
      else c.in_coda += 1;
    } catch {
      c.errori += 1;
    }
  }
  return c;
}

export type { StatoCodaRevoche, RevocaPresa };
