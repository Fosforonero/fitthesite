/**
 * 194 (3/12/2026): la voce «Vercel» della sezione 6 dell'informativa (sei
 * lingue) descrive i flussi verificati dei servizi collegati direttamente.
 *
 * Fatti nel codice che la voce dichiara:
 *  - le funzioni non fissano una regione: vercel.json senza `regions`, nessuna
 *    route con `preferredRegion` (il progetto di produzione gira in iad1,
 *    Washington D.C., verificato dall'orchestratore il 3/12 sui metadati);
 *  - Garmin: i webhook (app/api/v1/garmin/webhook/*) ricevono e controllano i
 *    riepiloghi e li salvano nel database (lib/garmin/ingestione/ricezione.ts),
 *    il cron garmin-ingestione li elabora (vercel.json, worker.ts), l'app li
 *    legge da /api/v1/garmin/data;
 *  - Polar: descritto nella voce PRIVACY_POLAR.s6 (gli allenamenti passano
 *    senza essere salvati): la voce Vercel ci rimanda e non lo ripete.
 * Garanzie: solo quelle gia' dichiarate (SCC 2021/914 e DPA). L'adesione di
 * Vercel al Data Privacy Framework non e' verificata: la voce non la afferma.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PRIVACY_POLAR } from "./privacy-polar-copy";
import { VERCEL_S6 } from "./privacy-vercel-copy";

type Lingua = "it" | "en" | "es" | "de" | "pt" | "fr";
const LINGUE: Lingua[] = ["it", "en", "es", "de", "pt", "fr"];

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

/** Garanzie gia' dichiarate dalla pagina, per lingua (SCC 2021/914 e DPA). */
const GARANZIE: Record<Lingua, string[]> = {
  it: ["Standard Contractual Clauses (SCC)", "decisione 2021/914", "Data Processing Addendum sottoscritto con Vercel"],
  en: ["Standard Contractual Clauses (SCC)", "Decision 2021/914", "Data Processing Addendum signed with Vercel"],
  es: ["Cláusulas Contractuales Tipo (CCT)", "Decisión 2021/914", "Addendum de Procesamiento de Datos firmado con Vercel"],
  de: ["Standardvertragsklauseln (SCC, Beschluss 2021/914)", "mit Vercel unterzeichneten Datenverarbeitungsvertrags (DPA)"],
  pt: ["Cláusulas Contratuais Padrão (SCC)", "Decisão 2021/914", "Adendo de Processamento de Dados assinado com a Vercel"],
  fr: ["Clauses Contractuelles Types (CCT)", "Décision 2021/914", "Avenant sur le traitement des données signé avec Vercel"],
};
const ALLENAMENTI = /allenament|workout|entrenamiento|Training|treino|entraînement/i;
const REGIONE_VECCHIA = /fra1|regione preferita|preferred region|región preferida|bevorzugte Region|região preferencial|région préférée/i;

function file(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? file(p) : [p];
  });
}

describe("fatti: dove girano le funzioni", () => {
  it("vercel.json non fissa regioni; i cron di Garmin e Polar girano sulle funzioni", () => {
    const v = JSON.parse(readFileSync(join(process.cwd(), "vercel.json"), "utf8")) as Record<string, unknown>;
    expect(v).not.toHaveProperty("regions");
    const cron = (v.crons as Array<{ path: string }>).map((c) => c.path);
    expect(cron).toContain("/api/cron/garmin-ingestione");
    expect(cron).toContain("/api/cron/polar-revoche");
  });

  it("nessuna route dichiara preferredRegion o regions", () => {
    const rotte = file(join(process.cwd(), "app")).filter((p) => /route\.tsx?$/.test(p));
    expect(rotte.length).toBeGreaterThan(0);
    for (const r of rotte) expect(readFileSync(r, "utf8"), r).not.toMatch(/preferredRegion|export const regions/);
    for (const r of ["app/api/v1/garmin/webhook/dailies/route.ts", "app/api/v1/garmin/data/route.ts", "app/api/v1/polar/dati/esercizi"]) {
      expect(existsSync(join(process.cwd(), r)), r).toBe(true);
    }
  });
});

describe("sezione 6: voce Vercel nei flussi verificati", () => {
  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la pagina usa la voce Vercel nella sezione 6, una volta", (l, i) => {
    const c = corpo(i);
    const usi = (t: string) => (t.match(new RegExp(`VERCEL_S6\\.${l}(?!\\w)`, "g")) ?? []).length;
    expect(usi(c)).toBe(1);
    expect(usi(sezione(c, 6))).toBe(1);
    // Nessuna voce Vercel scritta a mano nella sezione 6.
    expect(sezione(c, 6)).not.toMatch(/\["Vercel/);
  });

  it.each(LINGUE)("%s: Washington D.C., servizi diretti, garanzie gia' dichiarate, niente DPF", (l) => {
    const [titolo, testo] = VERCEL_S6[l];
    expect(titolo).toMatch(/^Vercel \(/);
    expect(testo).toMatch(/Washington,? D\.C\./);
    expect(testo).toContain("Garmin");
    expect(testo).toContain("Polar AccessLink");
    for (const g of GARANZIE[l]) expect(testo, `${l}: ${g}`).toContain(g);
    expect(testo).not.toMatch(/Data Privacy Framework|\bDPF\b/);
    expect(testo).not.toMatch(REGIONE_VECCHIA);
  });

  it.each(LINGUE)("%s: la voce Vercel e quella Polar non si ripetono e non si contraddicono", (l) => {
    const [, vercel] = VERCEL_S6[l];
    const [, polar] = PRIVACY_POLAR[l].s6;
    // Gli allenamenti Polar sono descritti solo nella voce Polar; la voce Vercel rimanda.
    expect(vercel).not.toMatch(ALLENAMENTI);
    expect(polar).toMatch(ALLENAMENTI);
    // Le garanzie sono scritte per esteso solo nella voce Vercel; la voce Polar le richiama.
    expect(polar).not.toContain("2021/914");
    expect(polar).toContain("SCC + DPA");
    // Stesso paese per le funzioni in entrambe.
    expect(polar).toMatch(/Stati Uniti|United States|Estados Unidos|USA|États-Unis/);
  });

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la sezione 5 non dichiara piu' una regione europea per le funzioni", (l, i) => {
    const s5 = sezione(corpo(i), 5);
    expect(s5).not.toMatch(REGIONE_VECCHIA);
    expect(s5).toMatch(/Washington,? D\.C\./);
  });
});
