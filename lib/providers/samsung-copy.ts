/**
 * Testi della scheda Galaxy Watch dopo l'apertura del collegamento diretto a
 * Samsung Health (3.13.0, solo Android). Lingua di partenza: italiano.
 */
const text = <T extends Record<string, string>>(t: T) => t;

export const SAMSUNG_COPY = {
  longDesc: text({
    it: "FitMesh legge i dati del Galaxy Watch da Samsung Health, in due modi. Con il collegamento diretto, su Android, arrivano passi, battito, sonno e calorie. Con Health Connect arrivano le misure che Samsung Health vi condivide, allenamenti compresi. In entrambi i casi decidi tu che cosa autorizzare.",
    en: "FitMesh reads Galaxy Watch data from Samsung Health in two ways. The direct connection, on Android, brings in steps, heart rate, sleep and calories. Health Connect brings in the readings Samsung Health shares there, workouts included. Either way, you choose what to authorize.",
    es: "FitMesh lee los datos del Galaxy Watch desde Samsung Health de dos maneras. La conexión directa, en Android, trae pasos, pulso, sueño y calorías. Health Connect trae las medidas que Samsung Health comparte allí, incluidos los entrenamientos. En ambos casos decides qué autorizar.",
    de: "FitMesh liest die Daten der Galaxy Watch auf zwei Wegen aus Samsung Health. Über die direkte Verbindung auf Android kommen Schritte, Puls, Schlaf und Kalorien. Über Health Connect kommen die Messwerte, die Samsung Health dort teilt, auch Trainings. In beiden Fällen entscheidest du, was du freigibst.",
    pt: "O FitMesh lê os dados do Galaxy Watch a partir do Samsung Health de duas formas. A ligação direta, no Android, traz passos, frequência cardíaca, sono e calorias. O Health Connect traz as medições que o Samsung Health lá partilha, incluindo os treinos. Nos dois casos, a escolha do que autorizar é sua.",
    fr: "FitMesh lit les données de la Galaxy Watch dans Samsung Health de deux façons. La connexion directe, sur Android, apporte les pas, la fréquence cardiaque, le sommeil et les calories. Health Connect apporte les mesures que Samsung Health y partage, entraînements compris. Dans les deux cas, vous choisissez ce que vous autorisez.",
    pl: "FitMesh odczytuje dane Galaxy Watch z Samsung Health na dwa sposoby. Połączenie bezpośrednie na Androidzie dostarcza kroki, tętno, sen i kalorie. Przez Health Connect trafiają pomiary, które udostępnia tam Samsung Health, w tym treningi. W obu przypadkach to Ty decydujesz, na co się zgadzasz.",
    tr: "FitMesh, Galaxy Watch verilerini Samsung Health'ten iki yolla okur. Android'deki doğrudan bağlantı adım, nabız, uyku ve kalori verilerini getirir. Health Connect ise Samsung Health'in orada paylaştığı ölçümleri, antrenmanlar dahil, getirir. Her iki durumda da neye izin vereceğinizi siz seçersiniz.",
    nl: "FitMesh leest de gegevens van de Galaxy Watch op twee manieren uit Samsung Health. De directe koppeling op Android levert stappen, hartslag, slaap en calorieën. Health Connect levert de metingen die Samsung Health daar deelt, ook trainingen. In beide gevallen kies jij wat je toestaat.",
    ja: "FitMeshは、Galaxy WatchのデータをSamsung Healthから2通りの方法で読み取ります。Androidの直接接続では、歩数、心拍数、睡眠、カロリーが届きます。ヘルスコネクト経由では、Samsung Healthが共有する測定値がワークアウトも含めて届きます。どちらの場合も、許可する項目はご自身で選べます。",
    ko: "FitMesh는 Galaxy Watch 데이터를 Samsung Health에서 두 가지 방법으로 읽습니다. Android의 직접 연결로는 걸음 수, 심박수, 수면, 칼로리가 들어옵니다. 헬스 커넥트로는 운동을 포함해 Samsung Health가 공유하는 측정값이 들어옵니다. 어느 쪽이든 허용할 항목은 직접 선택합니다.",
  }),
  techNote: text({
    it: "Per il collegamento diretto serve l'app Samsung Health installata e configurata sul telefono. Se non è disponibile, resta la strada di Health Connect. FitMesh legge soltanto: non scrive nulla in Samsung Health.",
    en: "The direct connection needs the Samsung Health app installed and set up on your phone. If it is not available, the Health Connect route remains. FitMesh only reads: it writes nothing to Samsung Health.",
    es: "La conexión directa necesita la app Samsung Health instalada y configurada en el teléfono. Si no está disponible, queda la vía de Health Connect. FitMesh solo lee: no escribe nada en Samsung Health.",
    de: "Für die direkte Verbindung muss die App Samsung Health auf dem Telefon installiert und eingerichtet sein. Ist sie nicht verfügbar, bleibt der Weg über Health Connect. FitMesh liest nur und schreibt nichts in Samsung Health.",
    pt: "Para a ligação direta é preciso ter a app Samsung Health instalada e configurada no telefone. Se não estiver disponível, resta a via do Health Connect. O FitMesh só lê: não escreve nada no Samsung Health.",
    fr: "La connexion directe demande l'app Samsung Health installée et configurée sur le téléphone. Si elle n'est pas disponible, il reste la voie Health Connect. FitMesh ne fait que lire : il n'écrit rien dans Samsung Health.",
    pl: "Połączenie bezpośrednie wymaga aplikacji Samsung Health zainstalowanej i skonfigurowanej w telefonie. Jeśli nie jest dostępne, pozostaje droga przez Health Connect. FitMesh tylko odczytuje: niczego nie zapisuje w Samsung Health.",
    tr: "Doğrudan bağlantı için telefonda Samsung Health uygulamasının kurulu ve ayarlanmış olması gerekir. Kullanılamıyorsa Health Connect yolu açık kalır. FitMesh yalnızca okur, Samsung Health'e hiçbir şey yazmaz.",
    nl: "Voor de directe koppeling moet de app Samsung Health op de telefoon zijn geïnstalleerd en ingesteld. Is die niet beschikbaar, dan blijft de route via Health Connect over. FitMesh leest alleen en schrijft niets naar Samsung Health.",
    ja: "直接接続には、スマートフォンにSamsung Healthアプリをインストールし、初期設定を済ませておく必要があります。利用できない場合はヘルスコネクト経由で読み取れます。FitMeshは読み取るだけで、Samsung Healthには何も書き込みません。",
    ko: "직접 연결하려면 휴대폰에 Samsung Health 앱이 설치되고 설정되어 있어야 합니다. 사용할 수 없으면 헬스 커넥트를 이용할 수 있습니다. FitMesh는 읽기만 하며 Samsung Health에 아무것도 쓰지 않습니다.",
  }),
};
