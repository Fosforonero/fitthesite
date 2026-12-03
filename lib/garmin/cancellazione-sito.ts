/**
 * 193 (27/11/2026): dalla pagina del sito (DeleteAccountSection.tsx), subito
 * dopo aver scritto la richiesta di cancellazione, il PRIMO tentativo di revoca
 * Garmin: la stessa route che usa l'app 193 (DELETE /api/v1/garmin/connection
 * con `motivo: "cancellazione_account"`).
 *
 * Non lancia mai e non blocca la cancellazione: lo stop e' gia' avvenuto nel
 * database (trigger su privacy_consents) e, se questa chiamata non arriva, il
 * cron orario `garmin-revoche` passa la connessione alla coda entro un'ora.
 * Codice lato browser: niente segreti, niente import del server.
 */
export type EsitoRevocaSito = "completata" | "non_necessaria" | "non_possibile" | "in_corso" | "sospesa" | "non_raggiunta";

const STATI: ReadonlySet<string> = new Set(["completata", "non_necessaria", "non_possibile", "in_corso", "sospesa"]);

export async function revocaGarminAllaRichiestaDiCancellazione(
  accessToken: string,
  opz: { fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<EsitoRevocaSito> {
  const f = opz.fetch ?? fetch;
  try {
    const res = await f("/api/v1/garmin/connection", {
      method: "DELETE",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        "x-fitmesh-garmin-contract": "1",
      },
      body: JSON.stringify({ motivo: "cancellazione_account" }),
      signal: AbortSignal.timeout(opz.timeoutMs ?? 10_000),
    });
    const j = (await res.json().catch(() => null)) as
      | { esitoRevoca?: unknown; revocaGarmin?: { stato?: unknown } }
      | null;
    const stato = j?.revocaGarmin?.stato;
    if (typeof stato === "string" && STATI.has(stato)) return stato as EsitoRevocaSito;
    if (j?.esitoRevoca === "nessuna_connessione") return "non_necessaria";
    return "non_raggiunta";
  } catch {
    return "non_raggiunta";
  }
}
