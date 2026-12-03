/**
 * Revoca presso Polar alla cancellazione dell'account (R3, 11/11/2026).
 * Archivio in memoria che imita il trigger della migration (la cascata da
 * auth.users accoda la revoca), Polar finto, cifratura vera con chiave
 * sintetica. Il comportamento del trigger su Postgres vero e' provato a parte
 * da supabase/tests/polar/prova-revoche-pg-host.sh.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ClientAccessLink, type EsitoPolar } from "./accesslink";
import { chiaveDaBase64, cifra } from "./custodia";
import { aadToken, aadUid } from "./gestori";
import { POLITICA_REVOCHE_POLAR, svuotaRevoche } from "./revoche";
import type { RigaConnessione } from "./store";
import { StoreMemoria } from "./store-memoria";

const CHIAVE = chiaveDaBase64(Buffer.alloc(32, 7).toString("base64"))!;
const ALTRA_CHIAVE = chiaveDaBase64(Buffer.alloc(32, 9).toString("base64"))!;
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const C = "33333333-3333-3333-3333-333333333333";

class PolarFinto extends ClientAccessLink {
  chiamate: string[] = [];
  esiti: EsitoPolar<true>[] = [];
  override async deregistraUtente(polarUserId: string, accessToken: string): Promise<EsitoPolar<true>> {
    this.chiamate.push(`deregistra:${polarUserId}:${accessToken}`);
    return this.esiti.shift() ?? { ok: true, dati: true };
  }
}

function riga(userId: string, stato: RigaConnessione["stato"], token: string | null, uid: string | null): RigaConnessione {
  return {
    userId,
    stato,
    generazione: 1,
    accountRef: null,
    tokenCifrato: token === null ? null : cifra(CHIAVE, token, aadToken(userId)),
    polarUserIdCifrato: uid === null ? null : cifra(CHIAVE, uid, aadUid(userId)),
    memberId: "m",
    collegatoIl: null,
    scadenzaCollegamentoIl: null,
    scollegamentoIniziatoIl: null,
    primoDatoRicevutoIl: null,
    ultimoDatoValidoIl: null,
    ultimaLetturaRiuscitaIl: null,
    ultimoTentativoIl: null,
    ultimoErrore: null,
  };
}

const adesso = () => new Date("2026-11-11T09:00:00Z");

describe("cancellazione dell'account: la revoca presso Polar non si perde", () => {
  it("collegato -> account cancellato -> voce in coda -> DELETE /users presso Polar -> coda vuota", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    expect(await s.leggiConnessione(A)).toBeNull();
    expect(s.revoche).toHaveLength(1);
    // in coda solo testi cifrati
    expect(JSON.stringify(s.revoche)).not.toContain("TOKEN-A");

    const polar = new PolarFinto();
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
    expect(polar.chiamate).toEqual(["deregistra:1001:TOKEN-A"]);
    expect(conti).toMatchObject({ esaminate: 1, confermate: 1, rinviate: 0 });
    expect(s.revoche).toHaveLength(0);
    expect(JSON.stringify(conti)).not.toContain("TOKEN-A");
  });

  it("anche una revoca rimasta incerta (scollegamento_incerto, token conservato) finisce in coda", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "scollegamento_incerto", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    expect(s.revoche).toHaveLength(1);
  });

  it("senza token (gia' scollegato) nessuna voce e nessuna chiamata", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "non_collegato", null, null));
    await s.cancellaAccount(A);
    expect(s.revoche).toHaveLength(0);
    const polar = new PolarFinto();
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
    expect(conti.esaminate).toBe(0);
    expect(polar.chiamate).toEqual([]);
  });

  it("Polar non riconosce piu' il token (401/403/404): voce chiusa come non confermabile", async () => {
    for (const tipo of ["non_autorizzato", "non_consentito", "non_trovato"] as const) {
      const s = new StoreMemoria();
      await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
      await s.cancellaAccount(A);
      const polar = new PolarFinto();
      polar.esiti = [{ ok: false, tipo }];
      const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
      expect(conti.nonConfermabili, tipo).toBe(1);
      expect(s.revoche, tipo).toHaveLength(0);
    }
  });

  it("rete, 5xx, risposta anomala: voce rinviata con +1 tentativo e codice stabile; poi riesce", async () => {
    for (const tipo of ["rete", "server", "non_valida"] as const) {
      const s = new StoreMemoria();
      await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
      await s.cancellaAccount(A);
      const polar = new PolarFinto();
      polar.esiti = [{ ok: false, tipo }];
      const c1 = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
      expect(c1.rinviate, tipo).toBe(1);
      expect(s.revoche, tipo).toHaveLength(1);
      expect(s.revoche[0].tentativi).toBe(1);
      expect(s.revoche[0].ultimoErrore).toBe(`polar_${tipo}`);
      const c2 = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
      expect(c2.confermate, tipo).toBe(1);
      expect(s.revoche, tipo).toHaveLength(0);
    }
  });

  it("limite di Polar: il giro si ferma alla prima voce, le altre restano intatte", async () => {
    const s = new StoreMemoria();
    for (const [u, t, id] of [[A, "TOKEN-A", "1001"], [B, "TOKEN-B", "1002"], [C, "TOKEN-C", "1003"]]) {
      await s.salvaConnessione(riga(u, "collegato", t, id));
      await s.cancellaAccount(u);
    }
    const polar = new PolarFinto();
    polar.esiti = [{ ok: false, tipo: "limite", attesaSec: 60 }];
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
    expect(conti).toMatchObject({ esaminate: 1, rinviate: 1, fermatoPerLimite: true });
    expect(polar.chiamate).toHaveLength(1);
    expect(s.revoche).toHaveLength(3);
  });

  it("testo che non si apre (chiave sbagliata): voce RINVIATA, mai cancellata, nessuna chiamata", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    const polar = new PolarFinto();
    const conti = await svuotaRevoche({ coda: s, polar, chiave: ALTRA_CHIAVE, adesso });
    expect(conti.rinviate).toBe(1);
    expect(polar.chiamate).toEqual([]);
    expect(s.revoche).toHaveLength(1);
    expect(s.revoche[0].ultimoErrore).toBe("decifratura_fallita");
    // con la chiave giusta si revoca ancora
    await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
    expect(s.revoche).toHaveLength(0);
  });

  it("il testo di un utente non si apre con l'AAD di un altro (nessuno scambio fra voci)", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    s.revoche[0].userId = B; // voce manomessa
    const polar = new PolarFinto();
    await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso });
    expect(polar.chiamate).toEqual([]);
  });

  it("R5 rotazione chiavi: svuotaRevoche decifra voci accodate cifrate con chiavePrecedente", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-VECCHIO", "1001"));
    await s.cancellaAccount(A);
    const polar = new PolarFinto();
    const conti = await svuotaRevoche({
      coda: s,
      polar,
      chiave: ALTRA_CHIAVE,
      chiavePrecedente: CHIAVE,
      adesso,
    });
    expect(polar.chiamate).toEqual(["deregistra:1001:TOKEN-VECCHIO"]);
    expect(conti).toMatchObject({ esaminate: 1, confermate: 1, rinviate: 0 });
    expect(s.revoche).toHaveLength(0);
  });
});

/**
 * Tetto di durata della coda (1/12/2026, CRITICO P4 e polar.md §3: la coda
 * teneva user_id e testi cifrati senza limite se Polar non rispondeva o la
 * chiave era sbagliata). Dopo POLITICA_REVOCHE_POLAR.durataMassimaS dalla
 * creazione la voce si cancella anche senza revoca, dopo l'ultimo tentativo
 * del giro. Il cron gira una volta al giorno (vercel.json): durata + un giorno
 * resta sotto i giorni dichiarati nell'informativa.
 */
