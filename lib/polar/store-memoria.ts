/**
 * Archivio in memoria: SOLO prove. Stessa semantica delle operazioni atomiche
 * del contratto (codice sincrono: in JS un blocco senza await e' atomico).
 */
import type { StatoConnessione } from "./costanti";
import type {
  CampiConnessione,
  EsitoConsumo,
  EsitoTransizione,
  PolarStore,
  RigaConnessione,
  StatoTransazione,
} from "./store";

interface Tx {
  userId: string;
  stateHash: string;
  scadeIl: Date;
  stato: StatoTransazione;
  codiceCifrato: string | null;
  ritornoHash: string | null;
  validoFinoA: Date | null;
}

export class StoreMemoria implements PolarStore {
  readonly connessioni = new Map<string, RigaConnessione>();
  readonly transazioni: Tx[] = [];

  async leggiConnessione(userId: string): Promise<RigaConnessione | null> {
    const r = this.connessioni.get(userId);
    return r ? { ...r } : null;
  }
  async salvaConnessione(riga: RigaConnessione): Promise<void> {
    this.connessioni.set(riga.userId, { ...riga });
  }
  async aggiornaSeInvariata(
    userId: string,
    attesa: { generazione: number; stato: StatoConnessione },
    campi: CampiConnessione,
  ): Promise<boolean> {
    const r = this.connessioni.get(userId);
    if (!r || r.generazione !== attesa.generazione || r.stato !== attesa.stato) return false;
    this.connessioni.set(userId, { ...r, ...campi, userId });
    return true;
  }
  async eliminaConnessione(userId: string): Promise<void> {
    this.connessioni.delete(userId);
  }
  async accountPolarUsatoDaAltri(accountRef: string, userId: string): Promise<boolean> {
    for (const r of this.connessioni.values()) {
      if (r.userId !== userId && r.accountRef === accountRef && r.stato !== "revocato") return true;
    }
    return false;
  }

  async transazioneAperta(userId: string, adesso: Date): Promise<boolean> {
    return this.transazioni.some(
      (t) =>
        t.userId === userId &&
        (t.stato === "in_attesa" || t.stato === "autorizzata") &&
        adesso.getTime() < t.scadeIl.getTime(),
    );
  }

  async annullaAperte(userId: string): Promise<number> {
    let n = 0;
    for (const t of this.transazioni) {
      if (t.userId === userId && (t.stato === "in_attesa" || t.stato === "autorizzata")) {
        t.stato = "superata";
        t.codiceCifrato = null; // il codice custodito si distrugge senza scambio
        n++;
      }
    }
    return n;
  }
  async creaTransazione(t: { userId: string; stateHash: string; scadeIl: Date }): Promise<void> {
    this.transazioni.push({
      ...t,
      stato: "in_attesa",
      codiceCifrato: null,
      ritornoHash: null,
      validoFinoA: null,
    });
  }

  private perState(stateHash: string): Tx | undefined {
    return this.transazioni.find((t) => t.stateHash === stateHash);
  }

  async autorizzaPerState(a: {
    stateHash: string;
    adesso: Date;
    codiceCifrato: string;
    ritornoHash: string;
    validoFinoA: Date;
  }): Promise<EsitoTransizione> {
    const t = this.perState(a.stateHash);
    if (!t || t.stato !== "in_attesa") return "non_valida";
    if (a.adesso.getTime() >= t.scadeIl.getTime()) {
      t.stato = "scaduta";
      return "scaduta";
    }
    t.stato = "autorizzata";
    t.codiceCifrato = a.codiceCifrato;
    t.ritornoHash = a.ritornoHash;
    // Mai oltre la scadenza della transazione (i 10 minuti di Polar).
    t.validoFinoA = new Date(Math.min(a.validoFinoA.getTime(), t.scadeIl.getTime()));
    return "ok";
  }

  async rifiutaPerState(r: { stateHash: string; adesso: Date }): Promise<EsitoTransizione> {
    const t = this.perState(r.stateHash);
    if (!t || t.stato !== "in_attesa") return "non_valida";
    if (r.adesso.getTime() >= t.scadeIl.getTime()) {
      t.stato = "scaduta";
      return "scaduta";
    }
    t.stato = "rifiutata";
    return "ok";
  }

  async consumaPerRitorno(c: {
    ritornoHash: string;
    adesso: Date;
    userId: string;
  }): Promise<EsitoConsumo> {
    const t = this.transazioni.find((x) => x.ritornoHash === c.ritornoHash);
    if (!t) return { esito: "non_valida" };
    if (t.stato === "consumata" || t.stato === "fallita") return { esito: "usata" };
    if (t.stato === "superata") return { esito: "superata" };
    if (t.stato === "rifiutata") return { esito: "rifiutata" };
    if (t.stato === "scaduta") return { esito: "scaduta" };
    if (t.stato !== "autorizzata" || t.codiceCifrato === null) return { esito: "non_valida" };
    if (t.validoFinoA && c.adesso.getTime() >= t.validoFinoA.getTime()) {
      t.stato = "scaduta";
      t.codiceCifrato = null;
      return { esito: "scaduta" };
    }
    if (t.userId !== c.userId) {
      t.stato = "fallita";
      t.codiceCifrato = null;
      return { esito: "altro_utente" };
    }
    const codice = t.codiceCifrato;
    t.stato = "consumata";
    t.codiceCifrato = null;
    return { esito: "ok", codiceCifrato: codice, stateHash: t.stateHash };
  }
}
