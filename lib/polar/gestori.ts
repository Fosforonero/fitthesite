/**
 * Polar AccessLink: gestori delle route (contratto APP/backend v1).
 *
 * Ogni gestore e' una funzione pura delle sue dipendenze (`DipendenzePolar`):
 * flag, configurazione, archivio, client Polar, autenticazione, limite, orologio.
 * Le route in `app/api/v1/...` sono soltanto il cablaggio reale; le prove
 * iniettano archivio in memoria e Polar finto.
 *
 * Regole che qui sono verificate dai test:
 *  - flag spento: nessuna chiamata a database, Polar o autenticazione; eccezione
 *    (193, 24/11): GET e DELETE `/connection` con un JWT, per vedere e chiudere
 *    una connessione esistente anche a integrazione spenta;
 *  - mai un token, un codice, un `x_user_id`, un `member-id`, un testo o uno
 *    stato di Polar in una risposta, in un deep link o in un log;
 *  - il proprietario e' SEMPRE `auth.uid()` del JWT: un id nel corpo e' ignorato;
 *  - "collegato" non vuol dire "dati ricevuti".
 *
 * NON implementati in questa fetta (restano nel contratto, vedi LEGGIMI di
 * lib/polar): `verify`, `dati/aggiorna`, le categorie diverse da `esercizi`,
 * lo stato `permessi_parziali`, `scaduto` per durata, l'acquisizione per
 * notifica o webhook. L'exchange vecchio (`/api/v1/oauth/polar/exchange`) e'
 * ritirato dall'11/11/2026: risponde sempre 410.
 */
import {
  CONTRACT_VERSION,
  FINESTRA_MASSIMA_GIORNI,
  FORMA_TOKEN_OPACO,
  HEADER_CONTRATTO,
  LIMITE_SCOLLEGAMENTO_MS,
  POLAR_AUTHORIZATION_URL,
  POLAR_REDIRECT_URI,
  POLAR_SCOPE,
  SCADENZA_TRANSAZIONE_MS,
  SCHEMA_RITORNO_APP,
  type StatoConnessione,
} from "./costanti";
import type { ClientAccessLink } from "./accesslink";
import { polarAmmesso, qualcunoPolarAmmesso, type DisponibilitaPolar } from "./disponibilita";
import {
  accountRef,
  cifra,
  decifra,
  hashOpaco,
  nuovoMemberId,
  nuovoTokenOpaco,
  type PortachiaviPolar,
} from "./custodia";
import type { CampiConnessione, PolarStore, RigaConnessione } from "./store";

export interface ConfigPolar {
  clientId: string;
  clientSecret: string;
  /** Chiave di cifratura (32 byte). */
  chiave: Buffer;
  /** Chiave precedente opzionale (32 byte) accettata solo in lettura. */
  chiavePrecedente?: Buffer;
  /** Chiave dedicata (32 byte) per `accountRef` tramite HKDF (non ruota con `chiave`). */
  chiaveAccountRef?: Buffer;
}

const portachiavi = (cfg: ConfigPolar): PortachiaviPolar => ({
  corrente: cfg.chiave,
  precedente: cfg.chiavePrecedente,
});

export interface DipendenzePolar {
  abilitato(): boolean;
  /** 193 (L3-A): elenco tester e apertura pubblica, solo variabili del server. */
  disponibilita(): DisponibilitaPolar;
  config(): ConfigPolar | null;
  store(): PolarStore | null;
  polar: ClientAccessLink;
  /** Verifica il JWT: l'utente, oppure la Response di errore da restituire. */
  autentica(req: Request): Promise<{ userId: string } | Response>;
  /** true = la richiesta puo' procedere. */
  limite(chiave: string): boolean;
  adesso(): Date;
}

/* ─────────────────────────── risposte ─────────────────────────── */

const INTESTAZIONI_JSON = {
  "content-type": "application/json",
  "cache-control": "no-store",
  [HEADER_CONTRATTO]: String(CONTRACT_VERSION),
};

function json(status: number, corpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ contractVersion: CONTRACT_VERSION, ...corpo }), {
    status,
    headers: INTESTAZIONI_JSON,
  });
}

function errore(
  status: number,
  codice: string,
  riprovabile: boolean,
  extra: Record<string, unknown> = {},
): Response {
  return json(status, { error: codice, riprovabile, ...extra });
}

const nonDisponibile = (): Response => errore(503, "non_disponibile", false);
const troppeRichieste = (): Response => errore(429, "troppe_richieste", true);
const configIncompleta = (): Response => errore(503, "polar_configurazione_incompleta", true);

/**
 * Risposta della guardia delle route (cablaggio.ts) quando un gestore lancia:
 * archivio irraggiungibile, migration non applicata, errore imprevisto. Codice
 * stabile, nessun testo dell'eccezione.
 */
export const erroreInterno = (): Response => errore(500, "errore_interno", true);

/* ─────────────────────── vista della connessione ─────────────────────── */

const CATEGORIE_NON_LETTE = {
  esercizi: "non_letta",
  attivita: "non_letta",
  sonno: "non_letta",
  recuperoNotturno: "non_letta",
  fcContinua: "non_letta",
} as const;

/**
 * Cio' che l'app puo' vedere. Mai token, mai id Polar, mai member-id: solo
 * `accountRef` (impronta HMAC) e istanti.
 */
