/**
 * 194 (9/12, decisione di Matteo: «Strava e Garmin Fase 1 per i tester»):
 * chi puo' aprire un NUOVO collegamento Strava. Stesso schema di Garmin
 * (`lib/garmin/config.ts`) e Polar (`lib/polar/disponibilita.ts`).
 *
 * - `STRAVA_TESTER_USER_IDS`: UUID degli account FitMesh (`auth.users.id`)
 *   separati da virgole, spazi o a capo. Le voci che non sono UUID si
 *   ignorano (contate in `vociScartate`, mai stampate).
 * - `STRAVA_APERTURA_PUBBLICA`: vale solo la stringa esatta "true".
 *
 * Default sicuro: elenco vuoto e apertura spenta = nessun nuovo collegamento.
 * Vale per lo scambio del codice (exchange) e per la domanda dell'app
 * (GET disponibilita). NON vale per rinnovo e revoca: chi e' gia' collegato
 * deve poter rinnovare e scollegarsi.
 *
 * Perche' sul server: i posti atleta di Strava sono 10 per tutta l'app e il
 * pannello Strava non sceglie gli atleti. Solo variabili del server (mai
 * `NEXT_PUBLIC_*`); cambiarle richiede un Redeploy del sito, non una build
 * dell'app.
 */
export type DisponibilitaStrava = {
  pubblica: boolean;
  tester: ReadonlySet<string>;
  vociScartate?: number;
};

type Env = Record<string, string | undefined>;

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function leggiDisponibilitaStrava(env: Env = process.env): DisponibilitaStrava {
  const tester = new Set<string>();
  let vociScartate = 0;
  for (const voce of (env.STRAVA_TESTER_USER_IDS ?? "").split(/[\s,]+/)) {
    if (voce === "") continue;
    const v = voce.toLowerCase();
    if (RE_UUID.test(v)) tester.add(v);
    else vociScartate += 1;
  }
  return { pubblica: env.STRAVA_APERTURA_PUBBLICA === "true", tester, vociScartate };
}

export function stravaAmmesso(d: DisponibilitaStrava, userId: string): boolean {
  return d.pubblica || d.tester.has(userId.toLowerCase());
}
