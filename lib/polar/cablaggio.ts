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
import {
  erroreInterno,
  paginaNonDisponibile,
  type ConfigPolar,
  type DipendenzePolar,
} from "./gestori";
import { StoreSupabase } from "./store-supabase";

type Gestore = (req: Request, d: DipendenzePolar) => Promise<Response>;

/**
 * Guardia di OGNI route: un gestore che lancia (archivio irraggiungibile,
 * tabella assente perche' la migration non e' applicata, errore imprevisto)
 * diventa una risposta chiusa con codice stabile. Il log porta solo il nome
 * della route e il codice: mai il messaggio dell'eccezione, che puo' contenere
 * testo del database o di Polar.
 */
async function protetta(
  nome: string,
  gestore: Gestore,
  req: Request,
  ripiego: () => Response,
): Promise<Response> {
  try {
    return await gestore(req, dipendenzeReali(req));
  } catch {
    console.error(`[polar] ${nome}: errore_interno`);
    return ripiego();
  }
}

/** Route JSON con JWT: ripiego 500 `errore_interno`. */
export const rispondiJson = (nome: string, gestore: Gestore, req: Request): Promise<Response> =>
  protetta(nome, gestore, req, erroreInterno);

/** Callback nel browser: ripiego la pagina `non_disponibile`. */
export const rispondiPagina = (nome: string, gestore: Gestore, req: Request): Promise<Response> =>
  protetta(nome, gestore, req, paginaNonDisponibile);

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
