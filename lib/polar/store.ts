/**
 * Archivio delle connessioni e delle transazioni Polar.
 *
 * L'interfaccia nomina le operazioni ATOMICHE che il contratto richiede
 * (6.4, 6.5): ognuna deve essere un'unica istruzione condizionale nel
 * database (UPDATE ... WHERE stato = ... AND scade_il > ... RETURNING), mai
 * una lettura seguita da una scrittura. L'implementazione di prova e' in
 * memoria (store-memoria.ts); quella su Supabase richiede la migration
 * proposta in supabase/proposte-non-applicate/ e non e' stata eseguita.
 */
import type { StatoConnessione } from "./costanti";

export interface RigaConnessione {
  userId: string;
  stato: StatoConnessione;
  /** +1 a ogni collegamento riuscito e a ogni scollegamento. */
  generazione: number;
  accountRef: string | null;
  /** Testi cifrati (custodia.ts). Mai verso l'app. */
  tokenCifrato: string | null;
  polarUserIdCifrato: string | null;
  /** Identificativo opaco registrato su AccessLink. */
  memberId: string | null;
  collegatoIl: string | null;
  scadenzaCollegamentoIl: string | null;
  scollegamentoIniziatoIl: string | null;
  primoDatoRicevutoIl: string | null;
  ultimoDatoValidoIl: string | null;
  ultimaLetturaRiuscitaIl: string | null;
  ultimoTentativoIl: string | null;
  ultimoErrore: string | null;
}

export type StatoTransazione =
  | "in_attesa"
  | "autorizzata"
  | "rifiutata"
  | "consumata"
  | "superata"
  | "scaduta"
  | "fallita";

export type EsitoTransizione = "ok" | "non_valida" | "scaduta";

export type EsitoConsumo =
  | { esito: "ok"; codiceCifrato: string; stateHash: string }
  | {
      esito:
        | "non_valida"
        | "scaduta"
        | "usata"
        | "superata"
        | "rifiutata"
        | "altro_utente";
    };

export interface PolarStore {
  leggiConnessione(userId: string): Promise<RigaConnessione | null>;
  salvaConnessione(riga: RigaConnessione): Promise<void>;
  eliminaConnessione(userId: string): Promise<void>;
  /** Vero se UN ALTRO proprietario ha una connessione attiva su questo account Polar. */
  accountPolarUsatoDaAltri(accountRef: string, userId: string): Promise<boolean>;

  /** Vero se il proprietario ha una transazione aperta (in attesa o autorizzata, non scaduta). */
  transazioneAperta(userId: string, adesso: Date): Promise<boolean>;
  /** Porta a `superata` le transazioni aperte del proprietario. Restituisce quante. */
  annullaAperte(userId: string): Promise<number>;
  creaTransazione(t: { userId: string; stateHash: string; scadeIl: Date }): Promise<void>;
  /** ATOMICO: in_attesa e non scaduta -> autorizzata, con codice cifrato e hash del ritorno. */
  autorizzaPerState(a: {
    stateHash: string;
    adesso: Date;
    codiceCifrato: string;
    ritornoHash: string;
    /** Massimo tra callback e complete. */
    validoFinoA: Date;
  }): Promise<EsitoTransizione>;
  /** ATOMICO: in_attesa e non scaduta -> rifiutata. */
  rifiutaPerState(r: { stateHash: string; adesso: Date }): Promise<EsitoTransizione>;
  /**
   * ATOMICO: autorizzata, non scaduta, dello stesso proprietario -> consumata.
   * Proprietario diverso: la transazione e' bruciata (fallita).
   */
  consumaPerRitorno(c: { ritornoHash: string; adesso: Date; userId: string }): Promise<EsitoConsumo>;
}
