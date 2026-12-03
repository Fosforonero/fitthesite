/**
 * 194 (3/12/2026): la voce «Vercel» della sezione 6 dell'informativa (sei
 * lingue) descrive i flussi verificati dei servizi collegati direttamente.
 *
 * Fatti nel codice che la voce dichiara:
 *  - le funzioni non fissano una regione: vercel.json senza `regions`, nessuna
 *    route con `preferredRegion` (il progetto di produzione gira in iad1,
 *    Washington D.C., verificato dall'orchestratore il 3/12 sui metadati);
 *  - Garmin: i webhook (app/api/v1/garmin/webhook/*) ricevono e controllano i
 *    riepiloghi e li salvano nel database (lib/garmin/ingestione/ricezione.ts),
 *    il cron garmin-ingestione li elabora (vercel.json, worker.ts), l'app li
 *    legge da /api/v1/garmin/data;
 *  - Polar: descritto nella voce PRIVACY_POLAR.s6 (gli allenamenti passano
 *    senza essere salvati): la voce Vercel ci rimanda e non lo ripete.
 * Garanzie (3/12 pomeriggio, regola di Matteo): solo quelle documentate. Le
 * SCC 2021/914 del DPA pubblico di Vercel (piano Pro) per i dati che non sono
 * dati sulla salute; il DPA (Schedule 1 §6.1) esclude le categorie
 * particolari, quindi nessuna garanzia per allenamenti Polar e riepiloghi
 * Garmin. Il DPF (registro ufficiale, partecipante 6847, verificato da
 * Matteo) solo come informazione sul fornitore. Polar nella versione negli
 * store: scambio OAuth via Vercel, allenamenti letti dall'app.
 *
 * Il mutante 10-mutante-vercel-dpf del giro precedente («Vercel participates
 * in the EU-US Data Privacy Framework») vietava il DPF in blocco; ora il DPF
 * e' ammesso in una frase sola, che deve iniziare con la formula del
 * fornitore e non contenere SCC, garanzie o basi del trasferimento.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PRIVACY_POLAR } from "./privacy-polar-copy";
import { VERCEL_S6, VERCEL_S11 } from "./privacy-vercel-copy";

type Lingua = "it" | "en" | "es" | "de" | "pt" | "fr";
const LINGUE: Lingua[] = ["it", "en", "es", "de", "pt", "fr"];

const SORGENTE = readFileSync(join(process.cwd(), "app/(frontend)/[locale]/(marketing)/privacy/page.tsx"), "utf8");
const corpo = (i: number) => {
  const nome = (l: Lingua) => `function Privacy${l.toUpperCase()}(`;
  const inizio = SORGENTE.indexOf(nome(LINGUE[i]));
  const fine = LINGUE[i + 1] ? SORGENTE.indexOf(nome(LINGUE[i + 1])) : SORGENTE.length;
  expect(inizio).toBeGreaterThan(0);
  return SORGENTE.slice(inizio, fine);
};
const sezione = (c: string, n: number) => {
  const inizio = c.indexOf(`<Section title="${n}.`);
  const fine = c.indexOf(`<Section title="${n + 1}.`, inizio);
  expect(inizio).toBeGreaterThan(0);
  expect(fine).toBeGreaterThan(inizio);
  return c.slice(inizio, fine);
};

/**
 * 3/12/2026 pomeriggio (regola di Matteo per i testi): ai flussi FitMesh si
 * attribuiscono solo le garanzie documentate. Le SCC 2021/914 del DPA di
 * Vercel valgono per i dati che non sono dati sulla salute (il DPA, Schedule 1
 * §6.1, esclude le categorie particolari): la frase che le cita e' limitata a
 * quei dati e non nomina allenamenti, riepiloghi, Garmin o Polar. Il DPF e'
 * un'informazione sul fornitore («Vercel Inc. e' certificata...»), mai la
 * base o la garanzia di un trasferimento di FitMesh. Le frasi sui riepiloghi
 * Garmin e sugli allenamenti Polar non citano nessuna garanzia.
 */
