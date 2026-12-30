/**
 * Fonte unica della tabella «quale dispositivo, su quale telefono, per quale
 * strada». La leggono la Home, /integrations (tabella e JSON-LD) e llms.txt.
 *
 * Lingua di partenza: italiano. Prove (30/12/2026), nel repository dell'app:
 * - Samsung Health: `offerta_provider.dart`, `kSamsungDirettoPubblicoApprovato`;
 *   quattro tipi essenziali in `PermessiSamsungScopo.kt`. Aperto dalla 3.13.0.
 * - HUAWEI Health: `accesso_huawei_provider.dart`, `kHuaweiApertoAiPro`; limite
 *   di 100 persone e requisiti nelle stringhe `huaweiProFoglioCorpo`.
 * - Garmin e Polar: righe dedicate, l'apertura la decide il server per account.
 * - Strava: `kProviderOffribiliIds` vuoto, solo gli account abilitati.
 * - Suunto non compare: il collegamento non e' offerto a nessuno.
 */
import type { Locale } from "@/lib/i18n";

export type ConnectionValue =
  | "direct"
  | "trial"
  | "bluetooth"
  | "healthConnect"
  | "appleHealth"
  | "limited"
  | "notAvailable"
  | "unverified";

type Text = Record<Locale, string>;

export interface ConnectionRow {
  id: string;
  /** Nomi mostrati nella riga; lo slug porta alla scheda /sync, se indicizzabile. */
  names: ReadonlyArray<{ name: string | Text; slug?: string }>;
  android: readonly ConnectionValue[];
  ios: readonly ConnectionValue[];
  note?: Text;
  /** Le righe che la Home mostra; /integrations le mostra tutte. */
  home: boolean;
}

export const CONNECTION_VALUE_LABEL: Record<ConnectionValue, Text> = {
  direct: {
    it: "Collegamento diretto", en: "Direct connection", es: "Conexión directa", de: "Direkte Verbindung",
    pt: "Ligação direta", fr: "Connexion directe", pl: "Połączenie bezpośrednie", tr: "Doğrudan bağlantı",
    nl: "Directe koppeling", ja: "直接接続", ko: "직접 연결", sv: "Direkt anslutning",
    da: "Direkte forbindelse", no: "Direkte tilkobling", fi: "Suora yhteys",
  },
  trial: {
    it: "Diretto, in prova", en: "Direct, in testing", es: "Directa, en pruebas", de: "Direkt, im Test",
    pt: "Direta, em teste", fr: "Directe, en test", pl: "Bezpośrednie, w testach", tr: "Doğrudan, testte",
    nl: "Direct, in test", ja: "直接接続（テスト中）", ko: "직접 연결(테스트 중)", sv: "Direkt, under test",
    da: "Direkte, under test", no: "Direkte, under testing", fi: "Suora, testissä",
  },
  bluetooth: {
    it: "Bluetooth", en: "Bluetooth", es: "Bluetooth", de: "Bluetooth", pt: "Bluetooth", fr: "Bluetooth",
    pl: "Bluetooth", tr: "Bluetooth", nl: "Bluetooth", ja: "Bluetooth", ko: "블루투스", sv: "Bluetooth",
    da: "Bluetooth", no: "Bluetooth", fi: "Bluetooth",
  },
  healthConnect: {
    it: "Health Connect", en: "Health Connect", es: "Health Connect", de: "Health Connect", pt: "Health Connect",
    fr: "Health Connect", pl: "Health Connect", tr: "Health Connect", nl: "Health Connect",
    ja: "ヘルスコネクト", ko: "헬스 커넥트", sv: "Health Connect", da: "Health Connect", no: "Health Connect",
    fi: "Health Connect",
  },
  appleHealth: {
    it: "Apple Salute", en: "Apple Health", es: "Apple Salud", de: "Apple Health", pt: "Apple Saúde",
    fr: "Apple Santé", pl: "Apple Zdrowie", tr: "Apple Sağlık", nl: "Apple Gezondheid", ja: "Appleヘルスケア",
    ko: "Apple 건강", sv: "Apple Hälsa", da: "Apple Sundhed", no: "Apple Helse", fi: "Apple Terveys",
  },
  limited: {
    it: "Solo account già abilitati", en: "Enabled accounts only", es: "Solo cuentas ya habilitadas",
    de: "Nur freigeschaltete Konten", pt: "Só contas já ativadas", fr: "Comptes déjà activés seulement",
    pl: "Tylko włączone konta", tr: "Yalnızca etkin hesaplar", nl: "Alleen ingeschakelde accounts",
    ja: "有効化済みのアカウントのみ", ko: "활성화된 계정만", sv: "Endast aktiverade konton",
    da: "Kun aktiverede konti", no: "Kun aktiverte kontoer", fi: "Vain käyttöön otetut tilit",
  },
  notAvailable: {
    it: "Non disponibile", en: "Not available", es: "No disponible", de: "Nicht verfügbar", pt: "Não disponível",
    fr: "Non disponible", pl: "Niedostępne", tr: "Kullanılamıyor", nl: "Niet beschikbaar", ja: "利用不可",
    ko: "이용 불가", sv: "Inte tillgängligt", da: "Ikke tilgængelig", no: "Ikke tilgjengelig", fi: "Ei saatavilla",
  },
  unverified: {
    it: "Non verificato", en: "Not verified", es: "Sin verificar", de: "Nicht geprüft", pt: "Não verificado",
    fr: "Non vérifié", pl: "Niezweryfikowane", tr: "Doğrulanmadı", nl: "Niet geverifieerd", ja: "未確認",
    ko: "확인되지 않음", sv: "Inte verifierat", da: "Ikke bekræftet", no: "Ikke bekreftet", fi: "Ei varmistettu",
  },
};

