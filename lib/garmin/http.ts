/**
 * GARMIN-01: gestori HTTP delle route del contratto v1.
 *
 * Ordine fisso in ogni gestore: (1) flag, (2) versione del contratto,
 * (3) configurazione completa, (4) limite di frequenza, (5) JWT,
 * (6) disponibilita' per l'account (193, scelta A: elenco tester o apertura
 * pubblica, decisa dal server), (7) logica.
 * A flag spento si esce al passo 1: nessuna verifica del JWT, nessuna
 * chiamata a Supabase o a Garmin.
 */
import {
  GARMIN_CONTRACT_HEADER,
  GARMIN_CONTRACT_VERSION,
  type DisponibilitaGarmin,
  type GarminConfig,
  qualcunoGarminAmmesso,
  utenteGarminAmmesso,
} from "./config";
import { casuale43 } from "./cripto";
import type { DepositoGarmin } from "./deposito";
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
  verificaPermessi,
  type DipendenzeServizio,
  type EsitoCallback,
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
  autentica: (req: Request) => Promise<EsitoAutenticazione>;
  deposito: () => DepositoGarmin;
  trasporto: TrasportoGarmin;
  ora?: () => Date;
  casuale?: () => string;
  uuid?: () => string;
  limita?: (req: Request) => boolean;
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
  | { userId: string; ammesso: boolean; servizio: DipendenzeServizio };

/**
 * Chi passa il controllo di disponibilita' (193, scelta A):
 * - "solo_ammessi": tester o apertura pubblica; gli altri ricevono
 *   `garmin_non_disponibile` PRIMA di creare il deposito (zero letture e
 *   zero scritture);
 * - "anche_con_connessione": in piu' chi ha gia' una connessione (DELETE,
 *   diritto di cancellazione). Per saperlo si fa una sola LETTURA;
 * - "tutti": il chiamante decide (GET dello stato).
 */
type Ammissione = "solo_ammessi" | "anche_con_connessione" | "tutti";

const STATI_SENZA_CONNESSIONE: ReadonlySet<string> = new Set(["non_disponibile", "non_collegato", "in_corso"]);

function errore(codice: CodiceErroreGarmin): { risposta: Response; codice: CodiceErroreGarmin } {
  return { risposta: rispostaErrore(codice), codice };
}

async function prepara(
  req: Request, deps: DipendenzeRoute, limitare: boolean, ammissione: Ammissione = "solo_ammessi",
): Promise<Preparato> {
  const cfg = deps.config();
  if (!cfg.enabled) return errore("garmin_non_disponibile");
  const v = req.headers.get(GARMIN_CONTRACT_HEADER);
  if (v !== null && v.trim() !== String(GARMIN_CONTRACT_VERSION)) {
    return errore("versione_contratto_non_supportata");
  }
  if (!cfg.completa) return errore("garmin_configurazione_incompleta");
  if (limitare && deps.limita && !deps.limita(req)) {
    return errore("troppe_richieste");
  }
  const a = await deps.autentica(req);
  if ("errore" in a) return errore(a.errore);
  const ammesso = utenteGarminAmmesso(deps.disponibilita(), a.userId);
  if (!ammesso && ammissione === "solo_ammessi") return errore("garmin_non_disponibile");
  const servizio: DipendenzeServizio = {
    config: cfg,
    deposito: deps.deposito(),
    trasporto: deps.trasporto,
    ora: deps.ora ?? (() => new Date()),
    casuale: deps.casuale ?? casuale43,
    uuid: deps.uuid ?? (() => crypto.randomUUID()),
  };
  if (!ammesso && ammissione === "anche_con_connessione") {
    let stato: string;
    try {
      stato = (await leggiStato(servizio, a.userId)).stato;
    } catch {
      logGarmin("errore_inatteso");
      return errore("errore_interno");
    }
    if (STATI_SENZA_CONNESSIONE.has(stato)) return errore("garmin_non_disponibile");
  }
  return { userId: a.userId, ammesso, servizio };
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
  if (!deps.config().enabled) {
    return rispostaJson(200, { disponibile: false, connessione: CONNESSIONE_NON_DISPONIBILE });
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
    if (p.ammesso) return rispostaJson(200, { disponibile: true, connessione });
    // Fuori elenco: la connessione si mostra solo se esiste (per poterla
    // scollegare); altrimenti «non disponibile», come a flag spento.
    return rispostaJson(200, {
      disponibile: false,
      connessione: STATI_SENZA_CONNESSIONE.has(connessione.stato) ? CONNESSIONE_NON_DISPONIBILE : connessione,
    });
  });
}

/** POST /api/v1/garmin/connection/start */
export async function gestisciAvvio(req: Request, deps: DipendenzeRoute): Promise<Response> {
  const p = await prepara(req, deps, true);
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
  // 193 scelta A: chi ha gia' una connessione puo' sempre scollegarla.
  const p = await prepara(req, deps, true, "anche_con_connessione");
  if ("risposta" in p) return p.risposta;
  const corpo = await leggiCorpo(req, false);
  if (!corpo) return rispostaErrore("richiesta_non_valida");
  const motivo = corpo.motivo ?? "utente";
  if (motivo !== "utente" && motivo !== "cancellazione_account") return rispostaErrore("richiesta_non_valida");
  return esegui(async () => rispostaJson(200, await scollega(p.servizio, p.userId, motivo)),
    async () => ({ connessione: await leggiStato(p.servizio, p.userId) }));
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
