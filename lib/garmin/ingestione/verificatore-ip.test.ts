/**
 * 193: verificatore del mittente per rete di provenienza pubblicata da Garmin
 * (Health API 2.1 e Activity API 2.1, §4 Push Service, revisione del
 * 30/10/2026: elenco di intervalli IP e ritentativi orari fino a 7 giorni).
 *
 * Rinforzo del 23/11 sera. L'indirizzo valido e' quello di `x-forwarded-for`:
 * la documentazione Vercel («Request headers») dice che Vercel SOVRASCRIVE
 * questo header e non inoltra gli IP esterni, per impedire la falsificazione.
 * Di `x-vercel-forwarded-for` la stessa pagina dice solo che e' «identical to
 * x-forwarded-for», senza dichiarare la sovrascrittura: per questo deve
 * essere PRESENTE e IDENTICO, ma da solo non basta. Senza uno dei due header
 * la richiesta non e' passata da Vercel e viene rifiutata. Valori multipli,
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
/** Esito completo, con la diagnosi del client ID. */
const verificaCompleta = (h: Record<string, string>) => v.verifica({ intestazioni: new Headers(h), corpo: null });
/** Esito senza la diagnosi del client ID (provata a parte, in fondo). */
const verifica = async (h: Record<string, string>) => {
  const { clientId: _diagnosi, ...resto } = (await verificaCompleta(h)) as Record<string, unknown>;
  return resto;
};
/** Come arriva una richiesta passata da Vercel: i due header, uguali. */
const daVercel = (ip: string, altri: Record<string, string> = {}) =>
  ({ "x-forwarded-for": ip, "x-vercel-forwarded-for": ip, ...altri });

const IP_GARMIN = "204.77.162.10";
const IP_GARMIN_2 = "198.233.176.200";
const IP_ESTERNO = "8.8.8.8";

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
    "IP %s dentro gli intervalli, nei due header uguali: ok",
    async (ip) => {
      const r = await verifica(daVercel(ip));
      expect(r).toEqual({ ok: true, rete: GARMIN_PUSH_CIDR.findIndex((c) => ipv4InCidr(ip, c)) });
    },
  );

  it("client ID presente e uguale: ok", async () => {
    expect(await verifica(daVercel(IP_GARMIN, { "garmin-client-id": CLIENT }))).toEqual({ ok: true, rete: 0 });
  });

  it("client ID presente e diverso: mittente_non_valido", async () => {
    expect(await verifica(daVercel(IP_GARMIN, { "garmin-client-id": "altro" })))
      .toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "client_id_diverso" });
  });

  it.each(["8.8.8.8", "204.77.164.1", "10.0.0.1", "127.0.0.1"])("IP %s fuori, nei due header uguali: mittente_non_valido", async (ip) => {
    expect(await verifica(daVercel(ip))).toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "fuori_rete" });
  });

  it("senza nessun header d'indirizzo: non verificabile", async () => {
    expect(await verifica({})).toEqual({ ok: false, motivo: "mittente_non_verificabile", dettaglio: "header_assente" });
  });

  it("solo x-vercel-forwarded-for dalla rete Garmin, senza x-forwarded-for: non basta", async () => {
    // Il caso della revisione avversaria (punto 1): se Vercel inoltrasse un
    // x-vercel-forwarded-for scritto dal client, questo da solo non passa.
    expect(await verifica({ "x-vercel-forwarded-for": IP_GARMIN, "garmin-client-id": CLIENT }))
      .toEqual({ ok: false, motivo: "mittente_non_verificabile", dettaglio: "header_assente" });
  });

  it("solo x-forwarded-for dalla rete Garmin, senza x-vercel-forwarded-for: percorso non Vercel, rifiutato", async () => {
    expect(await verifica({ "x-forwarded-for": IP_GARMIN, "x-real-ip": IP_GARMIN, "garmin-client-id": CLIENT }))
      .toEqual({ ok: false, motivo: "mittente_non_verificabile", dettaglio: "header_vercel_assente" });
  });

  it("x-vercel-forwarded-for falsificato dal client (rete Garmin) e x-forwarded-for sovrascritto da Vercel (IP reale): discordanti", async () => {
    expect(await verifica({ "x-forwarded-for": IP_ESTERNO, "x-vercel-forwarded-for": IP_GARMIN, "garmin-client-id": CLIENT }))
      .toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "header_discordanti" });
  });

  it("due indirizzi Garmin diversi nei due header: discordanti", async () => {
    expect(await verifica({ "x-forwarded-for": IP_GARMIN, "x-vercel-forwarded-for": IP_GARMIN_2 }))
      .toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "header_discordanti" });
  });

  it.each([`${IP_GARMIN}, ${IP_ESTERNO}`, `${IP_ESTERNO}, ${IP_GARMIN}`, "", "  ", "2001:db8::1", `::ffff:${IP_GARMIN}`, "204.77.162.010"])(
    "x-vercel-forwarded-for anomalo %j con x-forwarded-for valido: rifiutato",
    async (valore) => {
      const r = await verifica({ "x-forwarded-for": IP_GARMIN, "x-vercel-forwarded-for": valore });
      expect(r).toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "header_discordanti" });
    },
  );

  it.each([`${IP_GARMIN}, ${IP_ESTERNO}`, `${IP_ESTERNO},${IP_GARMIN}`, "", "  ", "2001:db8::1", `::ffff:${IP_GARMIN}`, "204.77.162.010"])(
    "x-forwarded-for anomalo %j (anche se uguale all'altro header): indirizzo_non_valido",
    async (valore) => {
      expect(await verifica({ "x-forwarded-for": valore, "x-vercel-forwarded-for": valore }))
        .toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "indirizzo_non_valido" });
      expect(await verifica({ "x-forwarded-for": valore, "x-vercel-forwarded-for": IP_GARMIN }))
        .toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "indirizzo_non_valido" });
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

