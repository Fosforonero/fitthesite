/**
 * 193 (1/12/2026): i testi pubblici su Polar AccessLink (informativa privacy,
 * 6 lingue + inglese per le altre 9; /delete-account en, it) restano
 * agganciati al codice. CRITICO P4, polar.md L2 (licenza AccessLink §3.1.2,
 * §3.1.4), testi T9-T12 da approvare
 * (.claude/stato-lavoro/193/integrazioni-dirette/polar-privacy-sito.md).
 *
 * Fatti nel codice che i testi dichiarano:
 *  - dati letti: elenco CHIUSO di mappaEsercizio (lib/polar/gestori.ts):
 *    sport, distanza, calorie, FC media e massima, piu' inizio e durata;
 *    `dispositivo` sempre null;
 *  - cancellazione dei dati di revoca entro POLITICA_REVOCHE_POLAR
 *    .giorniDichiarati dalla cancellazione dell'account (la voce in coda nasce
 *    con la cascata da auth.users, lib/polar/revoche.ts);
 *  - base giuridica della coda dopo la cancellazione dell'account: UNA
 *    costante per lingua, 6(1)(f) come la proposta per Garmin (T3);
 *  - servizio: 6(1)(b) e 9(2)(a), come la sezione 2 dell'informativa.
 *
 * 194 (3/12/2026), dopo M1 (app e1545fcaa: le righe polar_accesslink non
 * vanno mai nel cloud salute, nemmeno col consenso cloud attivo):
 *  - la sezione 3 si legge nelle stesse sezioni dell'informativa dell'app
 *    (decisione di Matteo del 3/12 mattina): riceve, invia, passa dal server,
 *    conservato e dove, trasferimenti fuori dallo SEE, rimando a Polar;
 *  - nessuna frase puo' tornare a dire che gli allenamenti sono trattati come
 *    gli altri dati sincronizzati (sezioni 5 e 7) o conservati nel cloud: la
 *    frase vecchia e' vietata per lingua, e ogni frase che nomina allenamenti
 *    e cloud, server, database o account deve contenere una negazione.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { mappaEsercizio } from "@/lib/polar/gestori";
import { POLITICA_REVOCHE_POLAR } from "@/lib/polar/revoche";

import { DELETE_ACCOUNT_COPY } from "./delete-account-copy";
import { BASE_GIURIDICA_REVOCA_POLAR, INFORMATIVA_POLAR_URL, PRIVACY_POLAR, type TestiPolar } from "./privacy-polar-copy";

const GIORNI = POLITICA_REVOCHE_POLAR.giorniDichiarati;
/** [DA DECIDERE: Matteo] Stessa base scelta per la coda Garmin (T3). Se cambia, cambiano qui e le 6 stringhe. */
const BASE_ATTESA = "6(1)(f)";
const BASE = /\d+\(\d\)\([a-f]\)/g;

type Lingua = "it" | "en" | "es" | "de" | "pt" | "fr";
const LINGUE: Lingua[] = ["it", "en", "es", "de", "pt", "fr"];

const DURATA: Record<Lingua, RegExp> = {
  it: /(\d+)\s*giorn[oi]/g,
  en: /(\d+)\s*days?/g,
  es: /(\d+)\s*d[ií]as?/g,
  de: /(\d+)\s*Tag(?:e|en)?/g,
  pt: /(\d+)\s*dias?/g,
  fr: /(\d+)\s*jours?/g,
};
const ALTRE_UNITA = /\d+\s*(ore|hours?|horas?|Stunden?|heures?|settiman[ae]|weeks?|semanas?|Wochen?|semaines?|mes[ei]s?|months?|Monate?n?|mois|minut\w*)\b/gi;
const durate = (testo: string, l: Lingua) => [...testo.matchAll(DURATA[l])].map((m) => Number(m[1]));

/** L'ancora che segue OGNI durata: la coda nasce con la cancellazione dell'account. */
const ANCORA: Record<Lingua, string> = {
  it: " dalla cancellazione dell'account",
  en: " from when your account is deleted",
  es: " desde la eliminación de la cuenta",
  de: " nach der Löschung des Kontos",
  pt: " a partir da exclusão da conta",
  fr: " à compter de la suppression du compte",
};

function ogniDurataAncorata(testo: string, l: Lingua, ancora: string) {
  const m = [...testo.matchAll(DURATA[l])];
  expect(m.length).toBeGreaterThan(0);
  for (const x of m) {
    const dopo = testo.slice(x.index! + x[0].length, x.index! + x[0].length + ancora.length);
    expect(dopo, `${l}: «${x[0]}»`).toBe(ancora);
  }
}

