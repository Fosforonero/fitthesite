/**
 * GARMIN-01: enum CHIUSO dei codici d'errore del contratto v1 (vedi
 * stato-lavoro/192/garmin-01/CONTRATTO-GARMIN-01-APP-BACKEND-v1.md §6).
 *
 * Aggiungere un codice e' una modifica additiva (stessa versione); cambiarne
 * il significato o l'HTTP no.
 */

export const CODICI_ERRORE = {
  garmin_non_disponibile: { http: 503, riprovabile: false },
  garmin_configurazione_incompleta: { http: 503, riprovabile: false },
  versione_contratto_non_supportata: { http: 400, riprovabile: false },
  missing_bearer_token: { http: 401, riprovabile: true },
  invalid_or_expired_token: { http: 401, riprovabile: true },
  richiesta_non_valida: { http: 400, riprovabile: false },
  troppe_richieste: { http: 429, riprovabile: true },
  garmin_gia_collegato: { http: 409, riprovabile: false },
  scollegamento_in_sospeso: { http: 409, riprovabile: false },
  scollegamento_gia_in_corso: { http: 409, riprovabile: true },
  ritorno_non_valido: { http: 400, riprovabile: false },
  transazione_scaduta: { http: 410, riprovabile: false },
  transazione_gia_usata: { http: 409, riprovabile: false },
  transazione_superata: { http: 409, riprovabile: false },
  transazione_di_altro_utente: { http: 403, riprovabile: false },
  autorizzazione_rifiutata: { http: 409, riprovabile: false },
  account_garmin_gia_collegato: { http: 409, riprovabile: false },
  scambio_token_fallito: { http: 502, riprovabile: false },
  risposta_garmin_non_valida: { http: 502, riprovabile: false },
  identita_garmin_non_disponibile: { http: 502, riprovabile: false },
  garmin_non_raggiungibile: { http: 504, riprovabile: false },
  non_collegato: { http: 409, riprovabile: false },
  riautorizzazione_necessaria: { http: 409, riprovabile: false },
  rinnovo_in_corso: { http: 503, riprovabile: true },
  revoca_remota_incerta: { http: 502, riprovabile: true },
  endpoint_ritirato: { http: 410, riprovabile: false },
  ingestione_non_attiva: { http: 503, riprovabile: true },
  // GARMIN-02 (aggiunte, stessa versione). Le prime quattro valgono solo per
  // le notifiche push e non arrivano mai all'app.
  mittente_non_valido: { http: 401, riprovabile: false },
  notifica_non_valida: { http: 400, riprovabile: false },
  corpo_troppo_grande: { http: 413, riprovabile: false },
  ricevuta_non_persistita: { http: 503, riprovabile: true },
  intervallo_non_valido: { http: 400, riprovabile: false },
  // 194 (3/12/2026 notte, aggiunta, stessa versione): POST /start da un'app
  // che non manda l'intestazione dell'informativa Garmin approvata (la 193).
  // La 193 non conosce il codice: lo legge come errore generico non riprovabile.
  aggiorna_app: { http: 426, riprovabile: false },
  errore_interno: { http: 500, riprovabile: true },
} as const;

export type CodiceErroreGarmin = keyof typeof CODICI_ERRORE;

export function isCodiceErroreGarmin(v: unknown): v is CodiceErroreGarmin {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(CODICI_ERRORE, v);
}

/**
 * Errore di dominio: porta SOLO un codice dell'enum. Mai testo upstream, mai
 * status Garmin, mai token. `riprovabile` puo' essere ristretto dal chiamante
 * (es. `garmin_non_raggiungibile` e' riprovabile in verify, non in complete).
 */
export class ErroreGarmin extends Error {
  constructor(
    public readonly codice: CodiceErroreGarmin,
    public readonly riprovabile: boolean = CODICI_ERRORE[codice].riprovabile,
  ) {
    super(codice);
    this.name = "ErroreGarmin";
  }
}
