/**
 * StoreSupabase: forma delle istruzioni condizionali (senza database).
 * Un costruttore di query finto registra filtri e corpo: la prova fissa che
 * l'aggiornamento della lettura e dello scollegamento e' UN SOLO UPDATE
 * condizionato a proprietario, generazione e stato, con RETURNING, e che non
 * scrive campi non richiesti (niente upsert della riga intera).
 */
import { describe, expect, it } from "vitest";

import { StoreSupabase, inColonne } from "./store-supabase";

type Registro = { tabella: string; op: string; corpo?: unknown; filtri: Array<[string, string, unknown]>; select?: string };

function clienteFinto(righeTornate: unknown[]) {
  const registro: Registro[] = [];
  const cliente = {
    from(tabella: string) {
      const r: Registro = { tabella, op: "", filtri: [] };
      registro.push(r);
      const q = {
        update(corpo: unknown) { r.op = "update"; r.corpo = corpo; return q; },
        delete() { r.op = "delete"; return q; },
        lt(c: string, v: unknown) { r.filtri.push(["lt", c, v]); return q; },
        upsert(corpo: unknown) { r.op = "upsert"; r.corpo = corpo; return q; },
        eq(c: string, v: unknown) { r.filtri.push(["eq", c, v]); return q; },
        select(s: string) { r.select = s; return q; },
        then(ok: (v: { data: unknown; error: null }) => unknown) {
          return Promise.resolve({ data: righeTornate, error: null }).then(ok);
        },
      };
      return q;
    },
  };
  return { cliente, registro };
}

describe("StoreSupabase.aggiornaSeInvariata", () => {
  it("un solo UPDATE con user_id, generazione e stato, RETURNING, solo i campi passati", async () => {
    const { cliente, registro } = clienteFinto([{ user_id: "u" }]);
    const s = new StoreSupabase(cliente);
    const ok = await s.aggiornaSeInvariata("u", { generazione: 3, stato: "collegato" }, {
      ultimoTentativoIl: "2026-11-11T08:00:00.000Z",
      ultimoErrore: null,
    });
    expect(ok).toBe(true);
    expect(registro).toHaveLength(1);
    const r = registro[0];
    expect(r.tabella).toBe("polar_connessioni");
    expect(r.op).toBe("update");
    expect(r.filtri).toEqual([
      ["eq", "user_id", "u"],
      ["eq", "generazione", 3],
      ["eq", "stato", "collegato"],
    ]);
    expect(r.select).toBe("user_id");
    const corpo = r.corpo as Record<string, unknown>;
    expect(Object.keys(corpo).sort()).toEqual(["aggiornato_il", "ultimo_errore", "ultimo_tentativo_il"]);
    expect(corpo).not.toHaveProperty("token_cifrato");
    expect(corpo).not.toHaveProperty("stato");
  });

  it("nessuna riga tornata = la riga e' cambiata: false", async () => {
    const { cliente } = clienteFinto([]);
    const s = new StoreSupabase(cliente);
    expect(await s.aggiornaSeInvariata("u", { generazione: 1, stato: "collegato" }, { ultimoErrore: "polar_rete" })).toBe(false);
  });

  it("inColonne: un null esplicito si scrive (cancella il token), un campo assente no", () => {
    const c = inColonne({ tokenCifrato: null, stato: "non_collegato" });
    expect(c).toHaveProperty("token_cifrato", null);
    expect(c).toHaveProperty("stato", "non_collegato");
    expect(c).not.toHaveProperty("polar_user_id_cifrato");
  });
});

describe("StoreSupabase.cancellaRevocheScadute (tetto di durata, 1/12)", () => {
  it("una sola DELETE sulla coda, filtro creata_il < istante, RETURNING id; conta le righe tornate", async () => {
    const { cliente, registro } = clienteFinto([{ id: "a" }, { id: "b" }]);
    const s = new StoreSupabase(cliente);
    const n = await s.cancellaRevocheScadute(new Date("2026-11-25T06:30:00Z"));
    expect(n).toBe(2);
    expect(registro).toHaveLength(1);
    expect(registro[0]).toMatchObject({ tabella: "polar_revoche_pendenti", op: "delete", select: "id" });
    expect(registro[0].filtri).toEqual([["lt", "creata_il", "2026-11-25T06:30:00.000Z"]]);
  });

  it("nessuna riga tornata: 0", async () => {
    const { cliente } = clienteFinto([]);
    expect(await new StoreSupabase(cliente).cancellaRevocheScadute(new Date())).toBe(0);
  });
});
