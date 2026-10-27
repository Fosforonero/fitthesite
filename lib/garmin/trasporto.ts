/**
 * GARMIN-01: trasporto HTTP verso Garmin, iniettabile.
 *
 * Nei test si passa sempre un trasporto finto: nessun test chiama la rete.
 * Quello reale accetta solo gli URL in GARMIN_URL_AMMESSI, non segue redirect,
 * ha un timeout e legge al massimo 64 KiB di risposta. Non logga nulla: il
 * chiamante decide cosa registrare (solo codici e conteggi).
 */
import { GARMIN_URL_AMMESSI, POLITICA } from "./config";

export type RichiestaGarmin = {
  method: "GET" | "POST" | "DELETE";
  url: string;
  headers: Record<string, string>;
  body?: string;
};

export type RispostaGarmin = { status: number; testo: string };

export type GuastoTrasporto = "timeout" | "rete" | "url_non_ammesso";

export class ErroreTrasporto extends Error {
  constructor(public readonly tipo: GuastoTrasporto) {
    super(tipo);
    this.name = "ErroreTrasporto";
  }
}

export type TrasportoGarmin = (r: RichiestaGarmin) => Promise<RispostaGarmin>;

const MAX_BYTE_RISPOSTA = 64 * 1024;

export const trasportoReale: TrasportoGarmin = async (r) => {
  if (!GARMIN_URL_AMMESSI.has(r.url)) throw new ErroreTrasporto("url_non_ammesso");
  let res: Response;
  try {
    res = await fetch(r.url, {
      method: r.method,
      headers: r.headers,
      body: r.body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(POLITICA.timeoutHttpMs),
    });
  } catch (e) {
    const nome = (e as { name?: string } | null)?.name;
    throw new ErroreTrasporto(nome === "TimeoutError" || nome === "AbortError" ? "timeout" : "rete");
  }
  let testo = "";
  try {
    const buf = new Uint8Array(await res.arrayBuffer());
    testo = new TextDecoder().decode(buf.subarray(0, MAX_BYTE_RISPOSTA));
  } catch {
    // Corpo illeggibile: per noi equivale a corpo vuoto (verra' rifiutato
    // dalla validazione se serviva).
  }
  return { status: res.status, testo };
};