const SCC: Record<Lingua, { limite: string; clausole: string; dpa: string }> = {
  it: { limite: "Per i dati che non sono dati sulla salute", clausole: "clausole contrattuali tipo (SCC) approvate dalla Commissione europea (decisione 2021/914)", dpa: "contenute nell'accordo sul trattamento dei dati (DPA) di Vercel" },
  en: { limite: "For data that is not health data", clausole: "Standard Contractual Clauses (SCC) approved by the European Commission (Decision 2021/914)", dpa: "included in Vercel's Data Processing Addendum (DPA)" },
  es: { limite: "Para los datos que no son datos de salud", clausole: "Cláusulas Contractuales Tipo (CCT) aprobadas por la Comisión Europea (Decisión 2021/914)", dpa: "incluidas en el acuerdo de tratamiento de datos (DPA) de Vercel" },
  de: { limite: "Für Daten, die keine Gesundheitsdaten sind", clausole: "Standardvertragsklauseln (SCC, Beschluss 2021/914)", dpa: "die im Datenverarbeitungsvertrag (DPA) von Vercel enthalten sind" },
  pt: { limite: "Para os dados que não são dados de saúde", clausole: "Cláusulas Contratuais Padrão (SCC) aprovadas pela Comissão Europeia (Decisão 2021/914)", dpa: "incluídas no acordo de tratamento de dados (DPA) da Vercel" },
  fr: { limite: "Pour les données qui ne sont pas des données de santé", clausole: "Clauses Contractuelles Types (CCT) approuvées par la Commission européenne (Décision 2021/914)", dpa: "incluses dans l'accord de traitement des données (DPA) de Vercel" },
};
/** Il DPF come informazione sul fornitore, in una frase a se'. */
const DPF_FORNITORE: Record<Lingua, string> = {
  it: "Vercel Inc. è inoltre certificata nell'ambito del Data Privacy Framework UE-USA",
  en: "Vercel Inc. is also certified under the EU-US Data Privacy Framework",
  es: "Además, Vercel Inc. está certificada en el marco del Data Privacy Framework entre la UE y Estados Unidos",
  de: "Vercel Inc. ist außerdem nach dem EU-US Data Privacy Framework zertifiziert",
  pt: "A Vercel Inc. também é certificada no âmbito do EU-US Data Privacy Framework",
  fr: "Vercel Inc. est par ailleurs certifiée dans le cadre du Data Privacy Framework UE-États-Unis",
};
/** Garmin diretto non e' in produzione: la frase vale solo quando c'e'. */
const GARMIN_SE: Record<Lingua, string> = {
  it: "quando questo collegamento è disponibile nella tua versione dell'app",
  en: "when this connection is available in your version of the app",
  es: "cuando esta conexión esté disponible en tu versión de la app",
  de: "sobald diese Verbindung in Ihrer App-Version verfügbar ist",
  pt: "quando essa conexão estiver disponível na sua versão do app",
  fr: "lorsque cette connexion est disponible dans votre version de l'app",
};
/** Qualunque richiamo a una garanzia o a una base del trasferimento. */
const GARANZIA = /\bSCC\b|\bCCT\b|2021\/914|\bDPA\b|Data Privacy Framework|\bDPF\b|garanzi|safeguard|garantía|Garantie|garantia|garantie|clausol|clause|cláusula|Klausel/i;
/** Nella frase del DPF nessuna parola che ne faccia una base o una garanzia. */
const DPF_COME_BASE = /\bSCC\b|\bCCT\b|2021\/914|garanzi|safeguard|garantía|Garantie|garantia|garantie|basat|based|basad|basea|base\b|Grundlage|encadr|trasferiment|transfer|übermittl|transfert/i;
/** Dati sulla salute dei servizi collegati direttamente. */
const SALUTE = /allenament|workout|entrenamiento|Training|treino|entraînement|riepilog|summar|resúmen|resumen|Zusammenfassung|resumo|résumé/i;
const FIRMATO = /sottoscritt|signed|firmad|unterzeichn|assinad|signé/i;
/** Frasi (fino a «.» o «;»), senza spezzare «Inc.» e «D.C.». */
const frasi = (t: string) => t.split(/(?<=[.;])(?<!\b(?:Inc|D\.C)\.)\s+/);
/**
 * Polar nella versione oggi negli store (192): lo scambio OAuth passa da
 * /api/v1/oauth/polar/exchange su Vercel (main a9461268: il codice entra, il
 * token e l'ID utente Polar tornano all'app), gli allenamenti l'app li legge
 * direttamente da Polar. In questo ramo la route e' ritirata (410): la
 * versione successiva legge dal server (proxy /dati/esercizi).
 */