/** Frasi chiave per lingua: i dati letti (sezione 3) e i fatti della conservazione (sezione 7). */
const FRASI: Record<Lingua, { campi: string[]; nonLegge: string; token: string; fonte: string; giornaliero: string; cancellazione: string }> = {
  it: {
    campi: ["tipo di sport", "ora di inizio", "durata", "distanza", "calorie", "frequenza cardiaca media e massima"],
    nonLegge: "Non legge sonno, attività giornaliera, frequenza cardiaca continua né dati del dispositivo",
    token: "il token non arriva mai sul telefono",
    fonte: "Polar Electro Oy (Finlandia)",
    giornaliero: "riprova una volta al giorno",
    cancellazione: `entro ${GIORNI} giorni dalla cancellazione dell'account, anche se la revoca non è riuscita`,
  },
  en: {
    campi: ["sport type", "start time", "duration", "distance", "calories", "average and maximum heart rate"],
    nonLegge: "It does not read sleep, daily activity, continuous heart rate or device data",
    token: "the token never reaches your phone",
    fonte: "Polar Electro Oy (Finland)",
    giornaliero: "retries once a day",
    cancellazione: `within ${GIORNI} days from when your account is deleted, even if the revocation has not succeeded`,
  },
  es: {
    campi: ["tipo de deporte", "hora de inicio", "duración", "distancia", "calorías", "frecuencia cardíaca media y máxima"],
    nonLegge: "No lee el sueño, la actividad diaria, la frecuencia cardíaca continua ni datos del dispositivo",
    token: "el token nunca llega a tu teléfono",
    fonte: "Polar Electro Oy (Finlandia)",
    giornaliero: "lo vuelve a intentar una vez al día",
    cancellazione: `en un plazo de ${GIORNI} días desde la eliminación de la cuenta, aunque la revocación no haya tenido éxito`,
  },
  de: {
    campi: ["Sportart", "Startzeit", "Dauer", "Distanz", "Kalorien", "durchschnittliche und maximale Herzfrequenz"],
    nonLegge: "Schlaf, Tagesaktivität, kontinuierliche Herzfrequenz und Gerätedaten liest FitMesh nicht",
    token: "Das Token gelangt nie auf Ihr Telefon",
    fonte: "Polar Electro Oy (Finnland)",
    giornaliero: "versucht es einmal am Tag erneut",
    cancellazione: `spätestens ${GIORNI} Tage nach der Löschung des Kontos werden sie auch dann gelöscht, wenn der Widerruf nicht gelungen ist`,
  },
  pt: {
    campi: ["tipo de esporte", "hora de início", "duração", "distância", "calorias", "frequência cardíaca média e máxima"],
    nonLegge: "Não lê sono, atividade diária, frequência cardíaca contínua nem dados do dispositivo",
    token: "o token nunca chega ao seu telefone",
    fonte: "Polar Electro Oy (Finlândia)",
    giornaliero: "tenta de novo uma vez por dia",
    cancellazione: `em até ${GIORNI} dias a partir da exclusão da conta, mesmo que a revogação não tenha dado certo`,
  },
  fr: {
    campi: ["type de sport", "heure de début", "durée", "distance", "calories", "fréquence cardiaque moyenne et maximale"],
    nonLegge: "FitMesh ne lit ni le sommeil, ni l'activité quotidienne, ni la fréquence cardiaque continue, ni les données de l'appareil",
    token: "le jeton n'arrive jamais sur votre téléphone",
    fonte: "Polar Electro Oy (Finlande)",
    giornaliero: "réessaie une fois par jour",
    cancellazione: `dans un délai de ${GIORNI} jours à compter de la suppression du compte, même si la révocation n'a pas réussi`,
  },
};


/**
 * 194 (3/12/2026): frasi della sezione 3 nelle sezioni dell'app e della
 * conservazione dopo M1. I titoli delle sei voci sono fissi e in ordine.
 */
