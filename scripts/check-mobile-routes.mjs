#!/usr/bin/env node
/**
 * Guardrail route mobile (audit sicurezza 2026-06).
 *
 * Due regole, a "ratchet" (si stringe, non si allenta):
 *  1) Nessuna NUOVA route può usare `createAdminClient(` (service_role, bypassa
 *     la RLS). Le route che oggi lo usano legittimamente sono in ADMIN_ALLOWLIST.
 *     Aggiungerne una richiede una modifica conscia a questa lista (= review).
 *  2) Ogni route webhook pubblica deve chiamare una funzione di verifica
 *     (verifyXxx o requireUser) nel suo handler.
 *
 * Esce 1 se trova violazioni. Pensato per girare in pre-commit e in CI.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const API_ROOT = "app/api";

// File autorizzati a usare service_role (no contesto utente: cron/webhook/billing).
const ADMIN_ALLOWLIST = new Set([
  "app/api/cron/beta-welcome-emails/route.ts",
  "app/api/cron/sync-trigger/route.ts",
  "app/api/v1/auth/devices/codes/route.ts",
  "app/api/v1/billing/validate-purchase/route.ts",
  "app/api/v1/family-events/webhook/route.ts",
  // Contatori pubblici aggregati (nessun dato utente, nessun contesto RLS):
  // service_role serve per contare/incrementare righe cross-utente.
  "app/api/v1/posts/stats/route.ts",
  "app/api/v1/posts/stats/route.ts",
  // GARMIN-01 (27/10/2026): token Garmin custoditi in uno schema non esposto
  // (`garmin_privato`) e raggiungibili solo con service_role, perche' nemmeno
  // il proprietario deve poterli leggere dalla Data API. Le route verificano
  // il JWT PRIMA (requireUser in lib/garmin/dipendenze.ts) e agiscono solo
  // sulla riga di quell'utente; la callback non ha JWT ed e' legata alla
  // transazione dallo state monouso. A flag spento il client non viene creato.
  "app/api/v1/garmin/connection/route.ts",
  "app/api/v1/garmin/connection/start/route.ts",
  "app/api/v1/garmin/connection/cancel/route.ts",
  "app/api/v1/garmin/connection/complete/route.ts",
  "app/api/v1/garmin/connection/verify/route.ts",
  "app/api/v1/oauth/garmin/callback/route.ts",
  // GARMIN-02 (27/10/2026): lettura dei dati Garmin ingeriti. Stesso schema
  // non esposto e stessa regola: JWT verificato PRIMA, poi solo le righe di
  // auth.uid(); a flag spento nessun client viene creato.
  "app/api/v1/garmin/data/route.ts",
  // 193 (23/11/2026): ricezione Garmin e lavori pianificati. Le cinque route
  // webhook passano il client al nucleo, che lo crea SOLO dopo una verifica
  // del mittente riuscita: con NESSUN_VERIFICATORE non viene mai creato
  // (lib/garmin/ingestione/webhook-cablaggio.test.ts). I due cron verificano
  // CRON_SECRET PRIMA di crearlo.
  "app/api/v1/garmin/webhook/dailies/route.ts",
  "app/api/v1/garmin/webhook/sleeps/route.ts",
  "app/api/v1/garmin/webhook/activities/route.ts",
  "app/api/v1/garmin/webhook/deregistrations/route.ts",
  "app/api/v1/garmin/webhook/user-permissions/route.ts",
  "app/api/cron/garmin-ingestione/route.ts",
  "app/api/cron/garmin-cancellazioni/route.ts",
  // 193 (27/11/2026): cron orario della coda delle revoche Garmin alla
  // cancellazione dell'account. Verifica CRON_SECRET PRIMA di creare il client.
  "app/api/cron/garmin-revoche/route.ts",
  // Le due route delle notifiche degli store (2026-08-25) erano qui. Sono
  // uscite dalla 190 il 31/08/2026 insieme a F5 e F6: un canale asincrono che
  // revoca un diritto senza che nessun percorso server prolunghi `active_until`
  // al rinnovo introduce «ha pagato il rinnovo e perde Pro», ed e' l'esito che
  // la decisione esiste per non introdurre.
  //
  // Una voce di allowlist che nomina un file inesistente non fa fallire
  // niente — `walk()` cammina i file reali — e proprio per questo restava a
  // dichiarare che due route esistono quando non esistono piu'.
  //
  // La clausola `/notifications/` piu' sotto RESTA, e non e' una svista: e'
  // una regola sulla FORMA di un endpoint, non su questi due file. Toglierla
  // significherebbe che la prossima route sotto `/notifications/` nasce senza
  // che nessuno le chieda una verifica.
]);

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (e === "route.ts") out.push(p);
  }
  return out;
}

const problems = [];
let routes = [];
try {
  routes = walk(API_ROOT);
} catch {
  console.log(`check-mobile-routes: ${API_ROOT} non trovato, skip.`);
  process.exit(0);
}

for (const file of routes) {
  const src = readFileSync(file, "utf8");
  const rel = file.replaceAll("\\", "/");

  if (/\bcreateAdminClient\s*\(/.test(src) && !ADMIN_ALLOWLIST.has(rel)) {
    problems.push(
      `${rel}: usa createAdminClient() (service_role) ma non è in ADMIN_ALLOWLIST. ` +
        `Usa il client user-bound (RLS) o aggiungi il file alla allowlist se è davvero necessario.`,
    );
  }

  // Non solo `/webhook/`: due endpoint pubblici che possono REVOCARE un
  // diritto vivevano sotto `/notifications/` e sfuggivano a questa regola per
  // il solo nome della cartella. Una regola che dipende da come si chiama una
  // directory non e' una regola.
  if (rel.includes("/webhook/") || rel.includes("/notifications/")) {
    // Verifica riconosciuta: funzione verify*/requireUser, OPPURE auth via
    // secret condiviso/firma (x-webhook-secret, *_WEBHOOK_SECRET, signature/hmac).
    const hasVerify =
      /\bverify[A-Z]\w*\s*\(|\bverifica[A-Z]\w*\s*\(|\brequireUser\s*\(|WEBHOOK_SECRET|x-webhook-secret|x-[a-z-]*signature|\bhmac/i.test(
        src,
      );
    if (!hasVerify) {
      problems.push(
        `${rel}: route webhook senza verifica (manca una chiamata verify*/requireUser).`,
      );
    }
  }
}

if (problems.length) {
  console.error("❌ check-mobile-routes: violazioni trovate:");
  for (const p of problems) console.error("  - " + p);
  process.exit(1);
}
console.log(`✓ check-mobile-routes: ${routes.length} route ok.`);
