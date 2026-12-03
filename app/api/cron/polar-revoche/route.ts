/**
 * GET /api/cron/polar-revoche: svuota la coda delle revoche Polar
 * (polar_revoche_pendenti) dopo la cancellazione di account collegati.
 * Vedi lib/polar/revoche.ts e la migration 20261110130000.
 *
 * Auth: Vercel cron invia `Authorization: Bearer <CRON_SECRET>`. Senza
 * CRON_SECRET configurato, o con un header diverso: 401, nient'altro.
 *
 * NON dipende da POLAR_DIRECT_ENABLED: le revoche vanno fatte anche dopo che
 * il collegamento e' stato spento. Dipende da POLAR_CLIENT_ID,
 * POLAR_CLIENT_SECRET, POLAR_TOKEN_ENC_KEY e dalla service role: se uno manca,
 * 503 `polar_configurazione_incompleta` senza toccare database o rete.
 *
 * Log: solo conteggi e codici. Mai token, id Polar, testi di Polar o del
 * database.
 */
import { ClientAccessLink } from "@/lib/polar/accesslink";
import { configPolar } from "@/lib/polar/cablaggio";
import { svuotaRevoche } from "@/lib/polar/revoche";
import { StoreSupabase } from "@/lib/polar/store-supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (status: number, corpo: Record<string, unknown>) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export async function GET(req: Request): Promise<Response> {
  const segreto = process.env.CRON_SECRET;
  if (!segreto || req.headers.get("authorization") !== `Bearer ${segreto}`) {
    return json(401, { error: "unauthorized" });
  }
  const cfg = configPolar();
  if (!cfg) return json(503, { error: "polar_configurazione_incompleta" });
  let coda: StoreSupabase;
  try {
    coda = new StoreSupabase();
  } catch {
    return json(503, { error: "polar_configurazione_incompleta" });
  }
  try {
    const conti = await svuotaRevoche({
      coda,
      polar: new ClientAccessLink(),
      chiave: cfg.chiave,
      chiavePrecedente: cfg.chiavePrecedente,
      adesso: () => new Date(),
    });
    console.log(
      `[polar] revoche: esaminate=${conti.esaminate} confermate=${conti.confermate} ` +
        `non_confermabili=${conti.nonConfermabili} rinviate=${conti.rinviate} scadute=${conti.scadute}`,
    );
    return json(200, { ...conti });
  } catch {
    console.error("[polar] revoche: errore_interno");
    return json(500, { error: "errore_interno" });
  }
}
