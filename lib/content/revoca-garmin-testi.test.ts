/**
 * 193 (27/11/2026): i testi pubblici sulla revoca Garmin alla cancellazione
 * dell'account restano agganciati al codice.
 *
 * Revisione REVISIONE-GARMIN-SITO-TESTI-CRON.md (27/11 notte), punti 1, 3, 6:
 *  - ogni durata scritta (per lingua, con un'espressione) e' uguale a
 *    POLITICA_REVOCHE.giorniDichiarati, e il numero di durate e' quello atteso
 *    (una durata scritta in lettere o tolta fa rosso);
 *  - nessun testo dice «senza alcun legame» con l'account: e' falso finche'
 *    l'account esiste (la connessione chiusa conserva l'ID Garmin, quindi una
 *    join ritrova l'account fino alla cascata);
 *  - la base giuridica sta in UNA costante per lingua
 *    (BASE_GIURIDICA_REVOCA_GARMIN in privacy/page.tsx), con una sola base,
 *    quella attesa qui sotto; la voce della sezione 7 la usa e non ne scrive
 *    un'altra;
 *  - la sezione 4 (finalita') ha la sua voce, senza durate ne' basi, col
 *    rimando alla sezione 7; nessun'altra voce Garmin nell'informativa;
 *  - /delete-account (en, it): durate uguali, i tre percorsi (app, sito,
 *    email) nominati dove si dice da quando contano i giorni.
 *
 * Revisione REVISIONE-GARMIN-SITO-TESTI-R2.md (27/11 notte), punti 2 e 3:
 *  - ogni durata e' seguita dall'ANCORA esplicita (in italiano «dalla
 *    registrazione della richiesta di cancellazione»), in tutti gli 8 testi;
 *    nessun «da quel momento» o simili;
 *  - frasi chiave per lingua in TUTTE e 6 le lingue dell'informativa (non solo
 *    en e it): ancora della cancellazione, i tre percorsi (app, sito, email),
 *    nessun legame con l'account dopo la sua cancellazione, smette di
 *    importare; in /delete-account (en, it) le stesse;
 *  - runbook email: passo 3 con `do update` e `coalesce` (eseguito anche su
 *    PG17 in lib/garmin/revoche.pg.test.ts); passi 4-5 con il caso `attiva`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { POLITICA_REVOCHE } from "@/lib/garmin/revoche";

import { DELETE_ACCOUNT_COPY } from "./delete-account-copy";

const GIORNI = POLITICA_REVOCHE.giorniDichiarati;
/**
 * [DA DECIDERE: Matteo] Base giuridica della voce. Se cambia (per esempio
 * 6(1)(c) con gli artt. 17 e 19 GDPR, oppure 6(1)(f)), si cambiano qui e le 6
 * stringhe di BASE_GIURIDICA_REVOCA_GARMIN in privacy/page.tsx. Vedi
 * GARMIN-POLAR.md §8.13.
 */
const BASE_ATTESA = "6(1)(b)";
const BASE = /6\(1\)\([a-f]\)/g;

type Lingua = "it" | "en" | "es" | "de" | "pt" | "fr";
const DURATA: Record<Lingua, RegExp> = {
  it: /(\d+)\s*giorn[oi]/g,
  en: /(\d+)\s*days?/g,
  es: /(\d+)\s*d[ií]as?/g,
  de: /(\d+)\s*Tag(?:e|en)?/g,
  pt: /(\d+)\s*dias?/g,
  fr: /(\d+)\s*jours?/g,
};
/** Altre unita' di tempo: nelle voci Garmin non devono comparire (una durata va scritta in giorni). */
const ALTRE_UNITA = /\d+\s*(ore|hours?|horas?|Stunden?|heures?|settiman[ae]|weeks?|semanas?|Wochen?|semaines?|mes[ei]s?|months?|Monate?n?|mois|minut\w*)\b/gi;
/** «senza alcun legame» e simili: falso finche' l'account esiste. */
const NESSUN_LEGAME = /senza alcun legame|nessun legame|with no link|no link to|sin ning[uú]n v[ií]nculo|ohne jede Verbindung|keine Verbindung|sem nenhum v[ií]nculo|sans aucun lien/i;

const durate = (testo: string, l: Lingua) => [...testo.matchAll(DURATA[l])].map((m) => Number(m[1]));

/** «da quel momento» e simili: ambiguo (l'ultimo momento nominato non e' la richiesta). */
const AMBIGUO = /da quel momento|from that moment|of that moment|desde ese momento|(?:nach|ab) diesem Zeitpunkt|a partir desse momento|(?:à partir|à compter) de ce moment/i;
/** Il contrario di «smette di importare». */
const CONTINUA = /keeps importing|continues to import|continu\w* a importare|sigue importando|importiert \w* ?weiter|continua (?:a )?importa\w*|continue d'importer/i;

