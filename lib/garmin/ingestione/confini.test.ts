/**
 * GARMIN-02: confini statici.
 *  - il trasporto controllato e il verificatore di prova non sono importati da
 *    nessun file di produzione;
 *  - le route webhook passano dal cancello di produzione e non leggono il corpo
 *    da sole;
 *  - lo schema `garmin_privato` e le funzioni di ingestione sono nominati solo
 *    dal codice Garmin e dalle migrazioni (nessun percorso AI/export li legge);
 *  - nessun file di produzione contiene header di firma inventati (l'HMAC di
 *    `accountRef` dell'Incremento A e' un'impronta interna, non una firma).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function file(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) file(p, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(e)) out.push(p.replaceAll("\\", "/"));
  }
  return out;
}

const produzione = [...file("app"), ...file("lib"), ...file("components"), ...file("scripts")]
  .filter((p) => !/\.test\.(ts|tsx)$/.test(p) && !p.endsWith("/prova-ingestione.ts") && !p.endsWith("/prova-sintetica.ts"));

describe("confini dell'ingestione Garmin", () => {
  it("il trasporto controllato e' importato solo dai test", () => {
    const usi = produzione.filter((p) => /prova-ingestione|VERIFICATORE_SOLO_TEST|consegnaDiProva/.test(readFileSync(p, "utf8")));
    expect(usi).toEqual([]);
  });

  it("le route webhook chiamano solo il cancello di produzione e non leggono il corpo", () => {
    // 193: le route passano la fabbrica del client service_role, che il
    // nucleo usa solo dopo una verifica riuscita (webhook-cablaggio.test.ts).
    const rotte: Record<string, string> = {
      dailies: "dailies", sleeps: "sleeps", activities: "activities",
      deregistrations: "deregistrations", "user-permissions": "userPermissionsChange",
    };
    expect(readdirSync("app/api/v1/garmin/webhook").sort()).toEqual(Object.keys(rotte).sort());
    for (const [cartella, t] of Object.entries(rotte)) {
      const src = readFileSync(`app/api/v1/garmin/webhook/${cartella}/route.ts`, "utf8");
      expect(src).toContain(`verificaRicezioneGarmin("${t}", req, () => createAdminClient())`);
      expect(src).not.toMatch(/\.(json|text|arrayBuffer|formData|body)\b/);
      expect(src).not.toMatch(/riceviNotifica|VerificatoreMittente|DepositoIngestioneSql/);
    }
    const cancello = readFileSync("lib/garmin/webhook.ts", "utf8");
    expect(cancello).toContain("verificatore: verificatoreDiProduzione()");
    expect(cancello).not.toMatch(/verificatore\s*[:=]\s*(?!verificatoreDiProduzione\(\))\w/);
    expect(readFileSync("lib/garmin/ingestione/verificatore.ts", "utf8")).not.toMatch(/process\.env/);
    // Il verificatore di produzione e' ancora quello che rifiuta tutto: chi lo
    // sostituisce deve cambiare anche questo test, consapevolmente.
    expect(readFileSync("lib/garmin/ingestione/verificatore.ts", "utf8"))
      .toMatch(/export function verificatoreDiProduzione\(\): VerificatoreMittente \{\n  return NESSUN_VERIFICATORE;\n\}/);
  });

  it("nessun header di firma inventato nel codice di produzione Garmin", () => {
    const garmin = produzione.filter((p) => p.includes("/garmin/"));
    for (const p of garmin) {
      expect(readFileSync(p, "utf8"), p).not.toMatch(/x-garmin-signature|x-garmin-timestamp|garmin-signature/i);
    }
  });

  it("schema privato e funzioni di ingestione: solo codice Garmin", () => {
    const fuori = produzione.filter((p) => !p.startsWith("scripts/"))
      .filter((p) => !p.startsWith("lib/garmin/") && !p.startsWith("app/api/v1/garmin/"))
      .filter((p) => /garmin_privato|garmin_ing_|garmin_dati_leggi|DepositoIngestione/.test(readFileSync(p, "utf8")));
    expect(fuori).toEqual([]);
  });
});