describe("diagnosi dell'esito, senza indirizzo (193, prova in produzione leggibile)", () => {
  // L'esito porta un codice di dettaglio e, se accettato, l'INDICE della rete
  // di appartenenza in GARMIN_PUSH_CIDR: mai l'indirizzo.
  it.each([
    ["204.77.162.10", 0], ["204.77.163.244", 0], ["98.199.124.1", 2], ["185.132.79.9", 3],
    ["208.65.207.250", 4], ["185.207.95.3", 5], ["198.233.176.200", 6],
  ] as const)("accettato %s: indice di rete %i", async (ip, indice) => {
    expect(await verifica(daVercel(ip))).toEqual({ ok: true, rete: indice });
  });

  it.each([
    [{}, "mittente_non_verificabile", "header_assente"],
    [{ "x-vercel-forwarded-for": IP_GARMIN }, "mittente_non_verificabile", "header_assente"],
    [{ "x-forwarded-for": IP_GARMIN, "x-real-ip": IP_GARMIN }, "mittente_non_verificabile", "header_vercel_assente"],
    [{ "x-forwarded-for": IP_ESTERNO, "x-vercel-forwarded-for": IP_GARMIN }, "mittente_non_valido", "header_discordanti"],
    [daVercel(`${IP_GARMIN}, ${IP_ESTERNO}`), "mittente_non_valido", "indirizzo_non_valido"],
    [daVercel(""), "mittente_non_valido", "indirizzo_non_valido"],
    [daVercel("2001:db8::1"), "mittente_non_valido", "indirizzo_non_valido"],
    [daVercel(IP_ESTERNO), "mittente_non_valido", "fuori_rete"],
    [daVercel(IP_GARMIN, { "garmin-client-id": "altro" }), "mittente_non_valido", "client_id_diverso"],
  ] as const)("rifiutato %j: %s / %s", async (h, motivo, dettaglio) => {
    const r = await verifica(h as Record<string, string>);
    expect(r).toEqual({ ok: false, motivo, dettaglio });
    expect(JSON.stringify(r)).not.toMatch(/\d+\.\d+|::|db8/);
  });

  it("NESSUN_VERIFICATORE: dettaglio nessun_verificatore", async () => {
    expect(await NESSUN_VERIFICATORE.verifica({ intestazioni: new Headers(), corpo: null }))
      .toEqual({ ok: false, motivo: "mittente_non_verificabile", dettaglio: "nessun_verificatore" });
  });
});

describe("garmin-client-id vuoto o di soli spazi: rifiutato come diverso", () => {
  // Uccide il mutante `dichiarato && ...` al posto di `dichiarato !== null &&`:
  // un header presente ma vuoto non e' un'assenza.
  it.each(["", "   ", "\t"])("garmin-client-id %j: client_id_diverso", async (valore) => {
    expect(await verifica(daVercel(IP_GARMIN, { "garmin-client-id": valore })))
      .toEqual({ ok: false, motivo: "mittente_non_valido", dettaglio: "client_id_diverso" });
  });
  it("garmin-client-id col nostro valore e spazi attorno: ok", async () => {
    expect(await verifica(daVercel(IP_GARMIN, { "garmin-client-id": `  ${CLIENT}  ` }))).toEqual({ ok: true, rete: 0 });
  });
});

describe("diagnosi del client ID nell'esito (presenza e uguaglianza, mai il valore)", () => {
  it.each([
    [{}, { presente: false, uguale: false }],
    [{ "garmin-client-id": CLIENT }, { presente: true, uguale: true }],
    [{ "garmin-client-id": "altro" }, { presente: true, uguale: false }],
    [{ "garmin-client-id": "" }, { presente: true, uguale: false }],
    [{ "garmin-client-id": "   " }, { presente: true, uguale: false }],
  ] as const)("accettato o rifiutato dalla rete Garmin con %j: %j", async (h, atteso) => {
    const r = await verificaCompleta(daVercel(IP_GARMIN, h as Record<string, string>));
    expect(r.clientId).toEqual(atteso);
    expect(JSON.stringify(r)).not.toContain(CLIENT);
    expect(JSON.stringify(r)).not.toContain("altro");
  });

  it.each([
    [{}, "header_assente"],
    [{ "x-forwarded-for": IP_GARMIN }, "header_vercel_assente"],
    [{ "x-forwarded-for": IP_ESTERNO, "x-vercel-forwarded-for": IP_GARMIN }, "header_discordanti"],
    [daVercel(IP_ESTERNO), "fuori_rete"],
  ] as const)("anche nei rifiuti prima del client ID (%j, %s) la diagnosi c'e'", async (h, dettaglio) => {
    const r = await verificaCompleta({ ...(h as Record<string, string>), "garmin-client-id": CLIENT });
    expect(r).toMatchObject({ ok: false, dettaglio, clientId: { presente: true, uguale: true } });
  });

  it("NESSUN_VERIFICATORE non porta diagnosi del client ID", async () => {
    const r = await NESSUN_VERIFICATORE.verifica({ intestazioni: new Headers({ "garmin-client-id": CLIENT }), corpo: null });
    expect(r).not.toHaveProperty("clientId");
  });
});