const DOPO_M1: Record<Lingua, {
  titoli: string[];
  collega: string;
  cloudSeparato: string;
  soloTelefono: string;
  nonCloud: string;
  passaggio: string;
  usa: string;
  s6Passaggio: string;
  restaTelefono: string;
  esciRimuovi: string;
  rigaTecnica: string;
}> = {
  it: {
    titoli: [
      "Cosa FitMesh riceve da Polar e perché",
      "Cosa FitMesh invia a Polar e perché",
      "Cosa passa dal server di FitMesh",
      "Cosa è conservato e dove",
      "Trasferimenti fuori dallo SEE",
      "Trattamenti di Polar per finalità proprie",
    ],
    collega: "toccando «Collega» autorizzi gli scambi descritti qui per Polar",
    cloudSeparato: "Il cloud salute di FitMesh è una scelta separata: collegare Polar non lo attiva",
    soloTelefono: "l'app li salva solo lì",
    nonCloud: "Non vanno nel cloud salute di FitMesh, nemmeno se hai attivato l'invio dei dati salute al cloud",
    passaggio: "li attraversa senza salvarli",
    usa: "Stati Uniti (Washington D.C.)",
    s6Passaggio: "anche gli allenamenti letti passano per Vercel, senza esservi salvati",
    restaTelefono: "gli allenamenti Polar sono salvati solo sul telefono e lì restano anche dopo lo scollegamento",
    esciRimuovi: "«Esci e rimuovi i miei dati da questo telefono»",
    rigaTecnica: "resta sul server solo una riga tecnica senza dati di Polar",
  },
  en: {
    titoli: [
      "What FitMesh receives from Polar, and why",
      "What FitMesh sends to Polar, and why",
      "What goes through the FitMesh server",
      "What is kept, and where",
      "Transfers outside the EEA",
      "Polar's processing for its own purposes",
    ],
    collega: "by tapping “Connect” you authorize the exchanges described here for Polar",
    cloudSeparato: "The FitMesh health cloud is a separate choice: connecting Polar does not turn it on",
    soloTelefono: "the app saves them only there",
    nonCloud: "They do not go to the FitMesh health cloud, even if you have turned on sending health data to the cloud",
    passaggio: "they go through it without being saved",
    usa: "United States (Washington, D.C.)",
    s6Passaggio: "the workouts read also go through Vercel, without being saved there",
    restaTelefono: "Polar workouts are stored only on your phone and stay there after you disconnect",
    esciRimuovi: "“Sign out and remove my data from this phone”",
    rigaTecnica: "only a technical row with no Polar data stays on the server",
  },
  es: {
    titoli: [
      "Qué recibe FitMesh de Polar y para qué",
      "Qué envía FitMesh a Polar y para qué",
      "Qué pasa por el servidor de FitMesh",
      "Qué se conserva y dónde",
      "Transferencias fuera del EEE",
      "Tratamientos de Polar para sus propios fines",
    ],
    collega: "al tocar «Conectar» autorizas los intercambios descritos aquí para Polar",
    cloudSeparato: "La nube de salud de FitMesh es una elección aparte: conectar Polar no la activa",
    soloTelefono: "la app los guarda solo allí",
    nonCloud: "No van a la nube de salud de FitMesh, aunque hayas activado el envío de los datos de salud a la nube",
    passaggio: "pasan por él sin guardarse",
    usa: "Estados Unidos (Washington D.C.)",
    s6Passaggio: "también los entrenamientos leídos pasan por Vercel, sin guardarse allí",
    restaTelefono: "los entrenamientos de Polar se guardan solo en el teléfono y siguen allí después de la desconexión",
    esciRimuovi: "«Cerrar sesión y quitar mis datos de este teléfono»",
    rigaTecnica: "en el servidor solo queda una fila técnica sin datos de Polar",
  },
  de: {
    titoli: [
      "Was FitMesh von Polar erhält und wozu",
      "Was FitMesh an Polar sendet und wozu",
      "Was über den FitMesh-Server läuft",
      "Was gespeichert wird und wo",
      "Übermittlungen außerhalb des EWR",
      "Verarbeitung durch Polar für eigene Zwecke",
    ],
    collega: "Mit „Verbinden“ erlauben Sie den hier für Polar beschriebenen Austausch",
    cloudSeparato: "Die Gesundheits-Cloud von FitMesh ist eine separate Entscheidung: Die Verbindung mit Polar schaltet sie nicht ein",
    soloTelefono: "Die App speichert sie nur dort",
    nonCloud: "Sie gelangen nicht in die Gesundheits-Cloud von FitMesh, auch dann nicht, wenn Sie das Senden der Gesundheitsdaten an die Cloud eingeschaltet haben",
    passaggio: "Sie laufen über ihn, ohne gespeichert zu werden",
    usa: "USA (Washington, D.C.)",
    s6Passaggio: "Auch die gelesenen Trainingseinheiten laufen über Vercel, ohne dort gespeichert zu werden",
    restaTelefono: "Polar-Trainingseinheiten werden nur auf dem Telefon gespeichert und bleiben dort auch nach dem Trennen",
    esciRimuovi: "„Abmelden und meine Daten von diesem Telefon entfernen“",
    rigaTecnica: "bleibt auf dem Server nur eine technische Zeile ohne Polar-Daten",
  },
  pt: {
    titoli: [
      "O que a FitMesh recebe da Polar e para quê",
      "O que a FitMesh envia à Polar e para quê",
      "O que passa pelo servidor da FitMesh",
      "O que é guardado e onde",
      "Transferências para fora do EEE",
      "Tratamentos da Polar para fins próprios",
    ],
    collega: "ao tocar em “Conectar” você autoriza as trocas descritas aqui para a Polar",
    cloudSeparato: "A nuvem de saúde da FitMesh é uma escolha separada: conectar a Polar não a ativa",
    soloTelefono: "o app os salva somente ali",
    nonCloud: "Eles não vão para a nuvem de saúde da FitMesh, mesmo que você tenha ativado o envio dos dados de saúde para a nuvem",
    passaggio: "eles passam pelo servidor sem serem salvos",
    usa: "Estados Unidos (Washington, D.C.)",
    s6Passaggio: "os treinos lidos também passam pela Vercel, sem serem salvos lá",
    restaTelefono: "os treinos da Polar ficam salvos somente no telefone e continuam lá depois da desconexão",
    esciRimuovi: "“Terminar sessão e remover os meus dados deste telefone”",
    rigaTecnica: "fica no servidor somente uma linha técnica sem dados da Polar",
  },
  fr: {
    titoli: [
      "Ce que FitMesh reçoit de Polar, et pourquoi",
      "Ce que FitMesh envoie à Polar, et pourquoi",
      "Ce qui passe par le serveur FitMesh",
      "Ce qui est conservé, et où",
      "Transferts hors de l'EEE",
      "Traitements de Polar pour ses propres finalités",
    ],
    collega: "en touchant «Connecter», vous autorisez les échanges décrits ici pour Polar",
    cloudSeparato: "Le cloud santé de FitMesh est un choix séparé: connecter Polar ne l'active pas",
    soloTelefono: "l'app les enregistre uniquement là",
    nonCloud: "Ils ne vont pas dans le cloud santé de FitMesh, même si vous avez activé l'envoi des données de santé vers le cloud",
    passaggio: "ils le traversent sans y être enregistrés",
    usa: "États-Unis (Washington, D.C.)",
    s6Passaggio: "les entraînements lus passent eux aussi par Vercel, sans y être enregistrés",
    restaTelefono: "les entraînements Polar sont enregistrés uniquement sur le téléphone et y restent après la déconnexion",
    esciRimuovi: "«Me déconnecter et supprimer mes données de ce téléphone»",
    rigaTecnica: "il ne reste sur le serveur qu'une ligne technique sans données Polar",
  },
};

/**
 * Frasi false dopo M1, vietate per lingua: il trattamento «come gli altri dati
 * sincronizzati» e il rimando alle sezioni 5 e 7 (backend e conservazione del
 * cloud salute).
 */
