/**
 * 193 (1/12/2026): i testi pubblici su Polar AccessLink (informativa privacy,
 * 6 lingue + inglese per le altre 9; /delete-account en, it) restano
 * agganciati al codice. CRITICO P4, polar.md L2 (licenza AccessLink §3.1.2,
 * §3.1.4), testi T9-T12 da approvare
 * (.claude/stato-lavoro/193/integrazioni-dirette/polar-privacy-sito.md).
 *
 * Fatti nel codice che i testi dichiarano:
 *  - dati letti: elenco CHIUSO di mappaEsercizio (lib/polar/gestori.ts):
 *    sport, distanza, calorie, FC media e massima, piu' inizio e durata;
 *    `dispositivo` sempre null;
 *  - cancellazione dei dati di revoca entro POLITICA_REVOCHE_POLAR
 *    .giorniDichiarati dalla cancellazione dell'account (la voce in coda nasce
 *    con la cascata da auth.users, lib/polar/revoche.ts);
 *  - base giuridica della coda dopo la cancellazione dell'account: UNA
 *    costante per lingua, 6(1)(f) come la proposta per Garmin (T3);
 *  - servizio: 6(1)(b) e 9(2)(a), come la sezione 2 dell'informativa.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { mappaEsercizio } from "@/lib/polar/gestori";
import { POLITICA_REVOCHE_POLAR } from "@/lib/polar/revoche";

import { DELETE_ACCOUNT_COPY } from "./delete-account-copy";
import { BASE_GIURIDICA_REVOCA_POLAR, PRIVACY_POLAR } from "./privacy-polar-copy";

const GIORNI = POLITICA_REVOCHE_POLAR.giorniDichiarati;
/** [DA DECIDERE: Matteo] Stessa base scelta per la coda Garmin (T3). Se cambia, cambiano qui e le 6 stringhe. */
const BASE_ATTESA = "6(1)(f)";
const BASE = /\d+\(\d\)\([a-f]\)/g;

type Lingua = "it" | "en" | "es" | "de" | "pt" | "fr";
const LINGUE: Lingua[] = ["it", "en", "es", "de", "pt", "fr"];

const DURATA: Record<Lingua, RegExp> = {
  it: /(\d+)\s*giorn[oi]/g,
  en: /(\d+)\s*days?/g,
  es: /(\d+)\s*d[ií]as?/g,
  de: /(\d+)\s*Tag(?:e|en)?/g,
  pt: /(\d+)\s*dias?/g,
  fr: /(\d+)\s*jours?/g,
};
const ALTRE_UNITA = /\d+\s*(ore|hours?|horas?|Stunden?|heures?|settiman[ae]|weeks?|semanas?|Wochen?|semaines?|mes[ei]s?|months?|Monate?n?|mois|minut\w*)\b/gi;
const durate = (testo: string, l: Lingua) => [...testo.matchAll(DURATA[l])].map((m) => Number(m[1]));

/** L'ancora che segue OGNI durata: la coda nasce con la cancellazione dell'account. */
const ANCORA: Record<Lingua, string> = {
  it: " dalla cancellazione dell'account",
  en: " from when your account is deleted",
  es: " desde la eliminación de la cuenta",
  de: " nach der Löschung des Kontos",
  pt: " a partir da exclusão da conta",
  fr: " à compter de la suppression du compte",
};

function ogniDurataAncorata(testo: string, l: Lingua, ancora: string) {
  const m = [...testo.matchAll(DURATA[l])];
  expect(m.length).toBeGreaterThan(0);
  for (const x of m) {
    const dopo = testo.slice(x.index! + x[0].length, x.index! + x[0].length + ancora.length);
    expect(dopo, `${l}: «${x[0]}»`).toBe(ancora);
  }
}

