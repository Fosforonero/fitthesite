/**
 * GARMIN-02: CONFINE per la verifica del mittente delle notifiche push.
 *
 * Stato al 27/10/2026: le specifiche lette documentano solo un header con il
 * client ID dell'applicazione, che e' un identificativo e NON autentica chi
 * invia (chiunque conosca il client ID lo puo' scrivere). Non esiste quindi
 * alcun verificatore: l'unica implementazione di produzione e'
 * `NESSUN_VERIFICATORE`, che rifiuta tutto PRIMA di leggere il corpo.
 *
 * Nessuna variabile d'ambiente, flag o header puo' cambiare questa scelta:
 * `verificatoreDiProduzione()` non legge la configurazione. Un verificatore
 * reale si aggiunge solo con una modifica di codice, dopo che Garmin ha
 * confermato il meccanismo, e con test su richieste valide, alterate e
 * ripetute.
 *
 * Garanzie DIVERSE, da non presentare come equivalenti quando arrivera' la
 * risposta:
 *   - firma del corpo (es. HMAC su corpo e istante): lega il contenuto al
 *     mittente e, con una finestra temporale, limita le ripetizioni;
 *   - segreto statico in un header o nell'URL: prova solo che chi invia
 *     conosce il segreto; non protegge il contenuto, e una ripetizione della
 *     stessa richiesta passa;
 *   - restrizione per rete di provenienza: dipende da intervalli pubblicati e
 *     mantenuti dal mittente e da come la piattaforma riporta l'indirizzo;
 *     non autentica il contenuto.
 * Nessuna «finestra temporanea non autenticata» e' prevista o ammessa.
 */

export type MeccanismoVerifica = "nessuno";

export type EsitoVerifica = { ok: true } | { ok: false; motivo: "mittente_non_verificabile" | "mittente_non_valido" };

export type RichiestaDaVerificare = {
  intestazioni: Headers;
  /** Corpo grezzo, solo se il verificatore lo richiede (firma del corpo). */
  corpo: Uint8Array | null;
};

export interface VerificatoreMittente {
  readonly meccanismo: MeccanismoVerifica | string;
  /** true se la verifica ha bisogno del corpo grezzo (firma del corpo). */
  readonly richiedeCorpo: boolean;
  verifica(r: RichiestaDaVerificare): Promise<EsitoVerifica>;
}

/** Nessun meccanismo confermato: rifiuta sempre, senza toccare il corpo. */
export const NESSUN_VERIFICATORE: VerificatoreMittente = Object.freeze({
  meccanismo: "nessuno" as const,
  richiedeCorpo: false,
  verifica: async (): Promise<EsitoVerifica> => ({ ok: false, motivo: "mittente_non_verificabile" }),
});

/**
 * Il verificatore usato dalle route pubbliche. Volutamente senza parametri e
 * senza lettura dell'ambiente.
 */
export function verificatoreDiProduzione(): VerificatoreMittente {
  return NESSUN_VERIFICATORE;
}
