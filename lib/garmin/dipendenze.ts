/**
 * GARMIN-01: dipendenze di produzione delle route.
 *
 * Il client service_role arriva dalla route (`creaAdmin`), cosi' l'uso di
 * `createAdminClient()` resta visibile in ogni route.ts e soggetto a
 * scripts/check-mobile-routes.mjs (ADMIN_ALLOWLIST). Viene creato solo
 * quando serve, cioe' mai a flag spento.
 *
 * Perche' service_role in route rivolte all'app: i token Garmin non devono
 * essere leggibili nemmeno dal proprietario attraverso la Data API, quindi le
 * tabelle non hanno policy per `authenticated`. La route verifica PRIMA il JWT
 * e poi agisce solo sulla riga di `auth.uid()`.
 */
import { requireUser } from "@/lib/api/auth-helpers";
import { checkRateLimit, extractIp } from "@/lib/oauth/shared";

import { leggiDisponibilitaGarmin, readGarminConfig, readGarminCredenziali } from "./config";
import { DepositoSql, esecutoreSupabase } from "./deposito";
import type { DipendenzeRoute, EsitoAutenticazione } from "./http";
import { DepositoIngestioneSql } from "./ingestione/deposito-ingestione";
import { trasportoReale } from "./trasporto";

type ClientRpc = Parameters<typeof esecutoreSupabase>[0];

// `database.types.ts` non conosce le funzioni garmin_* (tipi non rigenerati:
// rigenerarli richiede il progetto live). Si passa dal tipo minimo `rpc`.
const comeClientRpc = (c: unknown) => c as ClientRpc;

async function autenticaConSupabase(req: Request): Promise<EsitoAutenticazione> {
  const r = await requireUser(req);
  if (!(r instanceof Response)) return { userId: r.userId };
  if (r.status === 401) {
    const corpo = (await r.json().catch(() => ({}))) as { error?: unknown };
    return {
      errore: corpo.error === "missing_bearer_token" ? "missing_bearer_token" : "invalid_or_expired_token",
    };
  }
  return { errore: "garmin_configurazione_incompleta" };
}

export function dipendenzeGarmin(creaAdmin: () => unknown): DipendenzeRoute {
  return {
    config: () => readGarminConfig(),
    disponibilita: () => leggiDisponibilitaGarmin(),
    credenzialiScollegamento: () => readGarminCredenziali(),
    autentica: autenticaConSupabase,
    deposito: () => new DepositoSql(esecutoreSupabase(comeClientRpc(creaAdmin()))),
    letturaDati: () => new DepositoIngestioneSql(esecutoreSupabase(comeClientRpc(creaAdmin()))),
    trasporto: trasportoReale,
    limita: (req) => checkRateLimit(`garmin:${extractIp(req)}`),
  };
}