const POLAR_STORE: Record<Lingua, string[]> = {
  it: ["Nella versione dell'app oggi negli store", "gli allenamenti l'app li legge poi direttamente da Polar"],
  en: ["In the version of the app currently in the stores", "the app then reads the workouts directly from Polar"],
  es: ["En la versión de la app que está hoy en las tiendas", "la app lee después los entrenamientos directamente de Polar"],
  de: ["In der App-Version, die derzeit in den Stores ist", "die Trainingseinheiten liest die App dann direkt bei Polar"],
  pt: ["Na versão do app que está hoje nas lojas", "o app lê depois os treinos diretamente da Polar"],
  fr: ["Dans la version de l'app actuellement dans les stores", "l'app lit ensuite les entraînements directement chez Polar"],
};
/** L'unica frase della voce Polar che richiama le clausole: solo dati del collegamento. */
const POLAR_COLLEGAMENTO: Record<Lingua, string> = {
  it: "Per i dati del collegamento che passano da Vercel (codice di autorizzazione, token di accesso, ID utente Polar, identificativo casuale) valgono le clausole indicate sopra per Vercel",
  en: "For the connection data that goes through Vercel (authorization code, access token, Polar user ID, random identifier), the clauses indicated above for Vercel apply",
  es: "Para los datos de la conexión que pasan por Vercel (código de autorización, token de acceso, ID de usuario de Polar, identificador aleatorio) se aplican las cláusulas indicadas arriba para Vercel",
  de: "Für die Verbindungsdaten, die über Vercel laufen (Autorisierungscode, Zugriffstoken, Polar-Nutzer-ID, Zufallskennung), gelten die oben für Vercel genannten Klauseln",
  pt: "Para os dados da conexão que passam pela Vercel (código de autorização, token de acesso, ID de usuário da Polar, identificador aleatório) valem as cláusulas indicadas acima para a Vercel",
  fr: "Pour les données de connexion qui passent par Vercel (code d'autorisation, jeton d'accès, identifiant utilisateur Polar, identifiant aléatoire), les clauses indiquées ci-dessus pour Vercel s'appliquent",
};
const ALLENAMENTI = /allenament|workout|entrenamiento|Training|treino|entraînement/i;
const REGIONE_VECCHIA = /fra1|regione preferita|preferred region|región preferida|bevorzugte Region|região preferencial|région préférée/i;

function file(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? file(p) : [p];
  });
}

describe("fatti: dove girano le funzioni", () => {
  it("vercel.json non fissa regioni; i cron di Garmin e Polar girano sulle funzioni", () => {
    const v = JSON.parse(readFileSync(join(process.cwd(), "vercel.json"), "utf8")) as Record<string, unknown>;
    expect(v).not.toHaveProperty("regions");
    const cron = (v.crons as Array<{ path: string }>).map((c) => c.path);
    expect(cron).toContain("/api/cron/garmin-ingestione");
    expect(cron).toContain("/api/cron/polar-revoche");
  });

  it("nessuna route dichiara preferredRegion o regions", () => {
    const rotte = file(join(process.cwd(), "app")).filter((p) => /route\.tsx?$/.test(p));
    expect(rotte.length).toBeGreaterThan(0);
    for (const r of rotte) expect(readFileSync(r, "utf8"), r).not.toMatch(/preferredRegion|export const regions/);
    for (const r of ["app/api/v1/garmin/webhook/dailies/route.ts", "app/api/v1/garmin/data/route.ts", "app/api/v1/polar/dati/esercizi"]) {
      expect(existsSync(join(process.cwd(), r)), r).toBe(true);
    }
  });
});

