/**
 * GARMIN-01: suite di CONTRATTO del deposito, eseguita sia contro il deposito
 * in memoria sia contro il deposito SQL su container isolato. Lega le due
 * implementazioni: se la memoria divergesse dalle funzioni SQL, la stessa
 * prova sarebbe verde da una parte e rossa dall'altra.
 */
import { describe, expect, it } from "vitest";

import { sha256Hex } from "./cripto";
import type { DepositoGarmin, NuoviToken } from "./deposito";

export type Banco = {
  deposito: DepositoGarmin;
  nuovoUtente: () => Promise<string>;
  /** Simula l'upsert di privacy_consents.data_deletion_requested_at con l'ora indicata. */
  segnaCancellazione: (u: string, richiestaIl: Date) => Promise<void>;
};

const T0 = new Date("2026-10-27T09:00:00.000Z");
const piu = (s: number) => new Date(T0.getTime() + s * 1000);
let n = 0;
const unico = (p: string) => `${p}-${process.pid}-${Date.now()}-${++n}`;
const hash = (p: string) => sha256Hex(unico(p));

function token(etichetta: string, oraS = 0): NuoviToken {
  return {
    accessCifrato: `v1.k1.cifrato-access-${etichetta}`, refreshCifrato: `v1.k1.cifrato-refresh-${etichetta}`,
    chiaveId: "k1", accessScadeIl: piu(oraS + 86400), accessDurataS: 86400, refreshScadeIl: piu(oraS + 7775998),
  };
}

async function collegato(b: Banco, garminId = unico("garmin")) {
  const u = await b.nuovoUtente();
  const r = await b.deposito.connAttiva(u, garminId, "0123456789abcdef", token(u), ["HEALTH_EXPORT"], T0);
  expect(r).toMatchObject({ esito: "ok", generazione: 1 });
  return { u, garminId };
}

