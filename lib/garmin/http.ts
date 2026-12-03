/**
 * GARMIN-01: gestori HTTP delle route del contratto v1.
 *
 * Ordine fisso in ogni gestore: (1) flag, (2) versione del contratto,
 * (2-bis, solo POST /start, 194) informativa Garmin approvata, (3) configurazione completa, (4) limite di frequenza, (5) JWT,
 * (6) disponibilita' per l'account (193, scelta A: elenco tester o apertura
 * pubblica, decisa dal server), (7) logica.
 * A flag spento si esce al passo 1: nessuna verifica del JWT, nessuna
 * chiamata a Supabase o a Garmin. Eccezione (193, 24/11): GET e DELETE
 * `/connection` con un JWT, per chi ha gia' una connessione (vedere e
 * scollegare anche a integrazione spenta); vedi `preparaSpento`.
 */
import {
  GARMIN_CONTRACT_HEADER,
  GARMIN_CONTRACT_VERSION,
  GARMIN_INFORMATIVA_HEADER,
  GARMIN_INFORMATIVA_VERSIONE,
  type DisponibilitaGarmin,
  type GarminConfig,
  type GarminConfigCompleta,
  qualcunoGarminAmmesso,
  utenteGarminAmmesso,
} from "./config";
import { casuale43 } from "./cripto";
import type { DepositoGarminCompleto } from "./deposito";
import {
  revocaPerCancellazioneAccount, sospendiRevocaSenzaCredenziali, type DipendenzeRevoca, type EsitoRevocaCancellazione,
} from "./revoche";
import type { DepositoLetturaDati } from "./ingestione/deposito-ingestione";
import { intervalloValido, versoApp } from "./ingestione/lettura";
import { CODICI_ERRORE, ErroreGarmin, type CodiceErroreGarmin } from "./errori";
import { logGarmin } from "./registro";
import {
  annullaCollegamento,
  avviaCollegamento,
  completaCollegamento,
  CONNESSIONE_NON_DISPONIBILE,
  deepLinkRitorno,
  gestisciCallback,
  leggiStato,
  scollega,
  scollegaIntegrazioneSpenta,
  verificaPermessi,
  type Connessione,
  type DipendenzeLettura,
  type DipendenzeServizio,
  type EsitoCallback,
  type ModoSpento,
} from "./servizio";
import type { TrasportoGarmin } from "./trasporto";

export type EsitoAutenticazione =
  | { userId: string }
  | { errore: "missing_bearer_token" | "invalid_or_expired_token" | "garmin_configurazione_incompleta" };

export type DipendenzeRoute = {
  config: () => GarminConfig;
  /**
   * 193 scelta A: elenco tester e apertura pubblica. Obbligatoria: un
   * cablaggio che la dimentica non compila (in produzione legge l'ambiente,
   * default = nessuno).
   */
  disponibilita: () => DisponibilitaGarmin;
  /**
   * 193 (24/11): credenziali del client lette IGNORANDO il flag, solo per lo
   * scollegamento a integrazione spenta (revoca presso Garmin best effort).
   * Obbligatoria come `disponibilita`; `null` = nessun tentativo presso Garmin.
   */
  credenzialiScollegamento: () => GarminConfigCompleta | null;
  autentica: (req: Request) => Promise<EsitoAutenticazione>;
  /** 27/11/2026: anche la coda delle revoche (cancellazione dell'account). */
  deposito: () => DepositoGarminCompleto;
  trasporto: TrasportoGarmin;
  ora?: () => Date;
  casuale?: () => string;
  uuid?: () => string;
  limita?: (req: Request) => boolean;
  /**
   * Revisione M2 (27/11 sera): attesa fra due tentativi di prendere la lease
   * occupata da un rinnovo ordinario. Default `setTimeout`; nei test un orologio finto.
   */
  attendi?: (ms: number) => Promise<void>;
  /** GARMIN-02: lettura dei dati ingeriti (solo route GET /data). */
  letturaDati?: () => DepositoLetturaDati;
};

const INTESTAZIONI = {
  "content-type": "application/json",
  "cache-control": "no-store",
  [GARMIN_CONTRACT_HEADER]: String(GARMIN_CONTRACT_VERSION),
};