const closedDirect = (app: string): Text => ({
  it: `Le misure arrivano da ${app}. Il collegamento diretto è già nell'app, ma non è ancora aperto a tutti.`,
  en: `Readings come through ${app}. The direct connection is already in the app but not yet open to everyone.`,
  es: `Las medidas llegan desde ${app}. La conexión directa ya está en la app, pero aún no está abierta a todos.`,
  de: `Die Messwerte kommen über ${app}. Die direkte Verbindung ist schon in der App, aber noch nicht für alle offen.`,
  pt: `As medições chegam através do ${app}. A ligação direta já está na app, mas ainda não está aberta a todos.`,
  fr: `Les mesures passent par ${app}. La connexion directe est déjà dans l'app, mais pas encore ouverte à tous.`,
  pl: `Pomiary trafiają przez ${app}. Połączenie bezpośrednie jest już w aplikacji, ale nie jest jeszcze otwarte dla wszystkich.`,
  tr: `Ölçümler ${app} üzerinden gelir. Doğrudan bağlantı uygulamada var, ancak henüz herkese açık değil.`,
  nl: `De metingen komen via ${app}. De directe koppeling zit al in de app, maar is nog niet voor iedereen open.`,
  ja: `測定値は${app}経由で届きます。直接接続はアプリに入っていますが、まだ全員には公開していません。`,
  ko: `측정값은 ${app}을 거쳐 들어옵니다. 직접 연결은 앱에 이미 있지만 아직 모두에게 열려 있지는 않습니다.`,
  sv: `Mätvärdena kommer via ${app}. Den direkta anslutningen finns redan i appen men är inte öppen för alla än.`,
  da: `Målingerne kommer via ${app}. Den direkte forbindelse er allerede i appen, men er ikke åben for alle endnu.`,
  no: `Målingene kommer via ${app}. Den direkte tilkoblingen er allerede i appen, men er ikke åpen for alle ennå.`,
  fi: `Mittaukset tulevat ${app} -sovelluksen kautta. Suora yhteys on jo sovelluksessa, mutta se ei ole vielä avoinna kaikille.`,
});

