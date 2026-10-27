/**
 * GARMIN-02: deposito dell'ingestione. Involucro sottile sulle funzioni della
 * migrazione 20261027180000_garmin_ingestione.sql: atomicita', lease, ordine
 * dei lock e regole di versione stanno li'. L'esecutore e' lo stesso
 * dell'Incremento A (service_role in produzione, psql nel banco isolato).
 */
import type { EsecutoreRpc } from "../deposito";
import type { Normalizzata, TipoNotifica } from "./normalizza";
import { isTipoNotifica } from "./normalizza";

export type VoceDaRicevere = { garminUserId: string; corpo: unknown };

export type EsitoRicevi = {
  esito: "accodata" | "duplicata";
  ricevutaId: number;
  accodate: number;
  scartate: Record<string, number>;
};

export type VocePresa = { id: number; tipo: TipoNotifica; corpo: unknown; tentativi: number };

export type EsitoApplica =
  | { esito: "ok"; stato: "elaborata" | "scartata" | "in_coda"; decisione: string; applicata: boolean }
  | { esito: "lease_persa" };

export type PoliticaConservazione = { metadatiS: number; erroriS: number; alternativeS: number };

export type RigaDato = {
  id: string;
  tipo: "dailies" | "sleeps" | "activities";
  generazione: number;
  inizioS: number;
  fineS: number;
  offsetS: number | null;
  dataFonte: string | null;
  dataRiferimento: string;
  dati: Record<string, unknown>;
  inConflitto: boolean;
  alternative: number;
  genitoreId: string | null;
  creatoIl: Date;
  aggiornatoIl: Date;
};

export interface DepositoIngestione {
  ricevi(tipo: TipoNotifica, hash: string, dimensione: number, voci: VoceDaRicevere[],
    scartate: Record<string, number>, ora: Date): Promise<EsitoRicevi>;
  prendi(lease: string, ora: Date, leaseS: number, limite: number, maxTentativi: number):
    Promise<{ voci: VocePresa[]; esaurite: number }>;
  applica(voceId: number, lease: string, ora: Date, norm: Normalizzata): Promise<EsitoApplica>;
  fallisci(voceId: number, lease: string, ora: Date, errore: string, ritardoS: number,
    maxTentativi: number): Promise<"ok" | "lease_persa">;
  pulisci(ora: Date, p: PoliticaConservazione): Promise<Record<string, number>>;
}

export interface DepositoLetturaDati {
  leggiDati(owner: string, dal: string, al: string): Promise<RigaDato[]>;
}

type J = Record<string, unknown>;

function obj(v: unknown): J {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("deposito_risposta_non_valida");
  return v as J;
}
function intero(v: unknown): number {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new Error("deposito_numero_non_valido");
  return v;
}
function conteggi(v: unknown): Record<string, number> {
  const o = obj(v ?? {});
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(o)) out[k] = intero(n);
  return out;
}
function data(v: unknown): Date {
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new Error("deposito_data_non_valida");
  return d;
}
const iso = (d: Date) => d.toISOString();

const STATI_APPLICA = new Set(["elaborata", "scartata", "in_coda"]);
const TIPI_RIEPILOGO = new Set(["dailies", "sleeps", "activities"]);

export class DepositoIngestioneSql implements DepositoIngestione, DepositoLetturaDati {
  constructor(private readonly rpc: EsecutoreRpc) {}

  private async chiama(fn: string, args: Record<string, unknown>): Promise<J> {
    return obj(await this.rpc(fn, args));
  }

  async ricevi(tipo: TipoNotifica, hash: string, dimensione: number, voci: VoceDaRicevere[],
    scartate: Record<string, number>, ora: Date): Promise<EsitoRicevi> {
    const j = await this.chiama("garmin_ing_ricevi", {
      p_tipo: tipo, p_hash: hash, p_dimensione: dimensione,
      p_voci: voci.map((v) => ({ garmin_user_id: v.garminUserId, corpo: v.corpo })),
      p_scartate: scartate, p_ora: iso(ora),
    });
    if (j.esito !== "accodata" && j.esito !== "duplicata") throw new Error("deposito_esito_inatteso");
    return { esito: j.esito, ricevutaId: intero(j.ricevuta_id), accodate: intero(j.accodate),
      scartate: conteggi(j.scartate) };
  }