export function rispostaJson(status: number, corpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ contractVersion: GARMIN_CONTRACT_VERSION, ...corpo }), {
    status,
    headers: INTESTAZIONI,
  });
}

export function rispostaErrore(
  codice: CodiceErroreGarmin,
  riprovabile: boolean = CODICI_ERRORE[codice].riprovabile,
  extra: Record<string, unknown> = {},
): Response {
  return rispostaJson(CODICI_ERRORE[codice].http, { error: codice, riprovabile, ...extra });
}

type Preparato =
  | { risposta: Response; codice: CodiceErroreGarmin }
  | { userId: string; ammesso: boolean; servizio: DipendenzeRevoca };

/**
 * Chi passa il controllo di disponibilita' (193, scelta A):
 * - "solo_ammessi": tester o apertura pubblica; gli altri ricevono
 *   `garmin_non_disponibile` PRIMA di creare il deposito (zero letture e
 *   zero scritture);
 * - "tutti": il chiamante decide (GET dello stato; DELETE, che per chi e'
 *   fuori elenco fa prima una sola LETTURA: diritto di cancellazione).
 */
type Ammissione = "solo_ammessi" | "tutti";

/**
 * 194 (3/12/2026 notte, decisione 1 di Matteo): l'app ha mostrato
 * l'informativa Garmin approvata? Lo dice SOLO l'intestazione
 * `x-fitmesh-garmin-informativa` con la versione attesa (gli spazi attorno
 * al valore li toglie gia' `Headers`). La 193 non la manda: niente nuovi collegamenti (POST /start 426
 * `aggiorna_app`) e GET non le offre Garmin; GET e DELETE restano per vedere
 * e scollegare una connessione esistente.
 */
export function informativaGarminAggiornata(req: Request): boolean {
  return req.headers.get(GARMIN_INFORMATIVA_HEADER) === GARMIN_INFORMATIVA_VERSIONE;
}

const STATI_SENZA_CONNESSIONE: ReadonlySet<string> = new Set(["non_disponibile", "non_collegato", "in_corso"]);

function errore(codice: CodiceErroreGarmin): { risposta: Response; codice: CodiceErroreGarmin } {
  return { risposta: rispostaErrore(codice), codice };
}

async function prepara(
  req: Request, deps: DipendenzeRoute, limitare: boolean, ammissione: Ammissione = "solo_ammessi",
  richiedeInformativa = false,
): Promise<Preparato> {
  const cfg = deps.config();
  if (!cfg.enabled) return errore("garmin_non_disponibile");
  const v = req.headers.get(GARMIN_CONTRACT_HEADER);
  if (v !== null && v.trim() !== String(GARMIN_CONTRACT_VERSION)) {
    return errore("versione_contratto_non_supportata");
  }
  // 194: prima del JWT, del deposito e di Garmin.
  if (richiedeInformativa && !informativaGarminAggiornata(req)) return errore("aggiorna_app");
  if (!cfg.completa) return errore("garmin_configurazione_incompleta");
  if (limitare && deps.limita && !deps.limita(req)) {
    return errore("troppe_richieste");
  }
  const a = await deps.autentica(req);
  if ("errore" in a) return errore(a.errore);
  const ammesso = utenteGarminAmmesso(deps.disponibilita(), a.userId);
  if (!ammesso && ammissione === "solo_ammessi") return errore("garmin_non_disponibile");
  const servizio: DipendenzeRevoca = {
    config: cfg,
    deposito: deps.deposito(),
    trasporto: deps.trasporto,
    ora: deps.ora ?? (() => new Date()),
    casuale: deps.casuale ?? casuale43,
    uuid: deps.uuid ?? (() => crypto.randomUUID()),
    attendi: deps.attendi,
  };
  return { userId: a.userId, ammesso, servizio };
}

// ── 193 (24/11): integrazione spenta, GET e DELETE per chi ha una connessione ─
//
// Flag spento o configurazione incompleta: chi ha gia' collegato Garmin deve
// poter vedere la connessione e scollegarsi. Tutto il resto resta come prima:
// senza Authorization nessuna chiamata; senza connessione, o se la lettura non
// riesce (tabelle assenti, database irraggiungibile), la risposta di prima.

