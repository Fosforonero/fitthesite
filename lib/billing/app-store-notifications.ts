/**
 * App Store Server Notifications V2.
 *
 * L'indirizzo e' pubblico e chiunque puo' scriverci: vale SOLO cio' che sta
 * dentro un `signedPayload` firmato da Apple, per la nostra app e per un
 * ambiente dichiarato. I due JWS annidati (transazione e rinnovo) hanno una
 * firma propria e si verificano a parte, nello stesso ambiente della notifica.
 *
 * I fatti si leggono da li', non dal nome della notifica: rinnovo, disdetta,
 * mancato pagamento, scadenza e rimborso sono tutti scritti nella transazione e
 * nel rinnovo firmati. Cosi' un tipo nuovo che Apple aggiungesse domani non
 * richiede una riga in piu', e l'ordine di arrivo non conta.
 *
 * REGOLA NON NEGOZIABILE, la stessa di app-store-jws.ts: payload, JWS,
 * identificativi di transazione e di account non finiscono mai in un log.
 */
import {
  Environment,
  type JWSRenewalInfoDecodedPayload,
  type JWSTransactionDecodedPayload,
  type ResponseBodyV2DecodedPayload,
  VerificationException,
  VerificationStatus,
} from "@apple/app-store-server-library";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  evaluateDecodedTransaction,
  looksLikeJws,
  outcomeForVerificationError,
  verifierFor,
  withDeadline,
} from "@/lib/billing/app-store-jws";
import { registraEvidenzaAbbonamento } from "@/lib/billing/apple-subscription";
import {
  claimStorePurchase,
  recordStorePurchaseRevocation,
} from "@/lib/billing/claim-purchase";
import { OwnershipKeyError, appleOwnershipKey } from "@/lib/billing/ownership-key";

const SUB = "fitmesh_pro_sub";
const LIFETIME = "fitmesh_pro_lifetime";

/** Tre verifiche, ognuna con il suo OCSP: piu' largo dei 5 s dell'app. */
const SCADENZA_VERIFICA_MS = 10_000;

export type NotificaVerificata = {
  tipo: string;
  sottotipo: string | null;
  ambiente: "production" | "sandbox";
  transazione: JWSTransactionDecodedPayload | null;
  rinnovo: JWSRenewalInfoDecodedPayload | null;
};

export type EsitoVerifica =
  | { kind: "ok"; notifica: NotificaVerificata }
  | { kind: "rejected"; reason: string }
  | { kind: "retryable" };

export async function verificaNotifica(signedPayload: string): Promise<EsitoVerifica> {
  if (!looksLikeJws(signedPayload)) return { kind: "rejected", reason: "jws_malformed" };
  try {
    return {
      kind: "ok",
      notifica: await withDeadline(apri(signedPayload), SCADENZA_VERIFICA_MS),
    };
  } catch (e) {
    const esito = outcomeForVerificationError(e);
    return esito.kind === "rejected"
      ? { kind: "rejected", reason: esito.reason }
      : { kind: "retryable" };
  }
}

async function apri(signedPayload: string): Promise<NotificaVerificata> {
  let ambiente = Environment.PRODUCTION;
  let corpo: ResponseBodyV2DecodedPayload;
  try {
    corpo = await verifierFor(ambiente).verifyAndDecodeNotification(signedPayload);
  } catch (e) {
    // Una notifica Sandbox non porta `appAppleId`, quindi il verificatore di
    // produzione la respinge come «altra app» prima ancora che come «altro
    // ambiente». Si riprova in Sandbox in entrambi i casi: bundle e ambiente
    // li ricontrolla quel verificatore. Un errore di firma non si ritenta.
    if (
      !(e instanceof VerificationException) ||
      (e.status !== VerificationStatus.INVALID_ENVIRONMENT &&
        e.status !== VerificationStatus.INVALID_APP_IDENTIFIER)
    ) {
      throw e;
    }
    ambiente = Environment.SANDBOX;
    corpo = await verifierFor(ambiente).verifyAndDecodeNotification(signedPayload);
  }
  const verificatore = verifierFor(ambiente);
  const { signedTransactionInfo, signedRenewalInfo } = corpo.data ?? {};
  const [transazione, rinnovo] = await Promise.all([
    signedTransactionInfo
      ? verificatore.verifyAndDecodeTransaction(signedTransactionInfo)
      : null,
    signedRenewalInfo
      ? verificatore.verifyAndDecodeRenewalInfo(signedRenewalInfo)
      : null,
  ]);
  return {
    tipo: String(corpo.notificationType ?? ""),
    sottotipo: corpo.subtype ? String(corpo.subtype) : null,
    ambiente: ambiente === Environment.SANDBOX ? "sandbox" : "production",
    transazione,
    rinnovo,
  };
}

