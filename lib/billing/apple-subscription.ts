import type { SupabaseClient } from "@supabase/supabase-js";

import type { VerifiedAppleTransaction } from "@/lib/billing/app-store-jws";
import {
  type ClaimResult,
  type ProjectedEntitlement,
  parseEntitlement,
} from "@/lib/billing/claim-purchase";
import { OwnershipKeyError, appleOwnershipKey } from "@/lib/billing/ownership-key";

/**
 * L'unica porta fra il backend e il registro per l'abbonamento Apple.
 *
 * La usano sia l'app (validate-purchase) sia le notifiche di Apple, cosi' le
 * regole sull'ordine degli eventi stanno in un posto solo: la funzione SQL
 * `record_apple_subscription_evidence`. Come claim-purchase.ts, questo modulo
 * NON verifica firme: chi chiama lo ha gia' fatto.
 */
export type EvidenzaAbbonamento = {
  tx: VerifiedAppleTransaction;
  revokedAtMs: number | null;
  /** Chi rivendica, dalla sessione. Null: revoca o notifica, nessun claim. */
  ownerUserId: string | null;
  /** Da signedRenewalInfo verificato. Assente = non lo sappiamo. */
  rinnovo?: {
    autoRenewing: boolean;
    graceUntilMs: number | null;
    signedDateMs: number;
  } | null;
};

export type StatoCatena = { state: string; activeUntil: string };

export type EsitoEvidenza =
  | {
      kind: "ok";
      outcome: Extract<ClaimResult, { kind: "ok" }>["outcome"];
      stateApplied: boolean;
      entitlement: ProjectedEntitlement | null;
      /** Lo stato di QUESTO abbonamento, che puo' non essere il diritto migliore. */
      catena: StatoCatena;
    }
  /**
   * Nessun account da aggiornare. `non_rivendicato`: i fatti sono salvati e il
   * primo claim li trovera'. Le altre due non hanno niente da conservare.
   */
  | {
      kind: "senza_proprietario";
      reason: "non_rivendicato" | "owner_deleted" | "sandbox_ignorata";
    }
  /** Un'altra scrittura sullo stesso acquisto, due volte di fila. */
  | { kind: "in_volo" }
  | Exclude<ClaimResult, { kind: "ok" }>;

const iso = (ms: number) => new Date(ms).toISOString();

export async function registraEvidenzaAbbonamento(
  admin: SupabaseClient,
  e: EvidenzaAbbonamento,
): Promise<EsitoEvidenza> {
  const { tx } = e;
  const ambiente = tx.environment === "Sandbox" ? "sandbox" : "production";
  let chiave: string;
  try {
    chiave = appleOwnershipKey(tx.originalTransactionId, ambiente);
  } catch (err) {
    if (err instanceof OwnershipKeyError) return { kind: "unavailable", reason: err.code };
    throw err;
  }
  if (tx.expiresDateMs === undefined || tx.purchaseDateMs === null) {
    // Il verificatore lo garantisce. Difesa in piu' su un percorso di pagamento.
    return { kind: "unavailable", reason: "evidenza_incompleta" };
  }
  const parametri = {
    p_ownership_key: chiave,
    p_environment: ambiente,
    p_transaction_id: tx.transactionId,
    p_purchase_at: iso(tx.purchaseDateMs),
    p_expires_at: iso(tx.expiresDateMs),
    p_tx_signed_at: iso(tx.signedDateMs),
    p_revoked_at: e.revokedAtMs === null ? null : iso(e.revokedAtMs),
    p_auto_renewing: e.rinnovo?.autoRenewing ?? null,
    p_grace_until: e.rinnovo?.graceUntilMs ? iso(e.rinnovo.graceUntilMs) : null,
    p_renewal_signed_at: e.rinnovo ? iso(e.rinnovo.signedDateMs) : null,
    p_owner_user_id: e.ownerUserId,
    p_app_account_token: e.ownerUserId === null ? null : tx.appAccountToken,
  };

  const primo = await chiama(admin, parametri);
  // Un'altra scrittura ha chiuso mentre si aspettava: al secondo giro si vede.
  return primo.kind === "in_volo" ? chiama(admin, parametri) : primo;
}

async function chiama(
  admin: SupabaseClient,
  parametri: Record<string, unknown>,
): Promise<EsitoEvidenza> {
  const { data, error } = await admin.rpc("record_apple_subscription_evidence", parametri);
  if (error) {
    // Solo il codice: il messaggio puo' contenere parametri.
    console.error(`[Billing] abbonamento apple rpc error code=${error.code ?? "none"}`);
    // Stallo fra due scritture dello stesso utente: Postgres ne annulla una per
    // intero, quindi rifarla subito e' sicuro.
    if (error.code === "40P01") return { kind: "in_volo" };
    return error.code === "42501"
      ? { kind: "rejected", reason: "sandbox_gate" }
      : { kind: "unavailable", reason: error.code ?? "rpc_error" };
  }
  const body = (data ?? {}) as Record<string, unknown>;
  const catena = body.catena as Partial<StatoCatena> | undefined;
  switch (body.outcome) {
    case "claimed":
    case "already_owned_by_same_user":
    case "reclaimed_after_owner_deletion":
      if (typeof catena?.state !== "string" || typeof catena.activeUntil !== "string") {
        return { kind: "unavailable", reason: "catena_illeggibile" };
      }
      return {
        kind: "ok",
        outcome: body.outcome,
        stateApplied: body.stateApplied === true,
        entitlement: parseEntitlement(body.entitlement),
        catena: { state: catena.state, activeUntil: catena.activeUntil },
      };
    case "non_rivendicato":
    case "owner_deleted":
    case "sandbox_ignorata":
      return { kind: "senza_proprietario", reason: body.outcome };
    case "claim_in_flight":
      return { kind: "in_volo" };
    case "owned_by_other_user":
      return { kind: "conflict", ownerDeleted: body.ownerDeleted === true };
    case "persistence_failed":
      return {
        kind: "persistence_failed",
        reason: typeof body.reason === "string" ? body.reason : "unknown",
      };
    default:
      return { kind: "unavailable", reason: "unknown_outcome" };
  }
}
