/**
 * Testi dell'articolo «Huawei Health e Health Connect» aggiornati il
 * 30/12/2026: dalla 3.13.0 FitMesh legge HUAWEI Health senza passare da Health
 * Connect. Lingua di partenza: italiano. Requisiti, limiti e dati arrivano da
 * HUAWEI_COPY, che li legge dall'articolo della 3.13.0.
 */
import type { Locale } from "@/lib/i18n";
import { HUAWEI_COPY } from "@/lib/providers/huawei-copy";

type Text = Record<Locale, string>;

const noPath: Text = {
  it: "Nelle istruzioni di Huawei non c'è un modo per portare i dati in Health Connect.",
  en: "Huawei's instructions describe no way to send data to Health Connect.",
  es: "Las instrucciones de Huawei no indican cómo llevar los datos a Health Connect.",
  de: "Huaweis Anleitungen nennen keinen Weg, Daten an Health Connect zu übergeben.",
  pt: "As instruções da Huawei não indicam como levar os dados para o Health Connect.",
  fr: "Les instructions de Huawei n'indiquent aucun moyen d'envoyer les données vers Health Connect.",
  pl: "Instrukcje Huawei nie opisują sposobu przesyłania danych do Health Connect.",
  tr: "Huawei'nin talimatlarında verileri Health Connect'e aktarmanın bir yolu yer almıyor.",
  nl: "De instructies van Huawei noemen geen manier om gegevens naar Health Connect te sturen.",
  ja: "Huaweiの説明書には、データをヘルスコネクトに送る方法が載っていません。",
  ko: "Huawei 안내서에는 데이터를 헬스 커넥트로 보내는 방법이 나와 있지 않습니다.",
  sv: "Huaweis instruktioner beskriver inget sätt att skicka data till Health Connect.",
  da: "Huaweis vejledninger beskriver ingen måde at sende data til Health Connect på.",
  no: "Huaweis instruksjoner beskriver ingen måte å sende data til Health Connect på.",
  fi: "Huawein ohjeissa ei kerrota, miten tiedot saisi Health Connectiin.",
};

const ownRoute: Text = {
  it: "FitMesh legge HUAWEI Health direttamente, su Android, in una prova a posti limitati.",
  en: "FitMesh reads HUAWEI Health directly, on Android, in a test with limited places.",
  es: "FitMesh lee HUAWEI Health directamente, en Android, en una prueba con plazas limitadas.",
  de: "FitMesh liest HUAWEI Health auf Android direkt, in einem Test mit begrenzten Plätzen.",
  pt: "O FitMesh lê o HUAWEI Health diretamente, no Android, num teste com vagas limitadas.",
  fr: "FitMesh lit HUAWEI Health directement, sur Android, dans un test aux places limitées.",
  pl: "FitMesh odczytuje HUAWEI Health bezpośrednio na Androidzie, w teście z ograniczoną liczbą miejsc.",
  tr: "FitMesh, Android'de HUAWEI Health'i sınırlı kontenjanlı bir testte doğrudan okuyor.",
  nl: "FitMesh leest HUAWEI Health rechtstreeks, op Android, in een test met een beperkt aantal plaatsen.",
  ja: "FitMeshはAndroidでHUAWEI Healthを直接読み取ります。現在は人数限定のテスト中です。",
  ko: "FitMesh는 Android에서 HUAWEI Health를 직접 읽습니다. 현재 인원이 제한된 테스트 중입니다.",
  sv: "FitMesh läser HUAWEI Health direkt, på Android, i ett test med begränsat antal platser.",
  da: "FitMesh læser HUAWEI Health direkte, på Android, i en test med begrænsede pladser.",
  no: "FitMesh leser HUAWEI Health direkte, på Android, i en test med begrenset antall plasser.",
  fi: "FitMesh lukee HUAWEI Healthia suoraan Androidilla testissä, jossa paikkoja on rajoitetusti.",
};

const CJK = new Set<string>(["ja"]);
const join = (...parts: Text[]): Text =>
  Object.fromEntries(
    (Object.keys(noPath) as Locale[]).map((lc) => [lc, parts.map((p) => p[lc]).join(CJK.has(lc) ? "" : " ")]),
  ) as Text;

