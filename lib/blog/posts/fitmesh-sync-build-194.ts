import type { BlogPost } from "../types";

// Source locales: it, en. Other locales fall back to en with noindex (`declaredEnglishFallback: true`).
// Store status check (2026-12-09): Google Play and App Store both serve 3.12.0 (build 193); build 194 is in testing, not public yet.
export const post: BlogPost = {
  slug: "fitmesh-sync-build-194",
  category: "news",
  publishedAt: "2026-12-09",
  updatedAt: "2026-12-09",
  declaredEnglishFallback: true,
  readMinutes: 4,
  hero: {
    kicker: {
      it: "Novità",
      en: "What's new",
    },
    title: {
      it: "FitMesh Sync build 194: grafici più chiari e spinte in carrozzina",
      en: "FitMesh Sync build 194: clearer charts and wheelchair pushes",
    },
    subtitle: {
      it: "Build 194 in prova, non ancora disponibile al pubblico. Ecco cosa cambia per chi usa l'app rispetto alla 193 e cosa resta ancora in sviluppo.",
      en: "Build 194 is in testing and not publicly available yet. Here is what changes for users after 193 and what is still in development.",
    },
  },
  seoTitle: {
    it: "FitMesh Sync build 194: grafici e spinte in carrozzina",
    en: "FitMesh Sync build 194: clearer charts and pushes",
  },
  primaryKeyword: {
    it: "FitMesh Sync build 194",
    en: "FitMesh Sync build 194",
  },
  secondaryKeywords: {
    it: [
      "spinte in carrozzina FitMesh",
      "grafici frequenza cardiaca FitMesh",
      "Personalizza la Home FitMesh",
    ],
    en: [
      "FitMesh wheelchair pushes",
      "FitMesh hourly heart rate chart",
      "FitMesh Customize Home",
    ],
  },
  metaDescription: {
    it: "Build 194 in prova, non ancora pubblica: spinte in carrozzina in Tendenze e Home, grafici più chiari, batteria anello e stato reale di integrazioni e cloud.",
    en: "Build 194 in testing, not public yet: wheelchair pushes in Trends and Home, clearer charts, ring battery estimate, and real integration and cloud status.",
  },
  coverAlt: {
    it: "Illustrazione di gruppo su un viale alberato con la scritta FitMesh Sync Build 194 Development update: persone che camminano, corrono, fanno stretching e una sportiva in sedia a rotelle.",
    en: "Group illustration along a sunny tree-lined path with the text FitMesh Sync Build 194 Development update showing walkers, runners, a man stretching, and a woman in a wheelchair.",
  },
  sources: [
    "https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/pushcount",
    "https://www.reddit.com/r/FitMesh/comments/1ygwuqz/fitmesh_sync_build_194_clearer_charts_wheelchair/",
  ],
  sourcesRenderedInline: true,
  brandsMentioned: [
    "Apple",
    "Garmin",
    "Polar",
    "Suunto",
    "Samsung",
    "Huawei",
    "Strava",
    "Colmi",
    "Google",
  ],
  related: ["fitmesh-sync-3-12-0", "colmi-ring-fitmesh"],
  body: [
    {
      type: "paragraph",
      text: {
        it: "**Build 194 in prova, non ancora disponibile al pubblico.** Oggi su Google Play e App Store trovi ancora la versione **3.12.0 (build 193)**, raccontata nell'[annuncio della 3.12.0](/it/blog/fitmesh-sync-3-12-0). Questa nota serve a mostrare cosa sto provando nella build 194 su grafici, spinte in carrozzina, batteria dell'anello smart e personalizzazione della Home, tenendo ben separate le novità in collaudo dai lavori che restano ancora dietro le quinte.",
        en: "**Build 194 is in testing and not publicly available yet.** Google Play and the App Store still serve version **3.12.0 (build 193)**, covered in the [3.12.0 release post](/en/blog/fitmesh-sync-3-12-0). This update explains what I am testing in build 194 across charts, wheelchair pushes, smart ring battery, and Home customization, keeping what is already in testing clearly separate from work still in development.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Cosa sto provando nella 194",
        en: "What I am testing in build 194",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Spinte in carrozzina in Tendenze e nella Home.** La 193 aveva aperto la lettura su iPhone delle spinte registrate da Apple Watch tramite Apple Salute (`Leggi spinte in carrozzina` in `Fonti dati`), tenendole separate dai passi (vedi la [documentazione Apple HealthKit sul dato pushCount](https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/pushcount) per come Apple Watch registra la metrica originale). Nella 194 aggiungo due pezzi pratici: in **Tendenze** arriva il grafico dedicato (`Spinte nel periodo`, con barre giornaliere o medie settimanali sui periodi da 90 e 365 giorni), mentre nella Home l'opzione `Mostra nella Home al posto dei passi` usa lo stesso spazio della tessera e del grafico dei passi, così ordine e dimensione restano identici quando passi da una vista all'altra. Limiti: funziona solo su iPhone con Apple Watch in modalità Sedia a rotelle, legge Apple Salute quando apri l'app e lascia vuoti i giorni senza letture invece di mostrarli come zero.",
        en: "**Wheelchair pushes in Trends and on Home.** Build 193 added read-only iPhone import of wheelchair push counts recorded by Apple Watch via Apple Health (`Read wheelchair pushes` under `Data sources`), stored separately from steps (see the [Apple HealthKit pushCount documentation](https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/pushcount) for how Apple Watch records the underlying metric). In build 194, two practical pieces join it: **Trends** gets a dedicated chart (`Wheelchair pushes in period`, with daily bars or weekly averages across 90 and 365 days), and on Home turning on `Show on Home instead of steps` places Pushes in the same slot as the Steps tile and chart so your card order and size stay intact when switching. Limits: iPhone only with an Apple Watch in Wheelchair mode, read-only while the app is open, with days lacking readings left empty rather than shown as zero.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Battito orario: barre min–max e media oraria separata.** Nel grafico giornaliero della frequenza cardiaca, le barre verticali continuano a mostrare il minimo e il massimo registrati in ciascuna ora, mentre `Media oraria` diventa un dato distinto disegnato con una linea sopra le barre e riportato nel dettaglio al tocco insieme a minimo e massimo. Se un'ora non ha campioni, la linea si spezza invece di inventare un collegamento; se nella stessa ora compaiono misure di dispositivi diversi, la media non viene calcolata per evitare di mescolare due fonti.",
        en: "**Hourly heart rate: min–max bars and a separate hourly average.** In the daily heart rate chart, each vertical bar shows the minimum and maximum recorded in that hour, while `Average within each hour` is a separate reading plotted as a line across the bars and listed alongside min and max when you tap an hour. Hours without samples leave a gap in the line instead of bridging empty time, and if readings from different devices land in the same hour, the average is omitted rather than mixing sources.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Contrasto nel tema chiaro, passi e pesate isolate.** Ho alzato il contrasto di testi secondari, legende e indicatori nel tema chiaro mantenendo intatto il tema scuro. Nel grafico dei passi, la linea `Obiettivo` e la media a 7 giorni restano leggibili anche nella vista `Ora per ora` e con il testo grande di sistema. Nel grafico `Peso e BMI`, una singola pesata isolata resta ben visibile anche sui periodi lunghi invece di perdersi tra i giorni senza misure.",
        en: "**Light-mode contrast, step labels, and isolated weigh-ins.** Contrast is sharper across cards, secondary labels, legends, and charts in light mode while keeping dark mode unchanged. In the Steps chart, the `Goal` line and 7-day average stay readable in the `Hour by hour` view and with large system text sizes. In `Weight and BMI`, isolated single weigh-ins now stand out clearly over multi-day windows instead of blending into gaps.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Temperatura cutanea e intervallo abituale personale.** Quando lo storico locale contiene abbastanza notti confrontabili della stessa fonte e dello stesso tipo di misura, il grafico della temperatura nel Sonno evidenzia un `Intervallo abituale` personale per capire se una lettura si trova dentro, sopra o sotto la tua fascia ricorrente. È un confronto basato soltanto sui tuoi giorni precedenti con quella fonte, non una soglia clinica né una valutazione medica; quando mancano notti comparabili o la provenienza è diversa, la curva resta di colore neutro.",
        en: "**Skin temperature and personal usual range.** When local history has enough comparable nights from the same source and measurement type, the Sleep temperature chart shows a personal `Usual range` band indicating whether readings sit within, above, or below your recurring range. This is strictly a personal baseline built from your own previous days with that source, not a clinical threshold or medical assessment; when comparable nights are missing or sources differ, the curve stays neutral.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Cosa sto ancora rifinendo nella 194",
        en: "What I am still refining in build 194",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Batteria dell'anello smart: stato di carica e stima dell'autonomia.** Sugli anelli Bluetooth compatibili sto provando l'etichetta `In carica` nella pillola della Home e nelle impostazioni dell'anello quando arriva una lettura recente dal caricatore, insieme a una stima di `Autonomia stimata` in giorni. L'autonomia è una stima ricavata dallo storico di scarica di quel singolo anello, non una durata garantita: compare solo quando ci sono abbastanza letture nel tempo e si mette in pausa mentre l'anello è in carica, per non falsare il calcolo. Per chi usa anelli Colmi compatibili resta valida la [guida dedicata all'anello Colmi](/it/blog/colmi-ring-fitmesh).",
        en: "**Smart ring battery: charging status and estimated battery life.** On compatible Bluetooth rings I am testing a `Charging` indicator on the Home pill and in ring settings when a recent reading shows the ring on the charger, paired with an estimated remaining battery life in days (`Est. ~Xd left`). That estimate is calculated from the ring's own discharge history rather than a guaranteed duration: it appears only once enough discharge history has been collected and pauses while charging so plugged-in samples do not skew it. For compatible Colmi rings, see the [Colmi ring guide](/en/blog/colmi-ring-app-data-dashboard).",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Spostamento e ridimensionamento nella Home, con uscita chiara.** Sto rifinendo `Personalizza la Home` per evitare che scorrere la pagina apra la modifica per sbaglio. Esempio pratico: tieni premuta per mezzo secondo una scheda come Passi o Distanza finché si solleva sotto al dito e la trascini nella nuova posizione, oppure la tocchi per passare tra `Compatta` ed `Estesa` (e tra `Normale` e `Alta` sui grafici) vedendo i controlli solo sull'elemento selezionato. In basso restano sempre raggiungibili `Annulla` e `Fine`, anche a metà pagina, con `Ripristina layout originale` dentro `Altre azioni`: con `Fine` salvi l'ordine e le dimensioni che ritroverai alla riapertura, mentre con `Annulla` scarti la bozza e la Home torna esattamente com'era prima di iniziare; se premi Indietro con modifiche non ancora confermate, un avviso chiede se vuoi usare `Salva`, `Annulla modifiche` o continuare.",
        en: "**Moving and resizing Home cards with clear Done and Cancel controls.** I am refining `Customize Home` so normal scrolling no longer triggers edit mode by mistake. For example, press and hold a single tile like Steps or Distance for half a second until it lifts under your finger, drag it to a new slot, or tap it to switch between `Compact` and `Extended` (`Normal` and `Tall` on charts) with size controls shown only under the selected item. At the bottom of the screen, `Cancel` and `Done` stay within reach even halfway down the page, with `Restore original layout` tucked under `More actions`: tapping `Done` writes the new order and sizes so they persist on reopen, while `Cancel` discards your draft and returns Home to how it looked before you started editing. If you press Back with unconfirmed edits, a prompt asks whether to `Save`, `Discard changes`, or keep editing.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Cosa è ancora in sviluppo e non è pubblico",
        en: "What is still in development and not public yet",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Letture via Health Connect e Apple Salute vs collegamenti diretti.** Sto verificando sul campo quali metriche di Garmin, Polar e Suunto arrivano davvero dentro FitMesh passando da Health Connect su Android o da Apple Salute su iPhone. È un percorso diverso dai collegamenti diretti con gli account dei produttori: collegare un account non dimostra che le metriche arrivino effettivamente in app.",
        en: "**Reading through Health Connect and Apple Health vs direct connections.** I am checking in real use which Garmin, Polar, and Suunto metrics actually reach FitMesh via Health Connect on Android or Apple Health on iPhone. That path is separate from direct vendor-account connections: connecting an account alone does not prove that metrics arrive in the app.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Integrazioni dirette ancora chiuse al pubblico.** Sto preparando un giro di prove separato per i tester sulle connessioni Strava e Garmin; le verifiche su Samsung proseguono; l'integrazione diretta Huawei resta in attesa di approvazione. Nessuno di questi collegamenti diretti è pubblico e non ci sono date di rilascio da promettere.",
        en: "**Direct integrations not open to everyone yet.** I am preparing a separate round of tests for testers on Strava and Garmin connections, Samsung testing is ongoing, and the direct Huawei integration is still awaiting approval. None of these direct connections are public yet, and there are no release dates to promise.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "**Cloud salute facoltativo in lavorazione.** Ho avviato i lavori su una sincronizzazione cloud facoltativa per gli account Pro e Founder, pensata per partire disattivata e non ancora disponibile al pubblico: nessuna data promessa e nessuna attivazione in corso.",
        en: "**Optional health cloud in development.** I have started work on an optional cloud sync for Pro and Founder accounts, designed to start turned off and not publicly available yet: no target dates and nothing enabled yet.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Come puoi aiutarmi nei test",
        en: "How you can help test",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Se una metrica compare nell'app del tuo dispositivo ma manca dentro FitMesh, su Android controlla prima i passaggi della [guida di supporto Health Connect](/it/support/health-connect); su iPhone verifica i permessi in Apple Salute oppure scrivi direttamente nel [thread dedicato alla build 194 su r/FitMesh](https://www.reddit.com/r/FitMesh/comments/1ygwuqz/fitmesh_sync_build_194_clearer_charts_wheelchair/). Basta indicare tre cose: quale metrica manca, il modello del dispositivo e se usi Android o iPhone. Non condividere valori personali, schermate non anonimizzate o dettagli del tuo account.",
        en: "If a metric shows up in your wearable's companion app but is missing in FitMesh, on Android check the [Health Connect support guide](/en/support/health-connect) first; on iPhone check your permissions in Apple Health or post directly in the [build 194 feedback thread on r/FitMesh](https://www.reddit.com/r/FitMesh/comments/1ygwuqz/fitmesh_sync_build_194_clearer_charts_wheelchair/). All I need are three details: which metric is missing, your device model, and whether you are on Android or iPhone. Please do not share personal readings, un-anonymized screenshots, or account details.",
      },
    },
  ],
};
