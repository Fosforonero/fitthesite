/**
 * L'abbonamento Apple da capo a fondo: le DUE rotte vere contro il database
 * vero. Le regole (un solo proprietario, ordine delle evidenze, scadenza che
 * toglie il Pro da sola) vivono nel database, quindi si provano li'.
 *
 * Vero: rotte, controlli sul payload, RPC, trigger, proiezione, autorita'
 * sull'accesso. Finto: la sola crittografia di Apple (vedi test/apple-finta.ts)
 * e il trasporto verso PostgREST.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GIORNO, firmato, notifica, rinnovo, transazione } from "@/test/apple-finta";
import { creaClientPsql, databaseRaggiungibile, sql } from "@/test/db/psql-supabase";

const mocks = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock("@apple/app-store-server-library", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@apple/app-store-server-library")>();
  const { creaVerificatoreFinto } = await import("@/test/apple-finta");
  return { ...actual, SignedDataVerifier: creaVerificatoreFinto(actual) };
});
vi.mock("@/lib/api/auth-helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/auth-helpers")>()),
  requireUser: mocks.requireUser,
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => creaClientPsql() }));

import { POST as postAcquisto } from "../../validate-purchase/route";
import { POST as postNotifica } from "./route";

const A = "00000000-0000-4000-8000-00000000e0a1";
const B = "00000000-0000-4000-8000-00000000e0b2";
/** Catena dell'abbonamento, lifetime dello stesso utente, chiavi di Sandbox. */
const K = "7300000000000001";
const L = "7300000000000002";
const SUB = "fitmesh_pro_sub";
const LIFETIME = "fitmesh_pro_lifetime";
const CHIAVI = `('${K}','${L}','sandbox:${K}','sandbox:${L}')`;

type Extra = Record<string, unknown>;
const tx = (extra: Extra = {}) => transazione({ originalTransactionId: K, transactionId: K, ...extra });
const rin = (extra: Extra = {}) => rinnovo({ originalTransactionId: K, ...extra });

function pulisci(): void {
  sql(`begin; select set_config('billing.projection','on',true);
       delete from public.b2c_subscriptions where user_id in ('${A}','${B}'); commit;`);
  sql(`alter table private.billing_purchase_states disable trigger billing_purchase_states_forward_only;
       alter table private.billing_purchase_claims disable trigger trg_billing_purchase_claims_immutable;
       delete from private.billing_purchase_states where ownership_key in ${CHIAVI};
       delete from private.billing_purchase_claims where ownership_key in ${CHIAVI};
       alter table private.billing_purchase_claims enable trigger trg_billing_purchase_claims_immutable;
       alter table private.billing_purchase_states enable trigger billing_purchase_states_forward_only;
       delete from private.billing_pending_revocations where ownership_key in ${CHIAVI};
       delete from private.billing_apple_abbonamenti where ownership_key in ${CHIAVI};
       delete from private.billing_sandbox_reviewers where user_id in ('${A}','${B}');
       delete from auth.users where id in ('${A}','${B}');`);
}

async function acquista(utente: string, payload: Extra, productId = SUB) {
  mocks.requireUser.mockResolvedValue({ userId: utente });
  const r = await postAcquisto(
    new Request("https://www.fitmesh.fit/api/v1/billing/validate-purchase", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        product_id: productId,
        purchase_token: firmato(payload),
        package_name: "com.fitmeshsync.app",
        platform: "ios",
        token_format: "sk2_jws",
        client_contract_version: 1,
      }),
    }),
  );
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}

async function avvisa(args: Parameters<typeof notifica>[0]): Promise<number> {
  const r = await postNotifica(
    new Request("https://www.fitmesh.fit/api/v1/billing/notifications/apple", {
      method: "POST",
      body: JSON.stringify({ signedPayload: notifica(args) }),
    }),
  );
  return r.status;
}

