/**
 * 193 (revisione backend 24/11, L3-A): chi puo' usare Polar oltre al flag
 * `POLAR_DIRECT_ENABLED` e alla configurazione completa. Stesso schema di
 * Garmin scelta A (`lib/garmin/config.ts`).
 *
 * - `POLAR_TESTER_USER_IDS`: UUID degli account FitMesh (`auth.users.id`)
 *   separati da virgole, spazi o a capo. Le voci che non sono UUID si
 *   ignorano (contate in `vociScartate`, mai stampate).
 * - `POLAR_APERTURA_PUBBLICA`: vale solo la stringa esatta "true".
 *
 * Default sicuro: elenco vuoto e apertura spenta = nessuno disponibile, anche
 * con il flag acceso. Solo variabili del server (mai `NEXT_PUBLIC_*`).
 * Cambiarle richiede un Redeploy del sito su Vercel, non una build dell'app
 * ne' una migrazione.
 */
export type DisponibilitaPolar = {
  pubblica: boolean;
  tester: ReadonlySet<string>;
  vociScartate?: number;
};

type Env = Record<string, string | undefined>;

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function leggiDisponibilitaPolar(env: Env = process.env): DisponibilitaPolar {
  const tester = new Set<string>();
  let vociScartate = 0;
  for (const voce of (env.POLAR_TESTER_USER_IDS ?? "").split(/[\s,]+/)) {
    if (voce === "") continue;
    const v = voce.toLowerCase();
    if (RE_UUID.test(v)) tester.add(v);
    else vociScartate += 1;
  }
  return { pubblica: env.POLAR_APERTURA_PUBBLICA === "true", tester, vociScartate };
}

export function polarAmmesso(d: DisponibilitaPolar, userId: string): boolean {
  return d.pubblica || d.tester.has(userId.toLowerCase());
}

/** Almeno un account potrebbe usare Polar (serve alla callback, che non ha JWT). */
export function qualcunoPolarAmmesso(d: DisponibilitaPolar): boolean {
  return d.pubblica || d.tester.size > 0;
}