/** Frasi chiave per lingua: i dati letti (sezione 3) e i fatti della conservazione (sezione 7). */
const FRASI: Record<Lingua, { campi: string[]; nonLegge: string; token: string; fonte: string; giornaliero: string; cancellazione: string }> = {
  it: {
    campi: ["tipo di sport", "ora di inizio", "durata", "distanza", "calorie", "frequenza cardiaca media e massima"],
    nonLegge: "Non legge sonno, attività giornaliera, frequenza cardiaca continua né dati del dispositivo",
    token: "il token non arriva mai sul telefono",
    fonte: "Polar Electro Oy (Finlandia)",
    giornaliero: "riprova una volta al giorno",
    cancellazione: `entro ${GIORNI} giorni dalla cancellazione dell'account, anche se la revoca non è riuscita`,
  },
  en: {
    campi: ["sport type", "start time", "duration", "distance", "calories", "average and maximum heart rate"],
    nonLegge: "It does not read sleep, daily activity, continuous heart rate or device data",
    token: "the token never reaches your phone",
    fonte: "Polar Electro Oy (Finland)",
    giornaliero: "retries once a day",
    cancellazione: `within ${GIORNI} days from when your account is deleted, even if the revocation has not succeeded`,
  },
  es: {
    campi: ["tipo de deporte", "hora de inicio", "duración", "distancia", "calorías", "frecuencia cardíaca media y máxima"],
    nonLegge: "No lee el sueño, la actividad diaria, la frecuencia cardíaca continua ni datos del dispositivo",
    token: "el token nunca llega a tu teléfono",
    fonte: "Polar Electro Oy (Finlandia)",
    giornaliero: "lo vuelve a intentar una vez al día",
    cancellazione: `en un plazo de ${GIORNI} días desde la eliminación de la cuenta, aunque la revocación no haya tenido éxito`,
  },
  de: {
    campi: ["Sportart", "Startzeit", "Dauer", "Distanz", "Kalorien", "durchschnittliche und maximale Herzfrequenz"],
    nonLegge: "Schlaf, Tagesaktivität, kontinuierliche Herzfrequenz und Gerätedaten liest FitMesh nicht",
    token: "Das Token gelangt nie auf Ihr Telefon",
    fonte: "Polar Electro Oy (Finnland)",
    giornaliero: "versucht es einmal am Tag erneut",
    cancellazione: `spätestens ${GIORNI} Tage nach der Löschung des Kontos werden sie auch dann gelöscht, wenn der Widerruf nicht gelungen ist`,
  },
  pt: {
    campi: ["tipo de esporte", "hora de início", "duração", "distância", "calorias", "frequência cardíaca média e máxima"],
    nonLegge: "Não lê sono, atividade diária, frequência cardíaca contínua nem dados do dispositivo",
    token: "o token nunca chega ao seu telefone",
    fonte: "Polar Electro Oy (Finlândia)",
    giornaliero: "tenta de novo uma vez por dia",
    cancellazione: `em até ${GIORNI} dias a partir da exclusão da conta, mesmo que a revogação não tenha dado certo`,
  },
  fr: {
    campi: ["type de sport", "heure de début", "durée", "distance", "calories", "fréquence cardiaque moyenne et maximale"],
    nonLegge: "FitMesh ne lit ni le sommeil, ni l'activité quotidienne, ni la fréquence cardiaque continue, ni les données de l'appareil",
    token: "le jeton n'arrive jamais sur votre téléphone",
    fonte: "Polar Electro Oy (Finlande)",
    giornaliero: "réessaie une fois par jour",
    cancellazione: `dans un délai de ${GIORNI} jours à compter de la suppression du compte, même si la révocation n'a pas réussi`,
  },
};

describe("testi Polar: legame con il codice", () => {
  it("i giorni dichiarati sono quelli della coda (7)", () => {
    expect(GIORNI).toBe(7);
  });

  it("i dati letti da Polar sono l'elenco chiuso dichiarato nella sezione 3", () => {
    const e = mappaEsercizio(
      {
        id: "x",
        start_time: "2026-11-30T07:00:00",
        start_time_utc_offset: 60,
        duration: "PT30M",
        distance: 5000,
        calories: 300,
        heart_rate: { average: 140, maximum: 170 },
        sport: "RUNNING",
        device: "Vantage",
        has_route: true,
      },
      new Date("2026-11-30T09:00:00Z"),
    );
    expect(e).not.toBeNull();
    expect(Object.keys(e!.valori as object).sort()).toEqual(["calorie", "distanzaMetri", "fcMassima", "fcMedia", "sport"]);
    expect(e!.dispositivo).toBeNull();
    // Oltre ai valori: solo inizio, durata e giorno (dichiarati come «ora di inizio» e «durata»).
    expect(Object.keys(e!).sort()).toEqual([
      "categoria", "dispositivo", "durataSec", "giornoLocale", "idEsterno", "inizioUtc", "offsetMinuti", "ricevutoIl", "sorgente", "valori",
    ]);
  });
});