const VIETATE: Record<Lingua, RegExp[]> = {
  it: [/come gli altri dati sincronizzati/i, /sezioni 5 e 7/i],
  en: [/like the other synced data/i, /sections 5 and 7/i],
  es: [/como los demás datos sincronizados/i, /secciones 5 y 7/i],
  de: [/wie die übrigen synchronisierten Daten/i, /Abschnitte 5 und 7/i],
  pt: [/como os outros dados sincronizados/i, /seções 5 e 7/i],
  fr: [/comme les autres données synchronisées/i, /sections 5 et 7/i],
};

/**
 * 194 (3/12/2026), «Elimina dal telefono» nell'app (88809d431, 0324a5aa0):
 * pulsante in Fonti dati sulla riga Polar, offerto solo a Polar non attivo
 * (scollegato o da ricollegare), con dati sul telefono e per il proprietario
 * corrente (azione_elimina_dati_fonte.dart, polar_dedicata_riga.dart). Nomi
 * del pulsante e della schermata dalle ARB dell'app nella stessa lingua
 * (eliminaDatiFonteTelefono, fontiDatiTitolo).
 *
 * Esito di 03b7d022e (caratterizzazione, comportamento in sospeso; la
 * decisione sui dati del server e' di Matteo): le righe Polar salvate nel
 * cloud salute prima di M1 tornano sul telefono con un recupero completo e la
 * schermata principale con la cache vuota le mostra leggendole dal server. Il
 * testo dice che il pulsante toglie solo la copia del telefono, che non
 * cancella nulla dal server e che quelle righe possono tornare: nessuna
 * promessa di cancellazione definitiva, nessuna cancellazione dal server.
 */
const ELIMINA_TELEFONO: Record<Lingua, { pulsante: string; dove: string; soloCopia: string; nonServer: string; ritorno: string; schermata: string; sitoEmail: string }> = {
  it: {
    pulsante: "«Elimina dal telefono»",
    dove: "«Elimina dal telefono» sulla riga Polar in Fonti dati",
    soloCopia: "«Elimina dal telefono» toglie solo la copia del telefono",
    nonServer: "non li cancella dal server",
    ritorno: "possono tornare sul telefono con una sincronizzazione completa dal cloud",
    schermata: "comparire nella schermata principale dell'app, letti dal server",
    sitoEmail: "dal sito o via email non tocca il telefono",
  },
  en: {
    pulsante: "“Delete from phone”",
    dove: "“Delete from phone” on the Polar row in Data sources",
    soloCopia: "“Delete from phone” removes only the copy on the phone",
    nonServer: "it does not delete them from the server",
    ritorno: "can come back to the phone with a full sync from the cloud",
    schermata: "appear on the app's main screen, read from the server",
    sitoEmail: "from the website or by email does not touch the phone",
  },
  es: {
    pulsante: "«Eliminar del teléfono»",
    dove: "«Eliminar del teléfono» en la fila de Polar en Fuentes de datos",
    soloCopia: "«Eliminar del teléfono» quita solo la copia del teléfono",
    nonServer: "no los borra del servidor",
    ritorno: "pueden volver al teléfono con una sincronización completa desde la nube",
    schermata: "aparecer en la pantalla principal de la app, leídos desde el servidor",
    sitoEmail: "desde el sitio web o por correo electrónico no afecta al teléfono",
  },
  de: {
    pulsante: "„Vom Telefon löschen“",
    dove: "„Vom Telefon löschen“ in der Polar-Zeile unter Datenquellen",
    soloCopia: "„Vom Telefon löschen“ entfernt nur die Kopie auf dem Telefon",
    nonServer: "löscht es sie nicht vom Server",
    ritorno: "können mit einer vollständigen Synchronisierung aus der Cloud wieder auf das Telefon kommen",
    schermata: "auf dem Hauptbildschirm der App erscheinen, vom Server gelesen",
    sitoEmail: "über die Website oder per E-Mail betrifft das Telefon nicht",
  },
  pt: {
    pulsante: "“Eliminar do telemóvel”",
    dove: "“Eliminar do telemóvel” na linha da Polar em Fontes de dados",
    soloCopia: "“Eliminar do telemóvel” remove somente a cópia do telefone",
    nonServer: "não os apaga do servidor",
    ritorno: "podem voltar ao telefone com uma sincronização completa a partir da nuvem",
    schermata: "aparecer na tela principal do app, lidos do servidor",
    sitoEmail: "pelo site ou por e-mail não afeta o telefone",
  },
  fr: {
    pulsante: "«Supprimer du téléphone»",
    dove: "«Supprimer du téléphone» sur la ligne Polar dans Sources de données",
    soloCopia: "«Supprimer du téléphone» supprime uniquement la copie du téléphone",
    nonServer: "il ne les efface pas du serveur",
    ritorno: "peuvent revenir sur le téléphone avec une synchronisation complète depuis le cloud",
    schermata: "apparaître sur l'écran principal de l'app, lus depuis le serveur",
    sitoEmail: "depuis le site ou par e-mail ne touche pas le téléphone",
  },
};
/**
 * 3/12/2026 pomeriggio (regola di Matteo): la voce «Trasferimenti fuori dallo
 * SEE» rimanda alla sezione 6 e limita le garanzie ai dati del collegamento;
 * agli allenamenti non ne attribuisce nessuna (privacy-vercel-testi.test.ts).
 */
