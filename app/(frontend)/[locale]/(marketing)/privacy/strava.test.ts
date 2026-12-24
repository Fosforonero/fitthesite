// La privacy policy deve descrivere il collegamento Strava, in tutte le lingue
// in cui la pagina e' scritta (le altre nove del sito mostrano l'inglese).
//
// PERCHE' QUESTO FILE
// -------------------
// La Strava API Policy (in vigore dal 01/06/2026) lo chiede:
//  7.3  una privacy che «explains how you collect, store, use, or transfer any
//       Personal Data via your Developer Application»;
//  6.5  «Strava may monitor and collect Usage Data and may use Usage Data for
//       any business purpose, internal or external [...] You agree to include
//       a statement to this effect in your privacy policy»;
//  2.1  come ritirare il consenso e come chiedere la cancellazione;
//  2.5  «You must also provide the user with written confirmation of
//       successful deletion».
// Il testo vale per l'app pubblicata e per la successiva: niente numero di
// versione ne' data da cui varrebbe un percorso non ancora pubblico.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SORGENTE = readFileSync(
  join(process.cwd(), "app/(frontend)/[locale]/(marketing)/privacy/page.tsx"),
  "utf8",
);

const LINGUE = ["IT", "EN", "ES", "DE", "PT", "FR"] as const;
type Lingua = (typeof LINGUE)[number];

function corpo(lingua: Lingua): string {
  const inizio = SORGENTE.indexOf(`function Privacy${lingua}(`);
  expect(inizio, `manca function Privacy${lingua}`).toBeGreaterThan(-1);
  const succ = LINGUE[LINGUE.indexOf(lingua) + 1];
  return SORGENTE.slice(inizio, succ ? SORGENTE.indexOf(`function Privacy${succ}(`) : undefined);
}

/** Dal titoletto «Strava (...)» alla fine della sezione 3. */
function bloccoStrava(lingua: Lingua): string {
  const c = corpo(lingua);
  const inizio = c.indexOf("<strong>Strava (");
  expect(inizio, `${lingua}: manca il paragrafo Strava`).toBeGreaterThan(-1);
  return c.slice(inizio, c.indexOf("</Section>", inizio));
}

const ATTESE: Record<
  Lingua,
  { usoApi: RegExp; confermaScritta: RegExp; permessiVecchi: RegExp; nonUnite: RegExp; pulsante: string; titolare: RegExp; profilo: RegExp }