type Rotta = "stato" | "scollega";

/** La risposta che la rotta dava prima del 24/11 a integrazione spenta. */
function rispostaSpentaDiPrima(rotta: Rotta, modo: ModoSpento): Response {
  if (modo === "configurazione_incompleta") return rispostaErrore("garmin_configurazione_incompleta");
  if (rotta === "stato") return rispostaJson(200, { disponibile: false, connessione: CONNESSIONE_NON_DISPONIBILE });
  return rispostaErrore("garmin_non_disponibile");
}

type PreparatoSpento =
  | { risposta: Response }
  | { userId: string; modo: ModoSpento; lettura: DipendenzeLettura; deposito: DepositoGarminCompleto; connessione: Connessione };

/**
 * Versione, Authorization, limite (solo DELETE), JWT, poi UNA lettura dello
 * stato del proprietario del JWT. Nessuna scrittura qui.
 */
async function preparaSpento(req: Request, deps: DipendenzeRoute, rotta: Rotta, cfg: GarminConfig): Promise<PreparatoSpento> {
  const modo: ModoSpento = cfg.enabled ? "configurazione_incompleta" : "flag_spento";
  const diPrima = () => ({ risposta: rispostaSpentaDiPrima(rotta, modo) });
  const v = req.headers.get(GARMIN_CONTRACT_HEADER);
  if (v !== null && v.trim() !== String(GARMIN_CONTRACT_VERSION)) {
    return cfg.enabled ? { risposta: rispostaErrore("versione_contratto_non_supportata") } : diPrima();
  }
  if (!req.headers.has("authorization")) return diPrima();
  if (rotta === "scollega" && deps.limita && !deps.limita(req)) return { risposta: rispostaErrore("troppe_richieste") };
  let a: EsitoAutenticazione;
  try {
    a = await deps.autentica(req);
  } catch {
    return diPrima();
  }
  if ("errore" in a) {
    if (a.errore !== "missing_bearer_token" && a.errore !== "invalid_or_expired_token") return diPrima();
    // JWT non valido: 401 come a integrazione accesa, cosi' l'app rinnova la sessione.
    return {
      risposta: rotta === "stato"
        ? rispostaErrore(a.errore, undefined, { disponibile: false, connessione: CONNESSIONE_NON_DISPONIBILE })
        : rispostaErrore(a.errore),
    };
  }
  try {
    const deposito = deps.deposito();
    const lettura: DipendenzeLettura = { deposito, ora: deps.ora ?? (() => new Date()) };
    const connessione = await leggiStato(lettura, a.userId);
    return { userId: a.userId, modo, lettura, deposito, connessione };
  } catch {
    logGarmin("integrazione_spenta_lettura_fallita", { rotta, modalita: modo });
    return diPrima();
  }
}

/**
 * DELETE senza una connessione da chiudere: 200 `nessuna_connessione`, zero
 * scritture (idempotente). Lo stato e' quello che l'app esige dopo un DELETE
 * riuscito (`non_collegato`); una transazione aperta non si tocca (scade da sola).
 */
function rispostaNessunaConnessione(c: Connessione): Response {
  return rispostaJson(200, {
    esitoRevoca: "nessuna_connessione",
    revocaFornitore: "non_necessaria",
    connessione: c.stato === "non_collegato" ? c : { ...c, stato: "non_collegato", transazione: null },
  });
}

async function esegui(fn: () => Promise<Response>, contesto?: () => Promise<Record<string, unknown>>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErroreGarmin) {
      const extra = contesto ? await contesto().catch(() => ({})) : {};
      return rispostaErrore(e.codice, e.riprovabile, extra);
    }
    logGarmin("errore_inatteso");
    return rispostaErrore("errore_interno");
  }
}