type Frasi = { ancora: string; cancellazione: string; percorsi: string; legame: string; importare: string };
/**
 * Frasi chiave dell'informativa (sezione 7) per lingua. `ancora` segue OGNI
 * durata; `cancellazione` e' la frase della cancellazione anche senza revoca.
 */
const FRASI_S7: Record<Lingua, Frasi> = {
  it: {
    ancora: " dalla registrazione della richiesta di cancellazione",
    cancellazione: `entro ${GIORNI} giorni dalla registrazione della richiesta di cancellazione, anche se la revoca non è riuscita`,
    percorsi: "(subito dall'app o dal sito; dopo la verifica della tua identità se la chiedi via email)",
    legame: "dopo la cancellazione dell'account non è più possibile",
    importare: "FitMesh smette di importare i tuoi dati Garmin",
  },
  en: {
    ancora: " from when your deletion request is registered",
    cancellazione: `within ${GIORNI} days from when your deletion request is registered, even if the revocation has not succeeded`,
    percorsi: "(right away from the app or the website; after we verify your identity if you ask by email)",
    legame: "once the account is deleted, it no longer can",
    importare: "FitMesh stops importing your Garmin data",
  },
  es: {
    ancora: " desde el registro de tu solicitud de eliminación",
    cancellazione: `en un plazo de ${GIORNI} días desde el registro de tu solicitud de eliminación, aunque la revocación no haya tenido éxito`,
    percorsi: "(enseguida desde la app o desde el sitio web; después de verificar tu identidad si la pides por correo electrónico)",
    legame: "una vez eliminada la cuenta, ya no es posible",
    importare: "FitMesh deja de importar tus datos de Garmin",
  },
  de: {
    ancora: " nach der Erfassung Ihres Löschantrags",
    cancellazione: `spätestens ${GIORNI} Tage nach der Erfassung Ihres Löschantrags werden sie auch dann gelöscht, wenn der Widerruf nicht gelungen ist`,
    percorsi: "(sofort über die App oder die Website; nach Prüfung Ihrer Identität, wenn Sie ihn per E-Mail stellen)",
    legame: "nach der Löschung des Kontos ist das nicht mehr möglich",
    importare: "beendet FitMesh den Import Ihrer Garmin-Daten",
  },
  pt: {
    ancora: " a partir do registro do seu pedido de exclusão",
    cancellazione: `em até ${GIORNI} dias a partir do registro do seu pedido de exclusão, mesmo que a revogação não tenha dado certo`,
    percorsi: "(na hora pelo app ou pelo site; depois de verificarmos a sua identidade, se você pedir por e-mail)",
    legame: "depois da exclusão da conta, isso não é mais possível",
    importare: "a FitMesh para de importar os seus dados da Garmin",
  },
  fr: {
    ancora: " à compter de l'enregistrement de votre demande de suppression",
    cancellazione: `dans un délai de ${GIORNI} jours à compter de l'enregistrement de votre demande de suppression, même si la révocation n'a pas réussi`,
    percorsi: "(immédiatement depuis l'app ou le site web; après vérification de votre identité si vous la faites par e-mail)",
    legame: "une fois le compte supprimé, ce n'est plus possible",
    importare: "FitMesh cesse d'importer vos données Garmin",
  },
};

/** Frasi chiave di /delete-account (externalBody e whatKeptBody), en e it. */
const FRASI_DA: Record<"en" | "it", Frasi> = {
  en: {
    ancora: " from when your deletion request is registered",
    cancellazione: `within ${GIORNI} days from when your deletion request is registered, even if it has not succeeded`,
    percorsi: "(right away from the app or the web dashboard; after we verify your identity if you ask by email)",
    legame: "once the account is deleted, it no longer can",
    importare: "FitMesh stops importing your Garmin data",
  },
  it: {
    ancora: " dalla registrazione della richiesta di cancellazione",
    cancellazione: `entro ${GIORNI} giorni dalla registrazione della richiesta di cancellazione, anche se non e' riuscita`,
    percorsi: "(subito dall'app o dalla dashboard web; dopo la verifica della tua identita' se la chiedi via email)",
    legame: "dopo la cancellazione dell'account non e' piu' possibile",
    importare: "FitMesh smette di importare i tuoi dati Garmin",
  },
};
const WHATKEPT: Record<"en" | "it", string> = {
  en: `delete it within ${GIORNI} days from when your deletion request is registered`,
  it: `li cancelliamo entro ${GIORNI} giorni dalla registrazione della richiesta di cancellazione`,
};

