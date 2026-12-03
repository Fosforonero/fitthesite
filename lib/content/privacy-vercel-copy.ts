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
 *  - invio al cloud salute (3/12 sera, C-SITO 3): l'app fa POST /api/v1/sync
 *    (app sync_repository.dart), la route salva con upsert_fitness_metrics_v189
 *    nel database in UE; la lettura dal cloud va a Supabase, non alle funzioni;
 *  - Suunto (C-SITO 3): l'app legge dal proxy /api/v1/suunto/workouts e
 *    /api/v1/suunto/247samples (lib/api/suunto-proxy.ts), che inoltra senza
 *    scrivere nel database e senza log.
 * Garanzie (3/12 pomeriggio, regola di Matteo: ai flussi FitMesh solo le
 * garanzie documentate):
 *  - DPA pubblico di Vercel (https://vercel.com/legal/dpa, in vigore dal
 *    31/3/2026), applicabile perche' il piano e' Pro (verificato); lo
 *    Schedule 3 prevede le SCC 2021/914 (Moduli 1-3). Lo Schedule 1 §6.1
 *    vieta le categorie particolari nei Customer Data: le SCC del DPA valgono
 *    per i dati che NON sono dati sulla salute (dati tecnici delle richieste,
 *    dati del collegamento: codice, token, ID del servizio, identificativo
 *    casuale), e la frase lo dice;
 *  - Data Privacy Framework: Vercel Inc. ha una certificazione attiva
 *    (https://www.dataprivacyframework.gov/participant/6847, Non-HR,
 *    verificata da Matteo). Si cita SOLO come informazione sul fornitore, in
 *    una frase a se', mai come base o garanzia dei trasferimenti di FitMesh;
 *  - riepiloghi Garmin e allenamenti Polar (dati sulla salute, art. 9) in
 *    transito o elaborati in iad1: nessuna garanzia attribuita, la voce
 *    descrive solo il flusso.
 * BLOCCANTE R2: quando l'accordo con Vercel per i dati salute sara'
 * documentato, aggiungere qui (e in PRIVACY_POLAR.s6) la garanzia che lo
 * copre; fino ad allora Polar e Garmin diretti restano disattivati. Nessuna
 * frase su accordi in corso o garanzie mancanti nel testo per l'utente.
 * La stessa esclusione del DPA (Schedule 1 §6.1) vale per l'invio al cloud
 * salute (POST /api/v1/sync) e per il proxy Suunto: tenere spenti Polar e
 * Garmin diretti non basta. Oggi nella 192 e nella 194 il cancello del
 * consenso cloud e' chiuso per tutti; le versioni fino alla 191 non hanno
 * il cancello, e il proxy Suunto serve i collegamenti Suunto esistenti
 * anche nella 192. Cosa fare di questi due flussi lo decide Matteo.
 * Garmin diretto non e' in produzione (route assenti su main): la frase su
 * Garmin vale «quando questo collegamento e' disponibile nella tua versione
 * dell'app».
 *
 * Fonte: it. Derivati: en, es, de, pt, fr. Controllo nativo: non fatto.
 * Pubblicabile solo con la voce approvata da Matteo (SITE-WRITING 17).
 */
type Voce = [string, string];