export function contrattoDeposito(nome: string, crea: () => Promise<Banco>, salta = false) {
  describe.skipIf(salta)(`contratto del deposito: ${nome}`, () => {
    it("avvio, callback monouso, superamento e scadenza", async () => {
      const b = await crea();
      const u = await b.nuovoUtente();
      const s1 = hash("state"), s2 = hash("state");
      expect(await b.deposito.txAvvia(u, s1, "v1.k1.verifier-1", T0, 600)).toMatchObject({ esito: "ok" });
      expect(await b.deposito.txAvvia(u, s2, "v1.k1.verifier-2", T0, 600)).toMatchObject({ esito: "ok" });
      expect(await b.deposito.txCallback(s1, "autorizzata", "v1.k1.codice", hash("r"), piu(1), 300)).toBe("gia_usata");
      expect(await b.deposito.txCallback(hash("ignoto"), "autorizzata", "c", hash("r"), piu(1), 300)).toBe("sconosciuta");
      expect(await b.deposito.txCallback(s2, "autorizzata", "v1.k1.codice", hash("r"), piu(1), 300)).toBe("autorizzata");
      expect(await b.deposito.txCallback(s2, "autorizzata", "v1.k1.codice", hash("r"), piu(2), 300)).toBe("gia_usata");
      const s3 = hash("state");
      await b.deposito.txAvvia(u, s3, "v1.k1.verifier-3", T0, 600);
      expect(await b.deposito.txCallback(s3, "autorizzata", "c", hash("r"), piu(601), 300)).toBe("scaduta");
      const s4 = hash("state");
      await b.deposito.txAvvia(u, s4, "v1.k1.verifier-4", T0, 600);
      expect(await b.deposito.txCallback(s4, "rifiutata", null, null, piu(5), 300)).toBe("rifiutata");
      expect((await b.deposito.connLeggi(u, piu(6))).transazioneScadeIl).toBeNull();
    });

    it("reclamo: una volta sola, solo dal proprietario, entro la scadenza", async () => {
      const b = await crea();
      const a = await b.nuovoUtente();
      const altro = await b.nuovoUtente();
      const prepara = async (ritorno: string) => {
        const s = hash("state");
        await b.deposito.txAvvia(a, s, "v1.k1.verifier-a", T0, 600);
        expect(await b.deposito.txCallback(s, "autorizzata", "v1.k1.codice-a", ritorno, piu(10), 300)).toBe("autorizzata");
      };
      const r1 = hash("ritorno");
      await prepara(r1);
      expect(await b.deposito.txReclama(altro, r1, piu(20))).toEqual({ esito: "altro_utente" });
      expect(await b.deposito.txReclama(a, r1, piu(21))).toEqual({ esito: "gia_usata" });

      const r2 = hash("ritorno");
      await prepara(r2);
      const ok = await b.deposito.txReclama(a, r2, piu(20));
      expect(ok).toMatchObject({ esito: "ok", verifierCifrato: "v1.k1.verifier-a", codiceCifrato: "v1.k1.codice-a" });
      expect(await b.deposito.txReclama(a, r2, piu(21))).toEqual({ esito: "gia_usata" });

      const r3 = hash("ritorno");
      await prepara(r3);
      expect(await b.deposito.txReclama(a, r3, piu(311))).toEqual({ esito: "scaduta" });

      const r4 = hash("ritorno");
      await prepara(r4);
      expect(await b.deposito.txAnnulla(a, piu(30))).toBe(1);
      expect(await b.deposito.txReclama(a, r4, piu(31))).toEqual({ esito: "superata" });
      expect(await b.deposito.txReclama(a, hash("mai"), piu(31))).toEqual({ esito: "sconosciuta" });
    });

    it("attivazione: un account Garmin per un solo utente; stato senza segreti; isolamento A/B", async () => {
      const b = await crea();
      const { u: a, garminId } = await collegato(b);
      const intruso = await b.nuovoUtente();
      expect(await b.deposito.connAttiva(intruso, garminId, "0123456789abcdef", token("x"), [], T0))
        .toEqual({ esito: "account_garmin_gia_collegato" });
      expect(await b.deposito.connAttiva(a, unico("garmin"), "0123456789abcdef", token("y"), [], T0))
        .toEqual({ esito: "gia_collegato" });
      expect(await b.deposito.txAvvia(a, hash("s"), "v", T0, 600)).toEqual({ esito: "gia_collegato" });
      const stato = await b.deposito.connLeggi(a, T0);
      expect(stato.riga).toMatchObject({ stato: "attiva", generazione: 1, permessi: ["HEALTH_EXPORT"], accountRef: "0123456789abcdef" });
      expect(JSON.stringify(stato)).not.toContain("cifrato-");
      expect(JSON.stringify(stato)).not.toContain(garminId);
      expect((await b.deposito.connLeggi(intruso, T0)).riga).toBeNull();
      expect(await b.deposito.tokenLeggi(intruso)).toBeNull();
    });

    it("rinnovo: lease esclusiva, scadenza della lease, conferma atomica, revoca", async () => {
      const b = await crea();
      const { u } = await collegato(b);
      const l1 = crypto.randomUUID(), l2 = crypto.randomUUID(), l3 = crypto.randomUUID();
      const acq = await b.deposito.rinnovoAcquisisci(u, l1, T0, 60);
      expect(acq).toMatchObject({ esito: "ok", versioneToken: 1, refreshCifrato: `v1.k1.cifrato-refresh-${u}` });
      expect(await b.deposito.rinnovoAcquisisci(u, l2, piu(30), 60)).toEqual({ esito: "occupato" });
      expect(await b.deposito.rinnovoAcquisisci(u, l2, piu(61), 60)).toMatchObject({ esito: "ok" });
      expect(await b.deposito.rinnovoConferma(u, l1, 1, token("tardivo"), piu(62))).toBe("lease_persa");
      expect(await b.deposito.rinnovoConferma(u, l2, 1, token("nuovo", 62), piu(62))).toBe("ok");
      const t = await b.deposito.tokenLeggi(u);
      expect(t).toMatchObject({ versioneToken: 2, accessCifrato: "v1.k1.cifrato-access-nuovo" });
      expect(await b.deposito.rinnovoAcquisisci(u, l3, piu(63), 60)).toMatchObject({ esito: "ok", versioneToken: 2 });
      expect(await b.deposito.rinnovoRilascia(u, l3, true, "riautorizzazione_necessaria", piu(64))).toBe("ok");
      const dopo = await b.deposito.tokenLeggi(u);
      expect(dopo).toMatchObject({ stato: "revocata", accessCifrato: null });
      expect(await b.deposito.rinnovoAcquisisci(u, crypto.randomUUID(), piu(65), 60)).toEqual({ esito: "non_attiva" });
      expect(await b.deposito.permessiAggiorna(u, 1, [], piu(66))).toBe("non_attiva");
    });

    it("scollegamento: in corso, incerto, riprova, chiuso; l'ID Garmin torna libero", async () => {
      const b = await crea();
      const { u, garminId } = await collegato(b);
      expect(await b.deposito.scollegaInizia(u, T0, 60)).toEqual({ esito: "ok", generazione: 1, tentativo: 1 });
      expect(await b.deposito.scollegaInizia(u, piu(10), 60)).toEqual({ esito: "gia_in_corso" });
      expect(await b.deposito.txAvvia(u, hash("s"), "v", piu(11), 600)).toEqual({ esito: "scollegamento_in_sospeso" });
      expect(await b.deposito.scollegaEsito(u, 1, "incerta", "revoca_remota_incerta", piu(12))).toBe("ok");
      expect((await b.deposito.tokenLeggi(u))?.accessCifrato).not.toBeNull();
      expect(await b.deposito.scollegaInizia(u, piu(13), 60)).toEqual({ esito: "ok", generazione: 1, tentativo: 2 });
      expect(await b.deposito.scollegaEsito(u, 0, "confermata", null, piu(14))).toBe("superata");
      expect(await b.deposito.scollegaEsito(u, 1, "confermata", null, piu(14))).toBe("ok");
      expect(await b.deposito.tokenLeggi(u)).toMatchObject({ stato: "chiusa", generazione: 2, accessCifrato: null });
      expect(await b.deposito.scollegaInizia(u, piu(15), 60)).toEqual({ esito: "nessuna_connessione" });
      const altro = await b.nuovoUtente();
      expect(await b.deposito.connAttiva(altro, garminId, "fedcba9876543210", token("altro"), [], piu(16)))
        .toMatchObject({ esito: "ok" });
    });

    it("rinnovo programmato (27/11): elenca solo le ATTIVE con refresh entro la soglia (scaduti compresi), senza lease viva", async () => {
      const b = await crea();
      const soglia = 14 * 86400;
      // Tutte collegate a T0: refresh a T0 + 7775998 s (circa 90 giorni).
      const { u: dentro } = await collegato(b);
      const { u: occupata } = await collegato(b);
      const { u: revocata } = await collegato(b);
      const { u: scollegando } = await collegato(b);
      const fuori = await b.nuovoUtente();
      // Collegata 30 giorni dopo: refresh ancora lontano alla data del controllo.
      expect(await b.deposito.connAttiva(fuori, unico("garmin"), "0123456789abcdef", token(fuori, 30 * 86400),
        [], piu(30 * 86400))).toMatchObject({ esito: "ok" });
      const ora = piu(80 * 86400);
      expect(await b.deposito.rinnovoAcquisisci(occupata, crypto.randomUUID(), ora, 60)).toMatchObject({ esito: "ok" });
      const l = crypto.randomUUID();
      await b.deposito.rinnovoAcquisisci(revocata, l, piu(10), 60);
      expect(await b.deposito.rinnovoRilascia(revocata, l, true, "riautorizzazione_necessaria", piu(11))).toBe("ok");
      expect(await b.deposito.scollegaInizia(scollegando, piu(12), 60)).toMatchObject({ esito: "ok" });

      const elenco = await b.deposito.rinnoviInScadenza(ora, soglia, 1000);
      expect(elenco).toContain(dentro);
      expect(elenco).not.toContain(occupata);
      expect(elenco).not.toContain(revocata);
      expect(elenco).not.toContain(scollegando);
      expect(elenco).not.toContain(fuori);
      // Lease scaduta: torna in elenco. Refresh gia' scaduto: in elenco (va chiuso, senza chiamate).
      expect(await b.deposito.rinnoviInScadenza(piu(80 * 86400 + 61), soglia, 1000)).toContain(occupata);
      expect(await b.deposito.rinnoviInScadenza(piu(100 * 86400), soglia, 1000)).toContain(dentro);
      // Prima della soglia: nessuno dei collegati a T0.
      expect(await b.deposito.rinnoviInScadenza(piu(60 * 86400), soglia, 1000)).not.toContain(dentro);
      expect(await b.deposito.rinnoviInScadenza(ora, soglia, 0)).toEqual([]);
    });

    it("cancellazione account: elenca solo chi ha richiesto e ha una connessione non chiusa, con l'ora della richiesta", async () => {
      const b = await crea();
      const { u: a } = await collegato(b);
      const { u: c } = await collegato(b);
      const { u: prima } = await collegato(b);
      const senza = await b.nuovoUtente();
      await b.segnaCancellazione(a, piu(3600));
      await b.segnaCancellazione(prima, piu(60));
      await b.segnaCancellazione(senza, piu(3600));
      const elenco = await b.deposito.cancellazioniDaRevocare(1000);
      const utenti = elenco.map((e) => e.userId);
      expect(utenti).toContain(a);
      expect(utenti).not.toContain(c);
      expect(utenti).not.toContain(senza);
      // Revisione R2 (27/11 notte): l'ora della richiesta esce dal deposito (la
      // scadenza della coda parte da li'), e l'elenco e' in ordine di richiesta.
      expect(elenco.find((e) => e.userId === a)?.richiestaIl.getTime()).toBe(piu(3600).getTime());
      expect(elenco.find((e) => e.userId === prima)?.richiestaIl.getTime()).toBe(piu(60).getTime());
      expect(utenti.indexOf(prima)).toBeLessThan(utenti.indexOf(a));
    });
  });
}