const SEE_SOLO_COLLEGAMENTO: Record<Lingua, string> = {
  it: "descritto nella sezione 6; le garanzie indicate lì valgono per i soli dati del collegamento",
  en: "described in section 6; the safeguards stated there apply only to the connection data",
  es: "descrito en la sección 6; las garantías indicadas allí se aplican solo a los datos de la conexión",
  de: "beschrieben in Abschnitt 6; die dort genannten Garantien gelten nur für die Verbindungsdaten",
  pt: "descrita na seção 6; as garantias indicadas lá valem somente para os dados da conexão",
  fr: "décrit à la section 6; les garanties indiquées à cet endroit ne s'appliquent qu'aux données de connexion",
};
/** Nessuna promessa di cancellazione definitiva o dal server legata al pulsante. */
const PROMESSE_VIETATE = /definitiv|per sempre|permanent|forever|para siempre|endgültig|dauerhaft|für immer|pour toujours|définitiv/i;

/**
 * Ogni frase (fino a «.» o «;») che nomina gli allenamenti e un luogo fuori dal
 * telefono (cloud, server, database, account) deve contenere una negazione:
 * «non vanno nel cloud», «li attraversa senza salvarli». Una frase che torni a
 * dire «FitMesh conserva gli allenamenti nel cloud» fa rosso.
 */