export function vistaConnessione(
  riga: RigaConnessione | null,
  opzioni: { adesso: Date; transazioneAperta?: boolean },
): Record<string, unknown> {
  let stato: StatoConnessione = riga?.stato ?? "non_collegato";
  if (
    stato === "scollegamento_in_corso" &&
    riga?.scollegamentoIniziatoIl &&
    opzioni.adesso.getTime() - Date.parse(riga.scollegamentoIniziatoIl) > LIMITE_SCOLLEGAMENTO_MS
  ) {
    stato = "scollegamento_incerto";
  }
  if (stato === "non_collegato" && opzioni.transazioneAperta) stato = "in_corso";
  return {
    stato,
    generazione: riga?.generazione ?? 0,
    accountRef: stato === "collegato" || stato === "revocato" ? (riga?.accountRef ?? null) : null,
    collegatoIl: riga?.collegatoIl ?? null,
    consensiVerificatiIl: null,
    scadenzaCollegamentoIl: riga?.scadenzaCollegamentoIl ?? null,
    primoDatoRicevutoIl: riga?.primoDatoRicevutoIl ?? null,
    ultimoDatoValidoIl: riga?.ultimoDatoValidoIl ?? null,
    ultimaLetturaRiuscitaIl: riga?.ultimaLetturaRiuscitaIl ?? null,
    ultimoTentativoIl: riga?.ultimoTentativoIl ?? null,
    // Il backend non ha ancora una finestra di freschezza: non lo afferma.
    datiAggiornati: false,
    categorie: CATEGORIE_NON_LETTE,
    transazione: null,
    riautorizzazioneNecessaria: stato === "revocato" || stato === "scaduto",
    ultimoErrore: riga?.ultimoErrore ?? null,
  };
}

function rigaVuota(userId: string): RigaConnessione {
  return {
    userId,
    stato: "non_collegato",
    generazione: 0,
    accountRef: null,
    tokenCifrato: null,
    polarUserIdCifrato: null,
    memberId: null,
    collegatoIl: null,
    scadenzaCollegamentoIl: null,
    scollegamentoIniziatoIl: null,
    primoDatoRicevutoIl: null,
    ultimoDatoValidoIl: null,
    ultimaLetturaRiuscitaIl: null,
    ultimoTentativoIl: null,
    ultimoErrore: null,
  };
}

/** Tutti i campi di una riga, per sostituirla con un UPDATE condizionale. */
function campiDi(riga: RigaConnessione): CampiConnessione {
  const { userId: _proprietario, ...campi } = riga;
  void _proprietario;
  return campi;
}

/**
 * La riga e' cambiata mentre si aspettava Polar (scollegamento o nuovo
 * collegamento): 409 con lo stato ATTUALE, nessun dato, nulla scritto.
 */
async function connessioneCambiata(store: PolarStore, userId: string, adesso: Date): Promise<Response> {
  const attuale = await store.leggiConnessione(userId);
  const stato = attuale?.stato ?? "non_collegato";
  const codice =
    stato === "non_collegato"
      ? "non_collegato"
      : stato === "scollegamento_in_corso" || stato === "scollegamento_incerto"
        ? "scollegamento_in_sospeso"
        : "connessione_cambiata";
  return errore(409, codice, codice === "connessione_cambiata", {
    connessione: vistaConnessione(attuale, { adesso }),
  });
}

export const aadToken = (userId: string) => `${userId}|polar-token`;
export const aadUid = (userId: string) => `${userId}|polar-uid`;
const aadCodice = (stateHash: string) => `polar-code|${stateHash}`;

/**
 * Passi comuni delle route di lavoro: flag, JWT, limite, ammissione,
 * configurazione.
 *
 * 193 (L3-A): un account fuori elenco (ne' tester ne' apertura pubblica)
 * riceve `non_disponibile` PRIMA di configurazione e archivio. Stato e
 * scollegamento hanno il loro ingresso (`ingressoConnessione`).
 */
async function ingresso(
  req: Request,
  d: DipendenzePolar,
  nome: string,
): Promise<{ userId: string; cfg: ConfigPolar; store: PolarStore } | Response> {
  if (!d.abilitato()) return nonDisponibile();
  const a = await d.autentica(req);
  // Un 5xx dell'autenticazione e' configurazione mancante (requireUser senza
  // le variabili Supabase pubbliche): si risponde chiuso e pulito, non con il
  // suo codice interno. 401 e gli altri 4xx passano invariati.
  if (a instanceof Response) return a.status >= 500 ? configIncompleta() : a;
  if (!d.limite(`polar:${nome}:${a.userId}`)) return troppeRichieste();
  if (!polarAmmesso(d.disponibilita(), a.userId)) return nonDisponibile();
  const cfg = d.config();
  const store = d.store();
  if (!cfg || !store) return configIncompleta();
  return { userId: a.userId, cfg, store };
}

/**
 * Ingresso di stato e scollegamento a flag ACCESO: JWT, limite, ammissione
 * (non rifiuta: decide il gestore), archivio obbligatorio, configurazione
 * facoltativa (`null` = configurazione incompleta, 193 24/11: chi ha una
 * connessione la vede e la chiude lo stesso).
 */
async function ingressoConnessione(
  req: Request,
  d: DipendenzePolar,
  nome: string,
): Promise<{ userId: string; cfg: ConfigPolar | null; store: PolarStore; ammesso: boolean } | Response> {
  const a = await d.autentica(req);
  if (a instanceof Response) return a.status >= 500 ? configIncompleta() : a;
  if (!d.limite(`polar:${nome}:${a.userId}`)) return troppeRichieste();
  const ammesso = polarAmmesso(d.disponibilita(), a.userId);
  const cfg = d.config();
  const store = d.store();
  if (!store) return configIncompleta();
  return { userId: a.userId, cfg, store, ammesso };
}

/* ─────────── 193 (24/11): integrazione spenta, stato e scollegamento ─────────── */
//
// Flag spento o configurazione incompleta: chi ha gia' collegato Polar deve
// poter vedere la connessione e scollegarsi. Il resto come prima: senza
// Authorization (flag spento) nessuna chiamata; senza connessione, o se
// l'archivio non risponde, la risposta di prima.

type ModoSpento = "flag_spento" | "configurazione_incompleta";

/**
 * «eseguita» = Polar ha confermato la deregistrazione; «non_necessaria» = Polar
 * non accetta piu' il token (401/403/404) o non c'erano token; «non_eseguita» =
 * configurazione assente, token illeggibile o Polar non raggiungibile.
 */
type RevocaFornitore = "eseguita" | "non_eseguita" | "non_necessaria";