  async prendi(lease: string, ora: Date, leaseS: number, limite: number, maxTentativi: number) {
    const j = await this.chiama("garmin_ing_prendi", {
      p_lease: lease, p_ora: iso(ora), p_lease_s: leaseS, p_limite: limite, p_max_tentativi: maxTentativi,
    });
    if (!Array.isArray(j.voci)) throw new Error("deposito_risposta_non_valida");
    const voci: VocePresa[] = j.voci.map((x) => {
      const v = obj(x);
      if (!isTipoNotifica(v.tipo)) throw new Error("deposito_tipo_non_valido");
      return { id: intero(v.id), tipo: v.tipo, corpo: v.corpo ?? null, tentativi: intero(v.tentativi) };
    });
    return { voci, esaurite: intero(j.esaurite) };
  }

  async applica(voceId: number, lease: string, ora: Date, norm: Normalizzata): Promise<EsitoApplica> {
    const j = await this.chiama("garmin_ing_applica", {
      p_voce_id: voceId, p_lease: lease, p_ora: iso(ora), p_norm: norm,
    });
    if (j.esito === "lease_persa") return { esito: "lease_persa" };
    if (j.esito !== "ok" || typeof j.stato !== "string" || !STATI_APPLICA.has(j.stato)
      || typeof j.decisione !== "string" || typeof j.applicata !== "boolean") {
      throw new Error("deposito_esito_inatteso");
    }
    return { esito: "ok", stato: j.stato as "elaborata" | "scartata" | "in_coda",
      decisione: j.decisione, applicata: j.applicata };
  }

  async fallisci(voceId: number, lease: string, ora: Date, errore: string, ritardoS: number,
    maxTentativi: number): Promise<"ok" | "lease_persa"> {
    const j = await this.chiama("garmin_ing_fallisci", {
      p_voce_id: voceId, p_lease: lease, p_ora: iso(ora), p_errore: errore,
      p_ritardo_s: ritardoS, p_max_tentativi: maxTentativi,
    });
    if (j.esito === "ok") return "ok";
    if (j.esito === "lease_persa") return "lease_persa";
    throw new Error("deposito_esito_inatteso");
  }

  async pulisci(ora: Date, p: PoliticaConservazione) {
    const j = await this.chiama("garmin_ing_pulisci", {
      p_ora: iso(ora), p_metadati_s: p.metadatiS, p_errori_s: p.erroriS, p_alternative_s: p.alternativeS,
    });
    const { esito: _e, ...resto } = j;
    return conteggi(resto);
  }

  async leggiDati(owner: string, dal: string, al: string): Promise<RigaDato[]> {
    const j = await this.chiama("garmin_dati_leggi", { p_owner: owner, p_dal: dal, p_al: al });
    if (!Array.isArray(j.riepiloghi)) throw new Error("deposito_risposta_non_valida");
    return j.riepiloghi.map((x) => {
      const r = obj(x);
      if (typeof r.id !== "string" || typeof r.tipo !== "string" || !TIPI_RIEPILOGO.has(r.tipo)) {
        throw new Error("deposito_riga_non_valida");
      }
      return {
        id: r.id,
        tipo: r.tipo as RigaDato["tipo"],
        generazione: intero(r.generazione),
        inizioS: intero(r.inizio_s),
        fineS: intero(r.fine_s),
        offsetS: r.offset_s === null ? null : intero(r.offset_s),
        dataFonte: typeof r.data_fonte === "string" ? r.data_fonte : null,
        dataRiferimento: String(r.data_riferimento),
        dati: obj(r.dati),
        inConflitto: r.in_conflitto === true,
        alternative: intero(r.alternative),
        genitoreId: typeof r.genitore_id === "string" ? r.genitore_id : null,
        creatoIl: data(r.creato_il),
        aggiornatoIl: data(r.aggiornato_il),
      };
    });
  }
}
