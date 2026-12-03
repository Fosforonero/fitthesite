/**
 * GARMIN-02: CONFINE per la verifica del mittente delle notifiche push.
 *
 * Stato al 27/10/2026 (specifiche 2.0): nessun meccanismo documentato. Solo
 * l'header `garmin-client-id`, che e' un identificativo pubblico e NON
 * autentica chi invia. Produzione = `NESSUN_VERIFICATORE`.
 *
 * Stato al 23/11/2026 (193): la revisione 2.1 delle specifiche Health API e
 * Activity API (30/10/2026, §4 «Push Service», e §8 per il ping) pubblica
 * l'elenco degli intervalli IP da cui partono le notifiche e la politica di
 * ritentativo (ogni ora, fino a 7 giorni, se la risposta non e' 200). E'
 * l'unico metodo previsto dal fornitore: niente firme, niente segreti.
 * Il verificatore di produzione diventa quindi `verificatoreReteGarmin`.
 *
 * Rinforzo del 23/11 sera (revisione avversaria, punto 1). La documentazione
 * Vercel («Request headers», vercel.com/docs/headers/request-headers) dice
 * di `x-forwarded-for`: «Vercel overwrites this header and does not forward
 * external IPs to prevent IP spoofing». Di `x-vercel-forwarded-for` e di
 * `x-real-ip` dice solo che sono «identical to x-forwarded-for», senza
 * dichiarare che un valore scritto dal client venga rimosso. Quindi:
 *   1. l'indirizzo e' quello di `x-forwarded-for` (l'unico che Vercel
 *      dichiara di sovrascrivere); deve esserci ed essere UN SOLO IPv4
 *      canonico, altrimenti rifiuto;
 *   2. `x-vercel-forwarded-for` deve esserci ed essere IDENTICO: in
 *      Production Vercel li imposta tutti e due, l'assenza indica un percorso
 *      che non passa da Vercel. Un `x-vercel-forwarded-for` iniettato dal
 *      client (anche se Vercel lo inoltrasse) non basta: `x-forwarded-for`
 *      porta comunque l'IP reale e i due non coincidono;
 *   3. appartenenza a uno degli intervalli congelati in GARMIN_PUSH_CIDR;
 *   4. se la richiesta porta `garmin-client-id`, deve essere il nostro
 *      (l'header compare negli esempi Garmin ma non e' dichiarato per le
 *      push: la sua ASSENZA non rifiuta, un valore diverso o vuoto si').
 * `x-real-ip` non viene letto.
 * Il dominio pubblico (www.fitmesh.fit) punta direttamente a Vercel senza
 * proxy davanti: un proxy aggiunto in futuro cambierebbe `x-forwarded-for`
 * e tutte le consegne verrebbero rifiutate (fail-closed, runbook §4).
 * Il legame `userId` -> connessione verificata sta nel database
 * (garmin_ing_ricevi non crea connessioni; voci di utenti non collegati
 * non vengono salvate).
 *
 * Livello di garanzia, da NON presentare come equivalente a una firma: prova
 * che la richiesta arriva da reti dichiarate da Garmin; l'integrita' del
 * contenuto in transito e' quella di TLS; una ripetizione dalla stessa rete
 * passa ed e' assorbita dall'idempotenza (impronta del corpo, regole di
 * versione). Dipende dall'elenco pubblicato: se Garmin lo cambia, le push
 * dai nuovi indirizzi vengono rifiutate con 401 e Garmin ritenta per 7
 * giorni: l'elenco va aggiornato con una modifica di codice.
 *
 * Nessuna variabile d'ambiente sceglie il verificatore: il client ID arriva
 * dalla configurazione letta da lib/garmin/webhook.ts, e senza client ID il
 * verificatore resta `NESSUN_VERIFICATORE`.
 */

/** HA 2.1 e AA 2.1, §4 Push Service (revisione 30/10/2026). */
export const GARMIN_PUSH_CIDR: readonly string[] = Object.freeze([
  "204.77.162.0/23",
  "204.77.163.0/24",
  "98.199.124.0/23",
  "185.132.79.0/24",
  "208.65.206.0/23",
  "185.207.94.0/23",
  "198.233.176.0/24",
]);

const RE_IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

function ipv4ANumero(ip: string): number | null {
  if (!RE_IPV4.test(ip)) return null;
  return ip.split(".").reduce((acc, ottetto) => acc * 256 + Number(ottetto), 0);
}

/** true se `ip` (IPv4 canonico) cade in `cidr`. Qualunque forma anomala: false. */
export function ipv4InCidr(ip: string, cidr: string): boolean {
  const [rete, lunghezza] = cidr.split("/");
  const n = ipv4ANumero(ip);
  const r = ipv4ANumero(rete ?? "");
  const bit = Number(lunghezza);
  if (n === null || r === null || !Number.isInteger(bit) || bit < 0 || bit > 32) return false;
  const blocco = 2 ** (32 - bit);
  return Math.floor(n / blocco) === Math.floor(r / blocco);
}