describe("coda delle revoche Polar: tetto di durata", () => {
  const ORA = new Date("2026-12-01T03:30:00Z");
  const fra = (s: number) => new Date(ORA.getTime() - s * 1000);
  const MAX = POLITICA_REVOCHE_POLAR.durataMassimaS;

  it("giorni dichiarati 7; durata massima + intervallo del cron (giornaliero in vercel.json) sotto i 7 giorni", () => {
    expect(POLITICA_REVOCHE_POLAR.giorniDichiarati).toBe(7);
    const vercel = JSON.parse(readFileSync(join(process.cwd(), "vercel.json"), "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    const cron = vercel.crons.find((c) => c.path === "/api/cron/polar-revoche");
    // Una volta al giorno, a ora fissa: «M H * * *» con M e H numeri.
    expect(cron?.schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
    expect(POLITICA_REVOCHE_POLAR.intervalloCronS).toBe(86_400);
    // Caso peggiore: la voce compie la durata subito dopo un giro, si cancella al giro dopo.
    expect(MAX + POLITICA_REVOCHE_POLAR.intervalloCronS).toBeLessThan(7 * 86_400);
    // Margine di almeno 2 ore per un cron in ritardo.
    expect(7 * 86_400 - (MAX + POLITICA_REVOCHE_POLAR.intervalloCronS)).toBeGreaterThanOrEqual(2 * 3600);
  });

  it("Polar non risponde e la voce ha superato la durata: ultimo tentativo, poi cancellata (scaduta)", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    s.revoche[0].creataIl = fra(MAX + 1);
    const polar = new PolarFinto();
    polar.esiti = [{ ok: false, tipo: "rete" }];
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso: () => ORA });
    expect(polar.chiamate).toEqual(["deregistra:1001:TOKEN-A"]);
    expect(conti).toMatchObject({ esaminate: 1, rinviate: 1, scadute: 1 });
    expect(s.revoche).toHaveLength(0);
  });

  it("voce piu' giovane della durata: resta in coda per il giro dopo", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    s.revoche[0].creataIl = fra(MAX - 60);
    const polar = new PolarFinto();
    polar.esiti = [{ ok: false, tipo: "server" }];
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso: () => ORA });
    expect(conti.scadute).toBe(0);
    expect(s.revoche).toHaveLength(1);
  });

  it("chiave sbagliata e durata superata: la voce non resta per sempre", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    s.revoche[0].creataIl = fra(MAX + 1);
    const polar = new PolarFinto();
    const conti = await svuotaRevoche({ coda: s, polar, chiave: ALTRA_CHIAVE, adesso: () => ORA });
    expect(polar.chiamate).toEqual([]);
    expect(conti.scadute).toBe(1);
    expect(s.revoche).toHaveLength(0);
  });

  it("giro fermato dal limite di Polar: le voci scadute non raggiunte si cancellano lo stesso, le giovani restano", async () => {
    const s = new StoreMemoria();
    for (const [u, t, id] of [[A, "TOKEN-A", "1001"], [B, "TOKEN-B", "1002"], [C, "TOKEN-C", "1003"]]) {
      await s.salvaConnessione(riga(u, "collegato", t, id));
      await s.cancellaAccount(u);
    }
    s.revoche[0].creataIl = fra(MAX + 10);
    s.revoche[1].creataIl = fra(MAX + 5);
    s.revoche[2].creataIl = fra(60);
    const polar = new PolarFinto();
    polar.esiti = [{ ok: false, tipo: "limite", attesaSec: 60 }];
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso: () => ORA });
    expect(conti).toMatchObject({ esaminate: 1, fermatoPerLimite: true, scadute: 2 });
    expect(polar.chiamate).toHaveLength(1);
    expect(s.revoche.map((v) => v.userId)).toEqual([C]);
  });

  it("i conti restituiti non contengono token ne' id Polar", async () => {
    const s = new StoreMemoria();
    await s.salvaConnessione(riga(A, "collegato", "TOKEN-A", "1001"));
    await s.cancellaAccount(A);
    s.revoche[0].creataIl = fra(MAX + 1);
    const polar = new PolarFinto();
    polar.esiti = [{ ok: false, tipo: "rete" }];
    const conti = await svuotaRevoche({ coda: s, polar, chiave: CHIAVE, adesso: () => ORA });
    expect(JSON.stringify(conti)).not.toMatch(/TOKEN-A|1001/);
  });
});
