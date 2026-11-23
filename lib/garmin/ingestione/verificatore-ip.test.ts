/**
 * 193: verificatore del mittente per rete di provenienza pubblicata da Garmin
 * (Health API 2.1 e Activity API 2.1, §4 Push Service, revisione del
 * 30/10/2026: elenco di intervalli IP e ritentativi orari fino a 7 giorni).
 *
 * L'indirizzo si legge SOLO da `x-vercel-forwarded-for`, che Vercel imposta
 * e sovrascrive (documentazione Vercel «Request headers»): mai dalla prima
 * voce di un `x-forwarded-for` fornito dal client. Valori multipli, assenti,
 * IPv6 o malformati non passano.
 */
import { describe, expect, it } from "vitest";

import {
  GARMIN_PUSH_CIDR,
  ipv4InCidr,
  NESSUN_VERIFICATORE,
  verificatoreDiProduzione,
  verificatoreReteGarmin,
} from "./verificatore";

const CLIENT = "client-id-finto-193";
const v = verificatoreReteGarmin(CLIENT);
const verifica = (h: Record<string, string>) => v.verifica({ intestazioni: new Headers(h), corpo: null });

describe("intervalli pubblicati", () => {
  it("elenco congelato della revisione 2.1 (sette voci)", () => {
    expect(GARMIN_PUSH_CIDR).toEqual([
      "204.77.162.0/23", "204.77.163.0/24", "98.199.124.0/23", "185.132.79.0/24",
      "208.65.206.0/23", "185.207.94.0/23", "198.233.176.0/24",
    ]);
  });

  it.each([
    ["204.77.162.0", "204.77.162.0/23", true],
    ["204.77.163.255", "204.77.162.0/23", true],
    ["204.77.164.0", "204.77.162.0/23", false],
    ["204.77.161.255", "204.77.162.0/23", false],
    ["198.233.176.17", "198.233.176.0/24", true],
    ["198.233.177.1", "198.233.176.0/24", false],
    ["98.199.125.200", "98.199.124.0/23", true],
    ["1.2.3.4", "0.0.0.0/0", true],
  ])("%s in %s = %s", (ip, cidr, atteso) => {
    expect(ipv4InCidr(ip, cidr)).toBe(atteso);
  });

  it.each(["", "256.1.1.1", "1.2.3", "1.2.3.4.5", "01.2.3.4", "1.2.3.-4", " 1.2.3.4", "::1", "::ffff:204.77.162.10", "a.b.c.d"])(
    "indirizzo non valido %j: mai dentro",
    (ip) => {
      expect(ipv4InCidr(ip, "0.0.0.0/0")).toBe(false);
    },
  );
});

describe("verificatoreReteGarmin", () => {
  it("non richiede il corpo", () => {
    expect(v.richiedeCorpo).toBe(false);
    expect(v.meccanismo).toBe("rete_garmin_pubblicata");
  });

  it.each(["204.77.162.10", "204.77.163.244", "98.199.124.1", "185.132.79.9", "208.65.207.250", "185.207.95.3", "198.233.176.200"])(
    "IP %s dentro gli intervalli: ok",
    async (ip) => {
      expect(await verifica({ "x-vercel-forwarded-for": ip })).toEqual({ ok: true });
    },
  );

  it("client ID presente e uguale: ok", async () => {
    expect(await verifica({ "x-vercel-forwarded-for": "204.77.162.10", "garmin-client-id": CLIENT })).toEqual({ ok: true });
  });

  it("client ID presente e diverso: mittente_non_valido", async () => {
    expect(await verifica({ "x-vercel-forwarded-for": "204.77.162.10", "garmin-client-id": "altro" }))
      .toEqual({ ok: false, motivo: "mittente_non_valido" });
  });

  it.each(["8.8.8.8", "204.77.164.1", "10.0.0.1", "127.0.0.1"])("IP %s fuori: mittente_non_valido", async (ip) => {
    expect(await verifica({ "x-vercel-forwarded-for": ip })).toEqual({ ok: false, motivo: "mittente_non_valido" });
  });

  it("solo x-forwarded-for falsificato dal client, senza l'header di Vercel: non verificabile", async () => {
    expect(await verifica({ "x-forwarded-for": "204.77.162.10", "x-real-ip": "204.77.162.10" }))
      .toEqual({ ok: false, motivo: "mittente_non_verificabile" });
  });

  it.each(["204.77.162.10, 8.8.8.8", "8.8.8.8,204.77.162.10", "", "  ", "2001:db8::1", "::ffff:204.77.162.10"])(
    "header di Vercel anomalo %j: rifiutato",
    async (valore) => {
      const r = await verifica({ "x-vercel-forwarded-for": valore });
      expect(r.ok).toBe(false);
    },
  );
});

describe("verificatore di produzione", () => {
  it("senza client ID configurato resta NESSUN_VERIFICATORE", () => {
    expect(verificatoreDiProduzione(null)).toBe(NESSUN_VERIFICATORE);
    expect(verificatoreDiProduzione("")).toBe(NESSUN_VERIFICATORE);
  });
  it("con client ID e' il verificatore di rete Garmin", () => {
    expect(verificatoreDiProduzione(CLIENT).meccanismo).toBe("rete_garmin_pubblicata");
  });
});