describe("informativa privacy: Polar in tutte le lingue", () => {
  it("la base della coda di revoca e' in una sola costante per lingua, con la sola base attesa", () => {
    expect(Object.keys(BASE_GIURIDICA_REVOCA_POLAR).sort()).toEqual([...LINGUE].sort());
    for (const l of LINGUE) {
      const basi = BASE_GIURIDICA_REVOCA_POLAR[l].match(BASE) ?? [];
      // La base e i due articoli dell'informativa (13 e 14), niente altro.
      expect(basi, l).toEqual([BASE_ATTESA, "13(1)(d)", "14(2)(b)"]);
      expect(BASE_GIURIDICA_REVOCA_POLAR[l], l).toContain("privacy@fitmesh.fit");
      expect(BASE_GIURIDICA_REVOCA_POLAR[l], l).toContain("Polar API Limited License Agreement");
      expect(BASE_GIURIDICA_REVOCA_POLAR[l], l).toMatch(/\b10\.$/);
    }
  });

  it.each(LINGUE)("%s: sezione 3, dati letti, fonte, base del servizio", (l) => {
    const t = PRIVACY_POLAR[l];
    const f = FRASI[l];
    for (const c of f.campi) expect(t.s3, `${l}: ${c}`).toContain(c);
    expect(t.s3).toContain(f.nonLegge);
    expect(t.s3).toContain(f.token);
    expect(t.s3).toContain(f.fonte);
    expect(t.s3).toContain("Polar AccessLink");
    // Servizio: 6(1)(b) e 9(2)(a); art. 14 perche' i dati arrivano da Polar.
    expect(t.s3.match(BASE)).toEqual(["6(1)(b)", "9(2)(a)"]);
    expect(t.s3).toMatch(/Art\. 14|art\. 14/);
    expect(durate(t.s3, l)).toEqual([]);
    expect(t.s3).not.toMatch(/Garmin/);
  });

  it.each(LINGUE)("%s: sezioni 4, 6, 11 senza durate ne' basi; sezione 4 rimanda alle sezioni 3 e 7", (l) => {
    const t = PRIVACY_POLAR[l];
    for (const [titolo, corpo] of [t.s4, t.s6, t.s11]) {
      expect(titolo).toContain("Polar");
      expect(`${titolo} ${corpo}`.match(BASE)).toBeNull();
      expect(durate(corpo, l)).toEqual([]);
      expect(corpo).not.toMatch(/Garmin/);
    }
    expect(t.s4[1]).toMatch(/\b3\b[^\d]+\b7\)$/);
    expect(t.s6[1]).toContain("Vercel");
    expect(t.s6[1]).toContain("Supabase");
    expect(t.s11[1]).toContain("Polar AccessLink");
  });

  it.each(LINGUE)("%s: sezione 7, conservazione con durata ancorata e base dalla costante", (l) => {
    const [titolo, corpo] = PRIVACY_POLAR[l].s7;
    expect(titolo).toContain("Polar");
    expect(durate(corpo, l)).toEqual([GIORNI]);
    ogniDurataAncorata(corpo, l, ANCORA[l]);
    expect(corpo.match(ALTRE_UNITA)).toBeNull();
    expect(corpo).toContain(FRASI[l].cancellazione);
    expect(corpo).toContain(FRASI[l].giornaliero);
    // La base giuridica e' quella della costante, in coda, e nessun'altra.
    expect(corpo.endsWith(BASE_GIURIDICA_REVOCA_POLAR[l])).toBe(true);
    expect(corpo.slice(0, corpo.length - BASE_GIURIDICA_REVOCA_POLAR[l].length).match(BASE)).toBeNull();
    expect(corpo).not.toMatch(/Garmin/);
  });

  it.each(LINGUE)("%s: sezione 10, opposizione come paragrafo a se', con la stessa durata", (l) => {
    const t = PRIVACY_POLAR[l];
    expect(t.s10Titolo).toMatch(/21/);
    expect(t.s10Titolo).toContain("Polar");
    expect(t.s10).toContain("privacy@fitmesh.fit");
    expect(durate(t.s10, l)).toEqual([GIORNI]);
    ogniDurataAncorata(t.s10, l, ANCORA[l]);
    expect(t.s10.match(ALTRE_UNITA)).toBeNull();
  });

  const SORGENTE = readFileSync(join(process.cwd(), "app/(frontend)/[locale]/(marketing)/privacy/page.tsx"), "utf8");
  const corpo = (i: number) => {
    const nome = (l: Lingua) => `function Privacy${l.toUpperCase()}(`;
    const inizio = SORGENTE.indexOf(nome(LINGUE[i]));
    const fine = LINGUE[i + 1] ? SORGENTE.indexOf(nome(LINGUE[i + 1])) : SORGENTE.length;
    expect(inizio).toBeGreaterThan(0);
    return SORGENTE.slice(inizio, fine);
  };
  const sezione = (c: string, n: number) => {
    const inizio = c.indexOf(`<Section title="${n}.`);
    const fine = c.indexOf(`<Section title="${n + 1}.`, inizio);
    expect(inizio).toBeGreaterThan(0);
    expect(fine).toBeGreaterThan(inizio);
    return c.slice(inizio, fine);
  };

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la pagina usa ogni testo Polar nella sua sezione, una volta", (l, i) => {
    const c = corpo(i);
    // «s3» non deve contare anche «s3Titolo»: il nome finisce dove finisce la parola.
    const conta = (testo: string, campo: string) => (testo.match(new RegExp(`PRIVACY_POLAR\\.${l}\\.${campo}(?!\\w)`, "g")) ?? []).length;
    const usi = (campo: string) => conta(c, campo);
    const dove: Array<[string, number]> = [["s3Titolo", 3], ["s3", 3], ["s4", 4], ["s6", 6], ["s7", 7], ["s10Titolo", 10], ["s10", 10], ["s11", 11]];
    for (const [campo, n] of dove) {
      expect(usi(campo), `${l}.${campo}`).toBe(1);
      expect(conta(sezione(c, n), campo), `${l}.${campo} in sezione ${n}`).toBe(1);
    }
    // Nessun testo Polar scritto a mano nella pagina: tutto dal modulo.
    expect(c.replace(/PRIVACY_POLAR\.\w+\.\w+/g, "")).not.toMatch(/Polar/);
  });
});