const statoNonDisponibile = (d: DipendenzePolar): Response =>
  json(200, {
    disponibile: false,
    connessione: { ...vistaConnessione(null, { adesso: d.adesso() }), stato: "non_disponibile" },
  });

/** Flag spento: Authorization, JWT, limite, archivio. Ogni guasto = risposta di prima. */
async function ingressoFlagSpento(
  req: Request,
  d: DipendenzePolar,
  nome: string,
  diPrima: () => Response,
): Promise<{ userId: string; store: PolarStore } | Response> {
  if (!req.headers.has("authorization")) return diPrima();
  let a: { userId: string } | Response;
  try {
    a = await d.autentica(req);
  } catch {
    return diPrima();
  }
  if (a instanceof Response) return a.status >= 500 ? diPrima() : a;
  if (!d.limite(`polar:${nome}:${a.userId}`)) return troppeRichieste();
  let store: PolarStore | null;
  try {
    store = d.store();
  } catch {
    store = null;
  }
  if (!store) return diPrima();
  return { userId: a.userId, store };
}

/** Una lettura della riga; `undefined` = archivio non raggiungibile (log col solo codice). */
async function leggiRigaSpenta(store: PolarStore, userId: string, nome: string): Promise<RigaConnessione | null | undefined> {
  try {
    return await store.leggiConnessione(userId);
  } catch {
    console.error(`[polar] ${nome}: integrazione_spenta_lettura_fallita`);
    return undefined;
  }
}

const esisteConnessione = (r: RigaConnessione | null | undefined): r is RigaConnessione =>
  !!r && r.stato !== "non_collegato";

/** DELETE senza una connessione da chiudere: idempotente, nessuna scrittura. */
function rispostaNessunaConnessione(riga: RigaConnessione | null, adesso: Date): Response {
  return json(200, {
    esitoRevoca: "nessuna_connessione",
    revocaFornitore: "non_necessaria",
    connessione: vistaConnessione(riga, { adesso }),
  });
}

async function statoIntegrazioneSpenta(
  d: DipendenzePolar,
  store: PolarStore,
  userId: string,
  diPrima: () => Response,
): Promise<Response> {
  const riga = await leggiRigaSpenta(store, userId, "stato");
  if (!esisteConnessione(riga)) return diPrima();
  return json(200, { disponibile: false, connessione: vistaConnessione(riga, { adesso: d.adesso() }) });
}

/* ───────────────────── GET /api/v1/polar/connection ───────────────────── */

export async function gestisciStato(req: Request, d: DipendenzePolar): Promise<Response> {
  // Flag spento: senza Authorization nessuna chiamata (principio 5). Con un JWT
  // valido (193, 24/11) una lettura, per mostrare una connessione esistente.
  if (!d.abilitato()) {
    const diPrima = () => statoNonDisponibile(d);
    const s = await ingressoFlagSpento(req, d, "stato", diPrima);
    if (s instanceof Response) return s;
    return statoIntegrazioneSpenta(d, s.store, s.userId, diPrima);
  }
  const i = await ingressoConnessione(req, d, "stato");
  if (i instanceof Response) return i;
  if (!i.cfg) return statoIntegrazioneSpenta(d, i.store, i.userId, configIncompleta);
  const riga = await i.store.leggiConnessione(i.userId);
  if (!i.ammesso) {
    // Fuori elenco: una sola lettura; la connessione vera solo se esiste
    // (per poterla scollegare), altrimenti `non_disponibile`.
    const esiste = riga !== null && riga.stato !== "non_collegato";
    return json(200, {
      disponibile: false,
      connessione: esiste
        ? vistaConnessione(riga, { adesso: d.adesso() })
        : { ...vistaConnessione(null, { adesso: d.adesso() }), stato: "non_disponibile" },
    });
  }
  const aperta = await i.store.transazioneAperta(i.userId, d.adesso());
  return json(200, {
    disponibile: true,
    connessione: vistaConnessione(riga, { adesso: d.adesso(), transazioneAperta: aperta }),
  });
}

/* ──────────────── POST /api/v1/polar/connection/start ──────────────── */

