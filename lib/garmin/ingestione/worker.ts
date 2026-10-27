/**
 * GARMIN-02: turno del worker di ingestione.
 *
 * Un turno: prende fino a `limite` voci con una lease nel database (SKIP
 * LOCKED), le normalizza e applica ciascuna in una propria transazione. Ogni
 * stato sta nel database: un worker che muore a meta' lascia voci con lease
 * che scade, e il turno successivo (di qualunque istanza) le riprende. Due
 * turni concorrenti non prendono la stessa voce; due voci dello stesso utente
 * si serializzano sul lock della connessione, e l'esito non dipende
 * dall'ordine di elaborazione ma dall'ordine d'arrivo delle voci.
 *
 * Questo modulo prova il NUCLEO. Non e' un servizio: come e dove girera' e'
 * descritto nel contratto v1.1 (§ worker). Nessun cron, coda o servizio nuovo
 * viene attivato da questo codice.
 */
import { logGarmin } from "../registro";
import type { DepositoIngestione, PoliticaConservazione } from "./deposito-ingestione";
import { normalizzaVoce } from "./normalizza";

export const POLITICA_WORKER = {
  /** Piu' lunga del tempo che serve a un turno per una voce. */
  leaseS: 120,
  limite: 25,
  maxTentativi: 8,
  /** Attesa prima del tentativo n (1-based): 30 s ... 4 h. */
  ritardiS: [30, 60, 300, 900, 1800, 3600, 7200, 14_400],
} as const;

/** PROPOSTA di conservazione minima (da approvare). */
export const POLITICA_CONSERVAZIONE: PoliticaConservazione = {
  metadatiS: 30 * 86_400,
  erroriS: 7 * 86_400,
  alternativeS: 30 * 86_400,
};

export type DipendenzeWorker = {
  deposito: DepositoIngestione;
  ora: () => Date;
  uuid: () => string;
};

export type ContiTurno = {
  prese: number;
  esaurite: number;
  applicate: number;
  elaborate: number;
  scartate: number;
  rinviate: number;
  lease_perse: number;
  errori: number;
  decisioni: Record<string, number>;
};

export function ritardoTentativo(tentativi: number): number {
  const r = POLITICA_WORKER.ritardiS;
  return r[Math.min(Math.max(tentativi, 1), r.length) - 1];
}

export async function eseguiTurno(
  d: DipendenzeWorker,
  opz: { limite?: number; leaseS?: number; maxTentativi?: number } = {},
): Promise<ContiTurno> {
  const limite = opz.limite ?? POLITICA_WORKER.limite;
  const leaseS = opz.leaseS ?? POLITICA_WORKER.leaseS;
  const maxTentativi = opz.maxTentativi ?? POLITICA_WORKER.maxTentativi;
  const lease = d.uuid();
  const conti: ContiTurno = {
    prese: 0, esaurite: 0, applicate: 0, elaborate: 0, scartate: 0, rinviate: 0,
    lease_perse: 0, errori: 0, decisioni: {},
  };

  const { voci, esaurite } = await d.deposito.prendi(lease, d.ora(), leaseS, limite, maxTentativi);
  conti.prese = voci.length;
  conti.esaurite = esaurite;

  for (const v of voci) {
    try {
      const norm = normalizzaVoce(v.tipo, v.corpo);
      const r = await d.deposito.applica(v.id, lease, d.ora(), norm);
      if (r.esito === "lease_persa") {
        conti.lease_perse += 1;
        continue;
      }
      conti.decisioni[r.decisione] = (conti.decisioni[r.decisione] ?? 0) + 1;
      if (r.applicata) conti.applicate += 1;
      if (r.stato === "elaborata") conti.elaborate += 1;
      else if (r.stato === "scartata") conti.scartate += 1;
      else conti.rinviate += 1;
    } catch {
      conti.errori += 1;
      try {
        await d.deposito.fallisci(v.id, lease, d.ora(), "errore_elaborazione",
          ritardoTentativo(v.tentativi), maxTentativi);
      } catch {
        // La lease scadra' e la voce tornera' disponibile: niente stato in memoria.
      }
    }
  }

  const { decisioni, ...numeri } = conti;
  logGarmin("turno_ingestione", { ...numeri, decisioni_distinte: Object.keys(decisioni).length });
  return conti;
}

/** Ripete i turni finche' ci sono voci pronte (runner locale e test). */
export async function eseguiFinoAEsaurimento(d: DipendenzeWorker, maxTurni = 20): Promise<ContiTurno[]> {
  const turni: ContiTurno[] = [];
  for (let i = 0; i < maxTurni; i += 1) {
    const t = await eseguiTurno(d);
    turni.push(t);
    if (t.prese === 0) break;
  }
  return turni;
}

export async function pulisciIngestione(d: DipendenzeWorker, p: PoliticaConservazione = POLITICA_CONSERVAZIONE) {
  const r = await d.deposito.pulisci(d.ora(), p);
  logGarmin("pulizia_ingestione", r);
  return r;
}