/** Ogni durata scritta e' seguita subito dall'ancora (testo dopo «7 giorni», «7 days», ...). */
function ogniDurataAncorata(testo: string, l: Lingua, ancora: string) {
  const m = [...testo.matchAll(DURATA[l])];
  expect(m.length).toBeGreaterThan(0);
  for (const x of m) expect(testo.slice(x.index! + x[0].length, x.index! + x[0].length + ancora.length), `${l}: «${x[0]}»`).toBe(ancora);
}

describe("/delete-account: revoca Garmin", () => {
  it("i giorni dichiarati sono 7 e la coda li rispetta (prova in lib/garmin/revoca-durata-guasti.test.ts)", () => {
    expect(GIORNI).toBe(7);
    expect(POLITICA_REVOCHE.durataMassimaS).toBeLessThan(GIORNI * 86_400);
  });

  it.each([["en", "en"], ["it", "it"]] as const)("%s: niente «non scollega nulla», si' la revoca con la durata vera", (l, lingua) => {
    const t = DELETE_ACCOUNT_COPY[l];
    expect(t.externalBody).not.toMatch(/disconnect anything|scollega nulla/i);
    expect(t.externalBody).toContain("Garmin Connect");
    // Formulazione condizionale: vera prima e dopo l'apertura pubblica.
    expect(t.externalBody).toMatch(/If you connected Garmin to FitMesh directly|Se avevi collegato Garmin direttamente a FitMesh/);
    // Ogni durata scritta e' quella della coda, e sono quante ci aspettiamo.
    expect(durate(t.externalBody, lingua)).toEqual([GIORNI, GIORNI]);
    expect(durate(t.whatKeptBody, lingua)).toEqual([GIORNI]);
    expect(t.externalBody.match(ALTRE_UNITA)).toBeNull();
    expect(t.whatKeptBody.match(ALTRE_UNITA)).toBeNull();
    // Nessun «senza alcun legame»: falso finche' l'account esiste.
    expect(t.externalBody).not.toMatch(NESSUN_LEGAME);
    expect(t.whatKeptBody).not.toMatch(NESSUN_LEGAME);
  });

  it.each(["en", "it"] as const)("%s: ogni durata ancorata alla registrazione della richiesta, tre percorsi, legame, smette di importare", (l) => {
    const t = DELETE_ACCOUNT_COPY[l];
    const f = FRASI_DA[l];
    ogniDurataAncorata(t.externalBody, l, f.ancora);
    ogniDurataAncorata(t.whatKeptBody, l, f.ancora);
    expect(t.externalBody).toContain(f.cancellazione);
    expect(t.whatKeptBody).toContain(WHATKEPT[l]);
    expect(t.externalBody).toContain(f.percorsi);
    expect(t.externalBody).toContain(f.legame);
    expect(t.externalBody).toContain(f.importare);
    for (const x of [t.externalBody, t.whatKeptBody]) {
      expect(x).not.toMatch(AMBIGUO);
      expect(x).not.toMatch(CONTINUA);
    }
    expect(t.externalBody).toMatch(/while the account still exists|finche' l'account esiste/);
  });
});