export async function gestisciAvvio(req: Request, d: DipendenzePolar): Promise<Response> {
  const i = await ingresso(req, d, "avvio");
  if (i instanceof Response) return i;
  const riga = await i.store.leggiConnessione(i.userId);
  if (riga?.stato === "collegato" || riga?.stato === "permessi_parziali") {
    return errore(409, "polar_gia_collegato", false);
  }
  if (riga?.stato === "scollegamento_in_corso" || riga?.stato === "scollegamento_incerto") {
    return errore(409, "scollegamento_in_sospeso", false);
  }
  await i.store.annullaAperte(i.userId);
  const state = nuovoTokenOpaco();
  const scadeIl = new Date(d.adesso().getTime() + SCADENZA_TRANSAZIONE_MS);
  // Revisione R4: un altro `start` concorrente ha gia' aperto la sua
  // transazione (indice unico parziale): questo si ferma, senza URL.
  if (!(await i.store.creaTransazione({ userId: i.userId, stateHash: hashOpaco(state), scadeIl }))) {
    return errore(409, "collegamento_in_corso", true);
  }
  const url = new URL(POLAR_AUTHORIZATION_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", i.cfg.clientId);
  url.searchParams.set("redirect_uri", POLAR_REDIRECT_URI);
  url.searchParams.set("scope", POLAR_SCOPE);
  url.searchParams.set("state", state);
  return json(201, {
    authorizeUrl: url.toString(),
    scadeIl: scadeIl.toISOString(),
    // Da `non_collegato`, `revocato` o `scaduto` una transazione aperta e' `in_corso`.
    connessione: {
      ...vistaConnessione(riga, { adesso: d.adesso(), transazioneAperta: true }),
      stato: "in_corso",
    },
  });
}

/* ──────────────── POST /api/v1/polar/connection/cancel ──────────────── */

export async function gestisciAnnulla(req: Request, d: DipendenzePolar): Promise<Response> {
  const i = await ingresso(req, d, "annulla");
  if (i instanceof Response) return i;
  const annullate = await i.store.annullaAperte(i.userId);
  const riga = await i.store.leggiConnessione(i.userId);
  return json(200, {
    annullate,
    connessione: vistaConnessione(riga, { adesso: d.adesso() }),
  });
}

/* ────────────── GET /api/v1/oauth/polar/callback (browser) ────────────── */

export type EsitoRitorno =
  | "autorizzata"
  | "rifiutata"
  | "scaduta"
  | "non_valida"
  | "non_disponibile";

const FORMA_CODICE = /^[A-Za-z0-9._~-]{1,512}$/;
const MINUTI_COMPLETAMENTO = 5;

function paginaRitorno(esito: EsitoRitorno, ritorno?: string): Response {
  if (ritorno !== undefined && !FORMA_TOKEN_OPACO.test(ritorno)) {
    // Non succede con il codice sopra; se accadesse, mai un valore libero nella pagina.
    esito = "non_valida";
    ritorno = undefined;
  }
  const destinazione =
    `${SCHEMA_RITORNO_APP}?esito=${esito}` + (ritorno ? `&ritorno=${ritorno}` : "");
  const html =
    `<!doctype html><html lang="it"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex">` +
    `<meta http-equiv="refresh" content="0;url=${destinazione}">` +
    `<title>FitMesh</title>` +
    `<style>body{font:16px system-ui,sans-serif;margin:3rem 1.5rem;text-align:center}` +
    `a{display:inline-block;margin-top:1.5rem;padding:.8rem 1.4rem;border-radius:.6rem;` +
    `background:#111;color:#fff;text-decoration:none}</style></head><body>` +
    `<p>Torna a FitMesh per continuare.</p>` +
    `<a href="${destinazione}">Apri FitMesh</a></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      "x-content-type-options": "nosniff",
    },
  });
}

/** Pagina della guardia per la callback (nessun JSON: e' il browser). */
export const paginaNonDisponibile = (): Response => paginaRitorno("non_disponibile");

export async function gestisciCallback(req: Request, d: DipendenzePolar): Promise<Response> {
  if (!d.abilitato()) return paginaRitorno("non_disponibile");
  // 193 (L3-A): senza JWT non si sa chi e'; se nessuno e' ammesso non si tocca
  // l'archivio. Con elenco non vuoto il completamento (con JWT) ricontrolla.
  if (!qualcunoPolarAmmesso(d.disponibilita())) return paginaRitorno("non_disponibile");
  const cfg = d.config();
  if (!cfg) return paginaRitorno("non_disponibile");

  const q = new URL(req.url).searchParams;
  const states = q.getAll("state");
  const codes = q.getAll("code");
  const errori = q.getAll("error");
  // Parametri duplicati o state malformato: non valida, la transazione non si tocca.
  if (states.length !== 1 || !FORMA_TOKEN_OPACO.test(states[0])) return paginaRitorno("non_valida");
  if (codes.length > 1 || errori.length > 1) return paginaRitorno("non_valida");
  // Revisione R7: senza JWT chiunque puo' chiamarla; il limite (per IP nel
  // cablaggio) evita di usare il database come amplificatore.
  if (!d.limite("polar:callback")) return paginaRitorno("non_valida");
  const store = d.store();
  if (!store) return paginaRitorno("non_disponibile");
  const stateHash = hashOpaco(states[0]);
  const adesso = d.adesso();

  // Qualunque `error` o l'assenza di `code` e' rifiuto o annullamento.
  if (errori.length === 1 || codes.length === 0 || codes[0].length === 0) {
    const r = await store.rifiutaPerState({ stateHash, adesso });
    return paginaRitorno(r === "ok" ? "rifiutata" : r);
  }
  if (!FORMA_CODICE.test(codes[0])) return paginaRitorno("non_valida");

  const ritorno = nuovoTokenOpaco();
  const r = await store.autorizzaPerState({
    stateHash,
    adesso,
    // Il codice si custodisce, NON si scambia: un secondo recapito del link non
    // produce un doppio scambio (contratto 6.4).
    codiceCifrato: cifra(portachiavi(cfg), codes[0], aadCodice(stateHash)),
    ritornoHash: hashOpaco(ritorno),
    validoFinoA: new Date(adesso.getTime() + MINUTI_COMPLETAMENTO * 60_000),
  });
  return r === "ok" ? paginaRitorno("autorizzata", ritorno) : paginaRitorno(r);
}

/* ────────────── POST /api/v1/polar/connection/complete ────────────── */

const CORPO_MASSIMO_BYTE = 4096;

/**
 * Corpo JSON con un tetto di 4096 byte applicato PRIMA di leggere tutto
 * (revisione R11): un content-length dichiarato oltre il tetto si rifiuta
 * subito, e il flusso si interrompe appena lo supera.
 */
async function leggiCorpoJson(req: Request): Promise<Record<string, unknown> | null> {
  const dichiarato = req.headers.get("content-length");
  if (dichiarato !== null && (!/^\d+$/.test(dichiarato) || Number(dichiarato) > CORPO_MASSIMO_BYTE)) {
    return null;
  }
  let testo = "";
  try {
    if (req.body) {
      const lettore = req.body.getReader();
      const pezzi: Uint8Array[] = [];
      let totale = 0;
      for (;;) {
        const { done, value } = await lettore.read();
        if (done) break;
        totale += value.byteLength;
        if (totale > CORPO_MASSIMO_BYTE) {
          await lettore.cancel().catch(() => undefined);
          return null;
        }
        pezzi.push(value);
      }
      testo = new TextDecoder().decode(Buffer.concat(pezzi));
    }
  } catch {
    return null;
  }
  if (testo.trim().length === 0) return {};
  try {
    const v: unknown = JSON.parse(testo);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function gestisciCompleta(req: Request, d: DipendenzePolar): Promise<Response> {
  const i = await ingresso(req, d, "completa");
  if (i instanceof Response) return i;
  const corpo = await leggiCorpoJson(req);
  const ritorno = corpo?.ritorno;
  if (typeof ritorno !== "string" || !FORMA_TOKEN_OPACO.test(ritorno)) {
    return errore(400, "ritorno_non_valido", false);
  }

  // (1) consumo ATOMICO. Da qui la transazione e' consumata: ogni errore
  // successivo richiede un nuovo `start`.
  const c = await i.store.consumaPerRitorno({
    ritornoHash: hashOpaco(ritorno),
    adesso: d.adesso(),
    userId: i.userId,
  });
  if (c.esito !== "ok") {
    switch (c.esito) {
      case "scaduta":
        return errore(410, "transazione_scaduta", false);
      case "usata":
        return errore(409, "transazione_gia_usata", false);
      case "superata":
        return errore(409, "transazione_superata", false);
      case "rifiutata":
        return errore(409, "autorizzazione_rifiutata", false);
      case "altro_utente":
        return errore(403, "transazione_di_altro_utente", false);
      default:
        return errore(400, "ritorno_non_valido", false);
    }
  }
  // Revisione R4: se il proprietario e' gia' collegato (un altro completamento
  // ha vinto) o ha uno scollegamento in sospeso, nessuno scambio del codice.
  const prima = await i.store.leggiConnessione(i.userId);
  if (prima?.stato === "collegato" || prima?.stato === "permessi_parziali") {
    return errore(409, "polar_gia_collegato", false);
  }
  if (prima?.stato === "scollegamento_in_corso" || prima?.stato === "scollegamento_incerto") {
    return errore(409, "scollegamento_in_sospeso", false);
  }
  let codice: string;
  try {
    codice = decifra(portachiavi(i.cfg), c.codiceCifrato, aadCodice(c.stateHash));
  } catch {
    return errore(500, "errore_interno", false);
  }

  // (2) scambio del codice, solo backend.
  const token = await d.polar.scambiaCodice(codice, POLAR_REDIRECT_URI, {
    clientId: i.cfg.clientId,
    clientSecret: i.cfg.clientSecret,
  });
  if (!token.ok) return erroreDaPolar(token.tipo, token.attesaSec, "scambio_token_fallito");

  // Unicita' dell'account Polar PRIMA di ogni effetto: se e' di un altro
  // proprietario, i token si scartano senza deregistrare (revocherebbe il suo).
  const ref = accountRef(i.cfg.chiaveAccountRef ?? i.cfg.chiave, token.dati.polarUserId);
  if (await i.store.accountPolarUsatoDaAltri(ref, i.userId)) {
    return errore(409, "account_polar_gia_collegato", false);
  }

  // (4) registrazione con un identificativo OPACO del backend.
  const memberId = nuovoMemberId();
  const reg = await d.polar.registraUtente(token.dati.accessToken, memberId);
  if (!reg.ok) {
    if (reg.tipo === "non_consentito") return errore(403, "consensi_polar_mancanti", false);
    return erroreDaPolar(reg.tipo, reg.attesaSec, "registrazione_polar_fallita");
  }

  // (5) attivazione: token cifrato con AAD proprietario+scopo.
  const adesso = d.adesso();
  const riga: RigaConnessione = {
    ...rigaVuota(i.userId),
    stato: "collegato",
    generazione: (prima?.generazione ?? 0) + 1,
    accountRef: ref,
    tokenCifrato: cifra(portachiavi(i.cfg), token.dati.accessToken, aadToken(i.userId)),
    polarUserIdCifrato: cifra(portachiavi(i.cfg), token.dati.polarUserId, aadUid(i.userId)),
    memberId,
    collegatoIl: adesso.toISOString(),
    scadenzaCollegamentoIl:
      token.dati.scadeTraSec === null
        ? null
        : new Date(adesso.getTime() + token.dati.scadeTraSec * 1000).toISOString(),
  };
  // Scrittura CONDIZIONATA alla riga letta prima dello scambio (revisione R4):
  // se nel frattempo e' cambiata, non si sovrascrive il collegamento altrui.
  const scritta = prima
    ? await i.store.aggiornaSeInvariata(
        i.userId,
        { generazione: prima.generazione, stato: prima.stato },
        campiDi(riga),
      )
    : await i.store.inserisciSeAssente(riga);
  if (!scritta) {
    // Corsa persa: questo account appena registrato non ha piu' una riga che lo
    // custodisca. Si deregistra presso Polar, salvo che sia LO STESSO account
    // del vincitore (deregistrarlo revocherebbe il collegamento valido).
    const ora = await i.store.leggiConnessione(i.userId);
    if (ora?.accountRef !== ref) {
      await d.polar.deregistraUtente(token.dati.polarUserId, token.dati.accessToken);
    }
    return errore(409, "polar_gia_collegato", false);
  }
  return json(200, { connessione: vistaConnessione(riga, { adesso }) });
}

/** Mappa un fallimento di Polar su un codice del contratto, senza il suo testo. */
function erroreDaPolar(
  tipo: string,
  attesaSec: number | undefined,
  codiceGenerico: string,
): Response {
  switch (tipo) {
    case "rete":
      return errore(504, "polar_non_raggiungibile", false);
    case "limite":
      return errore(503, "polar_limite_richieste", false, attesaSec ? { attesaSec } : {});
    case "non_valida":
      return errore(502, "risposta_polar_non_valida", false);
    default:
      return errore(502, codiceGenerico, false);
  }
}

/* ───────────────── DELETE /api/v1/polar/connection ───────────────── */

export async function gestisciScollega(req: Request, d: DipendenzePolar): Promise<Response> {
  if (!d.abilitato()) {
    const s = await ingressoFlagSpento(req, d, "scollega", nonDisponibile);
    if (s instanceof Response) return s;
    return scollegaIntegrazioneSpenta(req, d, s.store, s.userId, nonDisponibile, "flag_spento");
  }
  const ing = await ingressoConnessione(req, d, "scollega");
  if (ing instanceof Response) return ing;
  if (!ing.cfg) {
    return scollegaIntegrazioneSpenta(req, d, ing.store, ing.userId, configIncompleta, "configurazione_incompleta");
  }
  const i = { ...ing, cfg: ing.cfg };
  if (!i.ammesso) {
    // Diritto di cancellazione: fuori elenco si scollega solo una connessione
    // che esiste; senza connessione 200 `nessuna_connessione` (idempotente,
    // 24/11) senza scritture.
    const esistente = await i.store.leggiConnessione(i.userId);
    if (!esisteConnessione(esistente)) return rispostaNessunaConnessione(esistente, d.adesso());
  }
  const corpo = await leggiCorpoJson(req);
  if (corpo === null) return errore(400, "richiesta_non_valida", false);
  const motivo = corpo.motivo ?? "utente";
  if (motivo !== "utente" && motivo !== "cancellazione_account") {
    return errore(400, "richiesta_non_valida", false);
  }
  const adesso = d.adesso();
  await i.store.annullaAperte(i.userId);
  const riga = await i.store.leggiConnessione(i.userId);
  if (!riga || riga.stato === "non_collegato") {
    return json(200, {
      esitoRevoca: "nessuna_connessione",
      connessione: vistaConnessione(riga, { adesso }),
    });
  }
  if (
    riga.stato === "scollegamento_in_corso" &&
    riga.scollegamentoIniziatoIl &&
    adesso.getTime() - Date.parse(riga.scollegamentoIniziatoIl) <= LIMITE_SCOLLEGAMENTO_MS
  ) {
    return errore(409, "scollegamento_gia_in_corso", true);
  }
  const chiusa = (generazione: number): RigaConnessione => ({
    ...rigaVuota(i.userId),
    generazione,
  });
  // Ogni transizione e' CONDIZIONATA allo stato e alla generazione attesi
  // (R2 della revisione del 10/11): uno scollegamento lento non deve chiudere
  // un collegamento nuovo nato nel frattempo, ne' una lettura in volo deve
  // poter riscrivere la riga chiusa.
  const transizione = async (
    attesa: { generazione: number; stato: StatoConnessione },
    nuova: RigaConnessione,
  ): Promise<boolean> => i.store.aggiornaSeInvariata(i.userId, attesa, campiDi(nuova));
  const cambiata = () => connessioneCambiata(i.store, i.userId, adesso);

  // Senza token (revocato o scaduto, token gia' cancellato): niente da chiamare.
  if (!riga.tokenCifrato || !riga.polarUserIdCifrato) {
    const fine = chiusa(riga.generazione + 1);
    if (!(await transizione({ generazione: riga.generazione, stato: riga.stato }, fine))) return cambiata();
    return json(200, { esitoRevoca: "non_confermabile", connessione: vistaConnessione(fine, { adesso }) });
  }

  // Da qui la lettura dei dati e' disattivata.
  const inCorso: RigaConnessione = {
    ...riga,
    stato: "scollegamento_in_corso",
    scollegamentoIniziatoIl: adesso.toISOString(),
  };
  if (!(await transizione({ generazione: riga.generazione, stato: riga.stato }, inCorso))) return cambiata();
  const daInCorso = { generazione: riga.generazione, stato: "scollegamento_in_corso" as const };
  let accessToken: string;
  let polarUserId: string;
  try {
    accessToken = decifra(portachiavi(i.cfg), riga.tokenCifrato, aadToken(i.userId));
    polarUserId = decifra(portachiavi(i.cfg), riga.polarUserIdCifrato, aadUid(i.userId));
  } catch {
    // Non si riesce ad aprire il proprio testo cifrato: la revoca non e' confermabile.
    const fine = chiusa(riga.generazione + 1);
    if (!(await transizione(daInCorso, fine))) return cambiata();
    return json(200, { esitoRevoca: "non_confermabile", connessione: vistaConnessione(fine, { adesso }) });
  }
  const r = await d.polar.deregistraUtente(polarUserId, accessToken);
  if (r.ok) {
    const fine = chiusa(riga.generazione + 1);
    if (!(await transizione(daInCorso, fine))) return cambiata();
    return json(200, { esitoRevoca: "confermata", connessione: vistaConnessione(fine, { adesso }) });
  }
  if (r.tipo === "non_autorizzato" || r.tipo === "non_consentito" || r.tipo === "non_trovato") {
    // Polar non accetta piu' le credenziali: revoca non confermabile e non ripetibile.
    const fine = chiusa(riga.generazione + 1);
    if (!(await transizione(daInCorso, fine))) return cambiata();
    return json(200, { esitoRevoca: "non_confermabile", connessione: vistaConnessione(fine, { adesso }) });
  }
  // Rete, limite, 5xx: incerta. Ricezione gia' disattivata, token conservati per riprovare.
  const incerta: RigaConnessione = {
    ...riga,
    stato: "scollegamento_incerto",
    scollegamentoIniziatoIl: adesso.toISOString(),
    ultimoErrore: "revoca_remota_incerta",
  };
  if (!(await transizione(daInCorso, incerta))) return cambiata();
  return errore(502, "revoca_remota_incerta", true, {
    connessione: vistaConnessione(incerta, { adesso }),
  });
}

/**
 * DELETE a integrazione spenta (193, 24/11). Con una connessione non risponde
 * mai 503: la riga si chiude e i token si cancellano con le stesse operazioni
 * del DELETE normale (`annullaAperte`, `aggiornaSeInvariata` condizionata a
 * stato e generazione). La deregistrazione presso Polar si tenta solo se la
 * configurazione c'e'; a differenza del DELETE normale un esito incerto NON
 * lascia la riga in `scollegamento_incerto`: a integrazione spenta non ci
 * sarebbe un secondo giro, e i dati restano presso Polar, non qui.
 */
async function scollegaIntegrazioneSpenta(
  req: Request,
  d: DipendenzePolar,
  store: PolarStore,
  userId: string,
  diPrima: () => Response,
  modo: ModoSpento,
): Promise<Response> {
  const adesso = d.adesso();
  const letta = await leggiRigaSpenta(store, userId, "scollega");
  if (letta === undefined) return diPrima();
  if (!esisteConnessione(letta)) return rispostaNessunaConnessione(letta, adesso);
  const corpo = await leggiCorpoJson(req);
  if (corpo === null) return errore(400, "richiesta_non_valida", false);
  const motivo = corpo.motivo ?? "utente";
  if (motivo !== "utente" && motivo !== "cancellazione_account") {
    return errore(400, "richiesta_non_valida", false);
  }
  await store.annullaAperte(userId);
  const riga = await store.leggiConnessione(userId);
  if (!esisteConnessione(riga)) return rispostaNessunaConnessione(riga, adesso);
  if (
    riga.stato === "scollegamento_in_corso" &&
    riga.scollegamentoIniziatoIl &&
    adesso.getTime() - Date.parse(riga.scollegamentoIniziatoIl) <= LIMITE_SCOLLEGAMENTO_MS
  ) {
    return errore(409, "scollegamento_gia_in_corso", true);
  }
  const transizione = (attesa: { generazione: number; stato: StatoConnessione }, nuova: RigaConnessione) =>
    store.aggiornaSeInvariata(userId, attesa, campiDi(nuova));
  const chiusa = (ultimoErrore: string | null): RigaConnessione => ({
    ...rigaVuota(userId),
    generazione: riga.generazione + 1,
    ultimoErrore,
  });
  const rispondi = (revoca: RevocaFornitore, tentata: boolean, fine: RigaConnessione): Response => {
    // Solo codici: mai token, id Polar o testi di Polar.
    console.info(`[polar] scollega_integrazione_spenta: modalita=${modo} revoca=${revoca} tentata=${tentata}`);
    return json(200, {
      esitoRevoca: revoca === "eseguita" ? "confermata" : "non_confermabile",
      revocaFornitore: revoca,
      connessione: vistaConnessione(fine, { adesso }),
    });
  };

  // Senza token (revocato o scaduto): niente da chiamare.
  if (!riga.tokenCifrato || !riga.polarUserIdCifrato) {
    const fine = chiusa(null);
    if (!(await transizione({ generazione: riga.generazione, stato: riga.stato }, fine))) {
      return connessioneCambiata(store, userId, adesso);
    }
    return rispondi("non_necessaria", false, fine);
  }
  const inCorso: RigaConnessione = { ...riga, stato: "scollegamento_in_corso", scollegamentoIniziatoIl: adesso.toISOString() };
  if (!(await transizione({ generazione: riga.generazione, stato: riga.stato }, inCorso))) {
    return connessioneCambiata(store, userId, adesso);
  }
  let cfg: ConfigPolar | null;
  try {
    cfg = d.config();
  } catch {
    cfg = null;
  }
  let revoca: RevocaFornitore = "non_eseguita";
  let tentata = false;
  if (cfg) {
    try {
      const accessToken = decifra(portachiavi(cfg), riga.tokenCifrato, aadToken(userId));
      const polarUserId = decifra(portachiavi(cfg), riga.polarUserIdCifrato, aadUid(userId));
      tentata = true;
      const r = await d.polar.deregistraUtente(polarUserId, accessToken);
      if (r.ok) revoca = "eseguita";
      else if (r.tipo === "non_autorizzato" || r.tipo === "non_consentito" || r.tipo === "non_trovato") {
        revoca = "non_necessaria";
      }
    } catch {
      revoca = "non_eseguita";
    }
  }
  const ultimoErrore = revoca !== "non_eseguita" ? null : cfg ? "revoca_remota_incerta" : "polar_configurazione_incompleta";
  const fine = chiusa(ultimoErrore);
  if (!(await transizione({ generazione: riga.generazione, stato: "scollegamento_in_corso" }, fine))) {
    return connessioneCambiata(store, userId, adesso);
  }
  return rispondi(revoca, tentata, fine);
}

/* ───────────────── GET /api/v1/polar/dati/esercizi ───────────────── */

const FORMA_GIORNO = /^\d{4}-\d{2}-\d{2}$/;

function giornoValido(s: string): Date | null {
  if (!FORMA_GIORNO.test(s)) return null;
  const dt = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== s ? null : dt;
}

/** "PT1H30M15.5S" -> secondi interi; null se non e' una durata ISO valida e positiva. */
export function durataIsoSec(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const m = /^P(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)$/.exec(v);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const s = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return Number.isFinite(s) && s > 0 ? Math.round(s) : null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Un esercizio Polar nel formato di scambio del contratto (6.8). Elenco
 * CHIUSO di campi: nessun altro campo di Polar passa. Valori non normalizzati
 * di nascosto: un campo assente resta `null`, mai zero.
 */
export function mappaEsercizio(
  raw: Record<string, unknown>,
  ricevutoIl: Date,
): Record<string, unknown> | null {
  const id = typeof raw.id === "string" ? raw.id : typeof raw.id === "number" ? String(raw.id) : null;
  const start = raw.start_time;
  const offsetRaw = raw.start_time_utc_offset;
  const durataSec = durataIsoSec(raw.duration);
  if (!id || typeof start !== "string" || durataSec === null) return null;
  const locale = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/.exec(start);
  if (!locale) return null;
  const offsetMin = typeof offsetRaw === "number" && Number.isFinite(offsetRaw) ? offsetRaw : null;
  if (offsetMin === null) return null;
  const giornoLocale = locale[1];
  const localeMs = Date.parse(`${locale[1]}T${locale[2]}:${locale[3]}:${locale[4]}Z`);
  if (Number.isNaN(localeMs)) return null;
  const inizioUtc = new Date(localeMs - offsetMin * 60_000).toISOString().replace(".000Z", "Z");
  const hr = typeof raw.heart_rate === "object" && raw.heart_rate !== null ? (raw.heart_rate as Record<string, unknown>) : null;
  const sport = typeof raw.detailed_sport_info === "string" ? raw.detailed_sport_info : typeof raw.sport === "string" ? raw.sport : null;
  return {
    sorgente: "polar_accesslink",
    idEsterno: id,
    categoria: "esercizi",
    inizioUtc,
    offsetMinuti: offsetMin,
    giornoLocale,
    durataSec,
    dispositivo: null,
    ricevutoIl: ricevutoIl.toISOString(),
    valori: {
      sport,
      distanzaMetri: num(raw.distance),
      calorie: num(raw.calories),
      fcMedia: num(hr?.average),
      fcMassima: num(hr?.maximum),
    },
  };
}

export async function gestisciEsercizi(req: Request, d: DipendenzePolar): Promise<Response> {
  const i = await ingresso(req, d, "esercizi");
  if (i instanceof Response) return i;
  const adesso = d.adesso();
  const q = new URL(req.url).searchParams;
  const oggi = adesso.toISOString().slice(0, 10);
  const daStr = q.get("da");
  const aStr = q.get("a") ?? oggi;
  const da = daStr === null ? null : giornoValido(daStr);
  const a = giornoValido(aStr);
  if (!da || !a || a.getTime() < da.getTime()) return errore(400, "intervallo_non_valido", false);
  if ((a.getTime() - da.getTime()) / 86_400_000 > FINESTRA_MASSIMA_GIORNI) {
    return errore(400, "intervallo_non_valido", false);
  }

  const riga = await i.store.leggiConnessione(i.userId);
  if (!riga || riga.stato === "non_collegato") return errore(409, "non_collegato", false);
  if (riga.stato === "scollegamento_in_corso" || riga.stato === "scollegamento_incerto") {
    return errore(409, "scollegamento_in_sospeso", false);
  }
  if (riga.stato === "revocato" || riga.stato === "scaduto" || !riga.tokenCifrato) {
    return errore(409, "riautorizzazione_necessaria", false);
  }
  let accessToken: string;
  try {
    accessToken = decifra(portachiavi(i.cfg), riga.tokenCifrato, aadToken(i.userId));
  } catch {
    return errore(500, "errore_interno", false);
  }

  const lettura = await d.polar.elencaEsercizi(accessToken);
  // Corsa con lo scollegamento (R2 della revisione del 10/11): durante la
  // chiamata a Polar la riga puo' essere stata chiusa o ricollegata. Ogni
  // scrittura qui sotto e' quindi CONDIZIONATA alla generazione e allo stato
  // letti prima: se la riga e' cambiata non si scrive nulla e non si restituisce
  // nessun dato. Mai l'upsert della riga intera, che riporterebbe in vita il
  // token appena cancellato.
  const attesa = { generazione: riga.generazione, stato: riga.stato };
  const scrivi = (campi: CampiConnessione) =>
    i.store.aggiornaSeInvariata(i.userId, attesa, { ultimoTentativoIl: adesso.toISOString(), ...campi });
  const cambiata = () => connessioneCambiata(i.store, i.userId, adesso);
  if (!lettura.ok) {
    switch (lettura.tipo) {
      case "non_autorizzato": {
        // Un 401 isolato non diventa `revocato` al primo colpo (contratto 6.6:
        // non si sa se Polar da' 401 transitori): serve una seconda conferma.
        const secondo = riga.ultimoErrore === "polar_401";
        const ok = await scrivi(
          secondo
            ? { stato: "revocato", tokenCifrato: null, polarUserIdCifrato: null, ultimoErrore: "polar_401" }
            : { ultimoErrore: "polar_401" },
        );
        if (!ok) return cambiata();
        return errore(409, "riautorizzazione_necessaria", !secondo);
      }
      case "non_consentito":
        // Polar AccessLink v3, «Exercises» > «List exercises» > Responses:
        // «403 Forbidden - User has not accepted all mandatory consents»
        // (https://www.polar.com/accesslink-api/). Non e' un permesso FitMesh:
        // l'utente deve accettare i consensi obbligatori in Polar Flow.
        // `error` resta `categoria_non_consentita` (l'app 193 lo classifica come
        // «permesso» e non conosce altri codici su questa route); il motivo
        // distinto viaggia in `motivo` e in `ultimoErrore`, senza rompere l'app.
        if (!(await scrivi({ ultimoErrore: "consensi_polar_mancanti" }))) return cambiata();
        return errore(403, "categoria_non_consentita", false, { motivo: "consensi_polar_mancanti" });
      case "limite":
        if (!(await scrivi({ ultimoErrore: "polar_429" }))) return cambiata();
        return errore(503, "polar_limite_richieste", true, lettura.attesaSec ? { attesaSec: lettura.attesaSec } : {});
      case "rete":
        if (!(await scrivi({ ultimoErrore: "polar_rete" }))) return cambiata();
        return errore(504, "polar_non_raggiungibile", true);
      default:
        if (!(await scrivi({ ultimoErrore: "polar_risposta" }))) return cambiata();
        return errore(502, "risposta_polar_non_valida", true);
    }
  }

  const dati: Record<string, unknown>[] = [];
  let scartati = 0;
  for (const raw of lettura.dati) {
    const e = mappaEsercizio(raw, adesso);
    if (e === null) {
      scartati++;
      continue;
    }
    const g = e.giornoLocale as string;
    if (g >= (daStr as string) && g <= aStr) dati.push(e);
  }
  const ora = adesso.toISOString();
  const campi: CampiConnessione = {
    ultimoTentativoIl: ora,
    ultimaLetturaRiuscitaIl: ora,
    ultimoErrore: null,
    ...(dati.length > 0
      ? { ultimoDatoValidoIl: ora, primoDatoRicevutoIl: riga.primoDatoRicevutoIl ?? ora }
      : {}),
  };
  // Scollegata o ricollegata durante la lettura: i dati letti con il token
  // vecchio NON si consegnano.
  if (!(await scrivi(campi))) return cambiata();
  const aggiornata: RigaConnessione = { ...riga, ...campi };
  return json(200, {
    ok: dati.length > 0 ? "ok_con_dati" : "ok_vuota",
    categoria: "esercizi",
    esercizi: dati,
    scartati,
    connessione: vistaConnessione(aggiornata, { adesso }),
  });
}