export const VERCEL_S6: Record<"it" | "en" | "es" | "de" | "pt" | "fr", Voce> = {
  it: ["Vercel (USA)", "hosting del sito e delle funzioni server di FitMesh, che girano negli Stati Uniti (Washington D.C.), e logging delle richieste. Per i dati che non sono dati sulla salute, come i dati tecnici delle richieste al sito e i dati del collegamento ai servizi che colleghi a FitMesh (codice di autorizzazione, token di accesso, ID utente del servizio, identificativo casuale), il trasferimento si basa sulle clausole contrattuali tipo (SCC) approvate dalla Commissione europea (decisione 2021/914), contenute nell'accordo sul trattamento dei dati (DPA) di Vercel. Vercel Inc. è inoltre certificata nell'ambito del Data Privacy Framework UE-USA. Quando l'app invia i dati salute al cloud di FitMesh (sezione 5), li invia alle funzioni, che li salvano nel database in UE. Se hai collegato Suunto, i dati che l'app legge da Suunto passano dalle funzioni, senza esservi salvati. Se colleghi Garmin direttamente a FitMesh, quando questo collegamento è disponibile nella tua versione dell'app, i riepiloghi che Garmin invia (giornalieri, sonno e attività) vengono ricevuti e controllati dalle funzioni, salvati nel database in UE ed elaborati dalle stesse funzioni, da cui passano di nuovo quando l'app li legge. Per Polar vedi la voce Polar AccessLink qui sotto"],
  en: ["Vercel (US)", "hosting of the website and of the FitMesh server functions, which run in the United States (Washington, D.C.), and request logging. For data that is not health data, such as the technical data of requests to the website and the connection data of the services you connect to FitMesh (authorization code, access token, the service's user ID, random identifier), the transfer is based on the Standard Contractual Clauses (SCC) approved by the European Commission (Decision 2021/914), included in Vercel's Data Processing Addendum (DPA). Vercel Inc. is also certified under the EU-US Data Privacy Framework. When the app sends health data to the FitMesh cloud (section 5), it sends it to the functions, which store it in the database in the EU. If you have connected Suunto, the data the app reads from Suunto goes through the functions, without being saved there. If you connect Garmin to FitMesh directly, when this connection is available in your version of the app, the summaries Garmin sends (daily, sleep and activities) are received and checked by the functions, stored in the database in the EU and processed by the same functions, through which they pass again when the app reads them. For Polar, see the Polar AccessLink entry below"],
  es: ["Vercel (EE. UU.)", "alojamiento del sitio web y de las funciones de servidor de FitMesh, que se ejecutan en Estados Unidos (Washington D.C.), y registro de solicitudes. Para los datos que no son datos de salud, como los datos técnicos de las solicitudes al sitio web y los datos de la conexión con los servicios que conectas a FitMesh (código de autorización, token de acceso, ID de usuario del servicio, identificador aleatorio), la transferencia se basa en las Cláusulas Contractuales Tipo (CCT) aprobadas por la Comisión Europea (Decisión 2021/914), incluidas en el acuerdo de tratamiento de datos (DPA) de Vercel. Además, Vercel Inc. está certificada en el marco del Data Privacy Framework entre la UE y Estados Unidos. Cuando la app envía los datos de salud a la nube de FitMesh (sección 5), los envía a las funciones, que los guardan en la base de datos en la UE. Si has conectado Suunto, los datos que la app lee de Suunto pasan por las funciones, sin guardarse allí. Si conectas Garmin directamente a FitMesh, cuando esta conexión esté disponible en tu versión de la app, los resúmenes que envía Garmin (diarios, sueño y actividades) llegan a las funciones, que los comprueban; se guardan en la base de datos en la UE, las mismas funciones los procesan y vuelven a pasar por ellas cuando la app los lee. Para Polar, consulta la entrada Polar AccessLink más abajo"],
  de: ["Vercel (USA)", "Hosting der Website und der Serverfunktionen von FitMesh, die in den USA (Washington, D.C.) laufen, und Anfrage-Logging. Für Daten, die keine Gesundheitsdaten sind, etwa die technischen Daten der Anfragen an die Website und die Verbindungsdaten der Dienste, die Sie mit FitMesh verbinden (Autorisierungscode, Zugriffstoken, Nutzer-ID des Dienstes, Zufallskennung), erfolgt die Übermittlung auf Grundlage der von der Europäischen Kommission genehmigten Standardvertragsklauseln (SCC, Beschluss 2021/914), die im Datenverarbeitungsvertrag (DPA) von Vercel enthalten sind. Vercel Inc. ist außerdem nach dem EU-US Data Privacy Framework zertifiziert. Wenn die App Gesundheitsdaten an die FitMesh-Cloud sendet (Abschnitt 5), sendet sie sie an die Funktionen, die sie in der Datenbank in der EU speichern. Wenn Sie Suunto verbunden haben, laufen die Daten, die die App von Suunto liest, über die Funktionen, ohne dort gespeichert zu werden. Wenn Sie Garmin direkt mit FitMesh verbinden (sobald diese Verbindung in Ihrer App-Version verfügbar ist), werden die Zusammenfassungen, die Garmin sendet (Tageswerte, Schlaf und Aktivitäten), von den Funktionen empfangen und geprüft, in der Datenbank in der EU gespeichert und von denselben Funktionen verarbeitet; wenn die App sie liest, laufen sie erneut über diese Funktionen. Für Polar siehe den Eintrag Polar AccessLink unten"],
  pt: ["Vercel (EUA)", "hospedagem do site e das funções de servidor da FitMesh, que rodam nos Estados Unidos (Washington, D.C.), e registro de requisições. Para os dados que não são dados de saúde, como os dados técnicos das requisições ao site e os dados da conexão com os serviços que você conecta à FitMesh (código de autorização, token de acesso, ID de usuário do serviço, identificador aleatório), a transferência se baseia nas Cláusulas Contratuais Padrão (SCC) aprovadas pela Comissão Europeia (Decisão 2021/914), incluídas no acordo de tratamento de dados (DPA) da Vercel. A Vercel Inc. também é certificada no âmbito do EU-US Data Privacy Framework. Quando o app envia os dados de saúde para a nuvem da FitMesh (seção 5), envia-os às funções, que os salvam no banco de dados na UE. Se você conectou a Suunto, os dados que o app lê da Suunto passam pelas funções, sem serem salvos lá. Se você conectar a Garmin diretamente à FitMesh, quando essa conexão estiver disponível na sua versão do app, os resumos que a Garmin envia (diários, sono e atividades) são recebidos e verificados pelas funções, salvos no banco de dados na UE e processados pelas mesmas funções, pelas quais passam de novo quando o app os lê. Para a Polar, veja o item Polar AccessLink abaixo"],
  fr: ["Vercel (États-Unis)", "hébergement du site et des fonctions serveur de FitMesh, qui s'exécutent aux États-Unis (Washington, D.C.), et journalisation des requêtes. Pour les données qui ne sont pas des données de santé, comme les données techniques des requêtes vers le site et les données de connexion des services que vous connectez à FitMesh (code d'autorisation, jeton d'accès, identifiant utilisateur du service, identifiant aléatoire), le transfert est encadré par les Clauses Contractuelles Types (CCT) approuvées par la Commission européenne (Décision 2021/914), incluses dans l'accord de traitement des données (DPA) de Vercel. Vercel Inc. est par ailleurs certifiée dans le cadre du Data Privacy Framework UE-États-Unis. Lorsque l'app envoie les données de santé vers le cloud de FitMesh (section 5), elle les envoie aux fonctions, qui les enregistrent dans la base de données dans l'UE. Si vous avez connecté Suunto, les données que l'app lit chez Suunto passent par les fonctions, sans y être enregistrées. Si vous connectez Garmin directement à FitMesh, lorsque cette connexion est disponible dans votre version de l'app, les résumés envoyés par Garmin (journaliers, sommeil et activités) sont reçus et vérifiés par les fonctions, enregistrés dans la base de données dans l'UE et traités par ces mêmes fonctions, par lesquelles ils repassent lorsque l'app les lit. Pour Polar, voir l'entrée Polar AccessLink ci-dessous"],
};