/** L'autorita' sull'accesso, non la tabella: e' cio' che vede l'app. */
function accesso(utente = A): { kind: string; pro: boolean; fino: string } {
  const e = JSON.parse(sql(`select private.entitlement_core('${utente}')::text`));
  return { kind: e.kind, pro: e.hasFullAccess, fino: e.expiresAt };
}
const registro = (chiave = K) =>
  sql(`select state from private.billing_purchase_states where ownership_key='${chiave}'`);
const fino = (chiave = K) =>
  Date.parse(sql(`select to_json(active_until)#>>'{}' from private.billing_purchase_states where ownership_key='${chiave}'`));
const proprietari = () =>
  sql(`select coalesce(string_agg(owner_user_id::text, ','), '') from private.billing_purchase_claims where ownership_key='${K}'`);

/**
 * Quanto vive un abbonamento che deve scadere DAVVERO durante la prova. Ogni
 * lettura del database e' un `docker exec`: con 2,5 secondi, su una macchina
 * carica, scadeva prima ancora di essere letto come attivo. L'orologio del
 * database non si finge, quindi si lascia margine e si aspetta la scadenza
 * vera, non un tempo fisso. I casi che lo usano dichiarano il loro timeout.
 */
const VITA_BREVE = 8_000;
const TIMEOUT_SCADENZA = 40_000;
const oltre = (scadenza: number) =>
  new Promise<void>((ok) => setTimeout(ok, Math.max(0, scadenza - Date.now()) + 300));

const lifetime = (extra: Extra = {}) =>
  tx({
    originalTransactionId: L, transactionId: L, productId: LIFETIME,
    type: "Non-Consumable", expiresDate: undefined, ...extra,
  });