describe("informativa privacy: revoca Garmin in tutte le lingue", () => {
  const SORGENTE = readFileSync(join(process.cwd(), "app/(frontend)/[locale]/(marketing)/privacy/page.tsx"), "utf8");
  const LINGUE: Lingua[] = ["it", "en", "es", "de", "pt", "fr"];
  const corpo = (i: number) => {
    const nome = (l: Lingua) => `function Privacy${l.toUpperCase()}(`;
    const inizio = SORGENTE.indexOf(nome(LINGUE[i]));
    const fine = LINGUE[i + 1] ? SORGENTE.indexOf(nome(LINGUE[i + 1])) : SORGENTE.length;
    expect(inizio).toBeGreaterThan(0);
    return SORGENTE.slice(inizio, fine);
  };
  /** Blocco di una sezione numerata: da `<Section title="N.` alla sezione dopo. */
  const sezione = (c: string, n: number) => {
    const inizio = c.indexOf(`<Section title="${n}.`);
    const fine = c.indexOf(`<Section title="${n + 1}.`, inizio);
    expect(inizio).toBeGreaterThan(0);
    expect(fine).toBeGreaterThan(inizio);
    return c.slice(inizio, fine);
  };
  const vociGarmin = (c: string) => c.split("\n").filter((r) => r.includes("Garmin") && r.trim().startsWith("["));

  /** Le 6 stringhe della costante, per lingua. */
  const leggiBasi = () => {
    const m = /const BASE_GIURIDICA_REVOCA_GARMIN = \{\n([\s\S]*?)\n\} as const;/.exec(SORGENTE);
    expect(m).not.toBeNull();
    const out: Partial<Record<Lingua, string>> = {};
    for (const riga of m![1].split("\n")) {
      const r = /^ {2}(it|en|es|de|pt|fr): "([^"]+)",$/.exec(riga);
      if (r) out[r[1] as Lingua] = r[2];
    }
    return out;
  };

  it("la base giuridica e' in una sola costante, una stringa per lingua, una sola base: quella attesa", () => {
    const basi = leggiBasi();
    expect(Object.keys(basi).sort()).toEqual([...LINGUE].sort());
    for (const l of LINGUE) {
      const trovate = basi[l]!.match(BASE) ?? [];
      expect(trovate, l).toEqual([BASE_ATTESA]);
    }
    // La costante si definisce una volta sola.
    expect(SORGENTE.split("const BASE_GIURIDICA_REVOCA_GARMIN").length).toBe(2);
  });

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: finalita' (sezione 4) e conservazione (sezione 7), stessi fatti", (l, i) => {
    const c = corpo(i);
    // Due voci Garmin in tutto: una nella sezione 4, una nella sezione 7.
    expect(vociGarmin(c)).toHaveLength(2);
    const [s4] = vociGarmin(sezione(c, 4));
    const [s7] = vociGarmin(sezione(c, 7));
    expect(vociGarmin(sezione(c, 4))).toHaveLength(1);
    expect(vociGarmin(sezione(c, 7))).toHaveLength(1);

    // Sezione 4: finalita', rimando alla sezione 7, nessuna durata ne' base.
    expect(s4).toMatch(/\b7\)"\]/); // «(dettagli nella sezione 7)» e traduzioni
    expect(durate(s4.replace(/\b7\)"\]/, ""), l)).toEqual([]);
    expect(s4.match(BASE)).toBeNull();
    expect(s4).not.toMatch(NESSUN_LEGAME);

    // Sezione 7: ogni durata e' quella della coda (due: tentativi e cancellazione).
    expect(durate(s7, l)).toEqual([GIORNI, GIORNI]);
    expect(s7.match(ALTRE_UNITA)).toBeNull();
    expect(s7).not.toMatch(NESSUN_LEGAME);
    // Base giuridica: solo dalla costante, nessuna scritta nella voce.
    expect(s7).toContain(`\${BASE_GIURIDICA_REVOCA_GARMIN.${l}}`);
    expect(s7.match(BASE)).toBeNull();
    // Revisione R2: frasi chiave in ogni lingua. Ancora dopo ogni durata,
    // cancellazione ancorata, i tre percorsi (app, sito, email: il runbook
    // docs/runbooks/cancellazione-account-via-email.md), nessun legame dopo la
    // cancellazione dell'account, smette di importare.
    const f = FRASI_S7[l];
    ogniDurataAncorata(s7, l, f.ancora);
    expect(s7).toContain(f.cancellazione);
    expect(s7).toContain(f.percorsi);
    expect(s7).toContain(f.legame);
    expect(s7).toContain(f.importare);
    expect(s7).not.toMatch(AMBIGUO);
    expect(s7).not.toMatch(CONTINUA);
  });

  it("il runbook delle cancellazioni via email esiste e segna la richiesta come il sito", () => {
    const rb = readFileSync(join(process.cwd(), "docs/runbooks/cancellazione-account-via-email.md"), "utf8");
    expect(rb).toContain("data_deletion_requested_at");
    expect(rb).toContain("garmin-revoche");
    expect(rb).toMatch(/on conflict \(user_id\)/i);
    // Revisione R2: passo 3 con do update e coalesce (do nothing non segnerebbe
    // la richiesta di chi ha gia' la riga); eseguito anche su PG17
    // (lib/garmin/revoche.pg.test.ts, «runbook email, passo 3 eseguito dal file»).
    expect(rb).toMatch(/on conflict \(user_id\) do update/i);
    expect(rb).toContain("coalesce(public.privacy_consents.data_deletion_requested_at, excluded.data_deletion_requested_at)");
    expect(rb).not.toMatch(/do nothing/i);
    // Passi 4-5: connessione ancora `attiva` dopo il passo 3 = trigger non scattato: fermarsi.
    expect(rb).toMatch(/`attiva`[^\n]*dopo il passo 3[\s\S]{0,200}fermati e chiedi a Matteo/);
    // Risposta all'utente: stessa ancora dei testi pubblici.
    expect(rb).toContain(`entro ${GIORNI} giorni dalla registrazione della richiesta di cancellazione`);
    expect(rb).not.toMatch(AMBIGUO);
  });
});
