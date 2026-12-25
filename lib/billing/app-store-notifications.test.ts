/**
 * Con la libreria Apple AUTENTICA: una notifica che non viene da Apple non
 * passa. Il resto del percorso usa un finto, quindi questa prova serve a dire
 * che il finto sta al posto di una verifica che esiste davvero.
 */
import { Environment, SignedDataVerifier } from "@apple/app-store-server-library";
import { describe, expect, it } from "vitest";

import { notifica, transazione } from "@/test/apple-finta";
import { verifierFor } from "./app-store-jws";
import { verificaNotifica } from "./app-store-notifications";

describe("verifica autentica delle notifiche", () => {
  it("usa il verificatore ufficiale, con i controlli online e l'app id", () => {
    const v = verifierFor(Environment.PRODUCTION) as unknown as {
      enableOnlineChecks: boolean; appAppleId: number; bundleId: string;
    };
    expect(v).toBeInstanceOf(SignedDataVerifier);
    expect(v).toMatchObject({ enableOnlineChecks: true, appAppleId: 6779751708, bundleId: "com.fitmeshsync.app" });
  });

  it("payload ben formato ma non firmato da Apple: respinto", async () => {
    for (const environment of ["Production", "Sandbox"] as const) {
      const esito = await verificaNotifica(notifica({ tipo: "DID_RENEW", environment, tx: transazione() }));
      expect(esito.kind).toBe("rejected");
    }
  });
});