/** Corpo JSON piccolo e opzionale. `null` = corpo non valido. */
async function leggiCorpo(req: Request, obbligatorio: boolean): Promise<Record<string, unknown> | null> {
  let testo: string;
  try {
    testo = await req.text();
  } catch {
    return null;
  }
  if (testo.length > 2048) return null;
  if (testo.trim() === "") return obbligatorio ? null : {};
  try {
    const j = JSON.parse(testo);
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// ── Route dell'app (JWT) ────────────────────────────────────────────────────

/** GET /api/v1/garmin/connection */
export async function gestisciStato(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const cfg = deps.config();
  if (!cfg.enabled || !cfg.completa) {
    // 193 (24/11): integrazione spenta. La connessione esistente si mostra
    // (disponibile=false) per poterla scollegare; altrimenti come prima.
    const s = await preparaSpento(req, deps, "stato", cfg);
    if ("risposta" in s) return s.risposta;
    if (STATI_SENZA_CONNESSIONE.has(s.connessione.stato)) return rispostaSpentaDiPrima("stato", s.modo);
    return rispostaJson(200, { disponibile: false, connessione: s.connessione });
  }
  const p = await prepara(req, deps, false, "tutti");
  if ("risposta" in p) {
    // Senza JWT valido: disponibile=false, insieme al 401 che l'app usa per
    // rinnovare la sessione.
    if (p.codice === "missing_bearer_token" || p.codice === "invalid_or_expired_token") {
      return rispostaErrore(p.codice, undefined, { disponibile: false, connessione: CONNESSIONE_NON_DISPONIBILE });
    }
    return p.risposta;
  }
  return esegui(async () => {
    const connessione = await leggiStato(p.servizio, p.userId);
    // 194: Garmin si offre solo all'app con l'informativa approvata.
    if (p.ammesso && informativaGarminAggiornata(req)) return rispostaJson(200, { disponibile: true, connessione });
    // Fuori elenco, o app con la vecchia informativa: la connessione si mostra
    // solo se esiste (per poterla scollegare); altrimenti «non disponibile».
    return rispostaJson(200, {
      disponibile: false,
      connessione: STATI_SENZA_CONNESSIONE.has(connessione.stato) ? CONNESSIONE_NON_DISPONIBILE : connessione,
    });
  });
}

/** POST /api/v1/garmin/connection/start */
export async function gestisciAvvio(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const p = await prepara(req, deps, true, "solo_ammessi", true);
  if ("risposta" in p) return p.risposta;
  return esegui(async () => rispostaJson(201, await avviaCollegamento(p.servizio, p.userId)),
    async () => ({ connessione: await leggiStato(p.servizio, p.userId) }));
}

/** POST /api/v1/garmin/connection/cancel */
export async function gestisciAnnullamento(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const p = await prepara(req, deps, true);
  if ("risposta" in p) return p.risposta;
  return esegui(async () => rispostaJson(200, await annullaCollegamento(p.servizio, p.userId)));
}

/** POST /api/v1/garmin/connection/complete  corpo { ritorno } */
export async function gestisciCompletamento(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const p = await prepara(req, deps, true);
  if ("risposta" in p) return p.risposta;
  const corpo = await leggiCorpo(req, true);
  if (!corpo) return rispostaErrore("richiesta_non_valida");
  return esegui(async () => rispostaJson(200, await completaCollegamento(p.servizio, p.userId, corpo.ritorno)),
    async () => ({ connessione: await leggiStato(p.servizio, p.userId) }));
}

/** POST /api/v1/garmin/connection/verify */
export async function gestisciVerifica(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const p = await prepara(req, deps, true);
  if ("risposta" in p) return p.risposta;
  return esegui(async () => rispostaJson(200, await verificaPermessi(p.servizio, p.userId)),
    async () => ({ connessione: await leggiStato(p.servizio, p.userId) }));
}

/** DELETE /api/v1/garmin/connection  corpo opzionale { motivo } */
export async function gestisciScollegamento(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const cfg = deps.config();
  if (!cfg.enabled || !cfg.completa) return scollegamentoIntegrazioneSpenta(req, deps, cfg);
  // 193 scelta A: chi ha gia' una connessione puo' sempre scollegarla.
  const p = await prepara(req, deps, true, "tutti");
  if ("risposta" in p) return p.risposta;
  if (!p.ammesso) {
    let c: Connessione;
    try {
      c = await leggiStato(p.servizio, p.userId);
    } catch {
      logGarmin("errore_inatteso");
      return rispostaErrore("errore_interno");
    }
    // Fuori elenco e nessuna connessione: idempotente, zero scritture.
    if (STATI_SENZA_CONNESSIONE.has(c.stato)) return rispostaNessunaConnessione(c);
  }
  const corpo = await leggiCorpo(req, false);
  if (!corpo) return rispostaErrore("richiesta_non_valida");
  const motivo = corpo.motivo ?? "utente";
  if (motivo !== "utente" && motivo !== "cancellazione_account") return rispostaErrore("richiesta_non_valida");
  if (motivo === "cancellazione_account") {
    return esegui(async () => rispostaCancellazione(await revocaPerCancellazioneAccount(p.servizio, p.userId)),
      async () => ({ connessione: await leggiStato(p.servizio, p.userId) }));
  }
  return esegui(async () => rispostaJson(200, await scollega(p.servizio, p.userId, motivo)),
    async () => ({ connessione: await leggiStato(p.servizio, p.userId) }));
}

/**
 * 193 (27/11/2026): risposta alla richiesta di cancellazione dell'account, a
 * integrazione accesa e spenta. La revoca passa dalla coda
 * (lib/garmin/revoche.ts). Non riuscita subito: 502 `revoca_remota_incerta`
 * come prima, con `revocaGarmin` (stato e fine dei tentativi automatici,
 * campo nuovo) e `riprovabile: false`: riprovare dall'app non serve, ci
 * pensano i tentativi automatici (o, `sospesa`, non c'e' nulla da riprovare
 * finche' mancano le credenziali).
 */
function rispostaCancellazione(r: EsitoRevocaCancellazione): Response {
  if (r.esitoRevoca === "in_coda" || r.esitoRevoca === "sospesa") {
    return rispostaErrore("revoca_remota_incerta", false, { revocaGarmin: r.revocaGarmin, connessione: r.connessione });
  }
  return rispostaJson(200, { esitoRevoca: r.esitoRevoca, revocaGarmin: r.revocaGarmin, connessione: r.connessione });
}

/**
 * DELETE a integrazione spenta (193, 24/11): con una connessione non risponde
 * mai 503. «Disconnetti» (motivo `utente`): chiude la connessione e cancella i
 * token (stesse funzioni del deposito del DELETE normale); la revoca presso
 * Garmin si tenta solo se le credenziali del client ci sono. `revocaFornitore`
 * dice com'e' andata. Cancellazione dell'account: la coda (revisione I1, 27/11).
 */
async function scollegamentoIntegrazioneSpenta(req: Request, deps: DipendenzeRoute, cfg: GarminConfig): Promise<Response> {
  const s = await preparaSpento(req, deps, "scollega", cfg);
  if ("risposta" in s) return s.risposta;
  if (STATI_SENZA_CONNESSIONE.has(s.connessione.stato)) return rispostaNessunaConnessione(s.connessione);
  const corpo = await leggiCorpo(req, false);
  if (!corpo) return rispostaErrore("richiesta_non_valida");
  const motivo = corpo.motivo ?? "utente";
  if (motivo !== "utente" && motivo !== "cancellazione_account") return rispostaErrore("richiesta_non_valida");
  let credenziali: GarminConfigCompleta | null;
  try {
    credenziali = deps.credenzialiScollegamento();
  } catch {
    credenziali = null;
  }
  const uuid = deps.uuid ?? (() => crypto.randomUUID());
  if (motivo === "cancellazione_account") {
    // Revisione I1 (27/11 sera): la revoca alla cancellazione dell'account e'
    // un dovere verso l'utente, non una funzione da accendere. Con le
    // credenziali passa dalla STESSA coda del ramo acceso (passaggio alla coda
    // prima della chiamata, token ricifrati sulla riga, tentativi dal cron
    // orario, che lavora anche a flag spento). Senza credenziali: nessuna
    // chiamata, token conservati sulla connessione (`sospesa`).
    return esegui(async () => {
      if (!credenziali) return rispostaCancellazione(await sospendiRevocaSenzaCredenziali(s.lettura, s.userId));
      const servizio: DipendenzeRevoca = {
        config: credenziali, deposito: s.deposito, trasporto: deps.trasporto, ora: s.lettura.ora,
        casuale: deps.casuale ?? casuale43, uuid, attendi: deps.attendi,
      };
      return rispostaCancellazione(await revocaPerCancellazioneAccount(servizio, s.userId));
    }, async () => ({ connessione: await leggiStato(s.lettura, s.userId) }));
  }
  const d = { ...s.lettura, trasporto: deps.trasporto, uuid, credenziali };
  return esegui(async () => rispostaJson(200, await scollegaIntegrazioneSpenta(d, s.userId, motivo, s.modo)),
    async () => ({ connessione: await leggiStato(s.lettura, s.userId) }));
}

/**
 * GET /api/v1/garmin/data?dal=AAAA-MM-GG&al=AAAA-MM-GG  (GARMIN-02, v1.1)
 *
 * Dati Garmin diretti del proprietario del JWT, per data di riferimento,
 * massimo 31 giorni. Insieme ai dati arriva lo stato della connessione, cosi'
 * l'app distingue «collegato», «primo dato» e «ultimo aggiornamento valido».
 * Legge solo il database: nessuna chiamata a Garmin.
 */
export async function gestisciDati(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const p = await prepara(req, deps, false);
  if ("risposta" in p) return p.risposta;
  const q = new URL(req.url).searchParams;
  if (q.getAll("dal").length > 1 || q.getAll("al").length > 1) return rispostaErrore("intervallo_non_valido");
  const intervallo = intervalloValido(q.get("dal"), q.get("al"));
  if (!intervallo) return rispostaErrore("intervallo_non_valido");
  if (!deps.letturaDati) return rispostaErrore("garmin_configurazione_incompleta");
  const lettura = deps.letturaDati;
  return esegui(async () => {
    const connessione = await leggiStato(p.servizio, p.userId);
    const righe = await lettura().leggiDati(p.userId, intervallo.dal, intervallo.al);
    const { dati, aggregatiSonno } = versoApp(righe);
    return rispostaJson(200, { ...intervallo, connessione, dati, aggregatiSonno });
  });
}

// ── Callback registrata (browser, senza JWT) ────────────────────────────────

function paginaRitorno(esito: EsitoCallback, ritorno?: string): Response {
  const link = deepLinkRitorno(esito, ritorno);
  // Il link contiene solo caratteri sicuri (schema fisso + base64url), ma lo
  // si codifica comunque per l'HTML.
  const h = link.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${h}">
<title>FitMesh Sync</title></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem">
<p>Torna a FitMesh Sync per vedere l'esito del collegamento.</p>
<p>Return to FitMesh Sync to see the result.</p>
<p><a href="${h}">Apri FitMesh Sync / Open FitMesh Sync</a></p>
</body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}

/** GET /api/v1/oauth/garmin/callback */
export async function gestisciCallbackGarmin(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const cfg = deps.config();
  if (!cfg.enabled || !cfg.completa) return paginaRitorno("non_disponibile");
  // 193 scelta A: la callback non ha JWT. Se nessun account e' ammesso
  // (elenco vuoto, apertura spenta) si esce qui, senza toccare il deposito.
  // Con un elenco non vuoto la transazione esiste solo se il proprietario era
  // ammesso all'avvio; se nel frattempo e' stato tolto, il completamento
  // (con JWT) lo respinge e nessun token viene scambiato o salvato.
  if (!qualcunoGarminAmmesso(deps.disponibilita())) return paginaRitorno("non_disponibile");
  const q = new URL(req.url).searchParams;
  // Parametri ripetuti = richiesta non valida (niente scelta arbitraria).
  for (const k of ["state", "code", "error"]) {
    if (q.getAll(k).length > 1) return paginaRitorno("non_valida");
  }
  try {
    const r = await gestisciCallback(
      {
        config: cfg,
        deposito: deps.deposito(),
        trasporto: deps.trasporto,
        ora: deps.ora ?? (() => new Date()),
        casuale: deps.casuale ?? casuale43,
        uuid: deps.uuid ?? (() => crypto.randomUUID()),
      },
      { state: q.get("state"), code: q.get("code"), error: q.get("error") },
    );
    return paginaRitorno(r.esito, r.ritorno);
  } catch {
    logGarmin("callback_errore_interno");
    return paginaRitorno("non_valida");
  }
}