describe("/delete-account: Polar (en, it)", () => {
  const VISTA = readFileSync(join(process.cwd(), "components/DeleteAccountView.tsx"), "utf8");

  it("la pagina mostra i due paragrafi Polar, dopo i rispettivi paragrafi", () => {
    expect(VISTA).toMatch(/\{t\.whatKeptBody\}<\/p>\s*<p>\{t\.whatKeptPolarBody\}<\/p>/);
    expect(VISTA).toMatch(/\{t\.externalBody\}<\/p>\s*<p>\{t\.externalPolarBody\}<\/p>/);
  });

  it.each([["en", "en"], ["it", "it"]] as const)("%s: durata ancorata alla cancellazione dell'account, non in forma anonima, revoca dal conto Polar", (k, l) => {
    const t = DELETE_ACCOUNT_COPY[k];
    const ancora = l === "it" ? " dalla cancellazione dell'account" : " from when your account is deleted";
    for (const x of [t.whatKeptPolarBody, t.externalPolarBody]) {
      expect(x).toContain("Polar");
      expect(durate(x, l)).toEqual([GIORNI]);
      ogniDurataAncorata(x, l, ancora);
      expect(x.match(ALTRE_UNITA)).toBeNull();
      expect(x).not.toMatch(/Garmin/);
    }
    expect(t.whatKeptPolarBody).toMatch(/not anonymized|non sono in forma anonima/);
    expect(t.externalPolarBody).toMatch(/once a day|una volta al giorno/);
    expect(t.externalPolarBody).toMatch(/from your Polar account|dal tuo account Polar/);
    // I paragrafi Garmin non parlano di Polar (le loro durate restano quelle della coda Garmin).
    expect(t.externalBody).not.toMatch(/Polar/);
    expect(t.whatKeptBody).not.toMatch(/Polar/);
  });
});
