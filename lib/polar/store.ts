/**
 * Archivio delle connessioni e delle transazioni Polar.
 *
 * L'interfaccia nomina le operazioni ATOMICHE che il contratto richiede
 * (6.4, 6.5): ognuna deve essere un'unica istruzione condizionale nel
 * database (UPDATE ... WHERE stato = ... AND scade_il > ... RETURNING), mai
 * una lettura seguita da una scrittura. L'implementazione di prova e' in
 * memoria (store-memoria.ts); quella su Supabase (store-supabase.ts) richiede
 * supabase/migrations/20261110130000_polar_connessioni.sql.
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

/** Campi scrivibili di una connessione (il proprietario non cambia mai). */
export type CampiConnessione = Partial<Omit<RigaConnessione, "userId">>;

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
  /**
   * ATOMICO: inserisce la riga solo se il proprietario non ne ha ancora una
   * (INSERT ... ON CONFLICT DO NOTHING RETURNING). Falso = un'altra scrittura
   * e' arrivata prima: niente si sovrascrive (revisione R4).
   */
  inserisciSeAssente(riga: RigaConnessione): Promise<boolean>;
  /**
   * ATOMICO: scrive i soli [campi] se la riga ha ANCORA quella generazione e
   * quello stato (UPDATE ... WHERE user_id AND generazione AND stato). Falso =
   * la riga e' cambiata nel frattempo (scollegamento, nuovo collegamento) e non
   * si e' scritto nulla: chi chiama non deve riportare in vita uno stato vecchio.
   */
  aggiornaSeInvariata(
    userId: string,
    attesa: { generazione: number; stato: StatoConnessione },
    campi: CampiConnessione,
  ): Promise<boolean>;
  eliminaConnessione(userId: string): Promise<void>;
  /** Vero se UN ALTRO proprietario ha una connessione attiva su questo account Polar. */
  accountPolarUsatoDaAltri(accountRef: string, userId: string): Promise<boolean>;

  /** Vero se il proprietario ha una transazione aperta (in attesa o autorizzata, non scaduta). */
  transazioneAperta(userId: string, adesso: Date): Promise<boolean>;
  /** Porta a `superata` le transazioni aperte del proprietario. Restituisce quante. */
  annullaAperte(userId: string): Promise<number>;
  /**
   * Falso = il proprietario ha gia' una transazione aperta (indice unico
   * parziale `polar_transazioni_una_aperta`, revisione R4): nessuna riga nuova.
   */
  creaTransazione(t: { userId: string; stateHash: string; scadeIl: Date }): Promise<boolean>;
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

/**
 * Una revoca da fare presso Polar dopo che la connessione e' sparita (anche in
 * cascata dalla cancellazione dell'account): la scrive SOLO il trigger
 * `polar_connessioni_accoda_revoca` (migration 20261110130000). `userId` serve
 * come AAD per aprire i testi cifrati: l'account puo' non esistere piu'.
 */
export interface VoceRevoca {
  id: string;
  userId: string;
  tokenCifrato: string;
  polarUserIdCifrato: string;
  tentativi: number;
}

export interface CodaRevoche {
  /** Le voci piu' vecchie, al piu' `quante`. */
  revochePendenti(quante: number): Promise<VoceRevoca[]>;
  /** Revoca fatta o non piu' possibile presso Polar: la voce (e i testi cifrati) si cancella. */
  revocaChiusa(id: string): Promise<void>;
  /** Da riprovare: +1 tentativo, codice stabile dell'errore, mai testo di Polar. */
  revocaRinviata(voce: VoceRevoca, a: { adesso: Date; errore: string }): Promise<void>;
  /**
   * Tetto di durata (1/12/2026): cancella le voci create prima di `primaDi`,
   * revocate o no. Restituisce quante ne ha cancellate.
   */
  cancellaRevocheScadute(primaDi: Date): Promise<number>;
}