/**
 * `fatto`: non c'e' altro da fare, Apple non deve ripetere.
 * `riprova`: il fatto NON e' al sicuro, e una nuova consegna serve davvero.
 */
export type EsitoNotifica = { kind: "fatto" | "riprova"; dettaglio: string };
const fatto = (dettaglio: string): EsitoNotifica => ({ kind: "fatto", dettaglio });
const riprova = (dettaglio: string): EsitoNotifica => ({ kind: "riprova", dettaglio });

export async function applicaNotifica(
  admin: SupabaseClient,
  n: NotificaVerificata,
): Promise<EsitoNotifica> {
  if (n.tipo === "TEST") return fatto("test");
  if (!n.transazione) return fatto("senza_transazione");
  const prodotto = n.transazione.productId;
  if (prodotto !== SUB && prodotto !== LIFETIME) return fatto("altro_prodotto");

  // Rimborso annullato: la revoca non vale piu', qualunque cosa resti scritta
  // nella transazione allegata.
  const annullato = n.tipo === "REFUND_REVERSED";
  const payload = annullato
    ? { ...n.transazione, revocationDate: undefined, revocationReason: undefined }
    : n.transazione;

  // Stessi controlli dell'app: bundle, prodotto, tipo, completezza. La Sandbox
  // e' ammessa qui perche' ha chiavi separate e agisce solo su acquisti gia'
  // rivendicati da un revisore autorizzato.
  const esito = evaluateDecodedTransaction(payload, prodotto, true);
  if (esito.kind === "rejected") return fatto(`rifiutata_${esito.reason}`);
  if (esito.kind === "retryable") return riprova("verifica");
  const revokedAtMs = esito.kind === "revoked" ? esito.revokedAtMs : null;

  if (prodotto === SUB) {
    const r = await registraEvidenzaAbbonamento(admin, {
      tx: esito.tx,
      revokedAtMs,
      ownerUserId: null,
      rinnovo: leggiRinnovo(n.rinnovo, esito.tx.originalTransactionId),
    });
    if (r.kind === "ok") return fatto(`stato_${r.catena.state}`);
    if (r.kind === "senza_proprietario") return fatto(r.reason);
    return riprova(r.kind);
  }

  // ── Lifetime: contano solo il rimborso e il suo annullamento ─────────────
  if (revokedAtMs === null && !annullato) return fatto("lifetime_invariato");
  let ownershipKey: string;
  try {
    ownershipKey = appleOwnershipKey(esito.tx.originalTransactionId, n.ambiente);
  } catch (e) {
    if (e instanceof OwnershipKeyError) return fatto("chiave_malformata");
    throw e;
  }
  const { data: owner, error } = await admin.rpc("apple_purchase_owner", {
    p_ownership_key: ownershipKey,
  });
  if (error) return riprova("proprietario_illeggibile");
  const comune = {
    billingSource: "apple_iap",
    ownershipKey,
    productId: LIFETIME,
    purchaseKind: "lifetime",
    storeEventAt: new Date(esito.tx.signedDateMs).toISOString(),
    storeEventSource: "apple_signed_date",
  } as const;

  if (revokedAtMs !== null) {
    if (!owner && n.ambiente === "sandbox") return fatto("sandbox_ignorata");
    // Senza proprietario la funzione conserva la revoca per il primo claim.
    const r = await recordStorePurchaseRevocation(admin, {
      ...comune,
      revocationAt: new Date(revokedAtMs).toISOString(),
    });
    return r.kind === "not_persisted" ? riprova("revoca") : fatto(`lifetime_${r.kind}`);
  }
  // Nessuno a cui ridarlo: se qualcuno lo rivendichera', portera' un JWS piu'
  // recente della revoca in attesa.
  if (typeof owner !== "string") return fatto("non_rivendicato");
  const r = await claimStorePurchase(admin, {
    ...comune,
    ownerUserId: owner,
    environment: n.ambiente,
    state: "active",
    activeUntil: "9999-12-31T23:59:59Z",
    autoRenewing: false,
  });
  return r.kind === "ok" ? fatto("lifetime_ripristinato") : riprova(r.kind);
}

/**
 * Il rinnovo firmato, solo se parla di QUESTO abbonamento: la libreria ne
 * controlla l'ambiente, non la catena.
 */
function leggiRinnovo(
  r: JWSRenewalInfoDecodedPayload | null,
  originalTransactionId: string,
) {
  if (
    !r ||
    r.originalTransactionId !== originalTransactionId ||
    r.productId !== SUB ||
    r.signedDate == null ||
    r.autoRenewStatus == null
  ) {
    return null;
  }
  return {
    autoRenewing: r.autoRenewStatus === 1,
    graceUntilMs: r.gracePeriodExpiresDate ?? null,
    signedDateMs: r.signedDate,
  };
}
