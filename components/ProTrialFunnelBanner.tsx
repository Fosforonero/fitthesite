import Link from "next/link";
import { PriceChangeNotice } from "@/components/price-change/PriceChangeNotice";
import StoreButtonsRow from "@/components/StoreButtonsRow";
import type { CtaPlacement } from "@/lib/analytics/cta";
import { resolvePricingLocale } from "@/lib/content/pricing-page-copy";
import type { Locale } from "@/lib/i18n";

interface BannerCopy {
  kicker: string;
  heading: string;
  steps: [string, string, string];
  body: string;
  pricingLink: string;
  integrationsLink: string;
}

const BANNER_COPY: Record<Locale, BannerCopy> = {
  it: {
    kicker: "Prova FitMesh Pro · 14 giorni gratis",
    heading: "Tutti i dati dei tuoi wearable in un'unica app mobile",
    steps: ["1. Scarica gratis", "2. Prova Pro 14 giorni", "3. Acquisto a vita o 6 mesi (Android)"],
    body: "Su Android legge da Health Connect e dagli anelli compatibili (es. Colmi) via Bluetooth, con scelta tra acquisto unico a vita o abbonamento semestrale. Su iPhone legge da Apple Salute e dagli anelli compatibili via Bluetooth, solo acquisto unico a vita. Nessun addebito durante la prova, nessuna pubblicità.",
    pricingLink: "Confronta piani e prova →",
    integrationsLink: "Vedi integrazioni",
  },
  en: {
    kicker: "Try FitMesh Pro · 14-day free trial",
    heading: "All your wearable data in one mobile app",
    steps: ["1. Download free", "2. 14-day Pro trial", "3. Lifetime unlock or 6mo (Android)"],
    body: "On Android it reads from Health Connect and compatible rings (e.g. Colmi) over Bluetooth, with a one-time lifetime purchase or a 6-month subscription. On iPhone it reads from Apple Health and compatible rings over Bluetooth, one-time lifetime purchase only. No charge during the trial, no ads.",
    pricingLink: "Compare plans and trial →",
    integrationsLink: "See integrations",
  },
  de: {
    kicker: "FitMesh Pro testen · 14 Tage kostenlos",
    heading: "Alle Wearable-Daten in einer mobilen App",
    steps: ["1. Kostenlos laden", "2. 14 Tage Pro testen", "3. Einmalkauf oder 6 Monate (Android)"],
    body: "Auf Android über Health Connect und kompatible Ringe (z. B. Colmi) per Bluetooth, wahlweise als Einmalkauf oder 6-Monats-Abo. Auf dem iPhone über Apple Health und kompatible Ringe per Bluetooth, ausschließlich als Einmalkauf. Keine Abbuchung in der Testphase, keine Werbung.",
    pricingLink: "Pläne und Testphase vergleichen →",
    integrationsLink: "Integrationen ansehen",
  },
  ja: {
    kicker: "FitMesh Proを体験 · 14日間無料",
    heading: "ウェアラブルのデータを1つのモバイルアプリに",
    steps: ["1. 無料ダウンロード", "2. 14日間Pro体験", "3. 買い切りまたは6か月（Android）"],
    body: "Androidではヘルスコネクトと対応リング（Colmiなど）をBluetoothで読み込み、買い切りまたは6か月プランを選べます。iPhoneではAppleヘルスケアと対応リングをBluetoothで読み込み、買い切り専用です。試用期間中の課金なし、広告なし。",
    pricingLink: "プランと試用を比較 →",
    integrationsLink: "連携一覧を見る",
  },
  es: {
    kicker: "Prueba FitMesh Pro · 14 días gratis",
    heading: "Todos los datos de tus wearables en una sola app móvil",
    steps: ["1. Descarga gratis", "2. Prueba Pro 14 días", "3. De por vida o 6 meses (Android)"],
    body: "En Android lee desde Health Connect y anillos compatibles (p. ej. Colmi) por Bluetooth, con compra única de por vida o suscripción semestral. En iPhone lee desde Apple Salud y anillos compatibles por Bluetooth, solo compra única de por vida. Sin cobros durante la prueba y sin anuncios.",
    pricingLink: "Comparar planes y prueba →",
    integrationsLink: "Ver integraciones",
  },
  fr: {
    kicker: "Essayer FitMesh Pro · 14 jours gratuits",
    heading: "Toutes les données de vos appareils dans une seule app mobile",
    steps: ["1. Télécharger gratuit", "2. Essai Pro 14 jours", "3. À vie ou 6 mois (Android)"],
    body: "Sur Android, lecture depuis Health Connect et bagues compatibles (ex. Colmi) en Bluetooth, avec achat unique à vie ou abonnement de 6 mois. Sur iPhone, lecture depuis Apple Santé et bagues compatibles en Bluetooth, achat unique à vie uniquement. Aucun débit pendant l'essai, aucune publicité.",
    pricingLink: "Comparer les options et l'essai →",
    integrationsLink: "Voir les intégrations",
  },
  ko: {
    kicker: "FitMesh Pro 체험 · 14일 무료",
    heading: "모든 웨어러블 데이터를 하나의 모바일 앱에서",
    steps: ["1. 무료 다운로드", "2. 14일 Pro 체험", "3. 평생 구매 또는 6개월(Android)"],
    body: "Android에서는 헬스 커넥트와 호환 링(예: Colmi)을 Bluetooth로 연동하며 평생 구매 또는 6개월 구독을 선택할 수 있습니다. iPhone에서는 Apple 건강과 호환 링을 Bluetooth로 연동하며 평생 구매 전용입니다. 체험 기간 중 청구 없음, 광고 없음.",
    pricingLink: "요금제와 체험 비교 →",
    integrationsLink: "연동 목록 보기",
  },
  pt: {
    kicker: "Experimente o FitMesh Pro · 14 dias grátis",
    heading: "Todos os dados dos seus wearables em um só app móvel",
    steps: ["1. Baixe grátis", "2. Teste Pro por 14 dias", "3. Vitalício ou 6 meses (Android)"],
    body: "No Android, lê do Health Connect e de anéis compatíveis (ex.: Colmi) via Bluetooth, com compra única vitalícia ou assinatura semestral. No iPhone, lê do Apple Saúde e de anéis compatíveis via Bluetooth, apenas compra única vitalícia. Sem cobrança durante o teste e sem anúncios.",
    pricingLink: "Comparar opções e teste (EN) →",
    integrationsLink: "Ver integrações",
  },
  pl: {
    kicker: "Wypróbuj FitMesh Pro · 14 dni za darmo",
    heading: "Wszystkie dane z urządzeń w jednej aplikacji mobilnej",
    steps: ["1. Pobierz za darmo", "2. Test Pro 14 dni", "3. Zakup na zawsze lub 6 mies. (Android)"],
    body: "Na Androidzie odczytuje dane z Health Connect i zgodnych pierścieni (np. Colmi) przez Bluetooth, z wyborem zakupu jednorazowego lub subskrypcji na 6 miesięcy. Na iPhonie korzysta z Apple Zdrowie i zgodnych pierścieni przez Bluetooth, tylko zakup jednorazowy. Brak opłat w okresie próbnym i brak reklam.",
    pricingLink: "Porównaj plany i okres próbny (EN) →",
    integrationsLink: "Zobacz integracje",
  },
  tr: {
    kicker: "FitMesh Pro'yu dene · 14 gün ücretsiz",
    heading: "Tüm giyilebilir verileriniz tek bir mobil uygulamada",
    steps: ["1. Ücretsiz indir", "2. 14 gün Pro dene", "3. Ömür boyu veya 6 ay (Android)"],
    body: "Android'de Health Connect ve uyumlu yüzüklerden (ör. Colmi) Bluetooth ile okur; tek seferlik ömür boyu satın alma veya 6 aylık abonelik sunar. iPhone'da Apple Sağlık ve uyumlu yüzüklerden Bluetooth ile okur; yalnızca tek seferlik satın alma vardır. Deneme süresince ücret yok, reklam yok.",
    pricingLink: "Planları ve denemeyi karşılaştır (EN) →",
    integrationsLink: "Entegrasyonları gör",
  },
  nl: {
    kicker: "Probeer FitMesh Pro · 14 dagen gratis",
    heading: "Al je wearablegegevens in één mobiele app",
    steps: ["1. Gratis downloaden", "2. 14 dagen Pro proberen", "3. Eenmalig of 6 maanden (Android)"],
    body: "Op Android leest de app uit Health Connect en compatibele ringen (zoals Colmi) via Bluetooth, met keuze uit eenmalige aankoop of 6-maandenabonnement. Op iPhone via Apple Gezondheid en compatibele ringen via Bluetooth, alleen eenmalige aankoop. Geen kosten tijdens de proefperiode, geen advertenties.",
    pricingLink: "Vergelijk opties en proefperiode (EN) →",
    integrationsLink: "Bekijk integraties",
  },
  sv: {
    kicker: "Prova FitMesh Pro · 14 dagar gratis",
    heading: "All din wearabledata i en enda mobilapp",
    steps: ["1. Ladda ned gratis", "2. Testa Pro i 14 dagar", "3. Engångsköp eller 6 mån. (Android)"],
    body: "På Android läser appen från Health Connect och kompatibla ringar (t.ex. Colmi) via Bluetooth, med val mellan engångsköp eller 6-månadersprenumeration. På iPhone läser den från Apple Hälsa och kompatibla ringar via Bluetooth, endast engångsköp. Ingen debitering under provperioden, inga annonser.",
    pricingLink: "Jämför alternativ och provperiod (EN) →",
    integrationsLink: "Visa integrationer",
  },
  da: {
    kicker: "Prøv FitMesh Pro · 14 dage gratis",
    heading: "Alle dine wearabledata i én mobilapp",
    steps: ["1. Download gratis", "2. Prøv Pro i 14 dage", "3. Engangskøb eller 6 mdr. (Android)"],
    body: "På Android læser appen fra Health Connect og kompatible ringe (f.eks. Colmi) via Bluetooth med valg mellem engangskøb eller 6-måneders abonnement. På iPhone læser den fra Apple Sundhed og kompatible ringe via Bluetooth, kun engangskøb. Ingen betaling i prøveperioden, ingen annoncer.",
    pricingLink: "Sammenlign muligheder og prøve (EN) →",
    integrationsLink: "Se integrationer",
  },
  no: {
    kicker: "Prøv FitMesh Pro · 14 dager gratis",
    heading: "Alle wearabledata i én mobilapp",
    steps: ["1. Last ned gratis", "2. Prøv Pro i 14 dager", "3. Engangskjøp eller 6 mnd. (Android)"],
    body: "På Android leser appen fra Health Connect og kompatible ringer (f.eks. Colmi) via Bluetooth, med valg mellom engangskjøp eller 6-måneders abonnement. På iPhone leser den fra Apple Helse og kompatible ringer via Bluetooth, kun engangskjøp. Ingen belastning i prøveperioden, ingen annonser.",
    pricingLink: "Sammenlign alternativer og prøve (EN) →",
    integrationsLink: "Se integrasjoner",
  },
  fi: {
    kicker: "Kokeile FitMesh Prota · 14 päivää ilmaiseksi",
    heading: "Kaikki puettavien laitteiden tiedot yhdessä mobiilisovelluksessa",
    steps: ["1. Lataa ilmaiseksi", "2. Kokeile Prota 14 päivää", "3. Kertaosto tai 6 kk (Android)"],
    body: "Androidilla sovellus lukee Health Connectista ja yhteensopivista sormuksista (esim. Colmi) Bluetoothin kautta, ja voit valita kertaoston tai 6 kuukauden tilauksen. iPhonella se lukee Apple Terveydestä ja yhteensopivista sormuksista Bluetoothin kautta, vain kertaosto. Ei veloitusta kokeilujakson aikana, ei mainoksia.",
    pricingLink: "Vertaile vaihtoehtoja ja kokeilua (EN) →",
    integrationsLink: "Näytä integraatiot",
  },
};

