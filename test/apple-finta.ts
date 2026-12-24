/**
 * Un App Store finto, alla quota giusta: sostituisce SOLO la crittografia.
 *
 * I test non possono firmare con le chiavi di Apple. Si sostituisce quindi la
 * classe `SignedDataVerifier` della libreria ufficiale e nient'altro: la nostra
 * scelta dell'ambiente, i controlli su prodotto, tipo, revoca e completezza, le
 * rotte e il database restano quelli veri. Che la firma e la catena vengano
 * verificate davvero lo provano `app-store-jws-ancoraggio.test.ts` e
 * `app-store-notifications.test.ts`, che usano la libreria autentica.
 *
 * I controlli di bundle, app id e ambiente ricalcano la libreria 3.1.0, compreso
 * il dettaglio che conta: per una notifica Sandbox `appAppleId` non c'e', quindi
 * il verificatore di produzione risponde INVALID_APP_IDENTIFIER e non
 * INVALID_ENVIRONMENT.
 */
import type * as LibreriaApple from "@apple/app-store-server-library";

const FIRMA_BUONA = Buffer.from("firma-buona").toString("base64url");
const FIRMA_FALSA = Buffer.from("firma-falsa").toString("base64url");
const FIRMA_RETE = Buffer.from("rete-assente").toString("base64url");

type Oggetto = Record<string, unknown>;

function impacchetta(payload: Oggetto, firma: string): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "ES256" })}.${b(payload)}.${firma}`;
}
export const firmato = (p: Oggetto) => impacchetta(p, FIRMA_BUONA);
export const contraffatto = (p: Oggetto) => impacchetta(p, FIRMA_FALSA);
export const firmatoSenzaRete = (p: Oggetto) => impacchetta(p, FIRMA_RETE);

/**
 * Riceve la libreria autentica come argomento: importarla qui bloccherebbe il
 * `vi.mock` che la sta costruendo, in attesa l'uno dell'altra.
 */
export function creaVerificatoreFinto(apple: typeof LibreriaApple) {
  const { VerificationException, VerificationStatus } = apple;
  return class VerificatoreFinto {
    constructor(
      _radici: Buffer[],
      _online: boolean,
      readonly environment: string,
      readonly bundleId: string,
      readonly appAppleId?: number,
    ) {}

    apri(jws: string): Oggetto {
      const [, corpo, firma] = jws.split(".");
      if (firma === FIRMA_RETE) {
        throw new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE);
      }
      if (firma !== FIRMA_BUONA) {
        throw new VerificationException(VerificationStatus.VERIFICATION_FAILURE);
      }
      return JSON.parse(Buffer.from(corpo!, "base64url").toString("utf8")) as Oggetto;
    }
    ambiente(p: Oggetto): void {
      if (p.environment !== this.environment) {
        throw new VerificationException(VerificationStatus.INVALID_ENVIRONMENT);
      }
    }
    async verifyAndDecodeTransaction(jws: string): Promise<Oggetto> {
      const p = this.apri(jws);
      if (p.bundleId !== this.bundleId) {
        throw new VerificationException(VerificationStatus.INVALID_APP_IDENTIFIER);
      }
      this.ambiente(p);
      return p;
    }
    async verifyAndDecodeRenewalInfo(jws: string): Promise<Oggetto> {
      const p = this.apri(jws);
      this.ambiente(p);
      return p;
    }
    async verifyAndDecodeNotification(jws: string): Promise<Oggetto> {
      const p = this.apri(jws);
      const d = (p.data ?? p.summary ?? {}) as Oggetto;
      if (
        d.bundleId !== this.bundleId ||
        (this.environment === "Production" && d.appAppleId !== this.appAppleId)
      ) {
        throw new VerificationException(VerificationStatus.INVALID_APP_IDENTIFIER);
      }
      this.ambiente(d);
      return p;
    }
  };
}

export const GIORNO = 86_400_000;

export function transazione(extra: Oggetto = {}): Oggetto {
  const ora = Date.now();
  return {
    bundleId: "com.fitmeshsync.app",
    productId: "fitmesh_pro_sub",
    type: "Auto-Renewable Subscription",
    environment: "Production",
    transactionId: "1",
    originalTransactionId: "1",
    purchaseDate: ora - GIORNO,
    expiresDate: ora + 180 * GIORNO,
    signedDate: ora - 1000,
    ...extra,
  };
}

export function rinnovo(extra: Oggetto = {}): Oggetto {
  return {
    originalTransactionId: "1",
    productId: "fitmesh_pro_sub",
    autoRenewProductId: "fitmesh_pro_sub",
    autoRenewStatus: 1,
    environment: "Production",
    signedDate: Date.now() - 1000,
    ...extra,
  };
}

/** Il `signedPayload` completo, con i due JWS annidati come li manda Apple. */
export function notifica(args: {
  tipo: string;
  sottotipo?: string;
  tx?: Oggetto;
  rinnovo?: Oggetto;
  environment?: "Production" | "Sandbox";
  dati?: Oggetto;
}): string {
  const environment = args.environment ?? "Production";
  return firmato({
    notificationType: args.tipo,
    ...(args.sottotipo ? { subtype: args.sottotipo } : {}),
    notificationUUID: "00000000-0000-4000-8000-0000000000ff",
    version: "2.0",
    signedDate: Date.now(),
    data: {
      bundleId: "com.fitmeshsync.app",
      environment,
      ...(environment === "Production" ? { appAppleId: 6779751708 } : {}),
      ...(args.tx ? { signedTransactionInfo: firmato({ ...args.tx, environment }) } : {}),
      ...(args.rinnovo ? { signedRenewalInfo: firmato({ ...args.rinnovo, environment }) } : {}),
      ...args.dati,
    },
  });
}