const ALLENAMENTI_FUORI: Record<Lingua, { allenamenti: RegExp; luogo: RegExp; negazione: RegExp }> = {
  it: { allenamenti: /allenament/i, luogo: /cloud|database|server|nel tuo account/i, negazione: /\bnon\b|nemmeno|senza|\bsolo\b/i },
  en: { allenamenti: /workout/i, luogo: /cloud|database|server|in your account/i, negazione: /\bnot\b|\bnor\b|\bnever\b|without|\bonly\b/i },
  es: { allenamenti: /entrenamiento/i, luogo: /nube|base de datos|servidor|en tu cuenta/i, negazione: /\bno\b|\bni\b|\bsin\b|\bsolo\b|nunca/i },
  de: { allenamenti: /Training/i, luogo: /Cloud|Datenbank|Server|in Ihrem Konto/i, negazione: /\bnicht\b|\bkein|\bnie\b|\bohne\b|\bnur\b/i },
  pt: { allenamenti: /treino/i, luogo: /nuvem|banco de dados|servidor|na sua conta/i, negazione: /não|\bnem\b|\bsem\b|somente|nunca/i },
  fr: { allenamenti: /entraînement/i, luogo: /cloud|base de données|serveur|dans votre compte/i, negazione: /\bne\b|\bn'|\bni\b|\bsans\b|uniquement|jamais/i },
};

function frasiSenzaNegazione(testo: string, l: Lingua): string[] {
  const r = ALLENAMENTI_FUORI[l];
  return testo
    .split(/(?<=[.;])\s+/)
    .filter((f) => r.allenamenti.test(f) && r.luogo.test(f) && !r.negazione.test(f));
}

/** Tutto il blocco Polar della sezione 3: paragrafo e sei voci. */
const blocco3 = (t: TestiPolar) => [t.s3, ...t.s3Voci.map(([titolo, corpo]) => `${titolo}: ${corpo}`)].join(" ");

describe("testi Polar: legame con il codice", () => {
  it("i giorni dichiarati sono quelli della coda (7)", () => {
    expect(GIORNI).toBe(7);
  });

  it("i dati letti da Polar sono l'elenco chiuso dichiarato nella sezione 3", () => {
    const e = mappaEsercizio(
      {
        id: "x",
        start_time: "2026-11-30T07:00:00",
        start_time_utc_offset: 60,
        duration: "PT30M",
        distance: 5000,
        calories: 300,
        heart_rate: { average: 140, maximum: 170 },
        sport: "RUNNING",
        device: "Vantage",
        has_route: true,
      },
      new Date("2026-11-30T09:00:00Z"),
    );
    expect(e).not.toBeNull();
    expect(Object.keys(e!.valori as object).sort()).toEqual(["calorie", "distanzaMetri", "fcMassima", "fcMedia", "sport"]);
    expect(e!.dispositivo).toBeNull();
    // Oltre ai valori: solo inizio, durata e giorno (dichiarati come «ora di inizio» e «durata»).
    expect(Object.keys(e!).sort()).toEqual([
      "categoria", "dispositivo", "durataSec", "giornoLocale", "idEsterno", "inizioUtc", "offsetMinuti", "ricevutoIl", "sorgente", "valori",
    ]);
  });
});

describe("informativa privacy: Polar in tutte le lingue", () => {
  it("la base della coda di revoca e' in una sola costante per lingua, con la sola base attesa", () => {
    expect(Object.keys(BASE_GIURIDICA_REVOCA_POLAR).sort()).toEqual([...LINGUE].sort());
    for (const l of LINGUE) {
      const basi = BASE_GIURIDICA_REVOCA_POLAR[l].match(BASE) ?? [];
      // La base e i due articoli dell'informativa (13 e 14), niente altro.
      expect(basi, l).toEqual([BASE_ATTESA, "13(1)(d)", "14(2)(b)"]);
      expect(BASE_GIURIDICA_REVOCA_POLAR[l], l).toContain("privacy@fitmesh.fit");
      expect(BASE_GIURIDICA_REVOCA_POLAR[l], l).toContain("Polar API Limited License Agreement");
      expect(BASE_GIURIDICA_REVOCA_POLAR[l], l).toMatch(/\b10\.$/);
    }
  });

  it.each(LINGUE)("%s: sezione 3, dati letti, fonte, base del servizio", (l) => {
    const t = PRIVACY_POLAR[l];
    const f = FRASI[l];
    const b = blocco3(t);
    for (const c of f.campi) expect(b, `${l}: ${c}`).toContain(c);
    expect(b).toContain(f.nonLegge);
    expect(b).toContain(f.token);
    expect(b).toContain(f.fonte);
    expect(b).toContain("Polar AccessLink");
    // Servizio: 6(1)(b) e 9(2)(a), nel paragrafo; art. 14 perche' i dati arrivano da Polar.
    expect(t.s3.match(BASE)).toEqual(["6(1)(b)", "9(2)(a)"]);
    expect(b.match(BASE)).toEqual(["6(1)(b)", "9(2)(a)"]);
    expect(b).toMatch(/Art\. 14|art\. 14/);
    expect(durate(b, l)).toEqual([]);
    expect(b).not.toMatch(/Garmin/);
  });

  it.each(LINGUE)("%s: sezione 3 nelle sezioni dell'informativa dell'app (decisione del 3/12)", (l) => {
    const t = PRIVACY_POLAR[l];
    const f = FRASI[l];
    const m = DOPO_M1[l];
    // Sei voci, nell'ordine dell'app: riceve, invia, server, conservato, SEE, Polar.
    expect(t.s3Voci.map(([titolo]) => titolo)).toEqual(m.titoli);
    const [riceve, invia, server, conservato, see, polar] = t.s3Voci.map(([, corpo]) => corpo);
    for (const c of f.campi) expect(riceve, `${l}: ${c}`).toContain(c);
    expect(riceve).toContain(f.nonLegge);
    expect(invia).toContain("FitMesh");
    expect(server).toContain("Vercel");
    expect(server).toContain(f.token);
    expect(server).toContain(m.passaggio);
    expect(conservato).toContain(m.soloTelefono);
    expect(conservato).toContain(m.nonCloud);
    expect(conservato).toContain("Supabase");
    expect(see).toContain(m.usa);
    // 3/12 pomeriggio: le garanzie della sezione 6 valgono per i soli dati del collegamento.
    expect(see).toContain(SEE_SOLO_COLLEGAMENTO[l]);
    expect(see).not.toMatch(/con le sue garanzie|with its safeguards|con sus garantías|mit ihren Garantien|com as suas garantias|avec ses garanties/);
    // Rimando all'informativa di Polar per i trattamenti che Polar fa per conto proprio.
    expect(polar).toContain(f.fonte);
    expect(polar.endsWith(INFORMATIVA_POLAR_URL)).toBe(true);
    // «Collega» autorizza gli scambi per Polar; il cloud salute resta separato.
    expect(t.s3).toContain(m.collega);
    expect(t.s3).toContain(m.cloudSeparato);
  });

  it("il rimando all'informativa di Polar e' la pagina ufficiale verificata il 3/12", () => {
    expect(INFORMATIVA_POLAR_URL).toBe("https://www.polar.com/en/legal/privacy-notice");
  });

  it.each(LINGUE)("%s: dopo M1 nessuna frase mette gli allenamenti nel cloud o li tratta come gli altri dati sincronizzati", (l) => {
    const t = PRIVACY_POLAR[l];
    for (const [nome, testo] of [["s3", blocco3(t)], ["s4", t.s4.join(" ")], ["s6", t.s6.join(" ")], ["s7", t.s7.join(" ")]] as const) {
      for (const v of VIETATE[l]) expect(testo, `${l}.${nome}`).not.toMatch(v);
      expect(frasiSenzaNegazione(testo, l), `${l}.${nome}`).toEqual([]);
    }
  });

  it.each(LINGUE)("%s: sezioni 4, 6, 11 senza durate ne' basi; sezione 4 rimanda alle sezioni 3 e 7", (l) => {
    const t = PRIVACY_POLAR[l];
    for (const [titolo, corpo] of [t.s4, t.s6, t.s11]) {
      expect(titolo).toContain("Polar");
      expect(`${titolo} ${corpo}`.match(BASE)).toBeNull();
      expect(durate(corpo, l)).toEqual([]);
      expect(corpo).not.toMatch(/Garmin/);
    }
    expect(t.s4[1]).toMatch(/\b3\b[^\d]+\b7\)$/);
    expect(t.s6[1]).toContain("Vercel");
    expect(t.s6[1]).toContain("Supabase");
    // Dopo M1: anche gli allenamenti passano per Vercel, senza esservi salvati.
    expect(t.s6[1]).toContain(DOPO_M1[l].s6Passaggio);
    expect(t.s11[1]).toContain("Polar AccessLink");
  });

  it.each(LINGUE)("%s: sezione 7, conservazione con durata ancorata e base dalla costante", (l) => {
    const [titolo, corpo] = PRIVACY_POLAR[l].s7;
    expect(titolo).toContain("Polar");
    expect(durate(corpo, l)).toEqual([GIORNI]);
    ogniDurataAncorata(corpo, l, ANCORA[l]);
    expect(corpo.match(ALTRE_UNITA)).toBeNull();
    expect(corpo).toContain(FRASI[l].cancellazione);
    expect(corpo).toContain(FRASI[l].giornaliero);
    // La base giuridica e' quella della costante, in coda, e nessun'altra.
    expect(corpo.endsWith(BASE_GIURIDICA_REVOCA_POLAR[l])).toBe(true);
    expect(corpo.slice(0, corpo.length - BASE_GIURIDICA_REVOCA_POLAR[l].length).match(BASE)).toBeNull();
    expect(corpo).not.toMatch(/Garmin/);
    // Dopo M1: allenamenti solo sul telefono, anche dopo lo scollegamento; come
    // si tolgono oggi; la riga tecnica che resta sul server.
    // C-SITO 1: la voce apre con il richiamo alle versioni successive, poi la frase di M1.
    const [richiamo, ...resto] = corpo.split(/(?<=\.)\s+/);
    expect(richiamo).toContain(VERSIONI_SUCCESSIVE[l]);
    const dopo = resto.join(" ");
    expect(dopo.charAt(0).toLowerCase() + dopo.slice(1)).toMatch(new RegExp(`^${DOPO_M1[l].restaTelefono.charAt(0).toLowerCase()}${DOPO_M1[l].restaTelefono.slice(1)}`));
    expect(corpo).toContain(DOPO_M1[l].esciRimuovi);
    expect(corpo).toContain(DOPO_M1[l].rigaTecnica);
    // 194 (3/12): «Elimina dal telefono» in Fonti dati, e cosa non fa (03b7d022e).
    const e = ELIMINA_TELEFONO[l];
    for (const f of [e.dove, e.soloCopia, e.nonServer, e.ritorno, e.schermata, e.sitoEmail]) expect(corpo, `${l}: ${f}`).toContain(f);
    expect(corpo.indexOf(e.dove)).toBeLessThan(corpo.indexOf(DOPO_M1[l].esciRimuovi));
    expect(corpo.indexOf(e.soloCopia)).toBeLessThan(corpo.indexOf(e.ritorno));
    expect(corpo).not.toMatch(PROMESSE_VIETATE);
  });

  it.each(LINGUE)("%s: sezione 10, opposizione come paragrafo a se', con la stessa durata", (l) => {
    const t = PRIVACY_POLAR[l];
    expect(t.s10Titolo).toMatch(/21/);
    expect(t.s10Titolo).toContain("Polar");
    expect(t.s10).toContain("privacy@fitmesh.fit");
    expect(durate(t.s10, l)).toEqual([GIORNI]);
    ogniDurataAncorata(t.s10, l, ANCORA[l]);
    expect(t.s10.match(ALTRE_UNITA)).toBeNull();
  });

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

  it.each(LINGUE.map((l, i) => [l, i] as const))("%s: la pagina usa ogni testo Polar nella sua sezione, una volta", (l, i) => {
    const c = corpo(i);
    // «s3» non deve contare anche «s3Titolo»: il nome finisce dove finisce la parola.
    const conta = (testo: string, campo: string) => (testo.match(new RegExp(`PRIVACY_POLAR\\.${l}\\.${campo}(?!\\w)`, "g")) ?? []).length;
    const usi = (campo: string) => conta(c, campo);
    const dove: Array<[string, number]> = [["s3Titolo", 3], ["s3", 3], ["s3Voci", 3], ["s4", 4], ["s6", 6], ["s7", 7], ["s10Titolo", 10], ["s10", 10], ["s11", 11]];
    for (const [campo, n] of dove) {
      expect(usi(campo), `${l}.${campo}`).toBe(1);
      expect(conta(sezione(c, n), campo), `${l}.${campo} in sezione ${n}`).toBe(1);
    }
    // Nessun testo Polar scritto a mano nella pagina: tutto dal modulo.
    expect(c.replace(/PRIVACY_POLAR\.\w+\.\w+/g, "")).not.toMatch(/Polar/);
  });
});