/**
 * Voce «Vercel Inc.» della sezione 11 (responsabili del trattamento), sei
 * lingue. 3/12/2026 sera (rilievo dei revisori, C-SITO 2): prima diceva «DPA
 * firmato + SCC» per tutto l'hosting, con «edge globale». Il DPA e' quello
 * pubblico del piano Pro, non uno firmato a parte, e lo Schedule 1 §6.1
 * esclude le categorie particolari: la voce lo limita ai dati che non sono
 * dati sulla salute (stessa formula di VERCEL_S6) e rimanda alla sezione 6
 * per i trasferimenti. Le funzioni girano in iad1 (Washington D.C.).
 * BLOCCANTE R2: quando l'accordo con Vercel per i dati salute sara'
 * documentato, aggiornare anche questa voce insieme a VERCEL_S6.
 */
export const VERCEL_S11: Record<"it" | "en" | "es" | "de" | "pt" | "fr", Voce> = {
  it: ["Vercel Inc.", "hosting del sito e delle funzioni server di FitMesh (USA, Washington D.C.). Per i dati che non sono dati sulla salute vale l'accordo sul trattamento dei dati (DPA) di Vercel, con le SCC descritte nella sezione 6"],
  en: ["Vercel Inc.", "hosting of the website and of the FitMesh server functions (US, Washington, D.C.). For data that is not health data, Vercel's Data Processing Addendum (DPA) applies, with the SCC described in section 6"],
  es: ["Vercel Inc.", "alojamiento del sitio web y de las funciones de servidor de FitMesh (EE. UU., Washington D.C.). Para los datos que no son datos de salud se aplica el acuerdo de tratamiento de datos (DPA) de Vercel, con las CCT descritas en la sección 6"],
  de: ["Vercel Inc.", "Hosting der Website und der Serverfunktionen von FitMesh (USA, Washington, D.C.). Für Daten, die keine Gesundheitsdaten sind, gilt der Datenverarbeitungsvertrag (DPA) von Vercel mit den in Abschnitt 6 beschriebenen SCC"],
  pt: ["Vercel Inc.", "hospedagem do site e das funções de servidor da FitMesh (EUA, Washington, D.C.). Para os dados que não são dados de saúde vale o acordo de tratamento de dados (DPA) da Vercel, com as SCC descritas na seção 6"],
  fr: ["Vercel Inc.", "hébergement du site et des fonctions serveur de FitMesh (États-Unis, Washington, D.C.). Pour les données qui ne sont pas des données de santé, l'accord de traitement des données (DPA) de Vercel s'applique, avec les CCT décrites à la section 6"],
};