> = {
  IT: {
    usoApi: /Strava può monitorare e raccogliere dati sull'uso .* qualsiasi finalità aziendale, interna o esterna/,
    confermaScritta: /ti confermiamo per iscritto/,
    permessiVecchi: /versione precedente dell'app conserva i permessi/,
    nonUnite: /non vengono salvate, unite ai tuoi altri dati/,
    pulsante: "«Disconnetti»",
    titolare: /titolare autonomo/,
    profilo: /riepilogo del tuo profilo .* lo scarta/,
  },
  EN: {
    usoApi: /Strava may monitor and collect data about .* any business purpose, internal or external/,
    confermaScritta: /we will confirm in writing/,
    permessiVecchi: /earlier version of the app keep the broader permissions/,
    nonUnite: /not saved, combined with your other data/,
    pulsante: "“Disconnect”",
    titolare: /independent controller/,
    profilo: /summary of your profile .* discards it/,
  },
  ES: {
    usoApi: /Strava puede supervisar y recopilar datos sobre el uso .* cualquier finalidad empresarial, interna o externa/,
    confermaScritta: /te confirmaremos por escrito/,
    permessiVecchi: /versión anterior de la app conservan los permisos/,
    nonUnite: /no se guardan, no se combinan con tus otros datos/,
    pulsante: "«Desconectar»",
    titolare: /responsable independiente/,
    profilo: /resumen de tu perfil .* lo descarta/,
  },
  DE: {
    usoApi: /Strava kann Daten darüber erfassen und auswerten, .* beliebige interne oder externe Geschäftszwecke/,
    confermaScritta: /bestätigen wir Ihnen schriftlich/,
    permessiVecchi: /früheren App-Version verbunden .* weiter reichenden Berechtigungen/,
    nonUnite: /weder gespeichert noch mit Ihren anderen Daten zusammengeführt/,
    pulsante: "„Trennen“",
    titolare: /eigenständiger Verantwortlicher/,
    profilo: /Kurzfassung Ihres Profils .* verwirft sie/,
  },
  PT: {
    usoApi: /O Strava pode monitorar e coletar dados sobre o uso .* qualquer finalidade comercial, interna ou externa/,
    confermaScritta: /confirmaremos por escrito/,
    permessiVecchi: /versão anterior do app mantém as permissões/,
    nonUnite: /não são salvas, combinadas com os seus outros dados/,
    pulsante: "“Desligar”",
    titolare: /controlador independente/,
    profilo: /resumo do seu perfil .* o descarta/,
  },
  FR: {
    usoApi: /Strava peut surveiller et collecter des données sur l'utilisation .* toute finalité commerciale, interne ou externe/,
    confermaScritta: /vous confirmerons par écrit/,
    permessiVecchi: /version antérieure de l'application conservent les autorisations/,
    nonUnite: /ni enregistrées, ni combinées avec vos autres données/,
    pulsante: "«\u00a0Déconnecter\u00a0»",
    titolare: /responsable de traitement indépendant/,
    profilo: /résumé de votre profil .* l'écarte/,
  },
};

describe("privacy: il collegamento Strava", () => {
  for (const lingua of LINGUE) {
    describe(lingua, () => {
      it("dice permesso richiesto, dati mostrati e attribuzione Garmin", () => {
        const b = bloccoStrava(lingua);
        expect(b).toContain("<code>activity:read</code>");
        expect(b).toContain("30");
        expect(b).toContain("Garmin");
        expect(b).toMatch(ATTESE[lingua].permessiVecchi);
        expect(b).toMatch(ATTESE[lingua].nonUnite);
      });

      it("6.5: dichiara i dati d'uso raccolti da Strava", () => {
        expect(bloccoStrava(lingua)).toMatch(ATTESE[lingua].usoApi);
      });

      it("2.1 e 2.5: come scollegare, come chiedere la cancellazione, conferma scritta", () => {
        const b = bloccoStrava(lingua);
        expect(b).toContain(ATTESE[lingua].pulsante);
        expect(b).toContain("mailto:privacy@fitmesh.fit");
        expect(b).toMatch(ATTESE[lingua].confermaScritta);
        expect(b).toContain("https://www.strava.com/settings/apps");
      });

      it("7.3: rimanda all'informativa di Strava", () => {
        expect(bloccoStrava(lingua)).toContain("https://www.strava.com/legal/privacy");
      });

      it("non promette versioni ne' date, non usa il trattino lungo", () => {
        const b = bloccoStrava(lingua);
        expect(b).not.toMatch(/3\.1[1-9]/);
        expect(b).not.toMatch(/202[6-9]/);
        expect(b).not.toContain("\u2014");
      });

      it("Strava e' titolare autonomo, quindi non sta fra i nostri responsabili", () => {
        expect(bloccoStrava(lingua)).toMatch(ATTESE[lingua].titolare);
        expect(corpo(lingua)).not.toContain('["Strava (Strava, Inc.)"');
      });

      it("7.3: dice che il profilo ricevuto allo scambio viene scartato", () => {
        expect(bloccoStrava(lingua)).toMatch(ATTESE[lingua].profilo);
      });

      it("Vercel: la regione dichiarata e' quella in cui girano le funzioni", () => {
        expect(corpo(lingua)).not.toContain("fra1");
        expect(corpo(lingua)).toMatch(/\["Vercel Inc\.", ".*Washington/);
      });
    });
  }
});