describe.skipIf(!databaseRaggiungibile())("abbonamento Apple: rotte vere, database vero", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    pulisci();
    // Account vecchi: la prova gratuita e' finita e non puo' mascherare niente.
    sql(`insert into auth.users (id,email,created_at) values
         ('${A}','${A}@prova.invalid','2026-01-01'),('${B}','${B}@prova.invalid','2026-01-01')`);
  });
  afterAll(pulisci);

  it("attivo: Pro fino alla scadenza firmata; doppio invio senza effetti", async () => {
    const t = tx({ appAccountToken: A });
    const uno = await acquista(A, t);
    expect(uno.status).toBe(200);
    expect(uno.body).toMatchObject({
      state: "active", source: "apple_iap", auto_renewing: false, disposition: "verified",
    });
    expect(Date.parse(String(uno.body.active_until))).toBe(t.expiresDate);
    const due = await acquista(A, t);
    expect(due.body).toEqual(uno.body);
    expect(accesso()).toMatchObject({ kind: "subscription", pro: true });
    expect(proprietari()).toBe(A);
  });

  it("scaduto: terminale, niente Pro", async () => {
    const r = await acquista(A, tx({ purchaseDate: Date.now() - 200 * GIORNO, expiresDate: Date.now() - 5000 }));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ state: "expired", disposition: "store_verified_terminal_rejection" });
    expect(accesso().pro).toBe(false);
  });

  it("scade da solo: nessuna notifica, nessuna scrittura, il Pro finisce", async () => {
    const scadenza = Date.now() + VITA_BREVE;
    await acquista(A, tx({ expiresDate: scadenza }));
    expect(accesso().pro).toBe(true);
    await oltre(scadenza);
    expect(registro()).toBe("active");
    expect(accesso()).toMatchObject({ kind: "none", pro: false });
    expect(sql(`select public.user_has_active_entitlement('${A}')`)).toBe("f");
  }, TIMEOUT_SCADENZA);

  it("Google resta com'e': la stessa scadenza passata non toglie il Pro", () => {
    sql(`begin; select set_config('billing.projection','on',true);
         insert into public.b2c_subscriptions (user_id,billing_source,external_product_id,external_subscription_id,active_until,state)
         values ('${A}','google_play','${SUB}','prova-google-e0a1', now() - interval '1 hour','active'); commit;`);
    expect(accesso()).toMatchObject({ kind: "subscription", pro: true });
  });

  it("rinnovo: transactionId nuovo, stessa catena, scadenza allungata", async () => {
    const primo = tx({ expiresDate: Date.now() + GIORNO });
    await acquista(A, primo);
    const secondo = tx({ transactionId: `${K}9`, purchaseDate: primo.expiresDate, expiresDate: Date.now() + 181 * GIORNO, signedDate: Date.now() });
    expect(await avvisa({ tipo: "DID_RENEW", tx: secondo, rinnovo: rin() })).toBe(200);
    expect(fino()).toBe(secondo.expiresDate);
    expect(sql(`select auto_renewing from private.billing_purchase_states where ownership_key='${K}'`)).toBe("t");
    // Il periodo vecchio, anche RIFIRMATO dopo, non accorcia niente.
    const r = await acquista(A, { ...primo, signedDate: Date.now() + 1000 });
    expect(r.body).toMatchObject({ state: "active", disposition: "verified" });
    expect(fino()).toBe(secondo.expiresDate);
    // Neanche un rimborso del periodo vecchio.
    await avvisa({ tipo: "REFUND", tx: { ...primo, signedDate: Date.now() + 2000, revocationDate: Date.now() } });
    expect(accesso().pro).toBe(true);
    expect(proprietari()).toBe(A);
  });

  it("evento vecchio dopo uno nuovo: la disdetta superata non torna", async () => {
    await acquista(A, tx());
    const ora = Date.now();
    await avvisa({ tipo: "DID_CHANGE_RENEWAL_STATUS", sottotipo: "AUTO_RENEW_ENABLED", tx: tx({ signedDate: ora }), rinnovo: rin({ signedDate: ora }) });
    await avvisa({ tipo: "DID_CHANGE_RENEWAL_STATUS", sottotipo: "AUTO_RENEW_DISABLED", tx: tx({ signedDate: ora - 500 }), rinnovo: rin({ signedDate: ora - 500, autoRenewStatus: 0 }) });
    expect(registro()).toBe("active");
  });

  it("disdetta: resta attivo fino alla scadenza, senza rinnovo", async () => {
    await acquista(A, tx());
    await avvisa({ tipo: "DID_CHANGE_RENEWAL_STATUS", sottotipo: "AUTO_RENEW_DISABLED", tx: tx({ signedDate: Date.now() }), rinnovo: rin({ autoRenewStatus: 0, signedDate: Date.now() }) });
    expect(registro()).toBe("cancelled");
    expect(accesso().pro).toBe(true);
    expect((await acquista(A, tx({ signedDate: Date.now() }))).body).toMatchObject({ state: "active", auto_renewing: false });
  });

  it("mancato pagamento: grazia, poi fine della grazia, poi recupero", async () => {
    const scaduta = { purchaseDate: Date.now() - 181 * GIORNO, expiresDate: Date.now() + VITA_BREVE };
    await acquista(A, tx(scaduta));
    expect(accesso().pro).toBe(true);
    await oltre(scaduta.expiresDate);
    expect(accesso().pro).toBe(false);
    const t = tx({ purchaseDate: scaduta.purchaseDate, expiresDate: Date.now() - 200, signedDate: Date.now() });
    const finoGrazia = Date.now() + 16 * GIORNO;
    await avvisa({ tipo: "DID_FAIL_TO_RENEW", sottotipo: "GRACE_PERIOD", tx: t, rinnovo: rin({ signedDate: Date.now(), gracePeriodExpiresDate: finoGrazia, isInBillingRetryPeriod: true }) });
    expect(registro()).toBe("grace");
    expect(accesso().pro).toBe(true);
    expect(Date.parse(accesso().fino)).toBe(finoGrazia);
    await avvisa({ tipo: "GRACE_PERIOD_EXPIRED", tx: { ...t, signedDate: Date.now() + 10 }, rinnovo: rin({ signedDate: Date.now() + 10, isInBillingRetryPeriod: true }) });
    expect(registro()).toBe("expired");
    expect(accesso().pro).toBe(false);
    await avvisa({ tipo: "DID_RENEW", sottotipo: "BILLING_RECOVERY", tx: tx({ transactionId: `${K}8`, purchaseDate: Date.now(), signedDate: Date.now() + 20 }), rinnovo: rin({ signedDate: Date.now() + 20 }) });
    expect(accesso().pro).toBe(true);
  }, TIMEOUT_SCADENZA);

  it("EXPIRED: il Pro finisce", async () => {
    const scadenza = Date.now() + VITA_BREVE;
    await acquista(A, tx({ expiresDate: scadenza }));
    expect(accesso().pro).toBe(true);
    await oltre(scadenza);
    await avvisa({ tipo: "EXPIRED", sottotipo: "VOLUNTARY", tx: tx({ expiresDate: Date.now() - 50, signedDate: Date.now() }), rinnovo: rin({ autoRenewStatus: 0 }) });
    expect(registro()).toBe("expired");
    expect(accesso().pro).toBe(false);
  }, TIMEOUT_SCADENZA);

  it("rimborso, doppia consegna, e rimborso annullato", async () => {
    const t = tx();
    await acquista(A, t);
    const rimborsata = { ...t, signedDate: Date.now(), revocationDate: Date.now(), revocationReason: 0 };
    for (let i = 0; i < 2; i++) expect(await avvisa({ tipo: "REFUND", tx: rimborsata })).toBe(200);
    expect(registro()).toBe("revoked");
    expect(accesso().pro).toBe(false);
    // Il JWS vecchio, ancora "buono", non riapre la porta.
    const vecchio = await acquista(A, t);
    expect(vecchio).toMatchObject({ status: 400, body: { error: "jws_revoked", disposition: "store_verified_terminal_rejection" } });
    expect(accesso().pro).toBe(false);
    await avvisa({ tipo: "REFUND_REVERSED", tx: { ...rimborsata, signedDate: Date.now() + 1000 } });
    expect(accesso().pro).toBe(true);
    // Il REFUND riconsegnato in ritardo non annulla l'annullamento.
    await avvisa({ tipo: "REFUND", tx: rimborsata });
    expect(accesso().pro).toBe(true);
  });

  it("JWS revocato presentato dall'app: tolto, e un riacquisto torna a valere", async () => {
    await acquista(A, tx());
    const r = await acquista(A, tx({ signedDate: Date.now(), revocationDate: Date.now() }));
    expect(r).toMatchObject({ status: 400, body: { error: "jws_revoked" } });
    expect(accesso().pro).toBe(false);
    const nuovo = await acquista(A, tx({ transactionId: `${K}7`, purchaseDate: Date.now(), expiresDate: Date.now() + 90 * GIORNO, signedDate: Date.now() + 5 }));
    expect(nuovo.body).toMatchObject({ state: "active", disposition: "verified" });
  });

  it("altro account: 409 e il proprietario non cambia", async () => {
    await acquista(A, tx());
    expect((await acquista(B, tx())).body).toMatchObject({ error: "purchase_already_linked", disposition: "account_conflict" });
    expect((await acquista(B, tx({ appAccountToken: A }))).body.error).toBe("purchase_belongs_to_other_account");
    expect(proprietari()).toBe(A);
    expect(accesso(B).pro).toBe(false);
  });

  it("lifetime piu' abbonamento: la revoca del secondo non tocca il primo", async () => {
    await acquista(A, lifetime(), LIFETIME);
    const r = await acquista(A, tx());
    expect(r.body).toMatchObject({ state: "active", disposition: "verified" });
    await avvisa({ tipo: "REFUND", tx: tx({ signedDate: Date.now(), revocationDate: Date.now() }) });
    expect(registro()).toBe("revoked");
    expect(registro(L)).toBe("active");
    expect(accesso()).toMatchObject({ kind: "lifetime", pro: true });
  });

  it("lifetime revocato piu' abbonamento attivo: resta l'abbonamento; e il rimborso annullato lo ridà", async () => {
    await acquista(A, lifetime(), LIFETIME);
    await acquista(A, tx());
    await avvisa({ tipo: "REFUND", tx: lifetime({ signedDate: Date.now(), revocationDate: Date.now() }) });
    expect(accesso()).toMatchObject({ kind: "subscription", pro: true });
    await avvisa({ tipo: "REFUND_REVERSED", tx: lifetime({ signedDate: Date.now() + 500 }) });
    expect(accesso().kind).toBe("lifetime");
  });

  it("non rivendicata: nessun proprietario inventato, i fatti aspettano il primo claim", async () => {
    const t = tx({ appAccountToken: A });
    await avvisa({ tipo: "SUBSCRIBED", sottotipo: "INITIAL_BUY", tx: t, rinnovo: rin() });
    await avvisa({ tipo: "REFUND", tx: { ...t, signedDate: Date.now(), revocationDate: Date.now() } });
    expect(proprietari()).toBe("");
    expect(accesso().pro).toBe(false);
    // Il client valida tardi, con il JWS di prima del rimborso.
    expect((await acquista(A, t)).body.error).toBe("jws_revoked");
    expect(accesso().pro).toBe(false);
    // Rivendicato lo stesso: se il rimborso viene annullato si sa a chi ridarlo.
    await avvisa({ tipo: "REFUND_REVERSED", tx: { ...t, signedDate: Date.now() + 500 } });
    expect(accesso().pro).toBe(true);
  });

  it("non rivendicata: la disdetta arrivata prima si ritrova dopo il claim", async () => {
    await avvisa({ tipo: "DID_CHANGE_RENEWAL_STATUS", sottotipo: "AUTO_RENEW_DISABLED", tx: tx(), rinnovo: rin({ autoRenewStatus: 0 }) });
    await acquista(A, tx());
    expect(registro()).toBe("cancelled");
    expect(accesso().pro).toBe(true);
  });

  it("proprietario cancellato: 200, e nessuno eredita", async () => {
    await acquista(A, tx({ appAccountToken: A }));
    sql(`delete from auth.users where id='${A}'`);
    expect(await avvisa({ tipo: "DID_RENEW", tx: tx({ transactionId: `${K}6`, expiresDate: Date.now() + 300 * GIORNO }), rinnovo: rin() })).toBe(200);
    expect(proprietari()).toBe("");
    expect((await acquista(B, tx({ appAccountToken: A }))).status).toBe(409);
  });

  it("Sandbox in produzione: respinta, e la notifica Sandbox non tocca la chiave vera", async () => {
    await acquista(A, tx());
    const r = await acquista(B, tx({ environment: "Sandbox", appAccountToken: B }));
    expect(r).toMatchObject({ status: 400, body: { error: "jws_sandbox_not_allowed" } });
    expect(await avvisa({ tipo: "REFUND", environment: "Sandbox", tx: tx({ signedDate: Date.now(), revocationDate: Date.now() }) })).toBe(200);
    expect(registro()).toBe("active");
    expect(sql(`select count(*) from private.billing_apple_abbonamenti where ownership_key='sandbox:${K}'`)).toBe("0");
  });

  it("revisore autorizzato: compra in Sandbox e le sue notifiche valgono", async () => {
    sql(`insert into private.billing_sandbox_reviewers (user_id,note,expires_at) values ('${B}','prova',now()+interval '1 hour')`);
    const t = tx({ environment: "Sandbox", appAccountToken: B });
    expect((await acquista(B, t)).body).toMatchObject({ state: "active", disposition: "verified" });
    await avvisa({ tipo: "REFUND", environment: "Sandbox", tx: { ...t, signedDate: Date.now(), revocationDate: Date.now() } });
    expect(registro(`sandbox:${K}`)).toBe("revoked");
    expect(accesso(B).pro).toBe(false);
  });

  it("la RPC e la tabella non sono raggiungibili dai client", () => {
    for (const f of ["record_apple_subscription_evidence", "apple_purchase_owner"]) {
      expect(sql(`select string_agg(has_function_privilege(r, p.oid, 'execute')::text, ',' order by r)
        from pg_proc p, unnest(array['anon','authenticated','service_role']) r where p.proname='${f}'`)).toBe("false,false,true");
    }
    expect(sql(`select bool_or(has_table_privilege(r,'private.billing_apple_abbonamenti','select,insert,update,delete'))
      from unnest(array['anon','authenticated','service_role']) r`)).toBe("f");
  });
});
