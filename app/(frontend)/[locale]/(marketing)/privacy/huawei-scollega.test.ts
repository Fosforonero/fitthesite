// La privacy policy non deve dire che «Scollega» cancella i dati di Huawei.
//
// PERCHE' QUESTO FILE
// -------------------
// La frase «(cancellando i dati locali sincronizzati da Huawei)» era falsa: nel
// codice dell'app (CoordinatoreHuawei.scollega) «Scollega» ferma la lettura e
// dimentica lo stato del collegamento, ma non tocca i dati gia' importati, che
// restano sul telefono. La cancellazione e' un gesto separato. Il testo e'
// stato corretto nelle sei lingue in cui la pagina e' scritta (le altre nove
// lingue del sito mostrano la versione inglese).
//
// Il test tiene agganciato il paragrafo Huawei: nessuna delle sei vecchie
// frasi, l'etichetta del pulsante come la mostra la build di quella lingua, la
// dichiarazione che i dati restano sul telefono, nessun trattino lungo.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SORGENTE = readFileSync(
  join(process.cwd(), "app/(frontend)/[locale]/(marketing)/privacy/page.tsx"),
  "utf8",
);

const NB = "\u00a0";

const LINGUE = ["IT", "EN", "ES", "DE", "PT", "FR"] as const;

function corpo(lingua: (typeof LINGUE)[number]): string {
  const i = LINGUE.indexOf(lingua);
  const inizio = SORGENTE.indexOf(`function Privacy${lingua}(`);
  expect(inizio, `manca function Privacy${lingua}`).toBeGreaterThan(-1);
  const fine = LINGUE[i + 1]
    ? SORGENTE.indexOf(`function Privacy${LINGUE[i + 1]}(`)
    : SORGENTE.length;
  return SORGENTE.slice(inizio, fine);
}

/** Il paragrafo <p> che apre con «Huawei Health Service Kit (...)» e descrive il collegamento. */
function paragrafoHuawei(lingua: (typeof LINGUE)[number]): string {
  const c = corpo(lingua);
  const ancora = c.indexOf("<code>step.read</code>");
  expect(ancora, `${lingua}: manca il paragrafo Huawei`).toBeGreaterThan(-1);
  const inizio = c.lastIndexOf("<p", ancora);
  const fine = c.indexOf("</p>", ancora);
  return c.slice(inizio, fine);
}

const VECCHIE_FRASI: Record<(typeof LINGUE)[number], RegExp> = {
  IT: /cancellando i dati locali sincronizzati da Huawei/,
  EN: /clearing local Huawei-synced data/,
  ES: /eliminando los datos locales de Huawei/,
  DE: /wodurch lokale Huawei-Daten gelöscht werden/,
  PT: /removendo os dados locais da Huawei/,
  FR: /ce qui supprime les données locales Huawei/,
};

/**
 * Etichetta del pulsante e voce di uscita come le rende la build dell'app in
 * quella lingua (chiavi polarDedicataScollega e settingsLeaveAndRemoveTitle di
 * app_<lingua>.arb), e la frase che dice dove restano i dati.
 */
const ATTESE: Record<
  (typeof LINGUE)[number],
  { pulsante: string; uscita: string; restano: string }
> = {
  IT: {
    pulsante: "«Scollega»",
    uscita: "«Esci e rimuovi i miei dati da questo telefono»",
    restano: "che restano sul telefono",
  },
  EN: {
    pulsante: "“Disconnect”",
    uscita: "“Sign out and remove my data from this phone”",
    restano: "which stays on your phone",
  },
  ES: {
    pulsante: "«Desconectar»",
    uscita: "«Cerrar sesión y quitar mis datos de este teléfono»",
    restano: "que siguen en tu teléfono",
  },
  DE: {
    pulsante: "„Trennen“",
    uscita: "„Abmelden und meine Daten von diesem Telefon entfernen“",
    restano: "sie bleiben auf Ihrem Telefon",
  },
  PT: {
    pulsante: "“Desligar”",
    uscita: "“Terminar sessão e remover os meus dados deste telefone”",
    restano: "que permanecem no seu telefone",
  },
  FR: {
    pulsante: `«${NB}Déconnecter${NB}»`,
    uscita: `«${NB}Me déconnecter et supprimer mes données de ce téléphone${NB}»`,
    restano: "qui restent sur votre téléphone",
  },
};

describe("privacy: «Scollega» Huawei non cancella i dati", () => {
  for (const lingua of LINGUE) {
    describe(lingua, () => {
      const p = paragrafoHuawei(lingua);

      it("non dice piu' che scollegare cancella i dati locali", () => {
        expect(p).not.toMatch(VECCHIE_FRASI[lingua]);
      });

      it("cita il pulsante come lo rende l'app in questa lingua", () => {
        expect(p).toContain(ATTESE[lingua].pulsante);
      });

      it("dice che i dati importati restano sul telefono", () => {
        expect(p).toContain(ATTESE[lingua].restano);
      });

      it("indica la voce che toglie i dati dal telefono", () => {
        expect(p).toContain(ATTESE[lingua].uscita);
      });

      it("non usa il trattino lungo", () => {
        expect(p).not.toContain("\u2014");
      });

      it("tiene la dichiarazione che i dati restano solo sul dispositivo", () => {
        // Il testo accanto a «Scollega» non deve aver perso l'affermazione
        // sulla conservazione locale e sui quattro permessi di sola lettura.
        for (const permesso of [
          "step.read",
          "activityrecord.read",
          "heartrate.read",
          "sleep.read",
        ]) {
          expect(p).toContain(permesso);
        }
      });
    });
  }
});