describe("sezione 6: voce Vercel nei flussi verificati", () => {
  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la pagina usa la voce Vercel nella sezione 6, una volta", (l, i) => {
    const c = corpo(i);
    const usi = (t: string) => (t.match(new RegExp(`VERCEL_S6\\.${l}(?!\\w)`, "g")) ?? []).length;
    expect(usi(c)).toBe(1);
    expect(usi(sezione(c, 6))).toBe(1);
    // Nessuna voce Vercel scritta a mano nella sezione 6.
    expect(sezione(c, 6)).not.toMatch(/\["Vercel/);
  });

  it.each(LINGUE)("%s: Washington D.C., servizi diretti, Garmin solo quando disponibile", (l) => {
    const [titolo, testo] = VERCEL_S6[l];
    expect(titolo).toMatch(/^Vercel \(/);
    expect(testo).toMatch(/Washington,? D\.C\./);
    expect(testo).toContain("Garmin");
    expect(testo).toContain(GARMIN_SE[l]);
    expect(testo).toContain("Polar AccessLink");
    expect(testo).not.toMatch(REGIONE_VECCHIA);
    // Il DPA di Vercel e' quello pubblico del piano Pro: non uno firmato a parte.
    expect(testo).not.toMatch(FIRMATO);
  });

  it.each(LINGUE)("%s: SCC 2021/914 solo per i dati che non sono dati sulla salute", (l) => {
    const [, testo] = VERCEL_S6[l];
    const conScc = frasi(testo).filter((f) => f.includes("2021/914"));
    expect(conScc).toHaveLength(1);
    const [f] = conScc;
    expect(f.startsWith(SCC[l].limite), f).toBe(true);
    expect(f).toContain(SCC[l].clausole);
    expect(f).toContain(SCC[l].dpa);
    // La frase delle clausole non copre allenamenti o riepiloghi, ne' un servizio per nome.
    expect(f).not.toMatch(SALUTE);
    expect(f).not.toMatch(/Garmin|Polar|Data Privacy Framework|\bDPF\b/);
  });

  it.each(LINGUE)("%s: DPF ammesso come informazione sul fornitore, mai come base o garanzia", (l) => {
    const [, testo] = VERCEL_S6[l];
    const conDpf = frasi(testo).filter((f) => /Data Privacy Framework|\bDPF\b/.test(f));
    expect(conDpf).toHaveLength(1);
    const [f] = conDpf;
    expect(f.startsWith(DPF_FORNITORE[l]), f).toBe(true);
    expect(f).not.toMatch(DPF_COME_BASE);
    expect(f).not.toMatch(SALUTE);
  });

  it.each(LINGUE)("%s: nessuna garanzia attribuita ai riepiloghi Garmin e agli allenamenti Polar", (l) => {
    const [, vercel] = VERCEL_S6[l];
    const [, polar] = PRIVACY_POLAR[l].s6;
    for (const f of [...frasi(vercel), ...frasi(polar)]) {
      if (SALUTE.test(f) || /Garmin/.test(f)) expect(f).not.toMatch(GARANZIA);
    }
  });

  it.each(LINGUE)("%s: la voce Vercel e quella Polar non si ripetono e non si contraddicono", (l) => {
    const [, vercel] = VERCEL_S6[l];
    const [, polar] = PRIVACY_POLAR[l].s6;
    // Gli allenamenti Polar sono descritti solo nella voce Polar; la voce Vercel rimanda.
    expect(vercel).not.toMatch(ALLENAMENTI);
    expect(polar).toMatch(ALLENAMENTI);
    // Le clausole sono scritte per esteso solo nella voce Vercel; la voce Polar le
    // richiama in una sola frase, per i soli dati del collegamento.
    expect(polar).not.toContain("2021/914");
    expect(polar).not.toContain("SCC + DPA");
    expect(polar).not.toMatch(/Data Privacy Framework|\bDPF\b/);
    const conGaranzia = frasi(polar).filter((f) => GARANZIA.test(f));
    expect(conGaranzia).toHaveLength(1);
    expect(conGaranzia[0].startsWith(POLAR_COLLEGAMENTO[l]), conGaranzia[0]).toBe(true);
    // La versione oggi negli store: scambio del codice via Vercel, allenamenti letti dall'app.
    for (const f of POLAR_STORE[l]) expect(polar, `${l}: ${f}`).toContain(f);
    // Stesso paese per le funzioni in entrambe.
    expect(polar).toMatch(/Stati Uniti|United States|Estados Unidos|USA|États-Unis/);
  });

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la sezione 5 non dichiara piu' una regione europea per le funzioni", (l, i) => {
    const s5 = sezione(corpo(i), 5);
    expect(s5).not.toMatch(REGIONE_VECCHIA);
    expect(s5).toMatch(/Washington,? D\.C\./);
  });
});

