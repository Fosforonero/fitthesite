/**
 * Archivio su Supabase (service role): tabelle `polar_connessioni` e
 * `polar_transazioni` di supabase/migrations/20261110130000_polar_connessioni.sql.
 * Le tabelle hanno RLS attiva senza policy e privilegi revocati ad anon e
 * authenticated: nessun client dell'app le legge; solo il backend, con la
 * service role.
 *
 * STATO (10/11/2026): provato contro PG17 di Supabase usa-e-getta attraverso
 * PostgREST (supabase/tests/polar/prova-migration-polar.sh); MAI eseguito su
 * Production (migration non applicata). Le operazioni ATOMICHE del contratto sono
 * UPDATE condizionali con RETURNING: se nessuna riga torna, una lettura
 * successiva serve solo a SPIEGARE perche' (non a decidere).
 */
import { createAdminClient } from "@/lib/supabase/admin";

import { STATI_ACCOUNT_ATTIVO, type StatoConnessione } from "./costanti";
import type {
  CampiConnessione,
  CodaRevoche,
  EsitoConsumo,
  EsitoTransizione,
  PolarStore,
  RigaConnessione,
  VoceRevoca,
} from "./store";

// database.types.ts non conosce le tabelle nuove: cast esplicito, come nel resto del sito.
type Sb = ReturnType<typeof createAdminClient>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cliente = { from: (t: string) => any };

const iso = (d: Date) => d.toISOString();

function daRiga(r: Record<string, unknown>): RigaConnessione {
  const t = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : null);
  return {
    userId: r.user_id as string,
    stato: r.stato as StatoConnessione,
    generazione: Number(r.generazione ?? 0),
    accountRef: t("account_ref"),
    tokenCifrato: t("token_cifrato"),
    polarUserIdCifrato: t("polar_user_id_cifrato"),
    memberId: t("member_id"),
    collegatoIl: t("collegato_il"),
    scadenzaCollegamentoIl: t("scadenza_collegamento_il"),
    scollegamentoIniziatoIl: t("scollegamento_iniziato_il"),
    primoDatoRicevutoIl: t("primo_dato_ricevuto_il"),
    ultimoDatoValidoIl: t("ultimo_dato_valido_il"),
    ultimaLetturaRiuscitaIl: t("ultima_lettura_riuscita_il"),
    ultimoTentativoIl: t("ultimo_tentativo_il"),
    ultimoErrore: t("ultimo_errore"),
  };
}

/** Colonna del database per ogni campo di [CampiConnessione]. */
const COLONNE: Record<keyof CampiConnessione, string> = {
  stato: "stato",
  generazione: "generazione",
  accountRef: "account_ref",
  tokenCifrato: "token_cifrato",
  polarUserIdCifrato: "polar_user_id_cifrato",
  memberId: "member_id",
  collegatoIl: "collegato_il",
  scadenzaCollegamentoIl: "scadenza_collegamento_il",
  scollegamentoIniziatoIl: "scollegamento_iniziato_il",
  primoDatoRicevutoIl: "primo_dato_ricevuto_il",
  ultimoDatoValidoIl: "ultimo_dato_valido_il",
  ultimaLetturaRiuscitaIl: "ultima_lettura_riuscita_il",
  ultimoTentativoIl: "ultimo_tentativo_il",
  ultimoErrore: "ultimo_errore",
};

/** Solo i campi presenti: un campo assente non si scrive (mai un null di ripiego). */
export function inColonne(campi: CampiConnessione): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, col] of Object.entries(COLONNE)) {
    if (k in campi) out[col] = (campi as Record<string, unknown>)[k];
  }
  out.aggiornato_il = new Date().toISOString();
  return out;
}

function inRiga(r: RigaConnessione): Record<string, unknown> {
  return {
    user_id: r.userId,
    stato: r.stato,
    generazione: r.generazione,
    account_ref: r.accountRef,
    token_cifrato: r.tokenCifrato,
    polar_user_id_cifrato: r.polarUserIdCifrato,
    member_id: r.memberId,
    collegato_il: r.collegatoIl,
    scadenza_collegamento_il: r.scadenzaCollegamentoIl,
    scollegamento_iniziato_il: r.scollegamentoIniziatoIl,
    primo_dato_ricevuto_il: r.primoDatoRicevutoIl,
    ultimo_dato_valido_il: r.ultimoDatoValidoIl,
    ultima_lettura_riuscita_il: r.ultimaLetturaRiuscitaIl,
    ultimo_tentativo_il: r.ultimoTentativoIl,
    ultimo_errore: r.ultimoErrore,
    aggiornato_il: new Date().toISOString(),
  };
}

export class StoreSupabase implements PolarStore, CodaRevoche {
  private readonly c: Cliente;
  constructor(cliente?: Cliente) {
    this.c = cliente ?? (createAdminClient() as unknown as Sb as unknown as Cliente);
  }

