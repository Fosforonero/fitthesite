/**
 * GARMIN-01: suite di contratto contro il deposito IN MEMORIA (non prova la
 * persistenza: vedi deposito.pg.test.ts per il database isolato).
 */
import { contrattoDeposito } from "./deposito.contratto";
import { DepositoMemoria } from "./deposito-memoria";

contrattoDeposito("memoria (non persistente)", async () => {
  const d = new DepositoMemoria();
  return {
    deposito: d,
    nuovoUtente: async () => crypto.randomUUID(),
    segnaCancellazione: async (u, richiestaIl) => { d.cancellazioniRichieste.set(u, richiestaIl); },
  };
});