export const CONNECTIONS: readonly ConnectionRow[] = [
  {
    id: "samsung",
    names: [{ name: "Samsung Health" }, { name: "Galaxy Watch", slug: "galaxy-watch" }],
    android: ["direct", "healthConnect"],
    ios: ["notAvailable"],
    home: true,
    note: {
      it: "Il collegamento diretto legge passi, battito, sonno e calorie. FitMesh non scrive nulla in Samsung Health.",
      en: "The direct connection reads steps, heart rate, sleep and calories. FitMesh writes nothing to Samsung Health.",
      es: "La conexión directa lee pasos, pulso, sueño y calorías. FitMesh no escribe nada en Samsung Health.",
      de: "Die direkte Verbindung liest Schritte, Puls, Schlaf und Kalorien. FitMesh schreibt nichts in Samsung Health.",
      pt: "A ligação direta lê passos, frequência cardíaca, sono e calorias. O FitMesh não escreve nada no Samsung Health.",
      fr: "La connexion directe lit les pas, la fréquence cardiaque, le sommeil et les calories. FitMesh n'écrit rien dans Samsung Health.",
      pl: "Połączenie bezpośrednie odczytuje kroki, tętno, sen i kalorie. FitMesh niczego nie zapisuje w Samsung Health.",
      tr: "Doğrudan bağlantı adım, nabız, uyku ve kalori verilerini okur. FitMesh, Samsung Health'e hiçbir şey yazmaz.",
      nl: "De directe koppeling leest stappen, hartslag, slaap en calorieën. FitMesh schrijft niets naar Samsung Health.",
      ja: "直接接続では歩数、心拍数、睡眠、カロリーを読み取ります。Samsung Healthへの書き込みは行いません。",
      ko: "직접 연결은 걸음 수, 심박수, 수면, 칼로리를 읽습니다. FitMesh는 Samsung Health에 아무것도 쓰지 않습니다.",
      sv: "Den direkta anslutningen läser steg, puls, sömn och kalorier. FitMesh skriver ingenting till Samsung Health.",
      da: "Den direkte forbindelse læser skridt, puls, søvn og kalorier. FitMesh skriver intet til Samsung Health.",
      no: "Den direkte tilkoblingen leser skritt, puls, søvn og kalorier. FitMesh skriver ingenting til Samsung Health.",
      fi: "Suora yhteys lukee askeleet, sykkeen, unen ja kalorit. FitMesh ei kirjoita mitään Samsung Healthiin.",
    },
  },
  {
    id: "huawei",
    names: [{ name: "HUAWEI Health", slug: "huawei" }],
    android: ["trial"],
    ios: ["notAvailable"],
    home: true,
    note: {
      it: "Legge passi, allenamenti, battito e sonno. HUAWEI ammette al massimo 100 persone e serve Pro, che non garantisce un posto.",
      en: "Reads steps, workouts, heart rate and sleep. HUAWEI allows 100 people at most, and you need Pro, which does not guarantee a place.",
      es: "Lee pasos, entrenamientos, pulso y sueño. HUAWEI admite un máximo de 100 personas y hace falta Pro, que no garantiza una plaza.",
      de: "Liest Schritte, Trainings, Puls und Schlaf. HUAWEI lässt höchstens 100 Personen zu. Pro ist nötig, garantiert aber keinen Platz.",
      pt: "Lê passos, treinos, frequência cardíaca e sono. A HUAWEI admite no máximo 100 pessoas e é preciso o Pro, que não garante uma vaga.",
      fr: "Lit les pas, les entraînements, la fréquence cardiaque et le sommeil. HUAWEI admet 100 personnes au maximum. Pro est nécessaire, mais ne garantit pas une place.",
      pl: "Odczytuje kroki, treningi, tętno i sen. HUAWEI dopuszcza najwyżej 100 osób. Potrzebne jest Pro, ale nie gwarantuje ono miejsca.",
      tr: "Adım, antrenman, nabız ve uyku verilerini okur. HUAWEI en fazla 100 kişiye izin verir. Pro gerekir, ancak yer garantisi vermez.",
      nl: "Leest stappen, trainingen, hartslag en slaap. HUAWEI laat maximaal 100 mensen toe. Pro is nodig, maar garandeert geen plaats.",
      ja: "歩数、ワークアウト、心拍数、睡眠を読み取ります。HUAWEIが認める人数は最大100人です。Proが必要ですが、参加を保証するものではありません。",
      ko: "걸음 수, 운동, 심박수, 수면을 읽습니다. HUAWEI가 허용하는 인원은 최대 100명입니다. Pro가 필요하지만 자리를 보장하지는 않습니다.",
      sv: "Läser steg, träningspass, puls och sömn. HUAWEI tillåter högst 100 personer. Pro krävs men garanterar ingen plats.",
      da: "Læser skridt, træninger, puls og søvn. HUAWEI tillader højst 100 personer. Pro er nødvendigt, men garanterer ikke en plads.",
      no: "Leser skritt, treningsøkter, puls og søvn. HUAWEI tillater høyst 100 personer. Pro kreves, men garanterer ingen plass.",
      fi: "Lukee askeleet, treenit, sykkeen ja unen. HUAWEI sallii enintään 100 henkilöä. Pro tarvitaan, mutta se ei takaa paikkaa.",
    },
  },
  {
    id: "colmi",
    names: [{
      name: {
        it: "Anelli Colmi", en: "Colmi rings", es: "Anillos Colmi", de: "Colmi-Ringe", pt: "Anéis Colmi",
        fr: "Bagues Colmi", pl: "Pierścienie Colmi", tr: "Colmi yüzükler", nl: "Colmi-ringen", ja: "Colmiのリング",
        ko: "Colmi 링", sv: "Colmi-ringar", da: "Colmi-ringe", no: "Colmi-ringer", fi: "Colmi-sormukset",
      },
      slug: "colmi-ring",
    }],
    android: ["bluetooth"],
    ios: ["bluetooth"],
    home: true,
    note: {
      it: "FitMesh parla con l'anello senza l'app del produttore.",
      en: "FitMesh talks to the ring without the manufacturer's app.",
      es: "FitMesh se comunica con el anillo sin la app del fabricante.",
      de: "FitMesh spricht mit dem Ring ohne die App des Herstellers.",
      pt: "O FitMesh comunica com o anel sem a app do fabricante.",
      fr: "FitMesh communique avec la bague sans l'app du fabricant.",
      pl: "FitMesh łączy się z pierścieniem bez aplikacji producenta.",
      tr: "FitMesh, üreticinin uygulaması olmadan yüzükle iletişim kurar.",
      nl: "FitMesh praat met de ring zonder de app van de fabrikant.",
      ja: "メーカーのアプリを使わずに、FitMeshがリングと通信します。",
      ko: "제조사 앱 없이 FitMesh가 링과 직접 통신합니다.",
      sv: "FitMesh kommunicerar med ringen utan tillverkarens app.",
      da: "FitMesh taler med ringen uden producentens app.",
      no: "FitMesh snakker med ringen uten produsentens app.",
      fi: "FitMesh keskustelee sormuksen kanssa ilman valmistajan sovellusta.",
    },
  },
  {
    id: "garmin",
    names: [{ name: "Garmin", slug: "garmin" }],
    android: ["healthConnect"],
    ios: ["appleHealth"],
    home: true,
    note: closedDirect("Garmin Connect"),
  },
  {
    id: "polar",
    names: [{ name: "Polar", slug: "polar" }],
    android: ["healthConnect"],
    ios: ["appleHealth"],
    home: true,
    note: closedDirect("Polar Flow"),
  },
  {
    id: "wear-os",
    names: [{ name: "Pixel Watch", slug: "pixel-watch" }, { name: "Wear OS", slug: "wear-os" }],
    android: ["healthConnect"],
    ios: ["unverified"],
    home: true,
  },
  {
    id: "bands",
    names: [
      { name: "Xiaomi", slug: "xiaomi-mi-band" },
      { name: "Amazfit", slug: "amazfit-zepp" },
      { name: "OnePlus", slug: "oneplus-health" },
    ],
    android: ["healthConnect"],
    ios: ["unverified"],
    home: true,
  },
  {
    id: "hubs",
    names: [
      { name: "Oura", slug: "oura" },
      { name: "Fitbit", slug: "fitbit" },
      { name: "Withings", slug: "withings" },
    ],
    android: ["healthConnect"],
    ios: ["appleHealth"],
    home: true,
  },
  {
    id: "strava",
    names: [{ name: "Strava", slug: "strava" }],
    android: ["limited"],
    ios: ["limited"],
    home: false,
    note: {
      it: "Anteprima delle attività recenti, in sola lettura. I nuovi collegamenti sono chiusi.",
      en: "Read-only preview of recent activities. New connections are closed.",
      es: "Vista previa de las actividades recientes, solo de lectura. Las nuevas conexiones están cerradas.",
      de: "Vorschau der letzten Aktivitäten, nur lesend. Neue Verbindungen sind geschlossen.",
      pt: "Pré-visualização das atividades recentes, só para leitura. As novas ligações estão fechadas.",
      fr: "Aperçu des activités récentes, en lecture seule. Les nouvelles connexions sont fermées.",
      pl: "Podgląd ostatnich aktywności, tylko do odczytu. Nowe połączenia są zamknięte.",
      tr: "Son aktivitelerin salt okunur önizlemesi. Yeni bağlantılar kapalı.",
      nl: "Voorbeeld van recente activiteiten, alleen-lezen. Nieuwe koppelingen zijn gesloten.",
      ja: "最近のアクティビティのプレビュー（読み取り専用）。新規接続は受け付けていません。",
      ko: "최근 활동을 읽기 전용으로 미리 봅니다. 새 연결은 받지 않습니다.",
      sv: "Förhandsvisning av de senaste aktiviteterna, endast läsning. Nya anslutningar är stängda.",
      da: "Forhåndsvisning af seneste aktiviteter, kun læsning. Nye forbindelser er lukket.",
      no: "Forhåndsvisning av nylige aktiviteter, kun lesing. Nye tilkoblinger er stengt.",
      fi: "Viimeisimpien aktiviteettien esikatselu, vain luku. Uusia yhteyksiä ei oteta vastaan.",
    },
  },
  {
    id: "phone",
    names: [
      {
        name: {
          it: "Telefono Android", en: "Android phone", es: "Teléfono Android", de: "Android-Telefon",
          pt: "Telefone Android", fr: "Téléphone Android", pl: "Telefon z Androidem", tr: "Android telefon",
          nl: "Android-telefoon", ja: "Androidスマートフォン", ko: "Android 휴대폰", sv: "Android-telefon",
          da: "Android-telefon", no: "Android-telefon", fi: "Android-puhelin",
        },
        slug: "smartphone-android",
      },
      { name: "iPhone", slug: "apple-health" },
    ],
    android: ["healthConnect"],
    ios: ["appleHealth"],
    home: false,
    note: {
      it: "Senza orologio FitMesh mostra i passi contati dal telefono.",
      en: "Without a watch, FitMesh shows the steps your phone counts.",
      es: "Sin reloj, FitMesh muestra los pasos que cuenta el teléfono.",
      de: "Ohne Uhr zeigt FitMesh die Schritte, die das Telefon zählt.",
      pt: "Sem relógio, o FitMesh mostra os passos contados pelo telefone.",
      fr: "Sans montre, FitMesh affiche les pas comptés par le téléphone.",
      pl: "Bez zegarka FitMesh pokazuje kroki zliczone przez telefon.",
      tr: "Saat yoksa FitMesh telefonun saydığı adımları gösterir.",
      nl: "Zonder horloge toont FitMesh de stappen die je telefoon telt.",
      ja: "時計がなくても、スマートフォンが数えた歩数を表示します。",
      ko: "시계가 없어도 휴대폰이 센 걸음 수를 보여줍니다.",
      sv: "Utan klocka visar FitMesh stegen som telefonen räknar.",
      da: "Uden ur viser FitMesh de skridt, telefonen tæller.",
      no: "Uten klokke viser FitMesh skrittene telefonen teller.",
      fi: "Ilman kelloa FitMesh näyttää puhelimen laskemat askeleet.",
    },
  },
];