/**
 * 3/12/2026 sera (rilievo dei revisori, C-SITO 2): fuori dalla voce VERCEL_S6
 * la pagina dava ancora ai flussi FitMesh garanzie non documentate. La
 * sezione 11 diceva «DPA firmato + SCC» per tutto l'hosting Vercel (il DPA e'
 * quello pubblico del piano Pro, e lo Schedule 1 §6.1 esclude i dati sulla
 * salute) con «edge globale»; il paragrafo sulla valutazione dei trasferimenti
 * diceva che i dati trasferiti «non includono identificatori biometrici puri»
 * e faceva del DPF un elemento della valutazione. Regola: la voce Vercel della
 * sezione 11 viene dal modulo (VERCEL_S11), limita il DPA ai dati che non sono
 * dati sulla salute e rimanda alla sezione 6; il paragrafo finale della sezione
 * 6 non cita il DPF (in nessuna forma), non qualifica i dati trasferiti e dice
 * che ogni garanzia vale solo per i dati per cui e' indicata.
 */
const DPF_QUALSIASI = /Data Privacy Framework|\bDPF\b|Marco de Privacidad|Cadre de protection des données|Datenschutzrahmen/i;
const DATI_QUALIFICATI = /biometri|biométri|limitati|is limited|limitados|begrenzt|limitées/i;
const EDGE = /edge glob|global edge|globale Edge|edge global/i;
const SOLO_PER_I_DATI_INDICATI: Record<Lingua, string> = {
  it: "Ogni garanzia indicata in questa sezione vale solo per i dati per cui è indicata",
  en: "Each safeguard stated in this section applies only to the data for which it is stated",
  es: "Cada garantía indicada en esta sección se aplica solo a los datos para los que se indica",
  de: "Jede in diesem Abschnitt genannte Garantie gilt nur für die Daten, für die sie genannt ist",
  pt: "Cada garantia indicada nesta seção vale somente para os dados para os quais é indicada",
  fr: "Chaque garantie indiquée dans cette section ne s'applique qu'aux données pour lesquelles elle est indiquée",
};
const SEZIONE_6_RIMANDO: Record<Lingua, string> = { it: "sezione 6", en: "section 6", es: "sección 6", de: "Abschnitt 6", pt: "seção 6", fr: "section 6" };
/** Il paragrafo dopo l'elenco della sezione 6 (valutazione dei trasferimenti). */
const paragrafoFinale = (s6: string) => s6.slice(s6.lastIndexOf("]} />"));

describe("sezioni 6 e 11: nessuna garanzia oltre a quelle documentate (C-SITO 2)", () => {
  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: il paragrafo sulla valutazione dei trasferimenti non cita il DPF e non qualifica i dati", (l, i) => {
    const p = paragrafoFinale(sezione(corpo(i), 6));
    expect(p).toMatch(/Transfer\s+Impact\s+Assessment|Evaluación\s+de\s+Impacto|Avaliação\s+de\s+Impacto|Évaluation\s+d'Impact/);
    expect(p).not.toMatch(DPF_QUALSIASI);
    expect(p).not.toMatch(DATI_QUALIFICATI);
    expect(p.replace(/\s+/g, " ")).toContain(SOLO_PER_I_DATI_INDICATI[l]);
  });

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la voce Vercel della sezione 11 viene dal modulo, senza «firmato» ne' «edge globale»", (l, i) => {
    const s11 = sezione(corpo(i), 11);
    expect(s11).not.toMatch(/\["Vercel/);
    expect((s11.match(new RegExp(`VERCEL_S11\\.${l}(?!\\w)`, "g")) ?? []).length).toBe(1);
    const [titolo, testo] = VERCEL_S11[l];
    expect(titolo).toBe("Vercel Inc.");
    expect(testo).not.toMatch(FIRMATO);
    expect(testo).not.toMatch(EDGE);
    expect(testo).not.toMatch(DPF_QUALSIASI);
    expect(testo).toMatch(/Washington,? D\.C\./);
    // Il DPA di Vercel solo per i dati che non sono dati sulla salute, e le garanzie nella sezione 6.
    const conDpa = frasi(testo).filter((f) => /\bDPA\b/.test(f));
    expect(conDpa).toHaveLength(1);
    expect(conDpa[0].startsWith(SCC[l].limite), conDpa[0]).toBe(true);
    expect(conDpa[0]).toContain(SEZIONE_6_RIMANDO[l]);
    expect(conDpa[0]).not.toMatch(SALUTE);
  });
});