export default function ProTrialFunnelBanner({
  locale,
  ctaLocation,
  className = "",
}: {
  locale: Locale;
  ctaLocation: CtaPlacement;
  className?: string;
}) {
  const copy = BANNER_COPY[locale] ?? BANNER_COPY.en;
  const pricingHref = `/${resolvePricingLocale(locale)}/pricing`;

  return (
    <aside
      className={`rounded-card border border-brand-aqua/25 bg-bg-card p-6 sm:p-8 ${className}`}
    >
      <p className="text-[10px] uppercase tracking-[0.22em] text-brand-aqua font-semibold">
        {copy.kicker}
      </p>
      <h2 className="mt-2 font-display text-xl sm:text-2xl font-semibold text-text-primary tracking-tight">
        {copy.heading}
      </h2>
      <ol className="mt-4 flex flex-wrap gap-2 text-xs text-text-primary">
        {copy.steps.map((step, i) => (
          <li
            key={i}
            className="inline-flex items-center px-3 py-1 rounded-pill border border-divider bg-white/[0.03]"
          >
            {step}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-text-secondary leading-relaxed max-w-2xl">
        {copy.body}
      </p>
      <PriceChangeNotice locale={locale} variant="short" className="mt-5" />
      <div className="mt-6">
        <StoreButtonsRow locale={locale} ctaLocation={ctaLocation} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        <Link
          href={pricingHref}
          className="text-brand-aqua hover:text-brand-green underline-offset-4 hover:underline transition-colors duration-150 ease-out motion-reduce:transition-none font-medium"
        >
          {copy.pricingLink}
        </Link>
        <Link
          href={`/${locale}/integrations`}
          className="text-text-secondary hover:text-text-primary underline-offset-4 hover:underline transition-colors duration-150 ease-out motion-reduce:transition-none"
        >
          {copy.integrationsLink}
        </Link>
      </div>
    </aside>
  );
}