export type MeccanismoVerifica = "nessuno" | "rete_garmin_pubblicata";

/**
 * Dettaglio del rifiuto, per i log (193): un codice, MAI l'indirizzo o un
 * header. Serve a leggere la prova in produzione: `fuori_rete` su una
 * consegna vera vuol dire che Garmin ha cambiato gli intervalli.
 */
export type DettaglioRifiuto =
  | "nessun_verificatore"
  /** Manca `x-forwarded-for`. */
  | "header_assente"
  /** C'e' `x-forwarded-for` ma manca `x-vercel-forwarded-for`: percorso non Vercel. */
  | "header_vercel_assente"
  /** I due header non coincidono (per esempio x-vercel-forwarded-for iniettato). */
  | "header_discordanti"
  | "indirizzo_non_valido"
  | "fuori_rete"
  | "client_id_diverso";

/**
 * Diagnosi di `garmin-client-id` (revisione avversaria, punto 2): solo
 * presenza e uguaglianza col nostro client ID, MAI il valore. Serve a capire
 * dalla prova reale se Garmin manda l'header su tutte le route, prima di
 * renderlo obbligatorio. Un header presente ma vuoto e' «presente».
 */
export type DiagnosiClientId = { presente: boolean; uguale: boolean };

/**
 * `rete` = indice in GARMIN_PUSH_CIDR del primo intervallo che contiene
 * l'indirizzo (la rete di appartenenza, non l'indirizzo).
 * `clientId` = diagnosi del client ID, data dal verificatore di rete anche
 * quando rifiuta per un motivo precedente; assente con NESSUN_VERIFICATORE.
 */
export type EsitoVerifica =
  | { ok: true; rete?: number; clientId?: DiagnosiClientId }
  | {
    ok: false;
    motivo: "mittente_non_verificabile" | "mittente_non_valido";
    dettaglio?: DettaglioRifiuto;
    clientId?: DiagnosiClientId;
  };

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
  verifica: async (): Promise<EsitoVerifica> => ({
    ok: false, motivo: "mittente_non_verificabile", dettaglio: "nessun_verificatore",
  }),
});

/** Verificatore per rete di provenienza pubblicata da Garmin (vedi testata). */
export function verificatoreReteGarmin(clientId: string): VerificatoreMittente {
  return Object.freeze({
    meccanismo: "rete_garmin_pubblicata" as const,
    richiedeCorpo: false,
    verifica: async ({ intestazioni }: RichiestaDaVerificare): Promise<EsitoVerifica> => {
      const dichiarato = intestazioni.get("garmin-client-id");
      const clientIdDiagnosi: DiagnosiClientId = {
        presente: dichiarato !== null,
        uguale: dichiarato !== null && dichiarato.trim() === clientId,
      };
      const rifiuto = (motivo: "mittente_non_verificabile" | "mittente_non_valido", dettaglio: DettaglioRifiuto): EsitoVerifica =>
        ({ ok: false, motivo, dettaglio, clientId: clientIdDiagnosi });
      // 1. x-forwarded-for: sovrascritto da Vercel (documentato).
      const grezzo = intestazioni.get("x-forwarded-for");
      if (grezzo === null) return rifiuto("mittente_non_verificabile", "header_assente");
      const ip = grezzo.trim();
      if (ip === "" || ip.includes(",") || ipv4ANumero(ip) === null) {
        return rifiuto("mittente_non_valido", "indirizzo_non_valido");
      }
      // 2. x-vercel-forwarded-for: presente e identico.
      const vercel = intestazioni.get("x-vercel-forwarded-for");
      if (vercel === null) return rifiuto("mittente_non_verificabile", "header_vercel_assente");
      if (vercel.trim() !== ip) return rifiuto("mittente_non_valido", "header_discordanti");
      // 3. Reti pubblicate da Garmin.
      const rete = GARMIN_PUSH_CIDR.findIndex((c) => ipv4InCidr(ip, c));
      if (rete < 0) return rifiuto("mittente_non_valido", "fuori_rete");
      // 4. Client ID, se dichiarato: presente vuol dire uguale (vuoto = diverso).
      if (clientIdDiagnosi.presente && !clientIdDiagnosi.uguale) return rifiuto("mittente_non_valido", "client_id_diverso");
      return { ok: true, rete, clientId: clientIdDiagnosi };
    },
  });
}

/**
 * Il verificatore usato dalle route pubbliche. Non legge l'ambiente: riceve
 * il client ID dalla configurazione gia' letta. Senza client ID: rifiuta tutto.
 */
export function verificatoreDiProduzione(clientId: string | null): VerificatoreMittente {
  if (!clientId) return NESSUN_VERIFICATORE;
  return verificatoreReteGarmin(clientId);
}