/**
 * 3/12/2026 sera (rilievo dei revisori, C-SITO 3): anche altri dati sulla
 * salute passano dalle funzioni in iad1, e la sezione 6 non li descriveva.
 *  - Invio al cloud salute: l'app fa POST /api/v1/sync (app
 *    sync_repository.dart) e la route salva con upsert_fitness_metrics_v189
 *    nel database in UE. La sezione 5 rimanda alla sezione 6 per Vercel.
 *  - Suunto: l'app legge allenamenti e campioni giornalieri dal proxy
 *    /api/v1/suunto/workouts e /api/v1/suunto/247samples (lib/api/
 *    suunto-proxy.ts), che li inoltra senza scriverli nel database.
 * Regola: la voce Vercel descrive i due flussi, senza attribuire garanzie
 * (le SCC del DPA di Vercel valgono per i dati che non sono dati sulla
 * salute; BLOCCANTE R2 nei commenti del modulo).
 */
const FLUSSI_SALUTE: Record<Lingua, { cloud: string; suunto: string }> = {
  it: { cloud: "Quando l'app invia i dati salute al cloud di FitMesh (sezione 5), li invia alle funzioni, che li salvano nel database in UE", suunto: "Se hai collegato Suunto, i dati che l'app legge da Suunto passano dalle funzioni, senza esservi salvati" },
  en: { cloud: "When the app sends health data to the FitMesh cloud (section 5), it sends it to the functions, which store it in the database in the EU", suunto: "If you have connected Suunto, the data the app reads from Suunto goes through the functions, without being saved there" },
  es: { cloud: "Cuando la app envía los datos de salud a la nube de FitMesh (sección 5), los envía a las funciones, que los guardan en la base de datos en la UE", suunto: "Si has conectado Suunto, los datos que la app lee de Suunto pasan por las funciones, sin guardarse allí" },
  de: { cloud: "Wenn die App Gesundheitsdaten an die FitMesh-Cloud sendet (Abschnitt 5), sendet sie sie an die Funktionen, die sie in der Datenbank in der EU speichern", suunto: "Wenn Sie Suunto verbunden haben, laufen die Daten, die die App von Suunto liest, über die Funktionen, ohne dort gespeichert zu werden" },
  pt: { cloud: "Quando o app envia os dados de saúde para a nuvem da FitMesh (seção 5), envia-os às funções, que os salvam no banco de dados na UE", suunto: "Se você conectou a Suunto, os dados que o app lê da Suunto passam pelas funções, sem serem salvos lá" },
  fr: { cloud: "Lorsque l'app envoie les données de santé vers le cloud de FitMesh (section 5), elle les envoie aux fonctions, qui les enregistrent dans la base de données dans l'UE", suunto: "Si vous avez connecté Suunto, les données que l'app lit chez Suunto passent par les fonctions, sans y être enregistrées" },
};
const leggi = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("sezione 6: invio al cloud salute e proxy Suunto (C-SITO 3)", () => {
  it("fatti: /api/v1/sync salva nel database, il proxy Suunto inoltra senza scrivere", () => {
    expect(leggi("app/api/v1/sync/route.ts")).toContain('"upsert_fitness_metrics_v189"');
    for (const r of ["app/api/v1/suunto/workouts/route.ts", "app/api/v1/suunto/247samples/[type]/route.ts"]) {
      expect(leggi(r), r).toContain("proxySuuntoGet(");
    }
    const proxy = leggi("lib/api/suunto-proxy.ts");
    expect(proxy).toMatch(/fetch\(/);
    expect(proxy).not.toMatch(/\.from\(|\.rpc\(|insert|upsert|console\./);
  });

  it.each(LINGUE)("%s: la voce Vercel descrive i due flussi, senza garanzie", (l) => {
    const [, testo] = VERCEL_S6[l];
    const f = FLUSSI_SALUTE[l];
    for (const atteso of [f.cloud, f.suunto]) {
      const conFrase = frasi(testo).filter((x) => x.includes(atteso));
      expect(conFrase, `${l}: ${atteso}`).toHaveLength(1);
      expect(conFrase[0]).not.toMatch(GARANZIA);
    }
  });
});