  private async esegui<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
    const { data, error } = await p;
    // Mai il messaggio del database verso l'esterno: chi chiama risponde 500.
    if (error) throw new Error("polar_store_errore");
    return data;
  }

  async leggiConnessione(userId: string): Promise<RigaConnessione | null> {
    const d = await this.esegui<Record<string, unknown> | null>(
      this.c.from("polar_connessioni").select("*").eq("user_id", userId).maybeSingle(),
    );
    return d ? daRiga(d) : null;
  }

  async salvaConnessione(riga: RigaConnessione): Promise<void> {
    await this.esegui(this.c.from("polar_connessioni").upsert(inRiga(riga), { onConflict: "user_id" }));
  }

  /** INSERT ... ON CONFLICT (user_id) DO NOTHING RETURNING: vero solo se inserita. */
  async inserisciSeAssente(riga: RigaConnessione): Promise<boolean> {
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_connessioni")
        .upsert(inRiga(riga), { onConflict: "user_id", ignoreDuplicates: true })
        .select("user_id"),
    );
    return Array.isArray(d) && d.length > 0;
  }

  async aggiornaSeInvariata(
    userId: string,
    attesa: { generazione: number; stato: StatoConnessione },
    campi: CampiConnessione,
  ): Promise<boolean> {
    // Un solo UPDATE condizionale con RETURNING: nessuna lettura prima.
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_connessioni")
        .update(inColonne(campi))
        .eq("user_id", userId)
        .eq("generazione", attesa.generazione)
        .eq("stato", attesa.stato)
        .select("user_id"),
    );
    return Array.isArray(d) && d.length > 0;
  }

  async eliminaConnessione(userId: string): Promise<void> {
    await this.esegui(this.c.from("polar_connessioni").delete().eq("user_id", userId));
  }

  async accountPolarUsatoDaAltri(accountRef: string, userId: string): Promise<boolean> {
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_connessioni")
        .select("user_id")
        .eq("account_ref", accountRef)
        .neq("user_id", userId)
        // Lo stesso predicato dell'indice parziale (revisione R12).
        .in("stato", [...STATI_ACCOUNT_ATTIVO])
        .limit(1),
    );
    return Array.isArray(d) && d.length > 0;
  }

  async transazioneAperta(userId: string, adesso: Date): Promise<boolean> {
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_transazioni")
        .select("id")
        .eq("user_id", userId)
        .in("stato", ["in_attesa", "autorizzata"])
        .gt("scade_il", iso(adesso))
        .limit(1),
    );
    return Array.isArray(d) && d.length > 0;
  }

  async annullaAperte(userId: string): Promise<number> {
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_transazioni")
        .update({ stato: "superata", codice_cifrato: null })
        .eq("user_id", userId)
        .in("stato", ["in_attesa", "autorizzata"])
        .select("id"),
    );
    return Array.isArray(d) ? d.length : 0;
  }

  async creaTransazione(t: { userId: string; stateHash: string; scadeIl: Date }): Promise<boolean> {
    const { error } = await this.c.from("polar_transazioni").insert({
      user_id: t.userId,
      state_hash: t.stateHash,
      stato: "in_attesa",
      scade_il: iso(t.scadeIl),
    });
    if (!error) return true;
    // 23505 = violazione di unicita': un'altra transazione aperta dello stesso
    // proprietario (indice polar_transazioni_una_aperta). Ogni altro errore lancia.
    if ((error as { code?: unknown }).code === "23505") return false;
    throw new Error("polar_store_errore");
  }

  /** Perche' un UPDATE condizionale non ha toccato niente, per `state`. */
  private async spiegaState(stateHash: string, adesso: Date): Promise<EsitoTransizione> {
    const r = await this.esegui<Record<string, unknown> | null>(
      this.c.from("polar_transazioni").select("stato,scade_il").eq("state_hash", stateHash).maybeSingle(),
    );
    if (!r) return "non_valida";
    if (r.stato === "in_attesa" && Date.parse(r.scade_il as string) <= adesso.getTime()) {
      await this.esegui(
        this.c.from("polar_transazioni").update({ stato: "scaduta" }).eq("state_hash", stateHash).eq("stato", "in_attesa"),
      );
      return "scaduta";
    }
    return r.stato === "scaduta" ? "scaduta" : "non_valida";
  }

  async autorizzaPerState(a: {
    stateHash: string;
    adesso: Date;
    codiceCifrato: string;
    ritornoHash: string;
    validoFinoA: Date;
  }): Promise<EsitoTransizione> {
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_transazioni")
        .update({
          stato: "autorizzata",
          codice_cifrato: a.codiceCifrato,
          ritorno_hash: a.ritornoHash,
          valido_fino_a: iso(a.validoFinoA),
        })
        .eq("state_hash", a.stateHash)
        .eq("stato", "in_attesa")
        .gt("scade_il", iso(a.adesso))
        .select("id"),
    );
    if (Array.isArray(d) && d.length > 0) return "ok";
    return this.spiegaState(a.stateHash, a.adesso);
  }

  async rifiutaPerState(r: { stateHash: string; adesso: Date }): Promise<EsitoTransizione> {
    const d = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_transazioni")
        .update({ stato: "rifiutata" })
        .eq("state_hash", r.stateHash)
        .eq("stato", "in_attesa")
        .gt("scade_il", iso(r.adesso))
        .select("id"),
    );
    if (Array.isArray(d) && d.length > 0) return "ok";
    return this.spiegaState(r.stateHash, r.adesso);
  }

  async consumaPerRitorno(c: { ritornoHash: string; adesso: Date; userId: string }): Promise<EsitoConsumo> {
    const ora = iso(c.adesso);
    // 1. Consumo: stesso proprietario, autorizzata, non scaduta (ne' la transazione ne' la finestra di completamento).
    const ok = await this.esegui<Record<string, unknown>[] | null>(
      this.c
        .from("polar_transazioni")
        .update({ stato: "consumata" })
        .eq("ritorno_hash", c.ritornoHash)
        .eq("user_id", c.userId)
        .eq("stato", "autorizzata")
        .gt("valido_fino_a", ora)
        .gt("scade_il", ora)
        .select("state_hash,codice_cifrato"),
    );
    if (Array.isArray(ok) && ok.length > 0) {
      const riga = ok[0];
      if (typeof riga.codice_cifrato === "string" && typeof riga.state_hash === "string") {
        // La riga e' gia' `consumata`: nessun altro puo' consumarla. Il codice
        // si distrugge subito; se questo passo fallisce il codice cifrato resta
        // inutilizzabile (stato non piu' `autorizzata`) fino alla pulizia.
        try {
          await this.esegui(
            this.c.from("polar_transazioni").update({ codice_cifrato: null }).eq("ritorno_hash", c.ritornoHash),
          );
        } catch {
          /* best effort */
        }
        return { esito: "ok", codiceCifrato: riga.codice_cifrato, stateHash: riga.state_hash };
      }
      return { esito: "non_valida" };
    }
    // 2. Un altro proprietario: la transazione si brucia.
    const altro = await this.esegui<unknown[] | null>(
      this.c
        .from("polar_transazioni")
        .update({ stato: "fallita", codice_cifrato: null })
        .eq("ritorno_hash", c.ritornoHash)
        .neq("user_id", c.userId)
        .eq("stato", "autorizzata")
        .select("id"),
    );
    if (Array.isArray(altro) && altro.length > 0) return { esito: "altro_utente" };
    // 3. Spiegazione.
    const r = await this.esegui<Record<string, unknown> | null>(
      this.c.from("polar_transazioni").select("stato,scade_il,valido_fino_a").eq("ritorno_hash", c.ritornoHash).maybeSingle(),
    );
    if (!r) return { esito: "non_valida" };
    switch (r.stato) {
      case "consumata":
      case "fallita":
        return { esito: "usata" };
      case "superata":
        return { esito: "superata" };
      case "rifiutata":
        return { esito: "rifiutata" };
      case "scaduta":
        return { esito: "scaduta" };
      case "autorizzata":
        // Esiste ma non e' stata consumata: la finestra di completamento e' finita.
        return { esito: "scaduta" };
      default:
        return { esito: "non_valida" };
    }
  }

  /* ── coda delle revoche (polar_revoche_pendenti, scritta solo dal trigger) ── */

  async revochePendenti(quante: number): Promise<VoceRevoca[]> {
    const d = await this.esegui<Record<string, unknown>[] | null>(
      this.c
        .from("polar_revoche_pendenti")
        .select("id, user_id, token_cifrato, polar_user_id_cifrato, tentativi")
        .order("creata_il", { ascending: true })
        .limit(quante),
    );
    return (d ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      tokenCifrato: String(r.token_cifrato),
      polarUserIdCifrato: String(r.polar_user_id_cifrato),
      tentativi: Number(r.tentativi ?? 0),
    }));
  }

  async revocaChiusa(id: string): Promise<void> {
    await this.esegui(this.c.from("polar_revoche_pendenti").delete().eq("id", id));
  }

  async revocaRinviata(voce: VoceRevoca, a: { adesso: Date; errore: string }): Promise<void> {
    await this.esegui(
      this.c
        .from("polar_revoche_pendenti")
        .update({ tentativi: voce.tentativi + 1, ultimo_errore: a.errore, ultimo_tentativo_il: iso(a.adesso) })
        .eq("id", voce.id),
    );
  }

  /** DELETE ... WHERE creata_il < $1 RETURNING id: tetto di durata della coda. */
  async cancellaRevocheScadute(primaDi: Date): Promise<number> {
    const d = await this.esegui<unknown[] | null>(
      this.c.from("polar_revoche_pendenti").delete().lt("creata_il", iso(primaDi)).select("id"),
    );
    return Array.isArray(d) ? d.length : 0;
  }
}
