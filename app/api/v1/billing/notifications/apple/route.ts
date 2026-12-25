/**
 * POST /api/v1/billing/notifications/apple
 *
 * App Store Server Notifications V2, produzione e Sandbox. Nessuna sessione:
 * l'autorizzazione e' la firma di Apple sul `signedPayload`.
 *
 *   200  fatto, oppure niente da fare (TEST, altri prodotti, acquisto che
 *        nessuno ha rivendicato: il fatto e' salvato e aspetta il claim)
 *   400  non e' una notifica firmata da Apple per questa app
 *   413  corpo troppo grande
 *   503  il fatto NON e' al sicuro: Apple deve ripetere la consegna
 *
 * L'idempotenza non ha bisogno di un registro delle consegne: riapplicare la
 * stessa evidenza lascia lo stato com'e' (vedi la migration 20261224200000).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { applicaNotifica, verificaNotifica } from "@/lib/billing/app-store-notifications";
import { createAdminClient } from "@/lib/supabase/admin";

/** Fino a 10 s di verifica (OCSP) piu' la scrittura. */
export const maxDuration = 30;

/** Una notifica vera sta sotto i 30 KB. */
const LIMITE_BYTE = 256 * 1024;

function risposta(status: number, esito: string): Response {
  return new Response(JSON.stringify({ esito }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/** Legge al massimo `LIMITE_BYTE`, senza fidarsi di Content-Length. */
async function leggiCorpo(req: Request): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITE_BYTE) return null;
  if (!req.body) return "";
  const lettore = req.body.getReader();
  const pezzi: Uint8Array[] = [];
  let totale = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    totale += value.byteLength;
    if (totale > LIMITE_BYTE) {
      await lettore.cancel();
      return null;
    }
    pezzi.push(value);
  }
  return Buffer.concat(pezzi).toString("utf8");
}

/** I nomi arrivano da Apple, ma un log non deve dipendere da questo. */
const nome = (s: string | null) => (s && /^[A-Z_]{1,60}$/.test(s) ? s : "-");

export async function POST(req: Request): Promise<Response> {
  try {
    const testo = await leggiCorpo(req);
    if (testo === null) return risposta(413, "troppo_grande");

    let signedPayload: unknown;
    try {
      signedPayload = (JSON.parse(testo) as { signedPayload?: unknown } | null)?.signedPayload;
    } catch {
      return risposta(400, "json_non_valido");
    }
    if (typeof signedPayload !== "string") return risposta(400, "payload_mancante");

    const verifica = await verificaNotifica(signedPayload);
    if (verifica.kind === "retryable") {
      console.warn("[Billing] notifica apple: verifica non disponibile");
      return risposta(503, "riprova");
    }
    if (verifica.kind === "rejected") {
      console.warn(`[Billing] notifica apple respinta reason=${verifica.reason}`);
      return risposta(400, "non_verificata");
    }

    const n = verifica.notifica;
    const esito = await applicaNotifica(
      createAdminClient() as unknown as SupabaseClient,
      n,
    );
    const riga = `[Billing] notifica apple tipo=${nome(n.tipo)} sottotipo=${nome(n.sottotipo)} ambiente=${n.ambiente} esito=${esito.dettaglio}`;
    if (esito.kind === "riprova") {
      console.error(riga);
      return risposta(503, "riprova");
    }
    console.info(riga);
    return risposta(200, "ok");
  } catch (e) {
    // Solo il nome dell'eccezione: il messaggio puo' contenere il payload.
    console.error(`[Billing] notifica apple errore: ${e instanceof Error ? e.name : "errore"}`);
    return risposta(503, "riprova");
  }
}
