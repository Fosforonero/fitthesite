/**
 * Voce «Vercel» della sezione 6 dell'informativa privacy (trasferimenti fuori
 * dalla UE), sei lingue. 194 (3/12/2026, decisione di Matteo del 3/12 mattina
 * sull'informativa dei servizi collegati direttamente).
 *
 * In un modulo a parte perche' nomina Garmin e Polar: la pagina non scrive a
 * mano quei nomi (privacy-polar-testi.test.ts, revoca-garmin-testi.test.ts).
 *
 * Fatti (verificati il 3/12, il test privacy-vercel-testi.test.ts lega quelli
 * del codice):
 *  - le funzioni del progetto di produzione girano in iad1 (Washington D.C.):
 *    vercel.json non fissa regioni, nessuna route dichiara preferredRegion
 *    (la regione l'ha letta l'orchestratore sui metadati del deployment);
 *  - Garmin: i webhook ricevono e controllano i riepiloghi (dailies, sleeps,
 *    activities) e li salvano nel database in UE (lib/garmin/ingestione/
 *    ricezione.ts); il cron garmin-ingestione li elabora (worker.ts); l'app
 *    li legge da /api/v1/garmin/data;
 *  - Polar: la voce PRIVACY_POLAR.s6 dice che gli allenamenti passano senza
 *    essere salvati; qui solo il rimando, per non ripeterlo.
 * Garanzie: solo quelle gia' dichiarate dalla pagina (SCC, decisione
 * 2021/914, e DPA). L'adesione di Vercel al Data Privacy Framework NON e'
 * verificata: non va scritta.
 *
 * Fonte: it. Derivati: en, es, de, pt, fr. Controllo nativo: non fatto.
 * Pubblicabile solo con la voce approvata da Matteo (SITE-WRITING 17).
 */
type Voce = [string, string];

export const VERCEL_S6: Record<"it" | "en" | "es" | "de" | "pt" | "fr", Voce> = {
  it: ["Vercel (USA)", "hosting del sito e delle funzioni server di FitMesh, che girano negli Stati Uniti (Washington D.C.), e logging delle richieste. Dalle funzioni passano anche i dati dei servizi che colleghi direttamente a FitMesh: i riepiloghi che Garmin invia (giornalieri, sonno e attività) vengono ricevuti e controllati dalle funzioni, salvati nel database in UE ed elaborati dalle stesse funzioni, da cui passano di nuovo quando l'app li legge; per Polar vedi la voce Polar AccessLink qui sotto. Trasferimento basato su Standard Contractual Clauses (SCC) approvate dalla Commissione Europea (decisione 2021/914) e su Data Processing Addendum sottoscritto con Vercel"],
  en: ["Vercel (US)", "hosting of the website and of the FitMesh server functions, which run in the United States (Washington, D.C.), and request logging. The data of the services you connect to FitMesh directly also goes through these functions: the summaries Garmin sends (daily, sleep and activities) are received and checked by the functions, stored in the database in the EU and processed by the same functions, through which they pass again when the app reads them; for Polar, see the Polar AccessLink entry below. Transfer governed by Standard Contractual Clauses (SCC) approved by the European Commission (Decision 2021/914) and Data Processing Addendum signed with Vercel"],
  es: ["Vercel (EE. UU.)", "alojamiento del sitio web y de las funciones de servidor de FitMesh, que se ejecutan en Estados Unidos (Washington D.C.), y registro de solicitudes. Por estas funciones pasan también los datos de los servicios que conectas directamente a FitMesh: los resúmenes que envía Garmin (diarios, sueño y actividades) llegan a las funciones, que los comprueban; se guardan en la base de datos en la UE, las mismas funciones los procesan y vuelven a pasar por ellas cuando la app los lee; para Polar, consulta la entrada Polar AccessLink más abajo. Transferencia basada en las Cláusulas Contractuales Tipo (CCT) aprobadas por la Comisión Europea (Decisión 2021/914) y en el Addendum de Procesamiento de Datos firmado con Vercel"],
  de: ["Vercel (USA)", "Hosting der Website und der Serverfunktionen von FitMesh, die in den USA (Washington, D.C.) laufen, und Anfrage-Logging. Über diese Funktionen laufen auch die Daten der Dienste, die Sie direkt mit FitMesh verbinden: Die Zusammenfassungen, die Garmin sendet (Tageswerte, Schlaf und Aktivitäten), werden von den Funktionen empfangen und geprüft, in der Datenbank in der EU gespeichert und von denselben Funktionen verarbeitet; wenn die App sie liest, laufen sie erneut über diese Funktionen. Für Polar siehe den Eintrag Polar AccessLink unten. Übermittlung auf Grundlage der von der Europäischen Kommission genehmigten Standardvertragsklauseln (SCC, Beschluss 2021/914) und eines mit Vercel unterzeichneten Datenverarbeitungsvertrags (DPA)"],
  pt: ["Vercel (EUA)", "hospedagem do site e das funções de servidor da FitMesh, que rodam nos Estados Unidos (Washington, D.C.), e registro de requisições. Por essas funções passam também os dados dos serviços que você conecta diretamente à FitMesh: os resumos que a Garmin envia (diários, sono e atividades) são recebidos e verificados pelas funções, salvos no banco de dados na UE e processados pelas mesmas funções, pelas quais passam de novo quando o app os lê; para a Polar, veja o item Polar AccessLink abaixo. Transferência baseada nas Cláusulas Contratuais Padrão (SCC) aprovadas pela Comissão Europeia (Decisão 2021/914) e no Adendo de Processamento de Dados assinado com a Vercel"],
  fr: ["Vercel (États-Unis)", "hébergement du site et des fonctions serveur de FitMesh, qui s'exécutent aux États-Unis (Washington, D.C.), et journalisation des requêtes. Les données des services que vous connectez directement à FitMesh passent elles aussi par ces fonctions: les résumés envoyés par Garmin (journaliers, sommeil et activités) sont reçus et vérifiés par les fonctions, enregistrés dans la base de données dans l'UE et traités par ces mêmes fonctions, par lesquelles ils repassent lorsque l'app les lit; pour Polar, voir l'entrée Polar AccessLink ci-dessous. Transfert encadré par les Clauses Contractuelles Types (CCT) approuvées par la Commission européenne (Décision 2021/914) et par l'Avenant sur le traitement des données signé avec Vercel"],
};
