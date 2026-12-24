/**
 * Testi della pagina /sync/<provider> per i collegamenti che mostrano solo
 * un'anteprima privata nell'app (campo `privatePreview`). Le 4 locale
 * nordiche ricadono su EN, come il resto della scheda provider (noindex).
 */
export type PrivatePreviewCopy = {
  /** Seconda riga del titolo, dopo il nome del servizio. */
  headline: string;
  metaTitle: string;
  whereTitle: string;
  whereBody: string;
};

const COPY: Record<string, PrivatePreviewCopy> = {
  it: {
    headline: "in anteprima privata",
    metaTitle: "Strava in FitMesh Sync: anteprima delle attività",
    whereTitle: "Dove si trova",
    whereBody: "L'anteprima è nella schermata Fonti dati dell'app. La vede chi aveva già collegato Strava: oggi i nuovi collegamenti sono chiusi.",
  },
  en: {
    headline: "private preview",
    metaTitle: "Strava in FitMesh Sync: private activity preview",
    whereTitle: "Where to find it",
    whereBody: "The preview is on the Data sources screen of the app. It is available to people who had already connected Strava. New connections are currently closed.",
  },
  es: {
    headline: "en vista previa privada",
    metaTitle: "Strava en FitMesh Sync: vista previa de actividades",
    whereTitle: "Dónde está",
    whereBody: "La vista previa está en la pantalla Fuentes de datos de la app. La ven quienes ya habían conectado Strava: por ahora las nuevas conexiones están cerradas.",
  },
  de: {
    headline: "als private Vorschau",
    metaTitle: "Strava in FitMesh Sync: private Aktivitätsvorschau",
    whereTitle: "Wo du sie findest",
    whereBody: "Die Vorschau findest du auf dem Bildschirm Datenquellen der App. Sie steht allen zur Verfügung, die Strava bereits verbunden hatten. Neue Verbindungen sind derzeit geschlossen.",
  },
  pt: {
    headline: "em pré-visualização privada",
    metaTitle: "Strava no FitMesh Sync: pré-visualização das atividades",
    whereTitle: "Onde fica",
    whereBody: "A pré-visualização fica na tela Fontes de dados do app. Ela aparece para quem já tinha conectado o Strava. Por enquanto, novas conexões estão fechadas.",
  },
  fr: {
    headline: "en aperçu privé",
    metaTitle: "Strava dans FitMesh Sync : aperçu des activités",
    whereTitle: "Où le trouver",
    whereBody: "L'aperçu se trouve sur l'écran Sources de données de l'application. Il est réservé aux personnes qui avaient déjà connecté Strava : les nouvelles connexions sont fermées pour le moment.",
  },
  pl: {
    headline: "w prywatnym podglądzie",
    metaTitle: "Strava w FitMesh Sync: podgląd aktywności",
    whereTitle: "Gdzie to znaleźć",
    whereBody: "Podgląd jest na ekranie Źródła danych w aplikacji. Widzą go osoby, które połączyły Stravę wcześniej. Nowe połączenia są obecnie zamknięte.",
  },
  tr: {
    headline: "özel önizleme",
    metaTitle: "FitMesh Sync'te Strava: aktivite önizlemesi",
    whereTitle: "Nerede bulunur",
    whereBody: "Önizleme, uygulamadaki Veri kaynakları ekranındadır. Strava'yı daha önce bağlamış kişiler görebilir. Yeni bağlantılar şu anda kapalı.",
  },
  nl: {
    headline: "in een privéoverzicht",
    metaTitle: "Strava in FitMesh Sync: overzicht van activiteiten",
    whereTitle: "Waar je het vindt",
    whereBody: "Het overzicht staat op het scherm Gegevensbronnen van de app. Het is er voor wie Strava al eerder had gekoppeld. Nieuwe koppelingen zijn op dit moment gesloten.",
  },
  ja: {
    headline: "本人だけのプレビュー",
    metaTitle: "FitMesh SyncのStrava：アクティビティのプレビュー",
    whereTitle: "表示される場所",
    whereBody: "プレビューはアプリの「データソース」画面にあります。表示されるのは、すでにStravaを接続していた方のみです。現在、新規接続は受け付けていません。",
  },
  ko: {
    headline: "본인 전용 미리보기",
    metaTitle: "FitMesh Sync의 Strava: 활동 미리보기",
    whereTitle: "확인하는 곳",
    whereBody: "미리보기는 앱의 데이터 소스 화면에 있습니다. 이미 Strava를 연결한 사용자에게만 표시되며, 현재 새 연결은 받지 않습니다.",
  },
};

export function privatePreviewCopy(locale: string): PrivatePreviewCopy {
  return COPY[locale] ?? COPY.en;
}
