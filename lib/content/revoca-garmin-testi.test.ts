/**
 * 193 (27/11/2026): i testi pubblici sulla revoca Garmin alla cancellazione
 * dell'account restano agganciati al codice.
 *  - /delete-account (en, it): la frase «does not ... disconnect anything» non
 *    torna; la durata dichiarata e' quella della coda (POLITICA_REVOCHE).
 *  - Informativa privacy (6 corpi): ogni lingua ha la finalita' (sezione 4) e
 *    la voce di conservazione (sezione 7) con la stessa durata e la base
 *    giuridica art. 6(1)(b).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { POLITICA_REVOCHE } from "@/lib/garmin/revoche";

import { DELETE_ACCOUNT_COPY } from "./delete-account-copy";

const GIORNI = POLITICA_REVOCHE.durataMassimaS / 86_400;

describe("/delete-account: revoca Garmin", () => {
  it("la durata della coda e' di 7 giorni (se cambia, cambiano i testi)", () => {
    expect(GIORNI).toBe(7);
  });

  it.each(["en", "it"] as const)("%s: niente «non scollega nulla», si' la revoca con la durata vera", (l) => {
    const t = DELETE_ACCOUNT_COPY[l];
    expect(t.externalBody).not.toMatch(/disconnect anything|scollega nulla/i);
    expect(t.externalBody).toContain("Garmin Connect");
    expect(t.externalBody).toContain(`${GIORNI}`);
    expect(t.whatKeptBody).toContain(`${GIORNI}`);
    // Formulazione condizionale: vera prima e dopo l'apertura pubblica.
    expect(t.externalBody).toMatch(/If you connected Garmin to FitMesh directly|Se avevi collegato Garmin direttamente a FitMesh/);
  });
});

describe("informativa privacy: revoca Garmin in tutte le lingue", () => {
  const SORGENTE = readFileSync(join(process.cwd(), "app/(frontend)/[locale]/(marketing)/privacy/page.tsx"), "utf8");
  const LINGUE = ["IT", "EN", "ES", "DE", "PT", "FR"];
  const corpo = (i: number) => {
    const inizio = SORGENTE.indexOf(`function Privacy${LINGUE[i]}(`);
    const fine = LINGUE[i + 1] ? SORGENTE.indexOf(`function Privacy${LINGUE[i + 1]}(`) : SORGENTE.length;
    return SORGENTE.slice(inizio, fine);
  };

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: finalita' e conservazione, stessi fatti", (_l, i) => {
    const c = corpo(i);
    const voci = c.split("\n").filter((r) => r.includes("Garmin") && r.trim().startsWith("["));
    expect(voci).toHaveLength(2); // sezione 4 e sezione 7
    const conservazione = voci[1];
    expect(conservazione).toContain(`${GIORNI} `);
    expect(conservazione).toContain("6(1)(b)");
    expect(conservazione).toMatch(/Garmin/);
  });
});