export const CONNECTIONS_COPY = {
  /** H2 della Home e H1 di /integrations: la stessa domanda, la stessa tabella. */
  heading: {
    it: "Dispositivi e app compatibili con FitMesh",
    en: "Devices and apps that work with FitMesh",
    es: "Dispositivos y apps compatibles con FitMesh",
    de: "Geräte und Apps, die mit FitMesh funktionieren",
    pt: "Dispositivos e apps compatíveis com o FitMesh",
    fr: "Appareils et apps compatibles avec FitMesh",
    pl: "Urządzenia i aplikacje zgodne z FitMesh",
    tr: "FitMesh ile çalışan cihazlar ve uygulamalar",
    nl: "Apparaten en apps die werken met FitMesh",
    ja: "FitMeshに対応するデバイスとアプリ",
    ko: "FitMesh와 호환되는 기기와 앱",
    sv: "Enheter och appar som fungerar med FitMesh",
    da: "Enheder og apps, der fungerer med FitMesh",
    no: "Enheter og apper som fungerer med FitMesh",
    fi: "FitMeshin kanssa toimivat laitteet ja sovellukset",
  },
  intro: {
    it: "Su Android FitMesh si collega direttamente a Samsung Health e, in prova, a HUAWEI Health. Gli anelli Colmi usano il Bluetooth su Android e iPhone. Gli altri dispositivi passano da Health Connect o da Apple Salute.",
    en: "On Android, FitMesh connects directly to Samsung Health and, in testing, to HUAWEI Health. Colmi rings use Bluetooth on Android and iPhone. Other devices go through Health Connect or Apple Health.",
    es: "En Android, FitMesh se conecta directamente con Samsung Health y, en pruebas, con HUAWEI Health. Los anillos Colmi usan Bluetooth en Android y iPhone. Los demás dispositivos pasan por Health Connect o Apple Salud.",
    de: "Auf Android verbindet sich FitMesh direkt mit Samsung Health und, im Test, mit HUAWEI Health. Colmi-Ringe nutzen Bluetooth auf Android und iPhone. Andere Geräte laufen über Health Connect oder Apple Health.",
    pt: "No Android, o FitMesh liga-se diretamente ao Samsung Health e, em teste, ao HUAWEI Health. Os anéis Colmi usam Bluetooth no Android e no iPhone. Os outros dispositivos passam pelo Health Connect ou pela Apple Saúde.",
    fr: "Sur Android, FitMesh se connecte directement à Samsung Health et, en test, à HUAWEI Health. Les bagues Colmi utilisent le Bluetooth sur Android et iPhone. Les autres appareils passent par Health Connect ou Apple Santé.",
    pl: "Na Androidzie FitMesh łączy się bezpośrednio z Samsung Health oraz, w ramach testów, z HUAWEI Health. Pierścienie Colmi działają przez Bluetooth na Androidzie i iPhonie. Pozostałe urządzenia korzystają z Health Connect lub Apple Zdrowie.",
    tr: "Android'de FitMesh, Samsung Health'e ve test aşamasında HUAWEI Health'e doğrudan bağlanır. Colmi yüzükler Android ve iPhone'da Bluetooth kullanır. Diğer cihazların verileri Health Connect veya Apple Sağlık üzerinden gelir.",
    nl: "Op Android maakt FitMesh direct verbinding met Samsung Health en, in een test, met HUAWEI Health. Colmi-ringen gebruiken bluetooth op Android en iPhone. Andere apparaten lopen via Health Connect of Apple Gezondheid.",
    ja: "AndroidではSamsung Healthに直接接続でき、HUAWEI Healthへの直接接続はテスト中です。ColmiのリングはAndroidでもiPhoneでもBluetoothで接続します。そのほかのデバイスはヘルスコネクトまたはAppleヘルスケアを経由します。",
    ko: "Android에서 FitMesh는 Samsung Health에 직접 연결되며, HUAWEI Health 직접 연결은 테스트 중입니다. Colmi 링은 Android와 iPhone에서 블루투스를 사용합니다. 그 밖의 기기는 헬스 커넥트나 Apple 건강을 거칩니다.",
    sv: "På Android ansluter FitMesh direkt till Samsung Health och, under test, till HUAWEI Health. Colmi-ringar använder Bluetooth på Android och iPhone. Andra enheter går via Health Connect eller Apple Hälsa.",
    da: "På Android forbinder FitMesh direkte til Samsung Health og, under test, til HUAWEI Health. Colmi-ringe bruger Bluetooth på Android og iPhone. Andre enheder går via Health Connect eller Apple Sundhed.",
    no: "På Android kobler FitMesh seg direkte til Samsung Health og, under testing, til HUAWEI Health. Colmi-ringer bruker Bluetooth på Android og iPhone. Andre enheter går via Health Connect eller Apple Helse.",
    fi: "Androidilla FitMesh muodostaa suoran yhteyden Samsung Healthiin ja testivaiheessa HUAWEI Healthiin. Colmi-sormukset käyttävät Bluetoothia Androidilla ja iPhonella. Muiden laitteiden tiedot tulevat Health Connectin tai Apple Terveyden kautta.",
  },
  limit: {
    it: "Da Health Connect e Apple Salute FitMesh riceve solo le misure che l'app del dispositivo vi scrive, e solo se dai il permesso.",
    en: "From Health Connect and Apple Health, FitMesh gets only the readings your device's app writes there, and only with your permission.",
    es: "De Health Connect y Apple Salud, FitMesh recibe solo las medidas que escribe la app del dispositivo, y solo con tu permiso.",
    de: "Aus Health Connect und Apple Health erhält FitMesh nur die Messwerte, die die App des Geräts dort ablegt, und nur mit deiner Erlaubnis.",
    pt: "Do Health Connect e da Apple Saúde, o FitMesh recebe apenas as medições que a app do dispositivo lá escreve, e só com autorização.",
    fr: "Depuis Health Connect et Apple Santé, FitMesh reçoit seulement les mesures que l'app de l'appareil y écrit, et uniquement avec votre autorisation.",
    pl: "Z Health Connect i Apple Zdrowie FitMesh otrzymuje tylko te pomiary, które zapisuje tam aplikacja urządzenia, i tylko za Twoją zgodą.",
    tr: "FitMesh, Health Connect ve Apple Sağlık'tan yalnızca cihazın uygulamasının oraya yazdığı ölçümleri ve yalnızca izninizle alır.",
    nl: "Uit Health Connect en Apple Gezondheid krijgt FitMesh alleen de metingen die de app van het apparaat daar opslaat, en alleen met jouw toestemming.",
    ja: "ヘルスコネクトとAppleヘルスケアから届くのは、デバイスのアプリが書き込んだ測定値だけです。読み取りには許可が必要です。",
    ko: "헬스 커넥트와 Apple 건강에서는 기기 앱이 기록한 측정값만, 사용자가 허용한 경우에만 받습니다.",
    sv: "Från Health Connect och Apple Hälsa får FitMesh bara de mätvärden som enhetens app skriver dit, och bara med ditt tillstånd.",
    da: "Fra Health Connect og Apple Sundhed får FitMesh kun de målinger, som enhedens app skriver dertil, og kun med din tilladelse.",
    no: "Fra Health Connect og Apple Helse får FitMesh bare målingene som enhetens app skriver dit, og bare med din tillatelse.",
    fi: "Health Connectista ja Apple Terveydestä FitMesh saa vain ne mittaukset, jotka laitteen sovellus sinne kirjoittaa, ja vain luvallasi.",
  },
  device: {
    it: "Dispositivo o app", en: "Device or app", es: "Dispositivo o app", de: "Gerät oder App",
    pt: "Dispositivo ou app", fr: "Appareil ou app", pl: "Urządzenie lub aplikacja", tr: "Cihaz veya uygulama",
    nl: "Apparaat of app", ja: "デバイスまたはアプリ", ko: "기기 또는 앱", sv: "Enhet eller app",
    da: "Enhed eller app", no: "Enhet eller app", fi: "Laite tai sovellus",
  },
  seeAll: {
    it: "Controlla il tuo dispositivo", en: "Check your device", es: "Comprueba tu dispositivo",
    de: "Dein Gerät prüfen", pt: "Verificar o seu dispositivo", fr: "Vérifier votre appareil",
    pl: "Sprawdź swoje urządzenie", tr: "Cihazınızı kontrol edin", nl: "Controleer je apparaat",
    ja: "お使いのデバイスを確認", ko: "내 기기 확인하기", sv: "Kontrollera din enhet", da: "Tjek din enhed",
    no: "Sjekk enheten din", fi: "Tarkista laitteesi",
  },
  metaTitle: {
    it: "Dispositivi compatibili: Samsung, HUAWEI, Garmin · FitMesh",
    en: "Compatible devices: Samsung, HUAWEI, Garmin · FitMesh",
    es: "Dispositivos compatibles: Samsung, HUAWEI, Garmin · FitMesh",
    de: "Kompatible Geräte: Samsung, HUAWEI, Garmin · FitMesh",
    pt: "Dispositivos compatíveis: Samsung, HUAWEI, Garmin · FitMesh",
    fr: "Appareils compatibles : Samsung, HUAWEI, Garmin · FitMesh",
    pl: "Zgodne urządzenia: Samsung, HUAWEI, Garmin · FitMesh",
    tr: "Uyumlu cihazlar: Samsung, HUAWEI, Garmin · FitMesh",
    nl: "Compatibele apparaten: Samsung, HUAWEI, Garmin · FitMesh",
    ja: "対応デバイス：Samsung、HUAWEI、Garmin · FitMesh",
    ko: "호환 기기: Samsung, HUAWEI, Garmin · FitMesh",
    sv: "Kompatibla enheter: Samsung, HUAWEI, Garmin · FitMesh",
    da: "Kompatible enheder: Samsung, HUAWEI, Garmin · FitMesh",
    no: "Kompatible enheter: Samsung, HUAWEI, Garmin · FitMesh",
    fi: "Yhteensopivat laitteet: Samsung, HUAWEI, Garmin · FitMesh",
  },
  metaDescription: {
    it: "Samsung Health diretto su Android, HUAWEI Health in prova, anelli Colmi via Bluetooth. Garmin, Polar, Oura e gli altri: come arrivano su Android e iPhone.",
    en: "Samsung Health direct on Android, HUAWEI Health in testing, Colmi rings over Bluetooth. How Garmin, Polar, Oura and others work on Android and iPhone.",
    es: "Samsung Health directo en Android, HUAWEI Health en pruebas y anillos Colmi por Bluetooth. Cómo funcionan Garmin, Polar, Oura y otros en Android y iPhone.",
    de: "Samsung Health direkt auf Android, HUAWEI Health im Test, Colmi-Ringe per Bluetooth. So laufen Garmin, Polar, Oura und andere auf Android und iPhone.",
    pt: "Samsung Health direto no Android, HUAWEI Health em teste, anéis Colmi por Bluetooth. Como funcionam Garmin, Polar, Oura e outros no Android e no iPhone.",
    fr: "Samsung Health en direct sur Android, HUAWEI Health en test, bagues Colmi en Bluetooth. Comment passent Garmin, Polar, Oura et les autres.",
    pl: "Samsung Health bezpośrednio na Androidzie, HUAWEI Health w testach, pierścienie Colmi przez Bluetooth. Jak działają Garmin, Polar, Oura i inne.",
    tr: "Android'de doğrudan Samsung Health, testteki HUAWEI Health ve Bluetooth ile Colmi yüzükler. Garmin, Polar, Oura ve diğerleri nasıl çalışır?",
    nl: "Samsung Health direct op Android, HUAWEI Health in test, Colmi-ringen via bluetooth. Zo werken Garmin, Polar, Oura en andere op Android en iPhone.",
    ja: "AndroidのSamsung Health直接接続、テスト中のHUAWEI Health、BluetoothのColmiリング。GarminやPolar、Ouraなどの対応方法をAndroidとiPhone別に確認できます。",
    ko: "Android의 Samsung Health 직접 연결, 테스트 중인 HUAWEI Health, 블루투스 Colmi 링. Garmin, Polar, Oura 등이 Android와 iPhone에서 연결되는 방식을 확인하세요.",
    sv: "Samsung Health direkt på Android, HUAWEI Health under test, Colmi-ringar via Bluetooth. Så fungerar Garmin, Polar, Oura och andra på Android och iPhone.",
    da: "Samsung Health direkte på Android, HUAWEI Health under test, Colmi-ringe via Bluetooth. Sådan fungerer Garmin, Polar, Oura og andre på Android og iPhone.",
    no: "Samsung Health direkte på Android, HUAWEI Health under testing, Colmi-ringer via Bluetooth. Slik fungerer Garmin, Polar, Oura og andre.",
    fi: "Samsung Health suoraan Androidilla, HUAWEI Health testissä, Colmi-sormukset Bluetoothilla. Näin Garmin, Polar, Oura ja muut toimivat.",
  },
} satisfies Record<string, Text>;

export const connectionName = (n: ConnectionRow["names"][number], lc: Locale): string =>
  typeof n.name === "string" ? n.name : n.name[lc];

/** «Collegamento diretto, Health Connect»: lo stesso testo per JSON-LD e llms.txt. */
export const connectionValues = (values: readonly ConnectionValue[], lc: Locale): string =>
  values.map((v) => CONNECTION_VALUE_LABEL[v][lc]).join(", ");

/** Riga in una frase, dagli stessi campi della tabella visibile. */
export function connectionSummary(row: ConnectionRow, lc: Locale): string {
  const head = `Android: ${connectionValues(row.android, lc)}. iPhone: ${connectionValues(row.ios, lc)}.`;
  return row.note ? `${head} ${row.note[lc]}` : head;
}
