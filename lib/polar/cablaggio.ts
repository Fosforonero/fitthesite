/**
 * Cablaggio REALE delle dipendenze dei gestori Polar. Le route lo chiamano per
 * richiesta. Niente logica qui: solo ambiente, autenticazione e archivio.
 *
 * Variabili (nomi, mai valori):
 *   POLAR_DIRECT_ENABLED   "true" per accendere; ogni altro valore = spento
 *   POLAR_CLIENT_ID        client AccessLink
 *   POLAR_CLIENT_SECRET    segreto del client (solo ambiente protetto)
 *   POLAR_TOKEN_ENC_KEY    32 byte in base64: cifra i token a riposo (NUOVA)
 * Con il flag spento nessuna delle altre e' letta.
 */
import { requireUser } from "@/lib/api/auth-helpers";
import { checkRateLimit, extractIp } from "@/lib/oauth/shared";

import { ClientAccessLink } from "./accesslink";
import { chiaveDaBase64 } from "./custodia";
import type { ConfigPolar, DipendenzePolar } from "./gestori";
import { StoreSupabase } from "./store-supabase";

export function polarAbilitato(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.POLAR_DIRECT_ENABLED === "true";
}

export function configPolar(env: NodeJS.ProcessEnv = process.env): ConfigPolar | null {
  const clientId = env.POLAR_CLIENT_ID;
  const clientSecret = env.POLAR_CLIENT_SECRET;
  const chiave = chiaveDaBase64(env.POLAR_TOKEN_ENC_KEY);
  if (!clientId || !clientSecret || !chiave) return null;
  return { clientId, clientSecret, chiave };
}

export function dipendenzeReali(req: Request): DipendenzePolar {
  const ip = extractIp(req);
  let archivio: StoreSupabase | null | undefined;
  return {
    abilitato: () => polarAbilitato(),
    config: () => configPolar(),
    store: () => {
      if (archivio === undefined) {
        try {
          archivio = new StoreSupabase();
        } catch {
          archivio = null; // variabili Supabase mancanti: configurazione incompleta
        }
      }
      return archivio;
    },
    polar: new ClientAccessLink(),
    autentica: async (r) => {
      const a = await requireUser(r);
      return a instanceof Response ? a : { userId: a.userId };
    },
    limite: (chiave) => checkRateLimit(`${chiave}|${ip}`),
    adesso: () => new Date(),
  };
}