describe("/delete-account: Polar (en, it)", () => {
  const VISTA = readFileSync(join(process.cwd(), "components/DeleteAccountView.tsx"), "utf8");

  it("la pagina mostra i due paragrafi Polar, dopo i rispettivi paragrafi", () => {
    expect(VISTA).toMatch(/\{t\.whatKeptBody\}<\/p>\s*<p>\{t\.whatKeptPolarBody\}<\/p>/);
    expect(VISTA).toMatch(/\{t\.externalBody\}<\/p>\s*<p>\{t\.externalPolarBody\}<\/p>/);
  });

  it.each([["en", "en"], ["it", "it"]] as const)("%s: durata ancorata alla cancellazione dell'account, non in forma anonima, revoca dal conto Polar", (k, l) => {
    const t = DELETE_ACCOUNT_COPY[k];
    const ancora = l === "it" ? " dalla cancellazione dell'account" : " from when your account is deleted";
    for (const x of [t.whatKeptPolarBody, t.externalPolarBody]) {
      expect(x).toContain("Polar");
      expect(durate(x, l)).toEqual([GIORNI]);
      ogniDurataAncorata(x, l, ancora);
      expect(x.match(ALTRE_UNITA)).toBeNull();
      expect(x).not.toMatch(/Garmin/);
    }
    expect(t.whatKeptPolarBody).toMatch(/not anonymized|non sono in forma anonima/);
    expect(t.externalPolarBody).toMatch(/once a day|una volta al giorno/);
    expect(t.externalPolarBody).toMatch(/from your Polar account|dal tuo account Polar/);
    // Dopo M1: gli allenamenti Polar sono solo sul telefono; sito ed email non lo toccano.
    // C-SITO 1: prima il richiamo alle versioni successive, poi la frase di M1.
    expect(t.externalPolarBody).toMatch(/^(This paragraph describes the direct Polar connection in later versions of the app, not the version currently in the stores\. Polar workouts are stored only on the phone|Questo paragrafo descrive il collegamento diretto a Polar nelle versioni successive dell'app, non la versione oggi negli store\. Gli allenamenti Polar sono salvati solo sul telefono)/);
    expect(t.externalPolarBody).toMatch(/does not touch the phone|non tocca il telefono/);
    expect(t.externalPolarBody).not.toMatch(/like the other synced data|come gli altri dati sincronizzati/);
    // 194 (3/12): «Elimina dal telefono» e cosa non fa (03b7d022e), come la sezione 7 dell'informativa.
    const e = ELIMINA_TELEFONO[l];
    for (const f of [e.dove, e.soloCopia, e.nonServer, e.ritorno, e.schermata]) expect(t.externalPolarBody, `${l}: ${f}`).toContain(f);
    expect(t.externalPolarBody).toContain(DOPO_M1[l].esciRimuovi);
    expect(t.externalPolarBody).not.toMatch(PROMESSE_VIETATE);
    // I paragrafi Garmin non parlano di Polar (le loro durate restano quelle della coda Garmin).
    expect(t.externalBody).not.toMatch(/Polar/);
    expect(t.whatKeptBody).not.toMatch(/Polar/);
  });
});

/**
 * 3/12/2026 sera (rilievo dei revisori, C-SITO 1): la voce Polar della sezione
 * 6 distingue la versione oggi negli store (lo scambio del codice restituisce
 * all'app token e ID utente Polar) dalle versioni successive; la sezione 3
 * diceva invece senza distinguere «il token non arriva mai sul telefono», e
 * sezione 3, sezione 7 e /delete-account descrivevano «Collega» ed «Elimina dal
 * telefono» come se ci fossero in ogni versione. Regola generale: in ogni testo
 * Polar una funzione che esiste solo nelle versioni successive compare DOPO il
 * richiamo a quelle versioni, e la sezione 3 rimanda alla sezione 6 per la
 * versione negli store.
 */
const VERSIONI_SUCCESSIVE: Record<Lingua, string> = {
  it: "versioni successive dell'app",
  en: "later versions of the app",
  es: "versiones posteriores de la app",
  de: "späteren Versionen der App",
  pt: "versões seguintes do app",
  fr: "versions suivantes de l'app",
};
const SEZIONE_6: Record<Lingua, string> = { it: "sezione 6", en: "section 6", es: "sección 6", de: "Abschnitt 6", pt: "seção 6", fr: "section 6" };
/** Cio' che esiste solo nelle versioni successive (194): «Collega», «Elimina dal telefono», il token che resta sul server. */
const SOLO_SUCCESSIVE: Record<Lingua, string[]> = {
  it: ["«Collega»", "«Elimina dal telefono»", "il token non arriva mai sul telefono"],
  en: ["“Connect”", "“Delete from phone”", "the token never reaches your phone"],
  es: ["«Conectar»", "«Eliminar del teléfono»", "el token nunca llega a tu teléfono"],
  de: ["„Verbinden“", "„Vom Telefon löschen“", "Das Token gelangt nie auf Ihr Telefon"],
  pt: ["“Conectar”", "“Eliminar do telemóvel”", "o token nunca chega ao seu telefone"],
  fr: ["«Connecter»", "«Supprimer du téléphone»", "le jeton n'arrive jamais sur votre téléphone"],
};
/** Ogni funzione «solo successive» presente nel testo viene dopo il richiamo; restituisce quante ne ha trovate. */
function funzioniDopoIlRichiamo(testo: string, l: Lingua, dove: string): number {
  let trovate = 0;
  for (const f of SOLO_SUCCESSIVE[l]) {
    const i = testo.indexOf(f);
    if (i < 0) continue;
    trovate += 1;
    const r = testo.toLowerCase().indexOf(VERSIONI_SUCCESSIVE[l].toLowerCase());
    expect(r, `${dove}: «${f}» senza richiamo alle versioni successive`).toBeGreaterThanOrEqual(0);
    expect(r, `${dove}: «${f}» prima del richiamo alle versioni successive`).toBeLessThan(i);
  }
  return trovate;
}

describe("Polar: versione negli store e versioni successive (C-SITO 1)", () => {
  it.each(LINGUE)("%s: «Collega», «Elimina dal telefono» e il token sul server solo dopo il richiamo alle versioni successive", (l) => {
    const t = PRIVACY_POLAR[l];
    const testi: Array<[string, string]> = [
      ["s3", t.s3],
      ...t.s3Voci.map(([, corpo], i): [string, string] => [`s3Voci[${i}]`, corpo]),
      ["s4", t.s4[1]],
      ["s6", t.s6[1]],
      ["s7", t.s7[1]],
      ["s10", t.s10],
      ["s11", t.s11[1]],
    ];
    let trovate = 0;
    for (const [nome, testo] of testi) trovate += funzioniDopoIlRichiamo(testo, l, `${l}.${nome}`);
    // s3 («Collega»), s3Voci[2] (token), s7 («Elimina dal telefono», due volte la stessa funzione conta una).
    expect(trovate).toBeGreaterThanOrEqual(3);
  });

  it.each(LINGUE)("%s: la sezione 3 e la voce del server rimandano alla sezione 6 per la versione negli store", (l) => {
    const t = PRIVACY_POLAR[l];
    expect(t.s3).toContain(SEZIONE_6[l]);
    expect(t.s3).toContain(VERSIONI_SUCCESSIVE[l]);
    expect(t.s3Voci[2][1]).toContain(SEZIONE_6[l]);
    // La voce del server non contraddice la sezione 6: nella versione negli store il token torna all'app.
    expect(t.s6[1]).toMatch(/token|Token|jeton/);
  });

  it.each([["en", "en"], ["it", "it"]] as const)("/delete-account %s: «Elimina dal telefono» solo dopo il richiamo alle versioni successive", (k, l) => {
    const x = DELETE_ACCOUNT_COPY[k].externalPolarBody;
    expect(funzioniDopoIlRichiamo(x, l, `delete-account.${k}`)).toBeGreaterThanOrEqual(1);
  });
});