const no: Text = {
  it: "No.", en: "No.", es: "No.", de: "Nein.", pt: "Não.", fr: "Non.", pl: "Nie.", tr: "Hayır.", nl: "Nee.",
  ja: "いいえ。", ko: "아니요.", sv: "Nej.", da: "Nej.", no: "Nei.", fi: "Ei.",
};
const yes: Text = {
  it: "Sì, in prova.", en: "Yes, in testing.", es: "Sí, en pruebas.", de: "Ja, im Test.", pt: "Sim, em teste.",
  fr: "Oui, en test.", pl: "Tak, w ramach testów.", tr: "Evet, test aşamasında.", nl: "Ja, in een test.",
  ja: "はい、テスト中です。", ko: "네, 테스트 중입니다.", sv: "Ja, under test.", da: "Ja, under test.",
  no: "Ja, under testing.", fi: "Kyllä, testissä.",
};

export const HUAWEI_ARTICLE = {
  summary: join(noPath, ownRoute),
  answerNo: join(no, noPath, ownRoute),
  answerYes: join(yes, HUAWEI_COPY.reads),
  tldr: Object.fromEntries(
    (Object.keys(noPath) as Locale[]).map((lc) => [lc, [noPath[lc], HUAWEI_COPY.reads[lc], HUAWEI_COPY.notOnlyForThis[lc]]]),
  ) as Record<Locale, string[]>,
  opening: {
    it: "Se hai un Watch GT, un Watch 4 o una Band, passi, sonno e battito restano nell'app HUAWEI Health. Health Connect contiene solo quello che le app vi scrivono, e HUAWEI Health non documenta questa scrittura.",
    en: "If you own a Watch GT, a Watch 4 or a Band, your steps, sleep and heart rate stay in the HUAWEI Health app. Health Connect holds only what apps write to it, and HUAWEI Health does not document doing so.",
    es: "Si tienes un Watch GT, un Watch 4 o una Band, los pasos, el sueño y el pulso se quedan en la app HUAWEI Health. Health Connect contiene solo lo que las apps escriben en él, y HUAWEI Health no documenta que lo haga.",
    de: "Mit einer Watch GT, Watch 4 oder einem Band bleiben Schritte, Schlaf und Puls in der App HUAWEI Health. Health Connect enthält nur, was Apps dort ablegen, und HUAWEI Health dokumentiert das nicht.",
    pt: "Com um Watch GT, um Watch 4 ou uma Band, os passos, o sono e a frequência cardíaca ficam na app HUAWEI Health. O Health Connect contém apenas o que as apps lá escrevem, e a HUAWEI Health não documenta que o faça.",
    fr: "Avec une Watch GT, une Watch 4 ou un Band, les pas, le sommeil et la fréquence cardiaque restent dans l'app HUAWEI Health. Health Connect contient seulement ce que les apps y écrivent, et HUAWEI Health ne documente pas cette écriture.",
    pl: "Jeśli masz Watch GT, Watch 4 lub Band, kroki, sen i tętno pozostają w aplikacji HUAWEI Health. Health Connect zawiera tylko to, co zapisują w nim aplikacje, a HUAWEI Health nie dokumentuje takiego zapisu.",
    tr: "Watch GT, Watch 4 veya Band kullanıyorsanız adım, uyku ve nabız verileriniz HUAWEI Health uygulamasında kalır. Health Connect yalnızca uygulamaların oraya yazdığı verileri içerir ve HUAWEI Health böyle bir yazma işlemini belgelemiyor.",
    nl: "Heb je een Watch GT, een Watch 4 of een Band, dan blijven stappen, slaap en hartslag in de app HUAWEI Health. Health Connect bevat alleen wat apps erin opslaan, en HUAWEI Health documenteert dat niet.",
    ja: "Watch GT、Watch 4、Bandを使っている場合、歩数、睡眠、心拍数はHUAWEI Healthアプリに残ります。ヘルスコネクトに入るのはアプリが書き込んだデータだけで、HUAWEI Healthの説明には書き込みの記載がありません。",
    ko: "Watch GT, Watch 4, Band를 쓰면 걸음 수, 수면, 심박수는 HUAWEI Health 앱에 남습니다. 헬스 커넥트에는 앱이 기록한 데이터만 들어가는데, HUAWEI Health 안내에는 그런 기록 기능이 나와 있지 않습니다.",
    sv: "Har du en Watch GT, en Watch 4 eller ett Band stannar steg, sömn och puls i appen HUAWEI Health. Health Connect innehåller bara det som appar skriver dit, och HUAWEI Health dokumenterar inte att den gör det.",
    da: "Har du et Watch GT, et Watch 4 eller et Band, bliver skridt, søvn og puls i appen HUAWEI Health. Health Connect indeholder kun det, som apps skriver dertil, og HUAWEI Health dokumenterer ikke, at den gør det.",
    no: "Har du en Watch GT, en Watch 4 eller et Band, blir skritt, søvn og puls i appen HUAWEI Health. Health Connect inneholder bare det appene skriver dit, og HUAWEI Health dokumenterer ikke at den gjør det.",
    fi: "Jos käytössäsi on Watch GT, Watch 4 tai Band, askeleet, uni ja syke jäävät HUAWEI Health -sovellukseen. Health Connectissa on vain se, minkä sovellukset sinne kirjoittavat, eikä HUAWEI Health kerro tekevänsä niin.",
  } satisfies Text as Text,
  bridges: {
    it: "Alcune app di terzi provano a copiare i dati da HUAWEI Health a Health Connect. Non sono strumenti di Huawei né di FitMesh: prima di usarne una controlla quali permessi chiede e quali misure trasferisce davvero.",
    en: "Some third-party apps try to copy data from HUAWEI Health to Health Connect. They are not made by Huawei or by FitMesh: before using one, check which permissions it asks for and which readings it actually transfers.",
    es: "Algunas apps de terceros intentan copiar los datos de HUAWEI Health a Health Connect. No son herramientas de Huawei ni de FitMesh: antes de usar una, comprueba qué permisos pide y qué medidas transfiere de verdad.",
    de: "Einige Apps von Drittanbietern versuchen, Daten von HUAWEI Health nach Health Connect zu kopieren. Sie stammen weder von Huawei noch von FitMesh. Prüfe vorher, welche Berechtigungen sie verlangen und welche Messwerte sie wirklich übertragen.",
    pt: "Algumas apps de terceiros tentam copiar os dados do HUAWEI Health para o Health Connect. Não são ferramentas da Huawei nem do FitMesh: antes de usar uma, convém verificar que permissões pede e que medições transfere de facto.",
    fr: "Certaines apps tierces tentent de copier les données de HUAWEI Health vers Health Connect. Elles ne viennent ni de Huawei ni de FitMesh : avant d'en utiliser une, vérifiez les autorisations demandées et les mesures réellement transférées.",
    pl: "Niektóre aplikacje innych firm próbują kopiować dane z HUAWEI Health do Health Connect. Nie są to narzędzia Huawei ani FitMesh. Przed użyciem sprawdź, o jakie uprawnienia proszą i jakie pomiary rzeczywiście przenoszą.",
    tr: "Bazı üçüncü taraf uygulamalar HUAWEI Health verilerini Health Connect'e kopyalamayı dener. Bunlar Huawei'nin veya FitMesh'in araçları değildir. Kullanmadan önce hangi izinleri istediğini ve hangi ölçümleri gerçekten aktardığını kontrol edin.",
    nl: "Sommige apps van derden proberen gegevens van HUAWEI Health naar Health Connect te kopiëren. Ze zijn niet van Huawei en niet van FitMesh. Controleer vooraf welke toestemmingen ze vragen en welke metingen ze echt overzetten.",
    ja: "HUAWEI Healthのデータをヘルスコネクトにコピーしようとする他社製アプリもあります。HuaweiやFitMeshのツールではありません。使う前に、求められる権限と実際に転送される測定値を確認してください。",
    ko: "HUAWEI Health의 데이터를 헬스 커넥트로 복사하려는 타사 앱도 있습니다. Huawei나 FitMesh의 도구가 아닙니다. 사용하기 전에 어떤 권한을 요구하는지, 실제로 어떤 측정값을 옮기는지 확인하세요.",
    sv: "Vissa appar från tredje part försöker kopiera data från HUAWEI Health till Health Connect. De kommer varken från Huawei eller FitMesh. Kontrollera först vilka behörigheter de ber om och vilka mätvärden de faktiskt överför.",
    da: "Nogle apps fra tredjepart forsøger at kopiere data fra HUAWEI Health til Health Connect. De er hverken fra Huawei eller FitMesh. Tjek først, hvilke tilladelser de beder om, og hvilke målinger de faktisk overfører.",
    no: "Noen apper fra tredjeparter prøver å kopiere data fra HUAWEI Health til Health Connect. De er verken fra Huawei eller FitMesh. Sjekk først hvilke tillatelser de ber om, og hvilke målinger de faktisk overfører.",
    fi: "Jotkin kolmannen osapuolen sovellukset yrittävät kopioida tietoja HUAWEI Healthista Health Connectiin. Ne eivät ole Huawein eivätkä FitMeshin työkaluja. Tarkista ensin, mitä oikeuksia ne pyytävät ja mitä mittauksia ne todella siirtävät.",
  } satisfies Text as Text,
  how: HUAWEI_COPY.requirements,
  howHeading: {
    it: "Come collego HUAWEI Health a FitMesh?", en: "How do I connect HUAWEI Health to FitMesh?",
    es: "¿Cómo conecto HUAWEI Health con FitMesh?", de: "Wie verbinde ich HUAWEI Health mit FitMesh?",
    pt: "Como ligar o HUAWEI Health ao FitMesh?", fr: "Comment connecter HUAWEI Health à FitMesh ?",
    pl: "Jak połączyć HUAWEI Health z FitMesh?", tr: "HUAWEI Health'i FitMesh'e nasıl bağlarım?",
    nl: "Hoe koppel ik HUAWEI Health aan FitMesh?", ja: "HUAWEI HealthをFitMeshに接続するには？",
    ko: "HUAWEI Health를 FitMesh에 연결하려면?", sv: "Hur ansluter jag HUAWEI Health till FitMesh?",
    da: "Hvordan forbinder jeg HUAWEI Health til FitMesh?", no: "Hvordan kobler jeg HUAWEI Health til FitMesh?",
    fi: "Miten yhdistän HUAWEI Healthin FitMeshiin?",
  } satisfies Text as Text,
  whereHeading: {
    it: "Dove restano i dati letti da HUAWEI Health?", en: "Where does the data read from HUAWEI Health stay?",
    es: "¿Dónde quedan los datos leídos de HUAWEI Health?", de: "Wo bleiben die aus HUAWEI Health gelesenen Daten?",
    pt: "Onde ficam os dados lidos do HUAWEI Health?", fr: "Où restent les données lues dans HUAWEI Health ?",
    pl: "Gdzie pozostają dane odczytane z HUAWEI Health?", tr: "HUAWEI Health'ten okunan veriler nerede kalır?",
    nl: "Waar blijven de gegevens die uit HUAWEI Health worden gelezen?",
    ja: "HUAWEI Healthから読み取ったデータはどこに残りますか？",
    ko: "HUAWEI Health에서 읽은 데이터는 어디에 저장되나요?",
    sv: "Var stannar data som läses från HUAWEI Health?", da: "Hvor bliver data, der læses fra HUAWEI Health?",
    no: "Hvor blir dataene som leses fra HUAWEI Health?", fi: "Minne HUAWEI Healthista luetut tiedot jäävät?",
  } satisfies Text as Text,
  dataStays: HUAWEI_COPY.dataStays,
  cell: {
    it: "Sì, in prova", en: "Yes, in testing", es: "Sí, en pruebas", de: "Ja, im Test", pt: "Sim, em teste",
    fr: "Oui, en test", pl: "Tak, w testach", tr: "Evet, testte", nl: "Ja, in test", ja: "対応（テスト中）",
    ko: "지원(테스트 중)", sv: "Ja, under test", da: "Ja, under test", no: "Ja, under testing", fi: "Kyllä, testissä",
  } satisfies Text as Text,
};
