/**
 * HUAWEI su iPhone: nessun collegamento diretto (HMS Core non esiste su iOS),
 * si passa da Apple Salute. Lingua di partenza: italiano.
 *
 * Fonti, lette il 31/12/2026:
 * - informativa di HUAWEI Health (9/09/2026): «You can use Huawei Health to
 *   share your fitness and sleep data from your device to Apple Health Kit»,
 *   percorso «Me > Privacy management > Data sharing and authorization»;
 * - scheda App Store id1325481372: allenamenti e peso verso HealthKit.
 * Il battito non e' indicato in nessuna delle due. Mai provato da noi con un
 * orologio HUAWEI: finche' e' cosi', i testi devono dirlo.
 */
import type { Locale } from "@/lib/i18n";

type Text = Record<Locale, string>;

/** Voci del menu di HUAWEI Health come le scrive l'informativa in inglese. */
const PATH = "Me > Privacy management > Data sharing and authorization";

export const HUAWEI_IPHONE: { question: Text; answer: Text; tableNote: Text } = {
  question: {
    it: "Posso usare un orologio HUAWEI con FitMesh su iPhone?",
    en: "Can I use a HUAWEI watch with FitMesh on iPhone?",
    es: "¿Puedo usar un reloj HUAWEI con FitMesh en el iPhone?",
    de: "Kann ich eine HUAWEI-Uhr mit FitMesh auf dem iPhone nutzen?",
    pt: "Posso usar um relógio HUAWEI com o FitMesh no iPhone?",
    fr: "Puis-je utiliser une montre HUAWEI avec FitMesh sur iPhone ?",
    pl: "Czy mogę używać zegarka HUAWEI z FitMesh na iPhonie?",
    tr: "HUAWEI saatimi iPhone'da FitMesh ile kullanabilir miyim?",
    nl: "Kan ik een HUAWEI-horloge met FitMesh op de iPhone gebruiken?",
    ja: "iPhoneで、HUAWEIのウォッチをFitMeshと一緒に使えますか？",
    ko: "iPhone에서 HUAWEI 워치를 FitMesh와 함께 쓸 수 있나요?",
    sv: "Kan jag använda en HUAWEI-klocka med FitMesh på iPhone?",
    da: "Kan jeg bruge et HUAWEI-ur med FitMesh på iPhone?",
    no: "Kan jeg bruke en HUAWEI-klokke med FitMesh på iPhone?",
    fi: "Voinko käyttää HUAWEI-kelloa FitMeshin kanssa iPhonessa?",
  },
  answer: {
    it: `Sì, passando da Apple Salute. Nell'app HUAWEI Health per iPhone apri la sezione sulla condivisione dei dati (in inglese ${PATH}) e autorizza Apple Salute. Poi permetti a FitMesh di leggere Apple Salute. HUAWEI indica che l'app può condividere attività fisica, sonno e peso, mentre non cita il battito. Non abbiamo ancora provato questo passaggio con un orologio HUAWEI: controlla in Apple Salute quali dati arrivano. Su iPhone non serve un posto nella prova Android.`,
    en: `Yes, through Apple Health. In the HUAWEI Health app for iPhone, go to ${PATH} and authorize Apple Health. Then allow FitMesh to read Apple Health. HUAWEI says the app can share fitness, sleep and weight data; it does not mention heart rate. We have not tested this route with a HUAWEI watch yet, so check Apple Health to see which data arrives. On iPhone you don't need a place in the Android test.`,
    es: `Sí, a través de Apple Salud. En la app HUAWEI Health para iPhone, abre la sección para compartir datos (en inglés, ${PATH}) y autoriza Apple Salud. Después, permite que FitMesh lea Apple Salud. HUAWEI indica que la app puede compartir actividad física, sueño y peso, pero no menciona el pulso. Todavía no hemos probado esta vía con un reloj HUAWEI, así que comprueba en Apple Salud qué datos llegan. En el iPhone no necesitas una plaza en la prueba de Android.`,
    de: `Ja, über Apple Health. Öffne in der App HUAWEI Health für iPhone den Bereich zur Datenfreigabe (auf Englisch ${PATH}) und erlaube die Freigabe an Apple Health. Erlaube danach FitMesh, Apple Health zu lesen. Laut HUAWEI kann die App Fitness-, Schlaf- und Gewichtsdaten teilen, der Puls wird nicht genannt. Wir haben diesen Weg noch nicht mit einer HUAWEI-Uhr getestet. Prüfe deshalb in Apple Health, welche Daten ankommen. Auf dem iPhone brauchst du keinen Platz im Android-Test.`,
    pt: `Sim, através da Apple Saúde. Na app HUAWEI Health para iPhone, é preciso abrir a secção de partilha de dados (em inglês, ${PATH}) e autorizar a Apple Saúde. Depois, basta permitir que o FitMesh leia a Apple Saúde. A HUAWEI indica que a app pode partilhar atividade física, sono e peso, mas não refere a frequência cardíaca. Ainda não testámos este percurso com um relógio HUAWEI, por isso convém verificar na Apple Saúde que dados chegam. No iPhone não é necessária uma vaga no teste para Android.`,
    fr: `Oui, en passant par Apple Santé. Dans l'app HUAWEI Health pour iPhone, ouvrez la section consacrée au partage des données (en anglais, ${PATH}) et autorisez Apple Santé. Autorisez ensuite FitMesh à lire Apple Santé. HUAWEI indique que l'app peut partager l'activité physique, le sommeil et le poids, sans mentionner la fréquence cardiaque. Nous n'avons pas encore testé ce parcours avec une montre HUAWEI : vérifiez dans Apple Santé quelles données arrivent. Sur iPhone, vous n'avez pas besoin d'une place dans le test Android.`,
    pl: `Tak, przez Apple Zdrowie. W aplikacji HUAWEI Health na iPhone'a otwórz sekcję udostępniania danych (po angielsku ${PATH}) i zezwól na przekazywanie danych do Apple Zdrowie. Następnie pozwól FitMesh odczytywać dane z Apple Zdrowie. HUAWEI podaje, że aplikacja może udostępniać aktywność fizyczną, sen i wagę, ale nie wspomina o tętnie. Nie sprawdziliśmy jeszcze tego sposobu z zegarkiem HUAWEI, więc zobacz w Apple Zdrowie, jakie dane docierają. Na iPhonie nie potrzebujesz miejsca w teście na Androida.`,
    tr: `Evet, Apple Sağlık üzerinden. iPhone için HUAWEI Health uygulamasında veri paylaşımı bölümünü açın (İngilizce adıyla ${PATH}) ve Apple Sağlık'a izin verin. Ardından FitMesh'in Apple Sağlık verilerini okumasına izin verin. HUAWEI, uygulamanın fiziksel aktivite, uyku ve kilo verilerini paylaşabildiğini belirtiyor, nabızdan ise söz etmiyor. Bu yolu henüz bir HUAWEI saatle denemedik. Bu nedenle hangi verilerin geldiğini Apple Sağlık'ta kontrol edin. iPhone'da Android testinde bir yere ihtiyacınız yok.`,
    nl: `Ja, via Apple Gezondheid. Open in de app HUAWEI Health voor iPhone het onderdeel voor het delen van gegevens (in het Engels ${PATH}) en geef toestemming voor Apple Gezondheid. Geef FitMesh daarna toestemming om Apple Gezondheid te lezen. Volgens HUAWEI kan de app beweging, slaap en gewicht delen. Hartslag wordt niet genoemd. We hebben deze route nog niet met een HUAWEI-horloge getest, dus controleer in Apple Gezondheid welke gegevens binnenkomen. Op de iPhone heb je geen plaats in de Android-test nodig.`,
    ja: `はい、Appleヘルスケアを経由すれば使えます。iPhone版HUAWEI Healthアプリでデータ共有の設定（英語表記では${PATH}）を開き、Appleヘルスケアへの共有を許可します。次に、FitMeshにAppleヘルスケアの読み取りを許可してください。HUAWEIの説明では、運動、睡眠、体重のデータを共有できるとされていますが、心拍数の記載はありません。HUAWEIのウォッチを使った動作はまだ確認していないため、どのデータが届くかをAppleヘルスケアで確認してください。iPhoneでは、Android版テストの参加枠は必要ありません。`,
    ko: `네, Apple 건강을 거치면 됩니다. iPhone용 HUAWEI Health 앱에서 데이터 공유 설정(영문 메뉴: ${PATH})을 열고 Apple 건강을 허용하세요. 그런 다음 FitMesh가 Apple 건강을 읽도록 허용하세요. HUAWEI는 앱이 신체 활동, 수면, 체중 데이터를 공유할 수 있다고 안내하지만 심박수는 언급하지 않습니다. HUAWEI 워치로는 아직 이 방법을 시험해 보지 않았으니 어떤 데이터가 들어오는지 Apple 건강에서 확인하세요. iPhone에서는 Android 테스트 자리가 필요하지 않습니다.`,
    sv: `Ja, via Apple Hälsa. Öppna avsnittet för datadelning i appen HUAWEI Health för iPhone (på engelska ${PATH}) och tillåt delning med Apple Hälsa. Låt sedan FitMesh läsa Apple Hälsa. HUAWEI uppger att appen kan dela fysisk aktivitet, sömn och vikt, men nämner inte puls. Vi har ännu inte testat detta med en HUAWEI-klocka, så kontrollera i Apple Hälsa vilka data som kommer in. På iPhone behöver du ingen plats i Android-testet.`,
    da: `Ja, via Apple Sundhed. Åbn afsnittet om datadeling i appen HUAWEI Health til iPhone (på engelsk ${PATH}), og tillad deling med Apple Sundhed. Giv derefter FitMesh lov til at læse Apple Sundhed. HUAWEI oplyser, at appen kan dele fysisk aktivitet, søvn og vægt, men nævner ikke puls. Vi har endnu ikke testet det med et HUAWEI-ur, så tjek i Apple Sundhed, hvilke data der kommer ind. På iPhone behøver du ikke en plads i Android-testen.`,
    no: `Ja, via Apple Helse. Åpne delen for datadeling i appen HUAWEI Health for iPhone (på engelsk ${PATH}), og tillat deling med Apple Helse. La deretter FitMesh lese Apple Helse. HUAWEI oppgir at appen kan dele fysisk aktivitet, søvn og vekt, men nevner ikke puls. Vi har ikke testet dette med en HUAWEI-klokke ennå, så sjekk i Apple Helse hvilke data som kommer inn. På iPhone trenger du ikke plass i Android-testen.`,
    fi: `Kyllä, Apple Terveyden kautta. Avaa iPhonen HUAWEI Health -sovelluksessa tietojen jakamisen asetukset (englanniksi ${PATH}) ja salli Apple Terveys. Anna sitten FitMeshille lupa lukea Apple Terveyden tietoja. HUAWEIn mukaan sovellus voi jakaa liikunta-, uni- ja painotietoja, mutta sykettä ei mainita. Emme ole vielä testanneet tätä HUAWEI-kellolla, joten tarkista Apple Terveydestä, mitkä tiedot tulevat perille. iPhonessa et tarvitse paikkaa Android-testissä.`,
  },
  tableNote: {
    it: "Su Android legge passi, allenamenti, battito e sonno: HUAWEI ammette al massimo 100 persone e serve Pro, che non garantisce un posto. Su iPhone arriva quello che HUAWEI Health condivide con Apple Salute; non l'abbiamo ancora provato con un orologio HUAWEI.",
    en: "On Android, FitMesh reads steps, workouts, heart rate and sleep. HUAWEI allows 100 people at most, and you need Pro, which does not guarantee a place. On iPhone you get what HUAWEI Health shares with Apple Health; we have not tested this with a HUAWEI watch yet.",
    es: "En Android lee pasos, entrenamientos, pulso y sueño. HUAWEI admite un máximo de 100 personas y hace falta Pro, que no garantiza una plaza. En el iPhone llega lo que HUAWEI Health comparte con Apple Salud; aún no lo hemos probado con un reloj HUAWEI.",
    de: "Auf Android liest FitMesh Schritte, Trainings, Puls und Schlaf. HUAWEI lässt höchstens 100 Personen zu. Pro ist nötig, garantiert aber keinen Platz. Auf dem iPhone kommt an, was HUAWEI Health mit Apple Health teilt. Mit einer HUAWEI-Uhr haben wir das noch nicht getestet.",
    pt: "No Android lê passos, treinos, frequência cardíaca e sono. A HUAWEI admite no máximo 100 pessoas e é preciso o Pro, que não garante uma vaga. No iPhone chega o que o HUAWEI Health partilha com a Apple Saúde; ainda não o testámos com um relógio HUAWEI.",
    fr: "Sur Android, FitMesh lit les pas, les entraînements, la fréquence cardiaque et le sommeil. HUAWEI admet 100 personnes au maximum. Pro est nécessaire, mais ne garantit pas une place. Sur iPhone, FitMesh reçoit ce que HUAWEI Health partage avec Apple Santé ; nous ne l'avons pas encore testé avec une montre HUAWEI.",
    pl: "Na Androidzie odczytuje kroki, treningi, tętno i sen. HUAWEI dopuszcza najwyżej 100 osób. Potrzebne jest Pro, ale nie gwarantuje ono miejsca. Na iPhone'a trafia to, co HUAWEI Health udostępnia w Apple Zdrowie. Nie sprawdziliśmy tego jeszcze z zegarkiem HUAWEI.",
    tr: "Android'de adım, antrenman, nabız ve uyku verilerini okur. HUAWEI en fazla 100 kişiye izin verir. Pro gerekir, ancak yer garantisi vermez. iPhone'da HUAWEI Health'in Apple Sağlık ile paylaştığı veriler gelir. Bunu henüz bir HUAWEI saatle denemedik.",
    nl: "Op Android leest FitMesh stappen, trainingen, hartslag en slaap. HUAWEI laat maximaal 100 mensen toe. Pro is nodig, maar garandeert geen plaats. Op de iPhone komt binnen wat HUAWEI Health met Apple Gezondheid deelt. Met een HUAWEI-horloge hebben we dat nog niet getest.",
    ja: "Androidでは歩数、ワークアウト、心拍数、睡眠を読み取ります。HUAWEIが認める人数は最大100人です。Proが必要ですが、参加を保証するものではありません。iPhoneでは、HUAWEI HealthがAppleヘルスケアと共有したデータが届きます。HUAWEIのウォッチでの動作はまだ確認していません。",
    ko: "Android에서는 걸음 수, 운동, 심박수, 수면을 읽습니다. HUAWEI가 허용하는 인원은 최대 100명입니다. Pro가 필요하지만 자리를 보장하지는 않습니다. iPhone에서는 HUAWEI Health가 Apple 건강과 공유하는 데이터가 들어옵니다. HUAWEI 워치로는 아직 시험해 보지 않았습니다.",
    sv: "På Android läser FitMesh steg, träningspass, puls och sömn. HUAWEI tillåter högst 100 personer. Pro krävs men garanterar ingen plats. På iPhone får du det som HUAWEI Health delar med Apple Hälsa. Vi har ännu inte testat det med en HUAWEI-klocka.",
    da: "På Android læser FitMesh skridt, træninger, puls og søvn. HUAWEI tillader højst 100 personer. Pro er nødvendigt, men garanterer ikke en plads. På iPhone får du det, som HUAWEI Health deler med Apple Sundhed. Vi har endnu ikke testet det med et HUAWEI-ur.",
    no: "På Android leser FitMesh skritt, treningsøkter, puls og søvn. HUAWEI tillater høyst 100 personer. Pro kreves, men garanterer ingen plass. På iPhone får du det HUAWEI Health deler med Apple Helse. Vi har ikke testet det med en HUAWEI-klokke ennå.",
    fi: "Androidilla FitMesh lukee askeleet, treenit, sykkeen ja unen. HUAWEI sallii enintään 100 henkilöä. Pro tarvitaan, mutta se ei takaa paikkaa. iPhoneen tulevat ne tiedot, jotka HUAWEI Health jakaa Apple Terveyden kanssa. Emme ole vielä testanneet tätä HUAWEI-kellolla.",
  },
};
