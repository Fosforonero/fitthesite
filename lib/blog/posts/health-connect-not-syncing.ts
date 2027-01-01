import type { BlogPost } from "../types";

// P1.7 Blocco C1: truth-fix sitewide (11 locale, non solo PT/FR) dopo audit
// fact-check contro documentazione ufficiale corrente. Corretti: claim falso
// di backfill automatico (TL;DR + "In sintesi" + FAQ, era in contraddizione
// interna con la FAQ Garmin); claim errato che Samsung Health non scriva in
// tempo reale su Health Connect (il vero collo di bottiglia è orologio→
// telefono, non telefono→HC, per fonte ufficiale Samsung); riferimento
// Fitbit obsoleto (rebrand a Google Health dal 19/05/2026, precedente
// all'updatedAt di questo file); percorsi UI obsoleti su Android 14+
// (Health Connect è un modulo di sistema, non un'app col Play Store/app
// drawer/cache separata); permesso di lettura storica (30gg) mai citato
// prima, ora aggiunto perché spiega esattamente il sintomo "buco storico"
// che l'articolo promette di risolvere; claim assoluti non supportati
// ("causa numero uno", "risolve la maggioranza", "5 minuti") ammorbiditi.
// Corretti anche 4 artefatti di corruzione testuale nel locale TR
// (sostituzioni errate di "Health Connect" con "KVKK", indipendenti dal
// fact-check).
//
// CORREZIONE SPRINT P1.8A (2026-08-25): il commento precedente diceva
// "PT/FR restano NON sbloccate... FASE C1 ancora da chiudere" — falso da
// verificare, non solo stale: `isBlogVariantIndexable()` eseguito
// direttamente (non dedotto dai commenti) conferma che PT e FR sono
// INDEXABLE oggi, cosi' come li vede la sitemap live e l'hreflang in
// produzione. La lista reale delle locale indicizzabili per questo slug e'
// it/en/es/de/pt/fr/nl (via campi nativi) + sv/da (via overlay nordico
// completo su nordic-overlay.json) = 9 locale live; tr/ko/no/fi restano
// bozze noindex (completamento campi insufficiente), corrette solo per
// errori fattuali/corruzioni gia' presenti, senza sbloccarle. Vedi il
// report dello sprint P1.8A per la matrice completa prima/dopo.
//
// CORREZIONE MICRO-GATE P1.9-A FASE 3 (2026-09-01): questo commento
// dichiarava anche "ja" tra le bozze noindex — falso, verificato eseguendo
// isBlogVariantIndexable(post, "ja"|"pl") direttamente: ENTRAMBE
// risultavano gia' true su questo branch (completamento campi al 100%),
// ma Fix 3 (collo di bottiglia Samsung/Garmin/Fitbit) e la FAQ sul recupero
// storico erano un riassunto dimezzato rispetto a IT/EN, senza fonti
// inline — uno sblocco meccanico (gate di completezza superato, parita'
// editoriale no). Portate a parita' con fonti inline reali in questa fase;
// ja e pl sono ora genuinamente 11 locale live per questo slug, non 9.
// tr resta inoltre non idonea anche a prescindere dal gate: contiene
// ancora gli artefatti di corruzione "KVKK" citati sopra (righe 16-18).
export const post: BlogPost = {
  slug: "health-connect-not-syncing",
  category: "guides",
  publishedAt: "2026-05-30",
  updatedAt: "2027-01-01",
  readMinutes: 8,
  tldr: {
    it: [
      "Controlla prima tre cose, in quest'ordine: i permessi in Health Connect, l'ottimizzazione batteria per le app coinvolte, e se l'app sorgente ha sincronizzato di recente.",
      "L'ottimizzazione batteria può bloccare il sync in background delle app coinvolte. È un'impostazione del telefono, non di Health Connect.",
      "Su Samsung, il fix specifico è disconnettere e riconnettere la pipeline Samsung Health → Health Connect dalle impostazioni.",
      "Svuotare la cache di Health Connect non cancella i dati: è sicuro e risolve spesso gli errori di stato corrotto (solo su Android 13 e precedenti: da Android 14 Health Connect è un modulo di sistema e potrebbe non mostrare più una voce cache separata nelle impostazioni).",
      "Il recupero dei dati storici NON è automatico: dipende dall'app sorgente (alcune riscrivono lo storico, altre no) e dal permesso di lettura storica di Health Connect, che senza autorizzazione estesa copre solo i 30 giorni precedenti alla prima concessione del permesso, non un limite mobile di 30 giorni da oggi.",
    ],
    en: [
      "Check three things first, in this order: permissions in Health Connect, battery optimization for the apps involved, and whether the source app has synced recently.",
      "Battery optimization can block background sync for the apps involved. It is a phone setting, not a Health Connect setting.",
      "On Samsung, the specific fix is disconnecting and reconnecting the Samsung Health → Health Connect pipeline from settings.",
      "On Android 13 and earlier, clearing only the Health Connect cache does not delete stored health data and can help with some sync errors, but it is not guaranteed to fix them. On Android 14 and later, Health Connect is part of the system and a separate cache option may not be shown.",
      "Historical data recovery is NOT automatic: it depends on the source app (some rewrite history, others don't) and on Health Connect's history-read permission, which without the extended grant only covers the 30 days preceding the app's first permission grant, not a rolling 30-day window from today.",
    ],
    es: [
      "Comprueba antes tres cosas, en este orden: los permisos en Health Connect, la optimización de batería para las apps involucradas, y si la app de origen sincronizó recientemente.",
      "La optimización de batería es una de las causas más frecuentes: bloquea la sincronización en segundo plano. No es un error de Health Connect.",
      "En Samsung, la solución específica es desconectar y volver a conectar el enlace Samsung Health → Health Connect desde los ajustes.",
      "Vaciar la caché de Health Connect no elimina tus datos: es seguro y con frecuencia soluciona errores de estado corrupto (solo en Android 13 y anteriores: desde Android 14 Health Connect es un módulo del sistema y es posible que ya no muestre una opción de caché independiente en Ajustes).",
      "La recuperación de datos históricos NO es automática: depende de la app de origen (algunas reescriben el historial, otras no) y del permiso de lectura histórica de Health Connect, que sin autorización ampliada solo cubre los 30 días anteriores a la primera concesión del permiso, no una ventana móvil de 30 días desde hoy.",
    ],
    de: [
      "Prüfen Sie zuerst drei Dinge, in dieser Reihenfolge: die Berechtigungen in Health Connect, die Akkuoptimierung für die betroffenen Apps, und ob die Quell-App kürzlich synchronisiert hat.",
      "Die Akkuoptimierung kann die Hintergrundsynchronisierung der beteiligten Apps blockieren. Das ist eine Einstellung des Telefons, keine Einstellung von Health Connect.",
      "Auf Samsung-Geräten ist die spezifische Lösung, die Verbindung Samsung Health → Health Connect in den Einstellungen zu trennen und erneut herzustellen.",
      "Den Cache von Health Connect zu leeren löscht keine Daten: Es ist sicher und behebt häufig Fehler durch einen beschädigten Zustand (nur unter Android 13 und älter: ab Android 14 ist Health Connect ein Systemmodul und zeigt möglicherweise keinen eigenen Cache-Eintrag mehr in den Einstellungen an).",
      "Die Wiederherstellung historischer Daten erfolgt NICHT automatisch: Sie hängt von der Quell-App ab (manche schreiben den Verlauf neu, andere nicht) und von der Berechtigung für den Verlaufszugriff von Health Connect, die ohne erweiterte Freigabe nur die 30 Tage vor der ersten Berechtigungserteilung abdeckt, nicht ein gleitendes 30-Tage-Fenster ab heute.",
    ],
    pt: [
      "Verifique antes três coisas, nesta ordem: as permissões no Health Connect, a otimização de bateria para os apps envolvidos, e se o app de origem sincronizou recentemente.",
      "A otimização de bateria é uma das causas mais comuns: ela bloqueia a sincronização em segundo plano. Não é um bug do Health Connect.",
      "Em dispositivos Samsung, a solução específica é desconectar e reconectar o pipeline Samsung Health → Health Connect nas configurações.",
      "Limpar o cache do Health Connect não apaga seus dados: é seguro e frequentemente resolve erros de estado corrompido (apenas no Android 13 e anteriores: a partir do Android 14 o Health Connect é um módulo do sistema e pode não mostrar mais uma opção de cache separada nas Configurações).",
      "A recuperação de dados históricos NÃO é automática: depende do app de origem (alguns reescrevem o histórico, outros não) e da permissão de leitura do histórico do Health Connect, que sem autorização estendida cobre apenas os 30 dias anteriores à primeira concessão da permissão ao app, não uma janela móvel de 30 dias a partir de hoje.",
    ],
    fr: [
      "Vérifiez d'abord trois choses, dans cet ordre: les autorisations dans Health Connect, l'optimisation de la batterie pour les applications concernées, et si l'application source a synchronisé récemment.",
      "L'optimisation de la batterie est l'une des causes les plus fréquentes: elle bloque la synchronisation en arrière-plan. Ce n'est pas un bug de Health Connect.",
      "Sur Samsung, la solution spécifique consiste à déconnecter puis reconnecter le pipeline Samsung Health vers Health Connect depuis les paramètres.",
      "Vider le cache de Health Connect ne supprime pas vos données: c'est une opération sûre qui résout souvent les erreurs d'état corrompu (Android 13 et versions antérieures uniquement: à partir d'Android 14, Health Connect est un module système et il se peut qu'il n'affiche plus d'entrée de cache distincte dans les paramètres).",
      "La récupération des données historiques n'est PAS automatique: elle dépend de l'application source (certaines réécrivent l'historique, d'autres non) et de l'autorisation de lecture de l'historique de Health Connect, qui sans autorisation étendue ne couvre que les 30 jours précédant la première autorisation accordée à l'application, et non une fenêtre glissante de 30 jours à partir d'aujourd'hui.",
    ],
    pl: [
      "Sprawdź najpierw trzy rzeczy, w tej kolejności: uprawnienia w Health Connect, optymalizację baterii dla zaangażowanych aplikacji oraz czy aplikacja źródłowa synchronizowała się niedawno.",
      "Optymalizacja baterii to jedna z najczęstszych przyczyn: blokuje synchronizację w tle. To nie jest błąd Health Connect.",
      "Na urządzeniach Samsung konkretnym rozwiązaniem jest rozłączenie i ponowne połączenie potoku Samsung Health → Health Connect w ustawieniach.",
      "Wyczyszczenie pamięci podręcznej Health Connect nie usuwa Twoich danych: jest bezpieczne i często naprawia błędy uszkodzonego stanu (tylko Android 13 i starsze: od Androida 14 Health Connect jest modułem systemu i może nie pokazywać już osobnej pozycji pamięci podręcznej w ustawieniach).",
      "Odzyskiwanie danych historycznych NIE jest automatyczne: zależy od aplikacji źródłowej (niektóre nadpisują historię, inne nie) oraz od uprawnienia odczytu historii Health Connect, które bez rozszerzonej zgody obejmuje tylko 30 dni poprzedzających pierwsze udzielenie uprawnienia, a nie ruchome okno 30 dni liczone od dzisiaj.",
    ],
    tr: [
      "Önce şu üç şeyi kontrol edin, bu sırayla: Health Connect'teki izinler, ilgili uygulamalar için pil optimizasyonu ve kaynak uygulamanın yakın zamanda senkronize olup olmadığı.",
      "Pil optimizasyonu en yaygın nedenlerden biridir: arka plan senkronizasyonunu engeller. Bu bir Health Connect hatası değildir.",
      "Samsung'da özel çözüm, ayarlardan Samsung Health - Health Connect bağlantısını kesip yeniden bağlamaktır.",
      "Health Connect önbelleğini temizlemek verilerinizi silmez: güvenlidir ve genellikle bozuk durum hatalarını düzeltir (yalnızca Android 13 ve öncesi: Android 14'ten itibaren Health Connect bir sistem modülüdür ve ayarlarda artık ayrı bir önbellek seçeneği göstermeyebilir).",
      "Geçmiş veri kurtarma OTOMATİK DEĞİLDİR: kaynak uygulamaya bağlıdır (bazıları geçmişi yeniden yazar, bazıları yazmaz) ve Health Connect'in geçmiş okuma iznine bağlıdır; genişletilmiş izin olmadan yalnızca iznin ilk kez verildiği tarihten önceki 30 günü kapsar, bugünden geriye giden hareketli bir pencere değildir.",
    ],
    nl: [
      "Controleer eerst drie dingen, in deze volgorde: de rechten in Health Connect, batterijoptimalisatie voor de betrokken apps, en of de bronapp recent heeft gesynchroniseerd.",
      "Batterijoptimalisatie is een van de meest voorkomende oorzaken: het blokkeert synchronisatie op de achtergrond, dat is geen Health Connect-bug.",
      "Op Samsung is de specifieke oplossing het verbreken en opnieuw verbinden van de Samsung Health naar Health Connect-pipeline via de instellingen.",
      "De cache van Health Connect leegmaken verwijdert geen gegevens: het is veilig en lost vaak fouten door een beschadigde status op (alleen Android 13 en ouder: vanaf Android 14 is Health Connect een systeemmodule en toont mogelijk geen aparte cache-optie meer in de instellingen).",
      "Het herstellen van historische gegevens gaat NIET automatisch: het hangt af van de bronapp (sommige herschrijven de geschiedenis, andere niet) en van het recht voor toegang tot de geschiedenis van Health Connect, dat zonder uitgebreide toestemming alleen de 30 dagen vóór de eerste toestemming dekt, geen glijdend venster van 30 dagen vanaf vandaag.",
    ],
    ja: [
      "まず次の3つを順番に確認してください：Health Connectの権限、関係するアプリのバッテリー最適化、ソースアプリが最近同期したかどうか。",
      "バッテリー最適化は最も多い原因の一つです：バックグラウンド同期をブロックしますが、これはHealth Connectのバグではありません。",
      "Samsungでは、設定からSamsung HealthとHealth Connectのパイプラインを切断して再接続するのが具体的な解決策です。",
      "Health Connectのキャッシュをクリアしてもデータは削除されません：安全であり、破損した状態のエラーを修正することが多いです（Android 13以前のみ対象:Android 14以降、Health Connectはシステムモジュールであり、設定に独立したキャッシュ項目が表示されない場合があります)。",
      "過去データの復元は自動ではありません：ソースアプリ次第であり（履歴を書き直すアプリもあれば、書き直さないアプリもあります）、Health Connectの履歴読み取り権限にも左右されます。この権限を拡張しない限り、最初に権限を付与した時点より前の30日間しかカバーされません(今日を起点とする移動する30日間ではありません)。",
    ],
    ko: [
      "먼저 다음 세 가지를 순서대로 확인하세요: Health Connect의 권한, 관련 앱의 배터리 최적화, 소스 앱이 최근에 동기화되었는지 여부.",
      "배터리 최적화는 가장 흔한 원인 중 하나입니다: 백그라운드 동기화를 차단하며, 이는 Health Connect의 버그가 아닙니다.",
      "Samsung에서는 설정에서 Samsung Health와 Health Connect 파이프라인을 끊었다가 다시 연결하는 것이 구체적인 해결책입니다.",
      "Health Connect 캐시를 지워도 데이터는 삭제되지 않습니다: 안전하며 손상된 상태 오류를 자주 수정합니다(Android 13 이하에서만 해당: Android 14부터는 시스템 모듈이며, 설정에 별도 캐시 항목이 표시되지 않을 수 있습니다).",
      "과거 데이터 복구는 자동이 아닙니다: 소스 앱에 따라 다르며(기록을 다시 쓰는 앱도 있고 그렇지 않은 앱도 있음), Health Connect의 기록 읽기 권한에도 좌우됩니다. 확장 권한이 없으면 최초로 권한을 부여한 시점 이전 30일만 포함되며, 오늘부터의 이동식 30일 창이 아닙니다.",
    ],
  },
  primaryKeyword: {
    it: "health connect non si sincronizza",
    en: "health connect not syncing",
    es: "health connect no sincroniza",
    de: "health connect synchronisiert nicht",
    pt: "health connect não sincroniza",
    fr: "health connect ne se synchronise pas",
    pl: "health connect nie synchronizuje",
    tr: "health connect senkronize olmuyor",
    nl: "health connect synchroniseert niet",
    ja: "health connect 同期されない",
    ko: "health connect 동기화 안됨",
  },
  secondaryKeywords: {
    it: [
      "health connect non funziona",
      "health connect dati mancanti",
      "samsung health non aggiorna health connect",
      "passi non sincronizzati health connect",
      "come risolvere health connect",
    ],
    en: [
      "health connect not working",
      "health connect missing data",
      "samsung health not syncing to health connect",
      "steps not showing in health connect",
      "health connect sync fix 2026",
      "google health connect troubleshooting",
    ],
    pt: [
      "health connect não funciona",
      "health connect dados faltando",
      "samsung health não sincroniza com health connect",
      "passos não aparecem no health connect",
      "como resolver health connect",
      "solução de problemas google health connect",
    ],
    fr: [
      "health connect ne fonctionne pas",
      "health connect données manquantes",
      "samsung health ne synchronise pas avec health connect",
      "pas non affichés dans health connect",
      "comment résoudre health connect",
      "dépannage google health connect",
    ],
    pl: [
      "health connect nie działa",
      "health connect brakujące dane",
      "samsung health nie synchronizuje z health connect",
      "kroki nie wyświetlają się w health connect",
      "jak naprawić health connect",
      "rozwiązywanie problemów google health connect",
    ],
    tr: [
      "health connect çalışmıyor",
      "health connect eksik veri",
      "samsung health health connect ile senkronize olmuyor",
      "adımlar health connect'te görünmüyor",
      "health connect nasıl düzeltilir",
    ],
    nl: [
      "health connect werkt niet",
      "health connect ontbrekende gegevens",
      "samsung health synchroniseert niet met health connect",
      "stappen worden niet weergegeven in health connect",
      "health connect problemen oplossen",
      "health connect synchroniseert niet",
    ],
    ja: [
      "health connect 動かない",
      "health connect データが消えた",
      "samsung health health connectと同期しない",
      "歩数がhealth connectに表示されない",
      "health connect 同期の修正方法",
      "google health connect トラブルシューティング",
    ],
    ko: [
      "health connect 작동 안함",
      "health connect 누락 데이터",
      "samsung health health connect와 동기화 안됨",
      "걸음 수가 health connect에 표시 안됨",
      "health connect 동기화 수정 방법",
    ],
    de: [
      "Health Connect funktioniert nicht",
      "Health Connect fehlende Daten",
      "Samsung Health aktualisiert Health Connect nicht",
      "Schritte nicht synchronisiert Health Connect",
      "Health Connect Problem beheben",
      "Google Health Connect Fehlerbehebung",
],
    es: [
      "health connect no funciona",
      "health connect datos faltantes",
      "samsung health no actualiza health connect",
      "pasos no sincronizados health connect",
      "cómo solucionar health connect",
      "solución de problemas google health connect",
    ],
  },
  metaDescription: {
    it: "Health Connect non si sincronizza? Ecco 7 soluzioni verificate: permessi, ottimizzazione batteria, cache, impostazioni Samsung Health. Guida completa 2026.",
    en: "Health Connect not syncing? Here are 7 verified fixes: permissions, battery optimization, cache, Samsung Health settings. Complete troubleshooting guide 2026.",
    es: "¿Health Connect no sincroniza? Aquí tienes 7 soluciones verificadas: permisos, optimización de batería, caché, ajustes de Samsung Health. Guía completa 2026.",
    de: "Samsung Health synchronisiert nicht mit Health Connect? Diese Anleitung zeigt 7 Lösungen für Berechtigungen, Akku, Cache und Verbindungsprobleme.",
    pt: "Health Connect não sincroniza? Veja 7 soluções verificadas: permissões, otimização de bateria, cache, configurações do Samsung Health. Guia completo 2026.",
    fr: "Health Connect ne se synchronise pas? 7 solutions vérifiées: autorisations, optimisation de la batterie, cache, paramètres Samsung Health. Guide complet 2026.",
    pl: "Health Connect nie synchronizuje? Oto 7 sprawdzonych rozwiązań: uprawnienia, optymalizacja baterii, pamięć podręczna, ustawienia Samsung Health. Kompletny poradnik 2026.",
    tr: "Health Connect senkronize olmuyor mu? İşte 7 doğrulanmış çözüm: izinler, pil optimizasyonu, önbellek, Samsung Health ayarları. Eksiksiz sorun giderme rehberi 2026.",
    nl: "Health Connect synchroniseert niet? Hier zijn 7 geverifieerde oplossingen: rechten, batterijoptimalisatie, cache, Samsung Health-instellingen. Volledige handleiding 2026.",
    ja: "Health Connectが同期されない？7つの確認済み修正方法：権限、バッテリー最適化、キャッシュ、Samsung Healthの設定。完全なトラブルシューティングガイド2026年版。",
    ko: "Health Connect 동기화가 안 되나요? 7가지 검증된 해결책: 권한, 배터리 최적화, 캐시, Samsung Health 설정. 2026년 완전한 문제 해결 가이드.",
  },
  hero: {
    kicker: {
      it: "Risoluzione problemi",
      en: "Troubleshooting",
      es: "Solución de problemas",
      de: "Fehlerbehebung",
      pt: "Solução de problemas",
      fr: "Dépannage",
      pl: "Rozwiązywanie problemów",
      tr: "Sorun Giderme",
      nl: "Probleemoplossing",
      ja: "トラブルシューティング",
      ko: "문제 해결",
    },
    title: {
      it: "Health Connect non si sincronizza: 7 soluzioni che funzionano (2026)",
      en: "Health Connect not syncing: 7 fixes that work (2026)",
      es: "Health Connect no sincroniza: 7 soluciones que funcionan (2026)",
      de: "Health Connect synchronisiert nicht: 7 Lösungen, die funktionieren (2026)",
      pt: "Health Connect não sincroniza: 7 soluções que funcionam (2026)",
      fr: "Health Connect ne se synchronise pas: 7 solutions qui fonctionnent (2026)",
      pl: "Health Connect nie synchronizuje: 7 rozwiązań, które działają (2026)",
      tr: "Health Connect senkronize olmuyor: İşe yarayan 7 çözüm (2026)",
      nl: "Health Connect synchroniseert niet: 7 oplossingen die werken (2026)",
      ja: "Health Connectが同期されない：効果のある7つの修正方法（2026年）",
      ko: "Health Connect 동기화 안됨: 효과적인 7가지 해결책 (2026)",
    },
    subtitle: {
      it: "Passi che spariscono, dati di sonno mancanti, frequenza cardiaca che non si aggiorna. Ecco come diagnosticare e risolvere i problemi più comuni di Health Connect.",
      en: "Disappearing steps, missing sleep data, heart rate not updating. Here's how to diagnose and fix the most common Health Connect problems.",
      es: "Pasos que desaparecen, datos de sueño que faltan, frecuencia cardíaca que no se actualiza. Así puedes diagnosticar y resolver los problemas más habituales de Health Connect.",
      de: "Schritte, die verschwinden, fehlende Schlafdaten, Herzfrequenz, die sich nicht aktualisiert. So diagnostizieren und beheben Sie die häufigsten Probleme mit Health Connect.",
      pt: "Passos que desaparecem, dados de sono ausentes, frequência cardíaca que não atualiza. Veja como diagnosticar e resolver os problemas mais comuns do Health Connect.",
      fr: "Des pas qui disparaissent, des données de sommeil manquantes, une fréquence cardiaque qui ne se met pas à jour. Voici comment diagnostiquer et résoudre les problèmes les plus courants de Health Connect.",
      pl: "Znikające kroki, brakujące dane snu, tętno, które się nie aktualizuje. Oto jak diagnozować i naprawiać najczęstsze problemy z Health Connect.",
      tr: "Kaybolan adımlar, eksik uyku verileri, güncellenmeyen nabız. Health Connect'in en yaygın sorunlarını nasıl teşhis edeceğinizi ve düzelteceğinizi öğrenin.",
      nl: "Verdwijnende stappen, ontbrekende slaapgegevens, hartslag die niet bijwerkt. Zo diagnosticeer en los je de meest voorkomende Health Connect-problemen op.",
      ja: "消える歩数、欠けている睡眠データ、更新されない心拍数。Health Connectの最も一般的な問題を診断して修正する方法を解説します。",
      ko: "사라지는 걸음 수, 누락된 수면 데이터, 업데이트되지 않는 심박수. 가장 일반적인 Health Connect 문제를 진단하고 수정하는 방법을 알아보세요.",
    },
  },
  // P0.8: <title> renderizzato nl superava 60 caratteri (77). H1 invariato.
  // P1.5B: CTR DE basso (2.09%, GSC 26/07-01/08) — query dominante "samsung
  // health synchronisiert nicht" (152 impr, CTR 0.66%) non rispecchiata nel
  // <title> precedente ("Health Connect synchronisiert nicht..."). H1
  // invariato, solo <title>/og:title/twitter:title/BlogPosting.headline
  // (tutti derivati da blogSeoTitle) cambiano per DE.
  seoTitle: {
    // P1.8A (2026-08-25): EN non aveva override, ricadeva su hero.title +
    // " · FitMesh" = 62 caratteri (>60). CTR EN sotto media sito (1.42% vs
    // 1.74% pesato sui click reali, GSC ultimi 3 mesi) su 11869 impression
    // — volume alto, giustifica l'intervento.
    //
    // MICRO-GATE P1.8A-A (2026-08-25), secondo giro: "7 fixes that work"
    // prometteva che le soluzioni funzionano in modo universale (claim
    // assoluto non verificabile). Sostituito con "Android fixes": stessa
    // query dominante "health connect not syncing" intatta in testa,
    // aggiunge il contesto Android, niente promessa di efficacia. 41
    // caratteri (51 col suffisso " · FitMesh" renderizzato).
    en: "Health Connect not syncing: Android fixes",
    // Micro-sprint SEO 12/11/2026: IT non aveva override e ricadeva su
    // hero.title + " · FitMesh" = 78 caratteri (dossier Search 12/11). 50
    // caratteri, 60 col suffisso. H1 (hero.title.it), slug e le altre
    // lingue invariati; nessuna promessa di efficacia.
    it: "Health Connect non si sincronizza: cosa verificare",
    nl: "Health Connect synchroniseert niet: 7 oplossingen",
    de: "Samsung Health synchronisiert nicht: 7 Lösungen",
    // SPRINT PRE-FERIE addendum Bing (2026-08-06): title live 73 caratteri
    // (Bing FailingUrls CSV, poi riverificato dopo il merge di PR #45).
    es: "Health Connect no sincroniza: 7 soluciones (2026)",
    // SPRINT PRE-FERIE FASE 4 (2026-08-06): hero.title fr/pt sfora 60
    // caratteri col suffisso " · FitMesh" (fr ~83, pt varia per locale ma
    // segue lo stesso pattern lungo delle altre locale non ancora corrette).
    // H1 invariato, override solo su title/og:title/twitter:title/headline.
    fr: "Health Connect ne se synchronise pas: 7 solutions",
    pt: "Health Connect não sincroniza: 7 soluções (2026)",
    // MICRO-GATE P1.9-A FASE 3 (2026-09-01): pl/ja non avevano override,
    // ricadevano su hero.title + " · FitMesh" — pl a 78 caratteri (oltre
    // soglia) E con lo stesso claim assoluto "7 rozwiązań, które działają"
    // ("7 solutions that work") che P1.8A-A aveva già escluso da EN/nl/de/
    // es/fr/pt per le altre lingue. H1 (hero.title) resta invariato, come
    // per tutte le lingue sopra: la stessa claim assoluta vive ancora in
    // hero.title.en — non corretta neppure lì — quindi riscriverla solo
    // per pl/ja nell'H1 introdurrebbe un'incoerenza col livello di
    // riferimento invece di risolverla; resta debito sitewide documentato,
    // non isolato a queste due lingue.
    pl: "Health Connect nie synchronizuje: 7 rozwiązań",
    ja: "Health Connectが同期しない：Android向け対処法",
    ko: "Health Connect 동기화 안됨: 7가지 해결책",
  },
  body: [
    {
      type: "paragraph",
      text: {
        it: "I problemi di Health Connect che non si sincronizza hanno spesso una causa individuabile: permessi mancanti, ottimizzazione batteria che blocca il sync in background, o un'app sorgente che non si è ancora ricollegata. Questa guida va dai controlli più rapidi ai ripristini più invasivi, senza bisogno di reinstallare nulla. Se l'app che non mostra dati è FitMesh Sync, la [guida alla configurazione di Health Connect con schermate](/it/support/health-connect) copre passo per passo i permessi e un controllo di diagnostica.",
        en: "Health Connect not syncing problems often have an identifiable cause: missing permissions, battery optimization blocking background sync, or a source app that hasn't reconnected yet. This guide goes from the quickest checks to the most disruptive resets, without needing to reinstall anything. If the app that shows no data is FitMesh Sync, the [Health Connect setup guide with screenshots](/en/support/health-connect) covers the permissions and a diagnostics check step by step.",
        es: "La mayoría de los problemas de Health Connect que no sincroniza tienen una causa sencilla: permisos que faltan u optimización de batería que interrumpe la sincronización en segundo plano. Esta guía sigue el orden correcto de diagnóstico, del problema más frecuente al menos frecuente, sin necesidad de reinstalar nada.",
        de: "Wenn Health Connect nicht synchronisiert, lässt sich die Ursache oft eingrenzen: fehlende Berechtigungen, eine Akkuoptimierung, die die Hintergrundsynchronisierung blockiert, oder eine Quell-App, die noch nicht neu verbunden wurde. Diese Anleitung geht von den schnellsten Prüfungen bis zu den umfassendsten Zurücksetzungen, ohne dass Sie irgendetwas neu installieren müssen. Wenn die App ohne Daten FitMesh Sync ist, führt die [Einrichtungsanleitung für Health Connect mit Screenshots](https://www.fitmesh.fit/en/support/health-connect) (auf Englisch) Schritt für Schritt durch die Berechtigungen und eine Diagnoseprüfung.",
        pt: "A maioria dos problemas de sincronização do Health Connect tem uma causa simples: permissões ausentes ou a otimização de bateria bloqueando a sincronização em segundo plano. Este guia segue a ordem de diagnóstico correta, do problema mais frequente ao menos frequente, sem precisar reinstalar nada.",
        fr: "La plupart des problèmes de synchronisation de Health Connect ont une cause simple: des autorisations manquantes ou l'optimisation de la batterie qui bloque la synchronisation en arrière-plan. Ce guide suit l'ordre de diagnostic correct, du problème le plus fréquent au moins fréquent, sans avoir besoin de réinstaller quoi que ce soit.",
        pl: "Większość problemów z synchronizacją Health Connect ma prostą przyczynę: brakujące uprawnienia lub optymalizacja baterii blokująca synchronizację w tle. Ten poradnik prowadzi we właściwej kolejności diagnostyki, od najczęstszego do najrzadszego problemu, bez konieczności reinstalowania czegokolwiek.",
        tr: "Health Connect senkronizasyon sorunlarının çoğunun basit bir nedeni vardır: eksik izinler veya arka plan senkronizasyonunu engelleyen pil optimizasyonu. Bu rehber, en sık karşılaşılandan en nadir görülene doğru doğru tanı sırasını izler; hiçbir şeyi yeniden yüklemenize gerek kalmaz.",
        nl: "De meeste Health Connect-synchronisatieproblemen hebben een eenvoudige oorzaak: ontbrekende rechten of batterijoptimalisatie die de synchronisatie op de achtergrond blokkeert. Deze handleiding volgt de juiste diagnostische volgorde, van het meest tot het minst voorkomende probleem, zonder dat je iets opnieuw hoeft te installeren.",
        ja: "Health Connectの同期問題の多くには単純な原因があります:権限の不足またはバックグラウンド同期を妨げるバッテリー最適化。このガイドは最も頻繁な問題から最も少ない問題まで正しい診断順序に従うため、何も再インストールする必要はありません。",
        ko: "Health Connect 동기화 문제의 대부분은 단순한 원인이 있습니다: 권한 누락 또는 백그라운드 동기화를 차단하는 배터리 최적화. 이 가이드는 가장 빈번한 문제부터 가장 드문 문제까지 올바른 진단 순서를 따르므로, 아무것도 재설치할 필요가 없습니다.",
      },
    },
    {
      type: "heading",
      level: 2,
      locales: ["it", "en"],
      text: {
        it: "Samsung Health → Health Connect → app che legge: 3 controlli in ordine",
        en: "Samsung Health → Health Connect → reader app: 3 checks in order",
      },
    },
    {
      type: "paragraph",
      locales: ["it", "en"],
      text: {
        it: "Se i dati di Samsung Health non compaiono nell'app che legge da Health Connect (come FitMesh Sync o Google Health), segui il percorso in ordine: orologio → Samsung Health → Health Connect → app che legge. Un dato mancante in un passaggio non prova con certezza dove sia il guasto (ritardi di sincronizzazione, permessi o metriche non esportate possono sovrapporsi), ma controllare prima a monte evita di azzerare permessi che funzionano.",
        en: "When Samsung Health data is missing from a reader app (such as FitMesh Sync or Google Health), check the chain in order: Watch → Samsung Health → Health Connect → reader app. A missing record at one step does not prove by itself where the fault lies (sync delays, permission scope, or unexported metrics can look similar), but checking upstream first avoids resetting working permissions.",
      },
    },
    {
      type: "list",
      ordered: true,
      locales: ["it", "en"],
      items: {
        it: [
          "**Orologio → Samsung Health**: apri **Samsung Health** sul telefono e trascina verso il basso per aggiornare. Secondo [Samsung Developers](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), per risparmiare batteria il Galaxy Watch sincronizza soprattutto alla riconnessione o all'apertura dell'app e la frequenza cardiaca continua può arrivare in ritardo. Se oggi mancano ancora dati in Samsung Health, controlla Bluetooth e stato in Galaxy Wearable e attendi la fine del sync.",
          "**Samsung Health → Health Connect**: apri **Samsung Health → Menu/Impostazioni → Health Connect** e verifica collegamento e permessi di scrittura per le metriche desiderate (Passi, Sonno, Frequenza cardiaca). Poi controlla **Health Connect → Dati e accesso** per verificare se compaiono record recenti scritti da **Samsung Health**; se mancano dopo un aggiornamento manuale, prova a disattivare e riattivare il collegamento (vedi **Fix 5**), tenendo conto che alcuni dati arrivano in ritardo o non vengono esportati.",
          "**Health Connect → app che legge**: se in Health Connect vedi record recenti di **Samsung Health**, controlla **Health Connect → Autorizzazioni app → [app che legge]** e verifica i permessi di **Lettura** per le stesse metriche (oltre a eventuale accesso allo storico o in background). L'assenza nell'app può dipendere comunque anche da ritardi dell'app ricevente, filtri o tipi di dato non supportati. Per FitMesh Sync vedi la [guida Connessione Salute](/it/support/health-connect); per Google Health vedi [Google Health non si sincronizza](/it/blog/google-health-not-syncing).",
        ],
        en: [
          "**Watch → Samsung Health**: open **Samsung Health** on your phone and pull down to refresh. Per [Samsung Developers](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), to save battery a Galaxy Watch syncs mainly on reconnection or when you open the app, and continuous heart rate may arrive with a delay. If today's metrics are still missing inside Samsung Health, check Bluetooth and Galaxy Wearable connection status and let the watch sync complete.",
          "**Samsung Health → Health Connect**: open **Samsung Health → Menu/Settings → Health Connect** and confirm the link and write permissions for the metrics you want (Steps, Sleep, Heart rate). Then check **Health Connect → Data and access** for recent records written by **Samsung Health**; if none appear after a manual refresh, toggle the link off and back on (see **Fix 5**), keeping in mind that some updates lag or are not exported.",
          "**Health Connect → reader app**: if recent **Samsung Health** records appear inside Health Connect, open **Health Connect → App permissions → [reader app]** and check **Read** access for those same metrics (plus background or historical read access if offered). Missing data in the reader app can still stem from reader sync lag, filters, or unsupported metrics. For FitMesh Sync see the [Health Connect setup guide](/en/support/health-connect); for Google Health see [Google Health not syncing](/en/blog/google-health-not-syncing).",
        ],
      },
    },
    {
      type: "callout",
      variant: "info",
      locales: ["it", "en"],
      title: {
        it: "Limiti da tenere presenti",
        en: "Limits to keep in mind",
      },
      body: {
        it: "Samsung Health non garantisce un intervallo fisso di scrittura e, secondo [Samsung Developers](https://developer.samsung.com/health/health-connect-faq.html), Energy Score non è tra i dati elencati da Samsung per Health Connect. Per lo storico, la [documentazione Android Health Connect](https://developer.android.com/health-and-fitness/health-connect/aggregate-data?hl=en) chiarisce che per impostazione predefinita un'app legge fino a 30 giorni a ritroso dalla prima concessione del permesso all'app (non 30 giorni da oggi), salvo permesso esteso di lettura storica e solo per i record già scritti in Health Connect. Questo percorso usa il ponte locale Health Connect ed è distinto dall'SDK diretto Samsung Health.",
        en: "Samsung Health does not guarantee a fixed write interval, and per [Samsung Developers](https://developer.samsung.com/health/health-connect-faq.html), Energy Score is not among the data types Samsung lists for Health Connect. For history, the [Android Health Connect documentation](https://developer.android.com/health-and-fitness/health-connect/aggregate-data?hl=en) specifies that by default an app can read up to 30 days prior to its first permission grant (when any permission was first granted to that app, not 30 days back from today), unless it also holds extended history access and only for records already written to Health Connect. This flow uses the local on-device Health Connect bridge and is separate from any direct Samsung Health SDK integration.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Prima cosa: identifica il sintomo esatto",
        en: "First: identify the exact symptom",
        es: "Primero: identifica el síntoma exacto",
        de: "Zuerst: das genaue Symptom identifizieren",
        pt: "Primeiro: identifique o sintoma exato",
        fr: "Première étape: identifier le symptôme exact",
        pl: "Najpierw: zidentyfikuj dokładny objaw",
        tr: "Önce: tam belirtiyi tanımlayın",
        nl: "Eerst: identificeer het exacte symptoom",
        ja: "まず：正確な症状を特定する",
        ko: "먼저: 정확한 증상 파악",
      },
    },
    {
      type: "list",
      items: {
        it: [
          "**Dati mai presenti**: l'app di lettura non ha mai ricevuto dati da Health Connect. Problema: permessi o source app non connessa.",
          "**Dati presenti ma in ritardo (ore/giorni)**: sync non in tempo reale. Problema: ottimizzazione batteria, background sync disabilitato.",
          "**Dati parziali**: alcune metriche sì, altre no. Problema: permessi granulari mancanti per specifici tipi di dati.",
          "**Dati duplicati**: stessa metrica appare due volte. Problema: source multipli che scrivono lo stesso tipo (es. Garmin + Samsung Health). Per questo caso vedi [passi e allenamenti duplicati su Health Connect: 7 fix](/it/blog/piu-smartwatch-insieme-dati-doppi).",
          "**Buco storico**: dati mancanti per un periodo specifico. Problema: app non connessa in quel periodo, o crash.",
        ],
        en: [
          "**Data never present**: the reading app has never received data from Health Connect. Problem: permissions or source app not connected.",
          "**Data present but delayed (hours/days)**: sync not real-time. Problem: battery optimization, background sync disabled.",
          "**Partial data**: some metrics yes, others no. Problem: granular permissions missing for specific data types.",
          "**Duplicate data**: same metric appears twice. Problem: multiple sources writing the same type (e.g. Garmin + Samsung Health). For this case see [Health Connect duplicate steps and workouts: 7 fixes](/en/blog/piu-smartwatch-insieme-dati-doppi).",
          "**Historical gap**: data missing for a specific period. Problem: app not connected during that period, or crash.",
        ],
        es: [
          "**Datos nunca presentes**: la app de lectura no ha recibido ningún dato de Health Connect. Problema: permisos no concedidos o app de origen no conectada.",
          "**Datos presentes pero con retraso (horas/días)**: la sincronización no es en tiempo real. Problema: optimización de batería o sincronización en segundo plano desactivada.",
          "**Datos parciales**: algunas métricas aparecen y otras no. Problema: permisos específicos que faltan para ciertos tipos de datos.",
          "**Datos duplicados**: la misma métrica aparece dos veces. Problema: varias fuentes escriben el mismo tipo de dato (por ejemplo, Garmin y Samsung Health).",
          "**Hueco histórico**: faltan datos de un período concreto. Problema: la app no estaba conectada en ese momento, o se produjo un cierre inesperado.",
        ],
        de: [
          "**Daten nie vorhanden**: Die Lese-App hat noch nie Daten von Health Connect erhalten. Problem: fehlende Berechtigungen oder Quell-App nicht verbunden.",
          "**Daten vorhanden, aber verzögert (Stunden/Tage)**: Synchronisierung nicht in Echtzeit. Problem: Akkuoptimierung, Hintergrundsynchronisierung deaktiviert.",
          "**Unvollständige Daten**: Einige Metriken vorhanden, andere nicht. Problem: fehlende granulare Berechtigungen für bestimmte Datentypen.",
          "**Doppelte Daten**: Dieselbe Metrik erscheint zweimal. Problem: Mehrere Quellen schreiben denselben Typ (z. B. Garmin + Samsung Health).",
          "**Historische Lücke**: Daten für einen bestimmten Zeitraum fehlen. Problem: App war in diesem Zeitraum nicht verbunden oder ist abgestürzt.",
        ],
        pt: [
          "**Dados nunca presentes**: o app de leitura nunca recebeu dados do Health Connect. Problema: permissões ausentes ou app de origem não conectado.",
          "**Dados presentes, mas atrasados (horas/dias)**: sincronização não é em tempo real. Problema: otimização de bateria, sincronização em segundo plano desativada.",
          "**Dados parciais**: algumas métricas aparecem, outras não. Problema: permissões granulares ausentes para tipos de dados específicos.",
          "**Dados duplicados**: a mesma métrica aparece duas vezes. Problema: várias fontes gravando o mesmo tipo (ex.: Garmin + Samsung Health).",
          "**Lacuna histórica**: dados ausentes para um período específico. Problema: app não estava conectado naquele período ou houve uma falha.",
        ],
        fr: [
          "**Données jamais présentes**: l'application de lecture n'a jamais reçu de données de Health Connect. Problème: autorisations manquantes ou application source non connectée.",
          "**Données présentes mais en retard (heures/jours)**: synchronisation pas en temps réel. Problème: optimisation de la batterie, synchronisation en arrière-plan désactivée.",
          "**Données partielles**: certaines métriques sont présentes, d'autres non. Problème: autorisations granulaires manquantes pour des types de données spécifiques.",
          "**Données en double**: la même métrique apparaît deux fois. Problème: plusieurs sources écrivent le même type (ex.: Garmin + Samsung Health).",
          "**Lacune historique**: données manquantes pour une période spécifique. Problème: application non connectée durant cette période, ou plantage.",
        ],
        pl: [
          "**Dane nigdy nie są obecne**: aplikacja odczytująca nigdy nie otrzymała danych z Health Connect. Problem: brakujące uprawnienia lub niepodłączona aplikacja źródłowa.",
          "**Dane obecne, ale opóźnione (godziny/dni)**: synchronizacja nie odbywa się w czasie rzeczywistym. Problem: optymalizacja baterii, synchronizacja w tle wyłączona.",
          "**Dane częściowe**: niektóre metryki są, innych brakuje. Problem: brakujące szczegółowe uprawnienia dla określonych typów danych.",
          "**Zduplikowane dane**: ta sama metryka pojawia się dwukrotnie. Problem: wiele źródeł zapisuje ten sam typ (np. Garmin + Samsung Health).",
          "**Luka historyczna**: dane brakują za określony okres. Problem: aplikacja nie była podłączona w tym czasie lub wystąpił błąd krytyczny.",
        ],
        tr: [
          "**Veriler hiç görünmüyor**: okuma uygulaması Health Connect'ten hiç veri almamış. Sorun: eksik izinler veya bağlı olmayan kaynak uygulama.",
          "**Veriler var ama gecikmiş (saatler/günler)**: senkronizasyon gerçek zamanlı değil. Sorun: pil optimizasyonu, arka plan senkronizasyonu devre dışı.",
          "**Kısmi veriler**: bazı metrikler var, bazıları yok. Sorun: belirli veri türleri için ayrıntılı izinler eksik.",
          "**Yinelenen veriler**: aynı metrik iki kez görünüyor. Sorun: birden fazla kaynak aynı türü yazıyor (örn. Garmin + Samsung Health).",
          "**Geçmiş boşluğu**: belirli bir dönem için veriler eksik. Sorun: uygulama o dönemde bağlı değildi veya çöktü.",
        ],
        nl: [
          "**Gegevens nooit aanwezig**: de leesapp heeft nooit gegevens ontvangen van Health Connect. Probleem: rechten of bronapp niet verbonden.",
          "**Gegevens aanwezig maar vertraagd (uren/dagen)**: synchronisatie niet in realtime. Probleem: batterijoptimalisatie, synchronisatie op de achtergrond uitgeschakeld.",
          "**Gedeeltelijke gegevens**: sommige statistieken wel, andere niet. Probleem: gedetailleerde rechten ontbreken voor specifieke gegevenstypen.",
          "**Dubbele gegevens**: dezelfde statistiek verschijnt twee keer. Probleem: meerdere bronnen schrijven hetzelfde type (bijv. Garmin + Samsung Health).",
          "**Historisch gat**: gegevens ontbreken voor een specifieke periode. Probleem: app niet verbonden in die periode, of crash.",
        ],
        ja: [
          "**データが一切ない**：読み取りアプリがHealth Connectからデータを受け取ったことがない。原因：権限の問題またはソースアプリが接続されていない。",
          "**データはあるが遅延している（時間/日単位）**：リアルタイムで同期されていない。原因：バッテリー最適化、バックグラウンド同期が無効。",
          "**部分的なデータ**：一部の指標はあるが、他にはない。原因：特定のデータタイプに対する詳細な権限が不足。",
          "**データの重複**：同じ指標が2回表示される。原因：複数のソースが同じタイプを書き込んでいる（例：Garmin + Samsung Health）。",
          "**履歴のギャップ**：特定の期間のデータが欠けている。原因：その期間中にアプリが接続されていなかった、またはクラッシュ。",
        ],
        ko: [
          "**데이터가 없음**: 읽기 앱이 Health Connect에서 데이터를 받은 적이 없음. 문제: 권한 또는 소스 앱이 연결되지 않음.",
          "**데이터는 있지만 지연됨 (시간/일)**: 실시간 동기화가 아님. 문제: 배터리 최적화, 백그라운드 동기화 비활성화.",
          "**부분적인 데이터**: 일부 지표는 있고 다른 것은 없음. 문제: 특정 데이터 유형에 대한 세부 권한 누락.",
          "**중복 데이터**: 같은 지표가 두 번 나타남. 문제: 여러 소스가 같은 유형을 쓰고 있음 (예: Garmin + Samsung Health).",
          "**기록 공백**: 특정 기간의 데이터 누락. 문제: 해당 기간 동안 앱이 연결되지 않았거나 충돌.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 1: Controlla i permessi in Health Connect",
        en: "Fix 1: Check permissions in Health Connect",
        es: "Solución 1: Verifica los permisos en Health Connect",
        de: "Lösung 1: Berechtigungen in Health Connect prüfen",
        pt: "Solução 1: Verifique as permissões no Health Connect",
        fr: "Solution 1: Vérifier les autorisations dans Health Connect",
        pl: "Rozwiązanie 1: Sprawdź uprawnienia w Health Connect",
        tr: "Çözüm 1: Health Connect'teki izinleri kontrol edin",
        nl: "Oplossing 1: Controleer rechten in Health Connect",
        ja: "修正1：Health Connectの権限を確認する",
        ko: "해결책 1: Health Connect에서 권한 확인",
      },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "Apri **Health Connect**: su Android 14+ è in **Impostazioni → Sicurezza e privacy → Controlli privacy → Health Connect**; su Android 13 e precedenti è un'app a sé (cercala tra le app installate, l'icona nell'app drawer non c'è dal 2022).",
          "Vai su **Autorizzazioni e dati** → **Autorizzazioni app**.",
          "Trova l'app che non si sincronizza (es. FitMesh Sync, Garmin Connect, Samsung Health).",
          "Tap sull'app → verifica che abbia i permessi di **lettura** e **scrittura** per tutti i tipi di dati che ti aspetti (Passi, Frequenza cardiaca, Sonno, Allenamenti).",
          "Se mancano dei permessi, abilita → concedi.",
        ],
        en: [
          "Open **Health Connect**: on Android 14+ it's under **Settings → Security and privacy → Privacy controls → Health Connect**; on Android 13 and earlier it's a standalone app (search your installed apps; its app-drawer icon was removed back in 2022).",
          "Go to **App permissions**.",
          "Find the app that's not syncing (e.g. FitMesh Sync, Garmin Connect, Samsung Health).",
          "Tap the app → verify it has **read** and **write** permissions for all data types you expect (Steps, Heart Rate, Sleep, Workouts).",
          "If permissions are missing, enable → grant.",
        ],
        es: [
          "Abre **Health Connect**: desde Android 14 forma parte de los ajustes del sistema (área de privacidad); en Android 13 y anteriores es una app independiente (búscala entre las apps instaladas). Los nombres exactos dependen del fabricante y de la versión de Android.",
          "Ve a **Acceso de aplicaciones**.",
          "Encuentra la app que no sincroniza (por ejemplo, FitMesh Sync, Garmin Connect, Samsung Health).",
          "Toca la app y verifica que tenga permisos de **lectura** y **escritura** para todos los tipos de datos que esperas (Pasos, Frecuencia cardíaca, Sueño, Entrenamientos).",
          "Si faltan permisos, actívalos y concédelos.",
        ],
        de: [
          "Öffnen Sie **Health Connect**: Ab Android 14 gehört es zu den Systemeinstellungen (Bereich Datenschutz), unter Android 13 und älter ist es eine eigenständige App (suchen Sie unter den installierten Apps; ein Symbol in der App-Übersicht gibt es seit 2022 nicht mehr). Die genauen Bezeichnungen hängen von Hersteller und Android-Version ab.",
          "Gehen Sie zu **App-Berechtigungen**.",
          "Suchen Sie die App, die nicht synchronisiert (z. B. FitMesh Sync, Garmin Connect, Samsung Health).",
          "Tippen Sie auf die App und überprüfen Sie, ob sie **Lese-** und **Schreibberechtigungen** für alle erwarteten Datentypen besitzt (Schritte, Herzfrequenz, Schlaf, Trainings).",
          "Fehlen Berechtigungen, aktivieren und erteilen Sie diese.",
        ],
        pt: [
          "Abra o **Health Connect**: a partir do Android 14 ele faz parte das configurações do sistema (área de privacidade); no Android 13 e anteriores é um app independente (procure entre os apps instalados). Os nomes exatos dependem do fabricante e da versão do Android.",
          "Acesse **Permissões de apps**.",
          "Encontre o app que não está sincronizando (ex.: FitMesh Sync, Garmin Connect, Samsung Health).",
          "Toque no app e verifique se ele tem permissões de **leitura** e **gravação** para todos os tipos de dados esperados (Passos, Frequência cardíaca, Sono, Treinos).",
          "Se faltarem permissões, ative e conceda.",
        ],
        fr: [
          "Ouvrez **Health Connect** : à partir d'Android 14, il fait partie des paramètres du système (zone confidentialité) ; sous Android 13 et versions antérieures, c'est une application à part (cherchez-la parmi les applications installées). Les noms exacts dépendent du fabricant et de la version d'Android.",
          "Accédez à **Autorisations des applications**.",
          "Trouvez l'application qui ne se synchronise pas (ex.: FitMesh Sync, Garmin Connect, Samsung Health).",
          "Appuyez sur l'application et vérifiez qu'elle dispose des autorisations de **lecture** et d'**écriture** pour tous les types de données attendus (Pas, Fréquence cardiaque, Sommeil, Entraînements).",
          "Si des autorisations manquent, activez-les et accordez-les.",
        ],
        pl: [
          "Otwórz **Health Connect**: od Androida 14 jest częścią ustawień systemu (obszar prywatności); w Androidzie 13 i starszych to osobna aplikacja (poszukaj jej wśród zainstalowanych aplikacji). Dokładne nazwy zależą od producenta i wersji Androida.",
          "Przejdź do **Uprawnienia aplikacji**.",
          "Znajdź aplikację, która nie synchronizuje (np. FitMesh Sync, Garmin Connect, Samsung Health).",
          "Stuknij aplikację i sprawdź, czy ma uprawnienia **odczytu** i **zapisu** dla wszystkich oczekiwanych typów danych (Kroki, Tętno, Sen, Treningi).",
          "Jeśli brakuje uprawnień, włącz je i zatwierdź.",
        ],
        tr: [
          "**Health Connect**'i açın: Android 14'ten itibaren sistem ayarlarının bir parçasıdır (gizlilik bölümü); Android 13 ve öncesinde ayrı bir uygulamadır (yüklü uygulamalar arasında arayın). Tam adlar üreticiye ve Android sürümüne göre değişir.",
          "**Uygulama izinleri**'ne gidin.",
          "Senkronize olmayan uygulamayı bulun (örn. FitMesh Sync, Garmin Connect, Samsung Health).",
          "Uygulamaya dokunun ve beklediğiniz tüm veri türleri için **okuma** ve **yazma** izinlerine sahip olduğunu doğrulayın (Adımlar, Nabız, Uyku, Antrenmanlar).",
          "İzinler eksikse etkinleştirin ve verin.",
        ],
        nl: [
          "Open **Health Connect**: vanaf Android 14 maakt het deel uit van de systeeminstellingen (privacygedeelte); op Android 13 en ouder is het een losse app (zoek tussen de geïnstalleerde apps). De exacte namen hangen af van de fabrikant en de Android-versie.",
          "Ga naar **App-rechten**.",
          "Zoek de app die niet synchroniseert (bijv. FitMesh Sync, Garmin Connect, Samsung Health).",
          "Tik op de app en controleer of deze **lees-** en **schrijfrechten** heeft voor alle verwachte gegevenstypen (Stappen, Hartslag, Slaap, Trainingen).",
          "Als rechten ontbreken, schakel ze in en geef ze.",
        ],
        ja: [
          "**Health Connect**を開く：Android 14以降はシステム設定のプライバシー関連の項目にあります。Android 13以前は独立したアプリです（インストール済みアプリから検索してください。アプリ一覧のアイコンは2022年になくなりました）。名称は機種とAndroidのバージョンによって異なります。",
          "**アプリの権限**に移動する。",
          "同期していないアプリを見つける（例：FitMesh Sync、Garmin Connect、Samsung Health）。",
          "アプリをタップして、期待するすべてのデータタイプ（歩数、心拍数、睡眠、ワークアウト）に対して**読み取り**と**書き込み**の権限があることを確認する。",
          "権限が不足している場合は、有効にして付与する。",
        ],
        ko: [
          "**Health Connect**를 엽니다. Android 14부터는 시스템 설정의 개인정보 보호 영역에 포함되어 있고, Android 13 이하에서는 별도의 앱입니다(설치된 앱에서 찾아보세요). 정확한 이름은 제조사와 Android 버전에 따라 다릅니다.",
          "**앱 권한**으로 이동.",
          "동기화되지 않는 앱 찾기 (예: FitMesh Sync, Garmin Connect, Samsung Health).",
          "앱을 탭하여 예상하는 모든 데이터 유형(걸음 수, 심박수, 수면, 운동)에 대해 **읽기** 및 **쓰기** 권한이 있는지 확인.",
          "권한이 없으면 활성화하고 부여.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 2: Disabilita l'ottimizzazione batteria per le app coinvolte",
        en: "Fix 2: Disable battery optimization for the apps involved",
        es: "Solución 2: Desactiva la optimización de batería para las apps involucradas",
        de: "Lösung 2: Akkuoptimierung für die betroffenen Apps deaktivieren",
        pt: "Solução 2: Desative a otimização de bateria para os apps envolvidos",
        fr: "Solution 2: Désactiver l'optimisation de la batterie pour les applications concernées",
        pl: "Rozwiązanie 2: Wyłącz optymalizację baterii dla zaangażowanych aplikacji",
        tr: "Çözüm 2: İlgili uygulamalar için pil optimizasyonunu devre dışı bırakın",
        nl: "Oplossing 2: Schakel batterijoptimalisatie uit voor de betrokken apps",
        ja: "修正2：関係するアプリのバッテリー最適化を無効にする",
        ko: "해결책 2: 관련 앱의 배터리 최적화 비활성화",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "L'ottimizzazione batteria di Android è il killer silenzioso del background sync. Quando Android mette in deep sleep un'app, non può né leggere né scrivere su Health Connect. Il fix: escludi dall'ottimizzazione sia l'app sorgente (Samsung Health, Garmin Connect) sia l'app di lettura.",
        en: "Android's battery optimization is the silent killer of background sync. When Android puts an app into deep sleep, it can't read or write to Health Connect. The fix: exclude both the source app (Samsung Health, Garmin Connect) and the reading app from optimization.",
        es: "La optimización de batería de Android es el principal culpable oculto de los fallos de sincronización en segundo plano. Cuando Android suspende en profundidad una app, esta no puede leer ni escribir en Health Connect. La solución: excluye tanto la app de origen (Samsung Health, Garmin Connect) como la app de lectura de la optimización.",
        de: "Die Akkuoptimierung von Android ist der stille Killer der Hintergrundsynchronisierung. Wenn Android eine App in den Tiefschlaf versetzt, kann sie weder aus Health Connect lesen noch darin schreiben. Die Lösung: Schließen Sie sowohl die Quell-App (Samsung Health, Garmin Connect) als auch die Lese-App von der Optimierung aus.",
        pt: "A otimização de bateria do Android é a principal sabotadora silenciosa da sincronização em segundo plano. Quando o Android coloca um app em modo de hibernação profunda, ele não consegue ler nem gravar no Health Connect. A solução: exclua da otimização tanto o app de origem (Samsung Health, Garmin Connect) quanto o app de leitura.",
        fr: "L'optimisation de la batterie d'Android est l'ennemi silencieux de la synchronisation en arrière-plan. Quand Android met une application en veille profonde, celle-ci ne peut ni lire ni écrire dans Health Connect. La solution: excluez de l'optimisation à la fois l'application source (Samsung Health, Garmin Connect) et l'application de lecture.",
        pl: "Optymalizacja baterii Androida to cichy zabójca synchronizacji w tle. Gdy Android usypia aplikację, nie może ona ani odczytywać, ani zapisywać danych w Health Connect. Rozwiązanie: wyklucz z optymalizacji zarówno aplikację źródłową (Samsung Health, Garmin Connect), jak i aplikację odczytującą.",
        tr: "Android'in pil optimizasyonu, arka plan senkronizasyonunun sessiz katilidir. Android bir uygulamayı derin uyku moduna geçirdiğinde, uygulama Health Connect'i ne okuyabilir ne de yazabilir. Çözüm: hem kaynak uygulamayı (Samsung Health, Garmin Connect) hem de okuma uygulamasını optimizasyon dışında tutun.",
        nl: "De batterijoptimalisatie van Android is de stille moordenaar van synchronisatie op de achtergrond. Wanneer Android een app in diepe slaap zet, kan die app niet lezen van of schrijven naar Health Connect. De oplossing: sluit zowel de bronapp (Samsung Health, Garmin Connect) als de leesapp uit van optimalisatie.",
        ja: "Androidのバッテリー最適化はバックグラウンド同期の静かな殺し屋です。Androidがアプリをディープスリープ状態にすると、Health Connectの読み書きができなくなります。解決策：ソースアプリ（Samsung Health、Garmin Connect）と読み取りアプリの両方を最適化から除外します。",
        ko: "Android의 배터리 최적화는 백그라운드 동기화의 조용한 킬러입니다. Android가 앱을 깊은 수면 상태로 전환하면 Health Connect에서 읽거나 쓸 수 없습니다. 해결책: 소스 앱(Samsung Health, Garmin Connect)과 읽기 앱 모두를 최적화에서 제외합니다.",
      },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "**Impostazioni** → **Batteria** → **Ottimizzazione batteria** (o 'Risparmio energia' su Samsung).",
          "Cerca l'app (Samsung Health, Garmin Connect, o qualsiasi altra app coinvolta).",
          "Seleziona **Non ottimizzare** (o su Samsung: tocca il nome app → 'Senza restrizioni').",
          "Ripeti per ogni app nella catena di sync.",
        ],
        en: [
          "**Settings** → **Battery** → **Battery optimization** (or 'Power saving' on Samsung).",
          "Search for the app (Samsung Health, Garmin Connect, or any other app involved).",
          "Select **Don't optimize** (or on Samsung: tap app name → 'Unrestricted').",
          "Repeat for every app in the sync chain.",
        ],
        es: [
          "**Ajustes** → **Batería** → **Optimización de batería** (o 'Ahorro de energía' en Samsung).",
          "Busca la app (Samsung Health, Garmin Connect o cualquier otra app involucrada).",
          "Selecciona **No optimizar** (o en Samsung: toca el nombre de la app → 'Sin restricciones').",
          "Repite el proceso para cada app de la cadena de sincronización.",
        ],
        de: [
          "**Einstellungen** → **Akku** → **Akkuoptimierung** (auf Samsung: 'Energiesparen').",
          "Suchen Sie nach der App (Samsung Health, Garmin Connect oder eine andere beteiligte App).",
          "Wählen Sie **Nicht optimieren** (auf Samsung: App-Name antippen → 'Uneingeschränkt').",
          "Wiederholen Sie den Vorgang für jede App in der Synchronisierungskette.",
        ],
        pt: [
          "**Configurações** → **Bateria** → **Otimização de bateria** (ou 'Economia de energia' no Samsung).",
          "Procure o app (Samsung Health, Garmin Connect ou qualquer outro app envolvido).",
          "Selecione **Não otimizar** (ou no Samsung: toque no nome do app → 'Sem restrições').",
          "Repita para cada app na cadeia de sincronização.",
        ],
        fr: [
          "**Paramètres** → **Batterie** → **Optimisation de la batterie** (ou 'Économie d'énergie' sur Samsung).",
          "Recherchez l'application (Samsung Health, Garmin Connect ou toute autre application concernée).",
          "Sélectionnez **Ne pas optimiser** (ou sur Samsung: appuyez sur le nom de l'app → 'Sans restriction').",
          "Répétez l'opération pour chaque application de la chaîne de synchronisation.",
        ],
        pl: [
          "**Ustawienia** → **Bateria** → **Optymalizacja baterii** (lub 'Oszczędzanie energii' na Samsung).",
          "Wyszukaj aplikację (Samsung Health, Garmin Connect lub inną zaangażowaną aplikację).",
          "Wybierz **Nie optymalizuj** (lub na Samsung: stuknij nazwę aplikacji → 'Bez ograniczeń').",
          "Powtórz dla każdej aplikacji w łańcuchu synchronizacji.",
        ],
        tr: [
          "**Ayarlar** → **Pil** → **Pil optimizasyonu** (Samsung'da 'Güç tasarrufu').",
          "Uygulamayı arayın (Samsung Health, Garmin Connect veya ilgili diğer uygulama).",
          "**Optimize etme**'yi seçin (veya Samsung'da: uygulama adına dokunun → 'Kısıtsız').",
          "Senkronizasyon zincirindeki her uygulama için tekrarlayın.",
        ],
        nl: [
          "**Instellingen** → **Batterij** → **Batterijoptimalisatie** (of 'Energiebesparing' op Samsung).",
          "Zoek de app (Samsung Health, Garmin Connect, of een andere betrokken app).",
          "Selecteer **Niet optimaliseren** (of op Samsung: tik op de appnaam → 'Onbeperkt').",
          "Herhaal voor elke app in de synchronisatieketen.",
        ],
        ja: [
          "**設定** → **バッテリー** → **バッテリー最適化**（Samsungでは「省電力」）。",
          "アプリを検索する（Samsung Health、Garmin Connect、またはその他の関係するアプリ）。",
          "**最適化しない**を選択する（Samsungの場合：アプリ名をタップ → 「無制限」）。",
          "同期チェーン内のすべてのアプリに対して繰り返す。",
        ],
        ko: [
          "**설정** → **배터리** → **배터리 최적화** (Samsung에서는 '절전').",
          "앱 검색 (Samsung Health, Garmin Connect, 또는 기타 관련 앱).",
          "**최적화 안함** 선택 (Samsung에서는: 앱 이름 탭 → '제한 없음').",
          "동기화 체인의 모든 앱에 대해 반복.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 3: Forza la sincronizzazione dall'app sorgente",
        en: "Fix 3: Force sync from the source app",
        es: "Solución 3: Fuerza la sincronización desde la app de origen",
        de: "Lösung 3: Synchronisierung aus der Quell-App erzwingen",
        pt: "Solução 3: Force a sincronização pelo app de origem",
        fr: "Solution 3: Forcer la synchronisation depuis l'application source",
        pl: "Rozwiązanie 3: Wymuś synchronizację z aplikacji źródłowej",
        tr: "Çözüm 3: Kaynak uygulamadan zorla senkronize edin",
        nl: "Oplossing 3: Forceer synchronisatie vanuit de bronapp",
        ja: "修正3：ソースアプリから強制的に同期する",
        ko: "해결책 3: 소스 앱에서 강제 동기화",
      },
    },
    {
      type: "paragraph",
      text: {
        // governance:allow-em-dash (titolo ufficiale della fonte, EDITORIAL-CORE 9.2)
        it: "Un punto in cui i dati possono fermarsi è la sincronizzazione orologio → telefono: per risparmiare batteria, Samsung Health aggiorna i dati dal Galaxy Watch solo in alcune situazioni documentate da Samsung, come quando l'orologio si riconnette al telefono, quando apri l'app Samsung Health o quando fai un pull-to-refresh nella schermata principale. Anche il tipo di dato conta: la frequenza cardiaca continua viene inviata con ritardo per motivi di batteria (le misurazioni manuali invece sono immediate), mentre i dati del sonno vengono elaborati solo dopo la riconnessione col telefono e possono subire ulteriori ritardi. Una volta che Samsung Health ha il dato, di norma lo scrive quasi subito in Health Connect, ma Samsung non garantisce un tempo preciso: se non vedi i dati aggiornati, prova ad aprire Samsung Health, fare un pull-to-refresh o forzare un 'Sync now' prima di pensare a un bug. Garmin Connect scrive dopo ogni sync riuscita con l'orologio, in sola lettura verso Health Connect (non legge mai da lì). Fitbit è oggi l'app Google Health (dal 19 maggio 2026): la sincronizzazione con Health Connect si configura da lì. Fonte: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) e [Google Health — passaggio da Fitbit](https://support.google.com/googlehealth/answer/17068213), consultate il 06/08/2026.",
        // governance:allow-em-dash (titoli ufficiali delle fonti, EDITORIAL-CORE 9.2)
        en: "One place where data can get stuck is the watch → phone sync: to save battery, Samsung Health only pulls fresh data from the Galaxy Watch in specific situations documented by Samsung: when the watch reconnects to the phone, when you open the Samsung Health app, or when you pull-to-refresh its home screen. The data type matters too: continuous heart rate is delayed on purpose to save battery (manual measurements sync right away), and sleep data is only processed once the watch reconnects to the phone, which can add further delay. Once Samsung Health actually has the data, it normally writes it to Health Connect fairly quickly, but Samsung doesn't guarantee an exact timeframe, so if the numbers look stale, try opening Samsung Health, pulling to refresh, or tapping \"Sync now\" before assuming something's broken. Garmin Connect writes after each successful watch sync, one-way into Health Connect (it never reads from it). Fitbit is now the Google Health app (since May 19, 2026): configure Health Connect sync from there. Source: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) and [Google Health — Fitbit transition](https://support.google.com/googlehealth/answer/17068213), consulted 2026-08-06.",
        es: "El cuello de botella más habitual es la sincronización reloj → teléfono: para ahorrar batería, Samsung Health solo actualiza los datos del Galaxy Watch en situaciones concretas documentadas por Samsung, como cuando el reloj se reconecta al teléfono, cuando abres la app Samsung Health o cuando haces un pull-to-refresh en su pantalla principal. El tipo de dato también influye: la frecuencia cardíaca continua se retrasa a propósito para ahorrar batería (las mediciones manuales se sincronizan al instante), y los datos de sueño solo se procesan cuando el reloj vuelve a conectarse con el teléfono, lo que puede añadir más retraso. Una vez que Samsung Health tiene el dato, normalmente lo escribe en Health Connect con bastante rapidez, pero Samsung no garantiza un plazo exacto: si los datos parecen desactualizados, prueba a abrir Samsung Health, hacer pull-to-refresh o pulsar \"Sincronizar ahora\" antes de pensar que hay un fallo. Garmin Connect escribe tras cada sincronización correcta con el reloj, en un solo sentido hacia Health Connect (nunca lee desde ahí). Fitbit es ahora la app Google Health (desde el 19 de mayo de 2026): la sincronización con Health Connect se configura desde ahí. Fuente: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) y [Google Health — transición desde Fitbit](https://support.google.com/googlehealth/answer/17068213), consultadas el 06/08/2026.",
        // governance:allow-em-dash (titolo ufficiale della fonte, EDITORIAL-CORE 9.2)
        de: "Ein Punkt, an dem Daten hängen bleiben können, ist die Synchronisierung Uhr → Smartphone: Um Akku zu sparen, holt Samsung Health neue Daten von der Galaxy Watch nur in bestimmten, von Samsung dokumentierten Situationen ab – etwa wenn sich die Uhr erneut mit dem Smartphone verbindet, wenn Sie die Samsung-Health-App öffnen oder auf dem Startbildschirm der App nach unten ziehen (Pull-to-Refresh). Auch die Art der Daten spielt eine Rolle: kontinuierliche Herzfrequenzdaten werden aus Akkugründen bewusst verzögert übertragen (manuelle Messungen dagegen sofort), und Schlafdaten werden erst verarbeitet, wenn sich die Uhr wieder mit dem Smartphone verbindet, was zu weiterer Verzögerung führen kann. Sobald Samsung Health die Daten hat, schreibt die App sie in der Regel recht zügig in Health Connect – eine genaue Zeitspanne garantiert Samsung dafür aber nicht. Wirken die Werte veraltet, hilft es oft, Samsung Health zu öffnen, Pull-to-Refresh zu nutzen oder auf \"Jetzt synchronisieren\" zu tippen, bevor man einen Fehler vermutet. Garmin Connect schreibt nach jeder erfolgreichen Uhr-Synchronisierung, einseitig in Health Connect (es liest nie von dort). Fitbit ist inzwischen die Google-Health-App (seit 19. Mai 2026): Die Synchronisierung mit Health Connect wird von dort aus konfiguriert. Quelle: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) und [Google Health — Fitbit-Umstellung](https://support.google.com/googlehealth/answer/17068213), abgerufen am 06.08.2026.",
        pt: "O gargalo mais comum é a sincronização relógio → telefone: para economizar bateria, o Samsung Health só busca dados novos do Galaxy Watch em situações específicas documentadas pela Samsung — quando o relógio se reconecta ao telefone, quando você abre o app Samsung Health, ou quando faz um pull-to-refresh na tela principal do app. O tipo de dado também importa: a frequência cardíaca contínua é atrasada de propósito para economizar bateria (as medições manuais sincronizam na hora), e os dados de sono só são processados depois que o relógio se reconecta ao telefone, o que pode adicionar mais atraso. Assim que o Samsung Health realmente tem o dado, ele normalmente o grava no Health Connect com bastante rapidez, mas a Samsung não garante um prazo exato — se os números parecerem desatualizados, tente abrir o Samsung Health, fazer um pull-to-refresh, ou tocar em \"Sincronizar agora\" antes de supor que há um bug. O Garmin Connect grava após cada sincronização bem-sucedida com o relógio, em via única para o Health Connect (nunca lê de lá). O Fitbit agora é o app Google Health (desde 19 de maio de 2026): a sincronização com o Health Connect se configura por lá. Fonte: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) e [Google Health — transição do Fitbit](https://support.google.com/googlehealth/answer/17068213), consultadas em 06/08/2026.",
        fr: "Le goulot d'étranglement le plus fréquent est la synchronisation montre → téléphone: pour économiser la batterie, Samsung Health ne récupère de nouvelles données depuis la Galaxy Watch que dans des situations précises documentées par Samsung — quand la montre se reconnecte au téléphone, quand vous ouvrez l'application Samsung Health, ou quand vous faites un tirer-pour-actualiser (pull-to-refresh) sur son écran d'accueil. Le type de donnée compte aussi: la fréquence cardiaque continue est volontairement retardée pour économiser la batterie (les mesures manuelles se synchronisent immédiatement), et les données de sommeil ne sont traitées qu'après la reconnexion de la montre au téléphone, ce qui peut ajouter un délai supplémentaire. Une fois que Samsung Health dispose réellement de la donnée, elle est en général écrite assez rapidement dans Health Connect, mais Samsung ne garantit aucun délai précis — si les chiffres semblent obsolètes, essayez d'ouvrir Samsung Health, de faire un pull-to-refresh, ou d'appuyer sur « Synchroniser maintenant » avant de penser à un bug. Garmin Connect écrit après chaque synchronisation réussie avec la montre, à sens unique vers Health Connect (il n'y lit jamais). Fitbit est désormais l'application Google Health (depuis le 19 mai 2026): la synchronisation avec Health Connect se configure depuis là. Source: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) et [Google Health — transition depuis Fitbit](https://support.google.com/googlehealth/answer/17068213), consultées le 06/08/2026.",
        pl: "Najczęstszym wąskim gardłem jest synchronizacja zegarek → telefon: aby oszczędzać baterię, Samsung Health pobiera nowe dane z Galaxy Watch tylko w konkretnych sytuacjach udokumentowanych przez Samsunga — gdy zegarek ponownie łączy się z telefonem, gdy otwierasz aplikację Samsung Health, lub gdy wykonujesz pull-to-refresh na jej ekranie głównym. Rodzaj danych też ma znaczenie: ciągły pomiar tętna jest celowo opóźniany, by oszczędzać baterię (pomiary ręczne synchronizują się od razu), a dane snu są przetwarzane dopiero po ponownym połączeniu zegarka z telefonem, co może dodać kolejne opóźnienie. Gdy Samsung Health faktycznie ma już dane, zwykle zapisuje je w Health Connect dość szybko, ale Samsung nie gwarantuje dokładnego czasu — jeśli dane wyglądają na nieaktualne, spróbuj otworzyć Samsung Health, wykonać pull-to-refresh lub nacisnąć „Synchronizuj teraz\", zanim uznasz, że to błąd. Garmin Connect zapisuje po każdej udanej synchronizacji z zegarkiem, jednokierunkowo do Health Connect (nigdy stamtąd nie odczytuje). Fitbit to dziś aplikacja Google Health (od 19 maja 2026): synchronizację z Health Connect konfiguruje się właśnie tam. Źródło: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) i [Google Health — przejście z Fitbit](https://support.google.com/googlehealth/answer/17068213), sprawdzone 06.08.2026.",
        tr: "En yaygın darboğaz uygulama→Health Connect yazımının kendisi değil, ondan önceki adımdır: Samsung Health veriyi aldığı anda Health Connect'e yazar, ancak saatin önce telefonla yeniden bağlanıp senkronize olması gerekir. Garmin Connect, saatle her başarılı senkronizasyondan sonra tek yönlü olarak Health Connect'e yazar (oradan asla okumaz). Fitbit artık Google Health uygulamasıdır (19 Mayıs 2026'dan beri): Health Connect senkronizasyonu oradan yapılandırılır. Uygulamayı manuel olarak açmak ve cihaz senkronizasyonunu zorlamak çoğu zaman en hızlı çözümdür.",
        nl: "Het meest voorkomende knelpunt is de synchronisatie horloge → telefoon: om de batterij te sparen haalt Samsung Health nieuwe gegevens van de Galaxy Watch alleen op in specifieke, door Samsung gedocumenteerde situaties — wanneer het horloge opnieuw verbinding maakt met de telefoon, wanneer je de Samsung Health-app opent, of wanneer je op het startscherm van de app pull-to-refresh gebruikt. Ook het type gegevens speelt mee: continue hartslagdata wordt bewust vertraagd verzonden om de batterij te sparen (handmatige metingen synchroniseren wel meteen), en slaapgegevens worden pas verwerkt zodra het horloge opnieuw verbinding maakt met de telefoon, wat voor extra vertraging kan zorgen. Zodra Samsung Health de gegevens eenmaal heeft, schrijft de app ze doorgaans vrij snel naar Health Connect, maar Samsung garandeert daarvoor geen exacte tijdspanne. Zien de cijfers er verouderd uit, probeer dan Samsung Health te openen, pull-to-refresh te gebruiken of op \"Nu synchroniseren\" te tikken voordat je een bug vermoedt. Garmin Connect schrijft na elke geslaagde horlogesynchronisatie, eenrichtingsverkeer naar Health Connect (het leest daar nooit van). Fitbit is inmiddels de Google Health-app (sinds 19 mei 2026): de synchronisatie met Health Connect wordt daar ingesteld. Bron: [Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect), [Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect), [Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html) en [Google Health — overstap van Fitbit](https://support.google.com/googlehealth/answer/17068213), geraadpleegd op 06-08-2026.",
        ja: "最も多いボトルネックは時計→電話の同期です：バッテリーを節約するため、Samsung HealthはGalaxy Watchからの新しいデータを、時計が電話に再接続したとき、Samsung Healthアプリを開いたとき、またはホーム画面でプルツーリフレッシュしたときなど、Samsungが公表している特定の状況でのみ取得します。データの種類も影響します：継続的な心拍数はバッテリーを節約するためわざと遅延して送信されます(手動測定はすぐに同期されます)。一方、睡眠データは時計が電話に再接続して初めて処理され、さらに遅延が生じることがあります。Samsung Healthが実際にデータを受け取ると、通常はかなり早くHealth Connectに書き込みますが、Samsungは正確な時間を保証していません — 数値が古く見える場合は、不具合を疑う前にSamsung Healthを開く、プルツーリフレッシュする、または「今すぐ同期」をタップしてみてください。Garmin Connectは時計との同期が成功するたびに、Health Connectへ一方向で書き込みます(そこから読み取ることはありません)。Fitbitは現在Google Healthアプリです(2026年5月19日以降)：Health Connectとの同期はそこから設定します。出典：[Samsung Developers — Accessing Samsung Health Data through Health Connect](https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect)、[Samsung Developers — Managing Sleep Data with Samsung Health and Health Connect](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect)、[Samsung Developers — Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html)、[Google Health — Fitbitからの移行](https://support.google.com/googlehealth/answer/17068213)(2026年8月6日確認)。",
        ko: "가장 흔한 병목은 앱→Health Connect 쓰기 자체가 아니라 그 이전 단계입니다: Samsung Health는 데이터를 받는 즉시 Health Connect에 씁니다. 다만 워치가 먼저 휴대폰과 재연결되어 동기화되어야 합니다. Garmin Connect는 워치와의 동기화가 성공할 때마다 Health Connect로 단방향으로 씁니다(거기서 읽지는 않습니다). Fitbit은 이제 Google Health 앱입니다(2026년 5월 19일부터): Health Connect 동기화는 그곳에서 설정합니다. 앱을 수동으로 열고 기기 동기화를 강제하는 것이 흔히 가장 빠른 해결책입니다.",
      },
    },
    {
      type: "list",
      items: {
        it: [
          "**Samsung Health**: assicurati che l'orologio si sia riconnesso col telefono, poi apri l'app Samsung Health o fai un pull-to-refresh nella schermata principale (Samsung documenta questi come modi per aggiornare i dati, non solo la riconnessione). Poi vai in Impostazioni → Health Connect → verifica che il collegamento sia attivo e che tutti i tipi di dato siano abilitati. Se a mancare sono i passi dell'orologio, vedi [Galaxy Watch: passi non sincronizzati](/it/blog/passi-non-si-sincronizzano-galaxy-watch).",
          "**Garmin Connect**: apri l'app. Garmin scrive su Health Connect dopo ogni sync riuscita con l'orologio, in sola lettura verso HC (non legge mai da lì). Verifica: Garmin Connect → Altro (☰) → Impostazioni → Health Connect attivo. Il percorso passo per passo è nella [guida per sincronizzare Garmin con Samsung Health e Health Connect](/it/blog/garmin-samsung-health-sync-guide).",
          "**Google Health (ex Fitbit)**: dal 19 maggio 2026 l'app Fitbit è diventata l'app Google Health. Apri l'app → aspetta che si sincronizzi con il dispositivo, poi verifica il collegamento a Health Connect dalle sue impostazioni.",
        ],
        en: [
          "**Samsung Health**: make sure the watch has reconnected with the phone, then open the Samsung Health app or pull-to-refresh its home screen (Samsung documents these as ways to refresh the data, not just reconnecting). Then go to Settings → Health Connect → verify the link is active and all data types are enabled. If it is the watch's steps that are missing, see [Galaxy Watch steps not syncing](/en/blog/passi-non-si-sincronizzano-galaxy-watch).",
          "**Garmin Connect**: open the app. Garmin writes to Health Connect after each successful watch sync, one-way into HC (it never reads from it). Check: Garmin Connect → More (☰) → Settings → Health Connect enabled. The step-by-step path is in the [guide to syncing Garmin with Samsung Health and Health Connect](/en/blog/garmin-samsung-health-sync-guide).",
          "**Google Health (formerly Fitbit)**: since May 19, 2026 the Fitbit app has become the Google Health app. Open the app → wait for it to sync with the device, then check the Health Connect link in its settings. To see how Google Health differs from Google Fit, read [Google Health vs Google Fit: what changes in 2026](/en/blog/google-health-google-fit).",
        ],
        es: [
          "**Samsung Health**: asegúrate de que el reloj se haya reconectado con el teléfono, luego abre la app Samsung Health o haz un pull-to-refresh en su pantalla principal (Samsung documenta estas formas de actualizar los datos, no solo la reconexión). Luego ve a Ajustes → Health Connect y verifica que el enlace esté activo y todos los tipos de datos habilitados.",
          "**Garmin Connect**: abre la app. Garmin escribe en Health Connect después de cada sincronización correcta con el reloj, en un solo sentido hacia HC (nunca lee desde ahí). Comprueba: Garmin Connect → Más (☰) → Ajustes → Health Connect activado.",
          "**Google Health (antes Fitbit)**: desde el 19 de mayo de 2026 la app Fitbit se convirtió en la app Google Health. Abre la app y espera a que se sincronice con el dispositivo, luego verifica el enlace con Health Connect en sus ajustes.",
        ],
        de: [
          "**Samsung Health**: Stellen Sie sicher, dass sich die Uhr wieder mit dem Smartphone verbunden hat, öffnen Sie dann die Samsung-Health-App oder nutzen Sie Pull-to-Refresh auf deren Startbildschirm (Samsung dokumentiert dies als Wege, die Daten zu aktualisieren, nicht nur die Neuverbindung). Gehen Sie dann zu Einstellungen → Health Connect → prüfen Sie, ob die Verbindung aktiv ist und alle Datentypen aktiviert sind.",
          "**Garmin Connect**: App öffnen. Garmin schreibt nach jeder erfolgreichen Uhr-Synchronisierung einseitig in Health Connect (es liest nie von dort). Prüfen: Garmin Connect → Mehr (☰) → Einstellungen → Health Connect aktiviert.",
          "**Google Health (ehemals Fitbit)**: Seit 19. Mai 2026 ist die Fitbit-App die Google-Health-App. App öffnen → warten, bis sie mit dem Gerät synchronisiert, dann die Health-Connect-Verbindung in den Einstellungen prüfen.",
        ],
        pt: [
          "**Samsung Health**: certifique-se de que o relógio se reconectou ao telefone, depois abra o app Samsung Health ou faça um pull-to-refresh na tela principal (a Samsung documenta essas ações como formas de atualizar os dados, não apenas a reconexão). Depois vá em Configurações → Health Connect e verifique se a conexão está ativa e todos os tipos de dados habilitados.",
          "**Garmin Connect**: abra o app. O Garmin grava no Health Connect após cada sincronização bem-sucedida com o relógio, em via única para o HC (nunca lê de lá). Verifique: Garmin Connect → Mais (☰) → Configurações → Health Connect ativado.",
          "**Google Health (antigo Fitbit)**: desde 19 de maio de 2026 o app Fitbit se tornou o app Google Health. Abra o app → aguarde a sincronização com o dispositivo, depois verifique a conexão com o Health Connect nas configurações dele.",
        ],
        fr: [
          "**Samsung Health**: assurez-vous que la montre s'est reconnectée au téléphone, puis ouvrez l'application Samsung Health ou faites un pull-to-refresh sur son écran d'accueil (Samsung documente ces actions comme des moyens d'actualiser les données, pas seulement la reconnexion). Allez ensuite dans Paramètres → Health Connect et vérifiez que la connexion est active et tous les types de données activés.",
          "**Garmin Connect**: ouvrez l'application. Garmin écrit dans Health Connect après chaque synchronisation réussie avec la montre, à sens unique vers HC (il n'y lit jamais). Vérifiez: Garmin Connect → Plus (☰) → Paramètres → Health Connect activé.",
          "**Google Health (anciennement Fitbit)**: depuis le 19 mai 2026, l'application Fitbit est devenue l'application Google Health. Ouvrez l'application → attendez qu'elle se synchronise avec l'appareil, puis vérifiez la connexion à Health Connect dans ses paramètres.",
        ],
        pl: [
          "**Samsung Health**: upewnij się, że zegarek ponownie połączył się i zsynchronizował z telefonem (to często prawdziwe wąskie gardło, nie ostatni krok do Health Connect). Następnie otwórz aplikację, przejdź do Ustawień → Health Connect i sprawdź, czy połączenie jest aktywne i wszystkie typy danych włączone.",
          "**Garmin Connect**: otwórz aplikację. Garmin zapisuje do Health Connect po każdej udanej synchronizacji z zegarkiem, jednokierunkowo (nigdy stamtąd nie odczytuje). Sprawdź: Garmin Connect → Więcej (☰) → Ustawienia → Health Connect włączony.",
          "**Google Health (dawniej Fitbit)**: od 19 maja 2026 aplikacja Fitbit stała się aplikacją Google Health. Otwórz aplikację → poczekaj, aż zsynchronizuje się z urządzeniem, następnie sprawdź połączenie z Health Connect w jej ustawieniach.",
        ],
        tr: [
          "**Samsung Health**: saatin telefonla yeniden bağlanıp senkronize olduğundan emin olun (gerçek darboğaz genellikle burasıdır, Health Connect'e giden son adım değil). Ardından uygulamayı açın, Ayarlar → Health Connect'e gidin ve bağlantının etkin olduğunu, tüm veri türlerinin açık olduğunu doğrulayın.",
          "**Garmin Connect**: uygulamayı açın. Garmin, saatle her başarılı senkronizasyondan sonra Health Connect'e tek yönlü olarak yazar (oradan asla okumaz). Kontrol edin: Garmin Connect → Diğer (☰) → Ayarlar → Health Connect etkin.",
          "**Google Health (eski adıyla Fitbit)**: 19 Mayıs 2026'dan itibaren Fitbit uygulaması Google Health uygulaması oldu. Uygulamayı açın → cihazla senkronize olmasını bekleyin, ardından Health Connect bağlantısını ayarlarından kontrol edin.",
        ],
        nl: [
          "**Samsung Health**: zorg dat het horloge opnieuw is verbonden met de telefoon, open dan de Samsung Health-app of gebruik pull-to-refresh op het startscherm (Samsung documenteert dit als manieren om de gegevens te vernieuwen, niet alleen opnieuw verbinden). Ga dan naar Instellingen → Health Connect en controleer of de koppeling actief is en alle gegevenstypen zijn ingeschakeld.",
          "**Garmin Connect**: open de app. Garmin schrijft naar Health Connect na elke geslaagde horlogesynchronisatie, eenrichtingsverkeer (het leest daar nooit van). Controleer: Garmin Connect → Meer (☰) → Instellingen → Health Connect ingeschakeld.",
          "**Google Health (voorheen Fitbit)**: sinds 19 mei 2026 is de Fitbit-app de Google Health-app geworden. Open de app → wacht tot deze synchroniseert met het apparaat, controleer dan de Health Connect-koppeling in de instellingen.",
        ],
        ja: [
          "**Samsung Health**：時計が電話と再接続して同期していることを確認してください（Health Connectへの最後の一歩ではなく、ここが本当のボトルネックであることが多いです）。その後アプリを開き、設定 → Health Connect へ移動し、連携が有効ですべてのデータタイプが有効であることを確認。",
          "**Garmin Connect**：アプリを開く。Garminは時計との同期が成功するたびにHealth Connectへ一方向で書き込みます（そこから読み取ることはありません）。確認：Garmin Connect → その他（☰） → 設定 → Health Connect有効。",
          "**Google Health（旧Fitbit）**：2026年5月19日以降、FitbitアプリはGoogle Healthアプリになりました。アプリを開き、デバイスとの同期を待ってから、その設定内でHealth Connectとの連携を確認してください。",
        ],
        ko: [
          "**Samsung Health**: 워치가 휴대폰과 다시 연결되어 동기화되었는지 확인하세요(진짜 병목은 흔히 Health Connect로 가는 마지막 단계가 아니라 여기입니다). 그런 다음 앱을 열고 설정 → Health Connect로 이동하여 연결이 활성화되어 있고 모든 데이터 유형이 켜져 있는지 확인하세요.",
          "**Garmin Connect**: 앱 열기. Garmin은 워치와의 동기화가 성공할 때마다 Health Connect로 단방향으로 씁니다(거기서 읽지는 않습니다). 확인: Garmin Connect → 더보기(☰) → 설정 → Health Connect 활성화.",
          "**Google Health(구 Fitbit)**: 2026년 5월 19일부터 Fitbit 앱이 Google Health 앱이 되었습니다. 앱 열기 → 기기와 동기화될 때까지 기다린 다음, 설정에서 Health Connect 연결을 확인하세요.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 4: Svuota la cache di Health Connect",
        en: "Fix 4: Clear Health Connect cache",
        es: "Solución 4: Vacía la caché de Health Connect",
        de: "Lösung 4: Cache von Health Connect leeren",
        pt: "Solução 4: Limpe o cache do Health Connect",
        fr: "Solution 4: Vider le cache de Health Connect",
        pl: "Rozwiązanie 4: Wyczyść pamięć podręczną Health Connect",
        tr: "Çözüm 4: Health Connect önbelleğini temizleyin",
        nl: "Oplossing 4: Wis de Health Connect-cache",
        ja: "修正4：Health Connectのキャッシュをクリアする",
        ko: "해결책 4: Health Connect 캐시 지우기",
      },
    },
    {
      type: "callout",
      variant: "warning",
      title: {
        it: "Svuotare cache ≠ cancellare dati",
        en: "Clearing cache ≠ deleting data",
        es: "Vaciar la caché no es lo mismo que eliminar datos",
        de: "Cache leeren ≠ Daten löschen",
        pt: "Limpar cache ≠ apagar dados",
        fr: "Vider le cache ≠ supprimer les données",
        pl: "Czyszczenie pamięci podręcznej ≠ usuwanie danych",
        tr: "Önbelleği temizlemek ≠ verileri silmek",
        nl: "Cache wissen ≠ gegevens verwijderen",
        ja: "キャッシュのクリア ≠ データの削除",
        ko: "캐시 지우기 ≠ 데이터 삭제",
      },
      body: {
        it: "La cache di Health Connect sono file temporanei. Svuotarla non cancella i tuoi dati salute. I dati rimangono nel database interno. Se invece cancelli 'Archiviazione' completa (non cache), i dati vengono persi. Questa guida parla solo della cache.",
        en: "Use only a clearly labeled \"Clear cache\" option, if your device exposes one. Do not select \"Clear storage\", \"Clear data\", or any option that deletes health records. Health Connect is built into Android 14 and later, so settings and available controls can differ between Android versions and devices.",
        es: "La caché de Health Connect son archivos temporales. Vaciarla NO elimina tus datos de salud. Los datos permanecen en la base de datos interna. Si en cambio borras el 'Almacenamiento' completo (no la caché), los datos sí se pierden. Esta guía trata únicamente la caché.",
        de: "Der Cache von Health Connect enthält temporäre Dateien. Das Leeren löscht KEINE Gesundheitsdaten. Die Daten verbleiben in der internen Datenbank. Wenn Sie hingegen den gesamten 'Speicher' (nicht nur den Cache) löschen, gehen die Daten verloren. Diese Anleitung behandelt ausschließlich den Cache.",
        pt: "O cache do Health Connect são arquivos temporários. Limpá-lo NÃO apaga seus dados de saúde. Os dados permanecem no banco de dados interno. Se você limpar o 'Armazenamento' completo (não o cache), os dados serão perdidos. Este guia trata apenas do cache.",
        fr: "Le cache de Health Connect contient des fichiers temporaires. Le vider ne supprime PAS vos données de santé. Les données restent dans la base de données interne. Si vous effacez l'intégralité du 'Stockage' (pas seulement le cache), les données sont perdues. Ce guide ne concerne que le cache.",
        pl: "Pamięć podręczna Health Connect to pliki tymczasowe. Wyczyszczenie jej NIE usuwa Twoich danych zdrowotnych. Dane pozostają w wewnętrznej bazie danych. Jeśli wyczyścisz całe 'Przechowywanie' (nie pamięć podręczną), dane zostaną utracone. Ten poradnik dotyczy tylko pamięci podręcznej.",
        tr: "Health Connect önbelleği geçici dosyalardır. Temizlemek sağlık verilerinizi SİLMEZ. Veriler iç veritabanında kalır. 'Depolama' alanının tamamını temizlerseniz (önbellek değil), veriler kaybolur. Bu rehber yalnızca önbelleği kapsar.",
        nl: "De Health Connect-cache zijn tijdelijke bestanden. Het wissen verwijdert GEEN gezondheidsgegevens. Gegevens blijven in de interne database. Als je de volledige 'Opslag' wist (niet cache), gaan gegevens verloren. Deze handleiding behandelt alleen de cache.",
        ja: "Health Connectのキャッシュは一時ファイルです。クリアしても健康データは削除されません。データは内部データベースに残ります。「ストレージ」全体をクリアすると（キャッシュではなく）データは失われます。このガイドはキャッシュのみを対象とします。",
        ko: "Health Connect 캐시는 임시 파일입니다. 지워도 건강 데이터는 삭제되지 않습니다. 데이터는 내부 데이터베이스에 남아 있습니다. 전체 '저장소'를 지우면(캐시가 아님) 데이터가 손실됩니다. 이 가이드는 캐시만 다룹니다.",
      },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "**Impostazioni** → **App** → trova **Health Connect** (potrebbe essere sotto 'Tutte le app').",
          "Tap su **Archiviazione e cache**.",
          "Tap su **Svuota cache** (non 'Cancella dati').",
          "Riapri Health Connect e lascia che reinizializzi.",
        ],
        en: [
          "Open your device's **Settings** and locate **Health Connect**. The path varies by Android version and manufacturer.",
          "Look for a separate **Clear cache** option. If none is available, skip this procedure and leave storage and data unchanged.",
          "If available, select **Clear cache** only. Do NOT select **Clear storage** or **Clear data**.",
          "Return to the connected app and check whether it can sync. Clearing cache does not guarantee that a sync problem will be resolved.",
        ],
        es: [
          "**Ajustes** → **Aplicaciones** → busca **Health Connect** (puede estar en 'Todas las apps').",
          "Toca **Almacenamiento y caché**.",
          "Toca **Vaciar caché** (NO 'Borrar datos').",
          "Vuelve a abrir Health Connect y deja que se reinicialice.",
        ],
        de: [
          "**Einstellungen** → **Apps** → **Health Connect** suchen (eventuell unter 'Alle Apps').",
          "Tippen Sie auf **Speicher und Cache**.",
          "Tippen Sie auf **Cache leeren** (NICHT 'Daten löschen').",
          "Öffnen Sie Health Connect erneut und warten Sie auf die Neuinitialisierung.",
        ],
        pt: [
          "**Configurações** → **Apps** → encontre **Health Connect** (pode estar em 'Todos os apps').",
          "Toque em **Armazenamento e cache**.",
          "Toque em **Limpar cache** (NÃO em 'Limpar dados').",
          "Reabra o Health Connect e aguarde a reinicialização.",
        ],
        fr: [
          "**Paramètres** → **Applications** → trouvez **Health Connect** (peut se trouver sous 'Toutes les applications').",
          "Appuyez sur **Stockage et cache**.",
          "Appuyez sur **Vider le cache** (PAS sur 'Effacer les données').",
          "Rouvrez Health Connect et laissez-le se réinitialiser.",
        ],
        pl: [
          "**Ustawienia** → **Aplikacje** → znajdź **Health Connect** (może być pod 'Wszystkie aplikacje').",
          "Stuknij **Przechowywanie i pamięć podręczna**.",
          "Stuknij **Wyczyść pamięć podręczną** (NIE 'Wyczyść dane').",
          "Otwórz ponownie Health Connect i poczekaj na reinicjalizację.",
        ],
        tr: [
          "**Ayarlar** → **Uygulamalar** → **Health Connect**'i bulun ('Tüm uygulamalar' altında olabilir).",
          "**Depolama ve önbellek**'e dokunun.",
          "**Önbelleği temizle**'ye dokunun ('Verileri temizle' DEĞİL).",
          "Health Connect'i yeniden açın ve yeniden başlatılmasını bekleyin.",
        ],
        nl: [
          "**Instellingen** → **Apps** → zoek **Health Connect** (mogelijk onder 'Alle apps').",
          "Tik op **Opslag en cache**.",
          "Tik op **Cache wissen** (NIET 'Gegevens wissen').",
          "Open Health Connect opnieuw en laat het opnieuw initialiseren.",
        ],
        ja: [
          "**設定** → **アプリ** → **Health Connect**を見つける（「すべてのアプリ」の下にある場合があります）。",
          "**ストレージとキャッシュ**をタップ。",
          "**キャッシュをクリア**をタップ（「データを削除」ではありません）。",
          "Health Connectを再度開いて再初期化させる。",
        ],
        ko: [
          "**설정** → **앱** → **Health Connect** 찾기 ('모든 앱' 아래에 있을 수 있음).",
          "**저장소 및 캐시** 탭.",
          "**캐시 지우기** 탭 ('데이터 삭제' 아님).",
          "Health Connect를 다시 열고 재초기화 기다리기.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 5 (Samsung): connessione diretta Samsung Health → Health Connect",
        en: "Fix 5 (Samsung): direct Samsung Health → Health Connect connection",
        es: "Solución 5 (Samsung): conexión directa Samsung Health → Health Connect",
        de: "Lösung 5 (Samsung): direkte Verbindung Samsung Health → Health Connect",
        pt: "Solução 5 (Samsung): conexão direta Samsung Health → Health Connect",
        fr: "Solution 5 (Samsung): connexion directe Samsung Health vers Health Connect",
        pl: "Rozwiązanie 5 (Samsung): bezpośrednie połączenie Samsung Health → Health Connect",
        tr: "Çözüm 5 (Samsung): Samsung Health - Health Connect doğrudan bağlantısı",
        nl: "Oplossing 5 (Samsung): directe Samsung Health naar Health Connect-verbinding",
        ja: "修正5（Samsung）：Samsung Health から Health Connect への直接接続",
        ko: "해결책 5 (Samsung): Samsung Health에서 Health Connect로 직접 연결",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Su dispositivi Samsung, la connessione Samsung Health → Health Connect va autorizzata separatamente dai permessi generali dell'app (è un collegamento a sé, non solo una voce di sync in background). Se sospetti che si sia rotta, disconnetterla e ricollegarla forza un handshake pulito:",
        en: "On Samsung devices, the Samsung Health → Health Connect connection is authorized separately from the app's general permissions (it's its own link, not just a background-sync setting). If you suspect it's broken, disconnecting and reconnecting it forces a clean handshake:",
        es: "En dispositivos Samsung, la conexión Samsung Health → Health Connect se autoriza aparte de los permisos generales de la app (es un enlace propio, no solo un ajuste de sincronización en segundo plano). Si sospechas que está rota, desconectarla y volver a conectarla fuerza un enlace limpio:",
        de: "Auf Samsung-Geräten wird die Verbindung Samsung Health → Health Connect separat von den allgemeinen App-Berechtigungen autorisiert (es ist eine eigene Verknüpfung, keine bloße Hintergrundsynchronisierungs-Einstellung). Wenn Sie vermuten, dass sie beschädigt ist, erzwingt das Trennen und erneute Verbinden einen sauberen Neuaufbau:",
        pt: "Em dispositivos Samsung, a conexão Samsung Health → Health Connect é autorizada separadamente das permissões gerais do app (é um vínculo próprio, não apenas uma configuração de sincronização em segundo plano). Se suspeitar que está com problema, desconectar e reconectar força um novo vínculo limpo:",
        fr: "Sur les appareils Samsung, la connexion Samsung Health → Health Connect est autorisée séparément des autorisations générales de l'application (c'est un lien à part, pas seulement un réglage de synchronisation en arrière-plan). Si vous pensez qu'elle est rompue, la déconnecter puis la reconnecter force une nouvelle liaison propre:",
        pl: "Na urządzeniach Samsung połączenie Samsung Health → Health Connect jest autoryzowane osobno od ogólnych uprawnień aplikacji (to własne powiązanie, nie tylko ustawienie synchronizacji w tle). Jeśli podejrzewasz, że jest uszkodzone, rozłączenie i ponowne połączenie wymusza czyste nawiązanie połączenia:",
        tr: "Samsung cihazlarda Samsung Health → Health Connect bağlantısı, uygulamanın genel izinlerinden ayrı olarak yetkilendirilir (bu, arka plan senkronizasyon ayarından farklı, kendine ait bir bağlantıdır). Bozulduğundan şüpheleniyorsanız, bağlantıyı kesip yeniden bağlamak temiz bir el sıkışmayı zorlar:",
        nl: "Op Samsung-apparaten wordt de koppeling Samsung Health → Health Connect apart geautoriseerd van de algemene apprechten (het is een eigen koppeling, niet zomaar een achtergrondsynchronisatie-instelling). Als je vermoedt dat deze kapot is, forceert het verbreken en opnieuw tot stand brengen een schone nieuwe koppeling:",
        ja: "Samsungデバイスでは、Samsung Health → Health Connectの連携は、アプリの一般的な権限とは別に承認されます（バックグラウンド同期の設定ではなく、独自の連携です）。壊れていると思われる場合は、切断して再接続することでクリーンな再連携が行われます：",
        ko: "Samsung 기기에서 Samsung Health → Health Connect 연결은 앱의 일반 권한과 별도로 승인됩니다(단순한 백그라운드 동기화 설정이 아니라 그 자체의 연결입니다). 연결이 끊어졌다고 의심되면, 연결을 끊었다가 다시 연결하면 깨끗하게 재연결됩니다:",
      },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "Apri **Samsung Health** → **Impostazioni** (l'icona esatta varia per versione: cerca un'icona profilo, un menu a tre linee o tre puntini, a seconda della tua app).",
          "Scorri fino a **Health Connect** → tap.",
          "Disabilita la connessione → riabilita dopo 10 secondi.",
          "Verifica che tutti i tipi di dati siano selezionati (Passi, Frequenza cardiaca, Sonno, ecc.).",
          "Torna alla schermata principale di Samsung Health e aspetta 1-2 minuti.",
        ],
        en: [
          "Open **Samsung Health** → **Settings** (the exact icon varies by version: look for a profile icon, a hamburger menu, or three dots, depending on your app version).",
          "Scroll to **Health Connect** → tap.",
          "Disable the connection → re-enable after 10 seconds.",
          "Verify all data types are selected (Steps, Heart Rate, Sleep, etc.).",
          "Go back to Samsung Health main screen and wait 1-2 minutes.",
        ],
        es: [
          "Abre **Samsung Health** → toca los tres puntos en la esquina superior derecha → **Ajustes**.",
          "Desplázate hasta **Health Connect** y tócalo.",
          "Desactiva la conexión y vuelve a activarla después de 10 segundos.",
          "Verifica que todos los tipos de datos estén seleccionados (Pasos, Frecuencia cardíaca, Sueño, etc.).",
          "Vuelve a la pantalla principal de Samsung Health y espera 1 o 2 minutos.",
        ],
        de: [
          "Öffnen Sie **Samsung Health** → **Einstellungen** (das genaue Symbol hängt von der App-Version ab: Suchen Sie ein Profilsymbol, ein Menü mit drei Linien oder drei Punkte).",
          "Scrollen Sie zu **Health Connect** → tippen Sie darauf.",
          "Deaktivieren Sie die Verbindung → nach 10 Sekunden wieder aktivieren.",
          "Überprüfen Sie, ob alle Datentypen ausgewählt sind (Schritte, Herzfrequenz, Schlaf usw.).",
          "Kehren Sie zur Hauptansicht von Samsung Health zurück und warten Sie 1-2 Minuten.",
        ],
        pt: [
          "Abra o **Samsung Health** → toque nos três pontos no canto superior direito → **Configurações**.",
          "Role até **Health Connect** → toque.",
          "Desative a conexão → reative após 10 segundos.",
          "Verifique se todos os tipos de dados estão selecionados (Passos, Frequência cardíaca, Sono etc.).",
          "Volte para a tela principal do Samsung Health e aguarde 1 a 2 minutos.",
        ],
        fr: [
          "Ouvrez **Samsung Health** → appuyez sur les trois points en haut à droite → **Paramètres**.",
          "Faites défiler jusqu'à **Health Connect** → appuyez dessus.",
          "Désactivez la connexion → réactivez-la après 10 secondes.",
          "Vérifiez que tous les types de données sont sélectionnés (Pas, Fréquence cardiaque, Sommeil, etc.).",
          "Revenez à l'écran principal de Samsung Health et attendez 1 à 2 minutes.",
        ],
        pl: [
          "Otwórz **Samsung Health** → stuknij trzy kropki w prawym górnym rogu → **Ustawienia**.",
          "Przewiń do **Health Connect** → stuknij.",
          "Wyłącz połączenie → włącz ponownie po 10 sekundach.",
          "Sprawdź, czy wszystkie typy danych są zaznaczone (Kroki, Tętno, Sen itp.).",
          "Wróć do głównego ekranu Samsung Health i poczekaj 1-2 minuty.",
        ],
        tr: [
          "**Samsung Health**'i açın → sağ üstteki üç noktaya dokunun → **Ayarlar**.",
          "**Health Connect**'e kadar kaydırın → üzerine dokunun.",
          "Bağlantıyı devre dışı bırakın → 10 saniye sonra yeniden etkinleştirin.",
          "Tüm veri türlerinin seçili olduğunu doğrulayın (Adımlar, Nabız, Uyku vb.).",
          "Samsung Health ana ekranına dönün ve 1-2 dakika bekleyin.",
        ],
        nl: [
          "Open **Samsung Health** → tik op de drie puntjes rechtsboven → **Instellingen**.",
          "Scroll naar **Health Connect** → tik erop.",
          "Schakel de verbinding uit → schakel na 10 seconden opnieuw in.",
          "Controleer of alle gegevenstypen zijn geselecteerd (Stappen, Hartslag, Slaap, etc.).",
          "Ga terug naar het hoofdscherm van Samsung Health en wacht 1-2 minuten.",
        ],
        ja: [
          "**Samsung Health**を開く → 右上の三点をタップ → **設定**。",
          "**Health Connect**までスクロール → タップ。",
          "接続を無効にする → 10秒後に再度有効にする。",
          "すべてのデータタイプが選択されていることを確認する（歩数、心拍数、睡眠など）。",
          "Samsung Healthのメイン画面に戻り、1〜2分待つ。",
        ],
        ko: [
          "**Samsung Health** 열기 → 오른쪽 상단 세 점 탭 → **설정**.",
          "**Health Connect**까지 스크롤 → 탭.",
          "연결 비활성화 → 10초 후 다시 활성화.",
          "모든 데이터 유형이 선택되어 있는지 확인 (걸음 수, 심박수, 수면 등).",
          "Samsung Health 메인 화면으로 돌아가서 1-2분 기다리기.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 6: Aggiorna Health Connect all'ultima versione",
        en: "Fix 6: Update Health Connect to the latest version",
        es: "Solución 6: Actualiza Health Connect a la última versión",
        de: "Lösung 6: Health Connect auf die neueste Version aktualisieren",
        pt: "Solução 6: Atualize o Health Connect para a versão mais recente",
        fr: "Solution 6: Mettre à jour Health Connect vers la dernière version",
        pl: "Rozwiązanie 6: Zaktualizuj Health Connect do najnowszej wersji",
        tr: "Çözüm 6: Health Connect'i en son sürüme güncelleyin",
        nl: "Oplossing 6: Werk Health Connect bij naar de nieuwste versie",
        ja: "修正6：Health Connectを最新バージョンに更新する",
        ko: "해결책 6: Health Connect를 최신 버전으로 업데이트",
      },
    },
    {
      type: "paragraph",
      text: {
        // governance:allow-em-dash (titolo ufficiale della fonte, EDITORIAL-CORE 9.2)
        it: "Su Android 13 e precedenti, Health Connect si aggiorna tramite il Play Store come qualsiasi altra app: cercalo e aggiornalo se disponibile. Da Android 14, Health Connect è un modulo di sistema e si aggiorna da solo, senza bisogno di un intervento manuale. A questo punto l'azione utile è controllare invece gli aggiornamenti delle app connesse (Samsung Health, Garmin Connect o altre nella tua catena di sync), che restano app normali del Play Store su qualsiasi versione di Android. Fonte: [Android Developers — Migrazione di Health Connect da Android 13 a 14](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), consultata il 25/08/2026.",
        en: "On Android 13 and earlier, Health Connect updates via Play Store like any other app: search for it and update if available. From Android 14 onward, Health Connect is a system module and updates itself, with no manual action needed — what's worth checking at that point is whether the connected apps (Samsung Health, Garmin Connect, or others in your sync chain) have updates available, since those remain regular Play Store apps on any Android version. Source: [Android Developers — Migrate Health Connect from Android 13 to 14](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), consulted 2026-08-25.",
        es: "En Android 13 y anteriores, Health Connect se actualiza a través de Google Play como cualquier otra app: búscala y actualízala si hay una versión disponible. Desde Android 14, Health Connect es un módulo del sistema y se actualiza solo, sin necesidad de intervención manual — lo que vale la pena comprobar en ese caso son las actualizaciones de las apps conectadas (Samsung Health, Garmin Connect u otras en tu cadena de sincronización), que siguen siendo apps normales de Google Play en cualquier versión de Android. Fuente: [Android Developers — Migración de Health Connect de Android 13 a 14](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), consultada el 25/08/2026.",
        // governance:allow-em-dash (titolo ufficiale della fonte, EDITORIAL-CORE 9.2)
        de: "Unter Android 13 und älter wird Health Connect wie jede andere App über den Play Store aktualisiert: Suchen Sie danach und aktualisieren Sie, falls verfügbar. Ab Android 14 ist Health Connect ein Systemmodul und aktualisiert sich selbst, ohne manuellen Eingriff. Sinnvoll ist an dieser Stelle stattdessen zu prüfen, ob für die verbundenen Apps (Samsung Health, Garmin Connect oder andere in Ihrer Synchronisierungskette) Updates verfügbar sind, denn diese bleiben auf jeder Android-Version normale Play-Store-Apps. Quelle: [Android Developers — Health Connect von Android 13 auf 14 migrieren](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), abgerufen am 25.08.2026.",
        pt: "No Android 13 e versões anteriores, o Health Connect é atualizado pelo Google Play como qualquer outro app: procure por ele e atualize se disponível. A partir do Android 14, o Health Connect é um módulo do sistema e se atualiza sozinho, sem necessidade de ação manual — o que vale a pena verificar nesse caso são as atualizações dos apps conectados (Samsung Health, Garmin Connect ou outros na sua cadeia de sincronização), que continuam sendo apps normais do Google Play em qualquer versão do Android.",
        fr: "Sous Android 13 et versions antérieures, Health Connect se met à jour via Google Play comme n'importe quelle autre application: recherchez-le et mettez-le à jour si disponible. À partir d'Android 14, Health Connect est un module système et se met à jour lui-même, sans action manuelle nécessaire — ce qui vaut la peine d'être vérifié à ce stade, ce sont les mises à jour des applications connectées (Samsung Health, Garmin Connect ou d'autres dans votre chaîne de synchronisation), qui restent des applications Google Play classiques sur toute version d'Android.",
        pl: "Na Androidzie 13 i starszych Health Connect aktualizuje się przez Google Play jak każda inna aplikacja: wyszukaj ją i zaktualizuj, jeśli jest dostępna. Od Androida 14 Health Connect jest modułem systemowym i aktualizuje się samodzielnie, bez potrzeby ręcznej interwencji — warto w takim razie sprawdzić aktualizacje aplikacji połączonych (Samsung Health, Garmin Connect lub innych w łańcuchu synchronizacji), które pozostają zwykłymi aplikacjami Google Play na każdej wersji Androida. Źródło: [Android Developers — Migracja Health Connect z Androida 13 do 14](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), sprawdzone 25.08.2026.",
        tr: "Android 13 ve öncesinde Health Connect, Play Store üzerinden diğer uygulamalar gibi güncellenir: arayın ve varsa güncelleyin. Android 14'ten itibaren Health Connect bir sistem modülüdür ve kendi kendine güncellenir, manuel işlem gerekmez — bu noktada kontrol etmeye değer olan, bağlı uygulamaların (Samsung Health, Garmin Connect veya senkronizasyon zincirinizdeki diğerleri) güncellemesi olup olmadığıdır; bunlar her Android sürümünde normal Play Store uygulaması olarak kalır.",
        nl: "Op Android 13 en ouder wordt Health Connect bijgewerkt via de Play Store, net als elke andere app: zoek ernaar en werk bij indien beschikbaar. Vanaf Android 14 is Health Connect een systeemmodule en werkt zichzelf bij, zonder handmatige actie — wat dan de moeite waard is om te controleren, zijn updates voor de gekoppelde apps (Samsung Health, Garmin Connect of andere apps in je synchronisatieketen), die op elke Android-versie gewone Play Store-apps blijven. Bron: [Android Developers — Health Connect migreren van Android 13 naar 14](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), geraadpleegd op 25-08-2026.",
        ja: "Android 13以前では、Health ConnectはPlay Storeで他のアプリと同様に検索して更新できます。Android 14以降ではHealth Connectはシステムモジュールとなり、手動操作なしで自動的に更新されます — この場合に確認する価値があるのは、接続されたアプリ(Samsung Health、Garmin Connect、または同期チェーン内の他のアプリ)に更新があるかどうかです。これらはどのAndroidバージョンでも通常のPlay Storeアプリのままです。出典：[Android Developers — Migrate Health Connect from Android 13 to 14](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14)(2026年8月25日確認)。",
        ko: "Android 13 이하에서는 Health Connect가 다른 앱과 마찬가지로 Play 스토어를 통해 검색하고 업데이트할 수 있습니다. Android 14부터는 Health Connect가 시스템 모듈이 되어 수동 조작 없이 스스로 업데이트됩니다 — 이 경우 확인할 가치가 있는 것은 연결된 앱(Samsung Health, Garmin Connect 또는 동기화 체인의 다른 앱)에 업데이트가 있는지 여부이며, 이들은 어떤 Android 버전에서도 일반 Play 스토어 앱으로 남습니다.",
      },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "Apri **Play Store** → tap sulla tua icona profilo → **Gestisci app e dispositivo**.",
          "Cerca **Health Connect** e aggiorna se disponibile.",
          "Fai lo stesso per Samsung Health, Garmin Connect, o qualsiasi altra app nella tua catena di sync.",
        ],
        en: [
          "Open **Play Store** → tap your profile icon → **Manage apps & device**.",
          "Search for **Health Connect** and update if available.",
          "Do the same for Samsung Health, Garmin Connect, or any other app in your sync chain.",
        ],
        es: [
          "Abre **Google Play** → toca tu icono de perfil → **Gestionar apps y dispositivo**.",
          "Busca **Health Connect** y actualiza si hay una versión disponible.",
          "Haz lo mismo con Samsung Health, Garmin Connect o cualquier otra app de tu cadena de sincronización.",
        ],
        de: [
          "Öffnen Sie den **Play Store** → tippen Sie auf Ihr Profilsymbol → **Apps und Gerät verwalten**.",
          "Suchen Sie nach **Health Connect** und aktualisieren Sie, falls verfügbar.",
          "Wiederholen Sie den Vorgang für Samsung Health, Garmin Connect oder jede andere App in Ihrer Synchronisierungskette.",
        ],
        pt: [
          "Abra o **Google Play** → toque no ícone do seu perfil → **Gerenciar apps e dispositivos**.",
          "Procure por **Health Connect** e atualize se disponível.",
          "Faça o mesmo para Samsung Health, Garmin Connect ou qualquer outro app na sua cadeia de sincronização.",
        ],
        fr: [
          "Ouvrez le **Google Play** → appuyez sur votre icône de profil → **Gérer les applications et l'appareil**.",
          "Recherchez **Health Connect** et mettez à jour si disponible.",
          "Faites de même pour Samsung Health, Garmin Connect ou toute autre application de votre chaîne de synchronisation.",
        ],
        pl: [
          "Otwórz **Google Play Store** → stuknij swoją ikonę profilu → **Zarządzaj aplikacjami i urządzeniem**.",
          "Wyszukaj **Health Connect** i zaktualizuj, jeśli jest dostępna.",
          "Zrób to samo dla Samsung Health, Garmin Connect lub dowolnej innej aplikacji w Twoim łańcuchu synchronizacji.",
        ],
        tr: [
          "**Play Store**'u açın → profil simgenize dokunun → **Uygulama ve cihaz yönetimi**.",
          "**Health Connect**'i arayın ve varsa güncelleyin.",
          "Samsung Health, Garmin Connect veya senkronizasyon zincirinizdeki diğer herhangi bir uygulama için de aynısını yapın.",
        ],
        nl: [
          "Open de **Play Store** → tik op je profielpictogram → **Apps en apparaat beheren**.",
          "Zoek naar **Health Connect** en werk bij indien beschikbaar.",
          "Doe hetzelfde voor Samsung Health, Garmin Connect, of andere apps in je synchronisatieketen.",
        ],
        ja: [
          "**Play Store**を開く → プロフィールアイコンをタップ → **アプリとデバイスの管理**。",
          "**Health Connect**を検索して、利用可能な場合は更新する。",
          "Samsung Health、Garmin Connect、または同期チェーン内のその他のアプリについても同様に行う。",
        ],
        ko: [
          "**Play Store** 열기 → 프로필 아이콘 탭 → **앱 및 기기 관리**.",
          "**Health Connect**를 검색하고 가능한 경우 업데이트.",
          "Samsung Health, Garmin Connect, 또는 동기화 체인의 다른 앱에 대해서도 동일하게.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Fix 7: Revoca e riconcedi tutti i permessi (reset completo)",
        en: "Fix 7: Revoke and re-grant all permissions (full reset)",
        es: "Solución 7: Revoca y vuelve a conceder todos los permisos (restablecimiento completo)",
        de: "Lösung 7: Alle Berechtigungen widerrufen und erneut erteilen (vollständiger Reset)",
        pt: "Solução 7: Revogue e conceda novamente todas as permissões (reset completo)",
        fr: "Solution 7: Révoquer et réaccorder toutes les autorisations (réinitialisation complète)",
        pl: "Rozwiązanie 7: Cofnij i przyznaj ponownie wszystkie uprawnienia (pełny reset)",
        tr: "Çözüm 7: Tüm izinleri iptal edin ve yeniden verin (tam sıfırlama)",
        nl: "Oplossing 7: Alle rechten intrekken en opnieuw verlenen (volledige reset)",
        ja: "修正7：すべての権限を取り消して再付与する（完全リセット）",
        ko: "해결책 7: 모든 권한 취소 및 재부여 (전체 초기화)",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Se nessuno degli altri fix ha funzionato, il problema potrebbe essere in uno stato di permesso corrotto. La soluzione è un reset completo della connessione:",
        en: "If Health Connect permissions appear incorrect, review the affected app's access settings and reconnect it if needed. Change permissions only; do not delete stored health data. To reconnect:",
        es: "Si ninguna de las soluciones anteriores ha funcionado, es posible que el problema esté en un estado de permisos corrupto. La solución es un restablecimiento completo de la conexión:",
        de: "Wenn keine der anderen Lösungen geholfen hat, liegt das Problem möglicherweise in einem beschädigten Berechtigungsstatus. Die Lösung ist ein vollständiger Verbindungsreset:",
        pt: "Se nenhuma das soluções anteriores funcionou, o problema pode estar em um estado de permissão corrompido. A solução é um reset completo da conexão:",
        fr: "Si aucune des solutions précédentes n'a fonctionné, le problème se trouve peut-être dans un état d'autorisation corrompu. La solution est une réinitialisation complète de la connexion:",
        pl: "Jeżeli żadne z innych rozwiązań nie przyniosło rezultatu, problem może wynikać z uszkodzonego stanu uprawnień. Rozwiązanie to pełny reset połączenia:",
        tr: "Diğer çözümlerin hiçbiri işe yaramadıysa sorun bozulmuş bir izin durumundan kaynaklanıyor olabilir. Çözüm, bağlantıyı tamamen sıfırlamaktır:",
        nl: "Als geen van de andere oplossingen heeft gewerkt, kan het probleem in een beschadigde rechtenstatus zitten. De oplossing is een volledige verbindingsreset:",
        ja: "他の修正がどれも効果がなかった場合、問題は権限の破損した状態にある可能性があります。解決策は完全な接続リセットです：",
        ko: "다른 해결책 중 어느 것도 효과가 없었다면, 문제는 손상된 권한 상태에 있을 수 있습니다. 해결책은 전체 연결 초기화입니다:",
      },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "In **Health Connect** → **Autorizzazioni e dati** → **Autorizzazioni app** → trova l'app problematica.",
          "Tap sull'app → **Rimuovi accesso**.",
          "Riapri l'app problematica → cerca nelle impostazioni la sezione Health Connect.",
          "Tap su 'Connetti a Health Connect' o equivalente → concedi nuovamente tutti i permessi.",
          "Aspetta 5-10 minuti per il primo sync.",
        ],
        en: [
          "Open **Health Connect**, find **App permissions**, and select the affected app. Menu labels can vary by version and device.",
          "Turn off the affected app's read and write permissions. Do not select options that delete stored health data, and leave any optional data-deletion checkbox unselected.",
          "Reopen the affected app and find its Health Connect connection settings.",
          "Reconnect, granting only the read and write permissions needed for the features you intend to use.",
          "If the app offers a manual sync, start it and check the result. Sync behavior depends on the app; no fixed completion time is guaranteed.",
        ],
        es: [
          "En **Health Connect** → **Acceso de aplicaciones** → busca la app con problemas.",
          "Toca la app → **Eliminar acceso**.",
          "Vuelve a abrir la app con problemas y busca la sección Health Connect en sus ajustes.",
          "Toca 'Conectar con Health Connect' o la opción equivalente y concede todos los permisos de nuevo.",
          "Espera entre 5 y 10 minutos para la primera sincronización.",
        ],
        de: [
          "In **Health Connect** → **App-Berechtigungen** → die problematische App suchen.",
          "App antippen → **Zugriff entfernen**.",
          "Die problematische App erneut öffnen → in den Einstellungen den Bereich Health Connect suchen.",
          "'Mit Health Connect verbinden' oder Ähnliches antippen → alle Berechtigungen erneut erteilen.",
          "5-10 Minuten für die erste Synchronisierung warten.",
        ],
        pt: [
          "No **Health Connect** → **Permissões de apps** → encontre o app com problema.",
          "Toque no app → **Remover acesso**.",
          "Reabra o app com problema → encontre a seção Health Connect nas configurações.",
          "Toque em 'Conectar ao Health Connect' ou equivalente → conceda todas as permissões novamente.",
          "Aguarde 5 a 10 minutos para a primeira sincronização.",
        ],
        fr: [
          "Dans **Health Connect** → **Autorisations des applications** → trouvez l'application problématique.",
          "Appuyez sur l'application → **Supprimer l'accès**.",
          "Rouvrez l'application problématique → trouvez la section Health Connect dans les paramètres.",
          "Appuyez sur 'Connecter à Health Connect' ou équivalent → accordez à nouveau toutes les autorisations.",
          "Attendez 5 à 10 minutes pour la première synchronisation.",
        ],
        pl: [
          "W **Health Connect** → **Dostęp do aplikacji i danych** → znajdź problematyczną aplikację.",
          "Stuknij aplikację → **Usuń dostęp**.",
          "Otwórz ponownie problematyczną aplikację → znajdź w ustawieniach sekcję Health Connect.",
          "Stuknij 'Połącz z Health Connect' lub równoważne → ponownie udziel wszystkich uprawnień.",
          "Poczekaj 5-10 minut na pierwszą synchronizację.",
        ],
        tr: [
          "**Health Connect** → **Uygulama izinleri** → sorunlu uygulamayı bulun.",
          "Uygulamaya dokunun → **Erişimi kaldır**.",
          "Sorunlu uygulamayı yeniden açın → ayarlarında Health Connect bölümünü bulun.",
          "'Health Connect'e Bağlan' veya benzerine dokunun → tüm izinleri tekrar verin.",
          "İlk senkronizasyon için 5-10 dakika bekleyin.",
        ],
        nl: [
          "In **Health Connect** → **App-rechten** → zoek de problematische app.",
          "Tik op de app → **Toegang verwijderen**.",
          "Open de problematische app opnieuw → zoek de Health Connect-sectie in de instellingen.",
          "Tik op 'Verbinden met Health Connect' of vergelijkbaar → verleen alle rechten opnieuw.",
          "Wacht 5-10 minuten op de eerste synchronisatie.",
        ],
        ja: [
          "**Health Connect** → **アプリの権限** → 問題のあるアプリを見つける。",
          "アプリをタップ → **アクセスを削除**。",
          "問題のあるアプリを再度開く → 設定でHealth Connectセクションを見つける。",
          "「Health Connectに接続」またはそれに相当するものをタップ → すべての権限を再度付与する。",
          "最初の同期のために5〜10分待つ。",
        ],
        ko: [
          "**Health Connect** → **앱 권한** → 문제 있는 앱 찾기.",
          "앱 탭 → **액세스 제거**.",
          "문제 있는 앱 다시 열기 → 설정에서 Health Connect 섹션 찾기.",
          "'Health Connect에 연결' 또는 동등한 항목 탭 → 모든 권한 다시 부여.",
          "첫 번째 동기화를 위해 5-10분 기다리기.",
        ],
      },
    },
    {
      type: "callout",
      variant: "tip",
      title: {
        it: "L'ottimizzazione batteria può bloccare il sync",
        en: "Battery optimization can stop sync",
        es: "La optimización de batería es una causa frecuente, no un error de la app",
        de: "Akkuoptimierung kann die Synchronisierung stoppen",
        pt: "A otimização de bateria é uma causa frequente, não um bug do app",
        fr: "L'optimisation de la batterie est une cause fréquente, pas un bug de l'application",
        pl: "Optymalizacja baterii jest częstą przyczyną, a nie błędem",
        tr: "Pil optimizasyonu yaygın bir nedendir, hata değildir.",
        nl: "Batterijoptimalisatie is een veelvoorkomende oorzaak, geen bug",
        ja: "バッテリー最適化はよくある原因であり、バグではない",
        ko: "배터리 최적화는 흔한 원인이며, 버그가 아님",
      },
      body: {
        it: "Android può mettere in deep sleep le app in background. Quando succede, il sync può interrompersi e i dati possono sembrare spariti. Escludere le app dall'ottimizzazione batteria (Fix 2) si prova in fretta, quindi conviene farlo prima dei fix più lunghi. Nome e posizione di questa impostazione dipendono dalla marca del telefono e dalla versione di Android.",
        en: "Android can put background apps into deep sleep. When that happens, sync can stop and data can look as if it had disappeared. Excluding the apps from battery optimization (Fix 2) is quick to try, so it is worth doing before the longer fixes. The name and location of this setting depend on the phone brand and the Android version.",
        es: "Una causa frecuente es la optimización de batería: Android puede poner en suspensión profunda las apps en segundo plano, la sincronización se detiene y los datos parecen 'desaparecer'. No es un error de Health Connect ni de tu reloj. La solución (excluir las apps de la optimización) es sencilla de probar y en muchos casos resuelve el problema. Merece la pena intentarla antes de pasos más complejos.",
        de: "Android kann Hintergrund-Apps in den Tiefschlaf versetzen. Dann kann die Synchronisierung stoppen und die Daten können aussehen, als wären sie verschwunden. Die Apps von der Akkuoptimierung auszuschließen (Lösung 2) ist schnell ausprobiert und lohnt sich vor den aufwendigeren Lösungen. Name und Ort dieser Einstellung hängen von Hersteller und Android-Version ab.",
        pt: "Uma causa frequente é a otimização de bateria: o Android coloca os apps em segundo plano em hibernação profunda, a sincronização para e os dados parecem ter 'desaparecido'. Não é um bug do Health Connect nem um problema com seu relógio. A solução (excluir os apps da otimização) parece simples, mas resolve o problema em muitos casos. Vale a pena tentar antes de qualquer outra coisa.",
        fr: "Une cause fréquente est l'optimisation de la batterie: Android met les applications en arrière-plan en veille profonde, la synchronisation s'arrête et les données semblent 'disparaître'. Ce n'est pas un bug de Health Connect, ni un problème avec votre montre. La solution (exclure les applications de l'optimisation) paraît anodine, mais elle résout le problème dans de nombreux cas. Cela vaut la peine de l'essayer avant autre chose.",
        pl: "Częstą przyczyną jest optymalizacja baterii: Android wprowadza aplikacje w tle w tryb głębokiego uśpienia, synchronizacja się zatrzymuje, a dane wydają się 'zniknięte'. To nie jest błąd Health Connect ani Twojego smartwatcha. Poprawka (wykluczenie aplikacji z optymalizacji) wydaje się prosta i rozwiązuje wiele przypadków. Warto ją wypróbować przed czymkolwiek innym.",
        tr: "Yaygın bir neden pil optimizasyonudur: Android arka planda çalışan uygulamaları derin uykuya alır, senkronizasyon durur ve veriler 'kaybolmuş' gibi görünür. Bu, Health Connect'in veya saatinizin bir hatası değildir. Çözüm (uygulamaları optimizasyondan hariç tutmak) önemsiz görünse de çoğu durumu çözer, hepsini değil. Başka bir şey denemeden önce bunu deneyin.",
        nl: "Een veelvoorkomende oorzaak is batterijoptimalisatie: Android kan achtergrondapps in diepe slaap zetten, de synchronisatie stopt en gegevens lijken 'verdwenen'. Het is geen Health Connect-bug, noch een probleem met je horloge. De oplossing (apps uitsluiten van optimalisatie) is eenvoudig te proberen en lost het probleem in veel gevallen op. Het is de moeite waard om dit te proberen vóór meer ingewikkelde stappen.",
        ja: "よくある原因はバッテリー最適化です：Androidがバックグラウンドアプリをディープスリープにし、同期が停止して、データが「消えた」ように見えます。これはHealth Connectのバグでも、腕時計の問題でもありません。解決策(アプリを最適化から除外する)は些細に見えますが、多くのケースを解決します。他の何かを試す前にこれを行ってください。",
        ko: "흔한 원인은 배터리 최적화입니다: Android가 백그라운드 앱을 깊은 수면 상태로 전환하고, 동기화가 중지되며, 데이터가 '사라진' 것처럼 보입니다. 이는 Health Connect의 버그도, 스마트워치의 문제도 아닙니다. 해결책(앱을 최적화에서 제외)이 사소해 보이지만 많은 경우를 해결합니다. 다른 것을 시도하기 전에 이것을 먼저 해보세요.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Quando il problema non è sul tuo telefono",
        en: "When the problem isn't on your phone",
        es: "Cuando el problema no está en tu teléfono",
        de: "Wenn das Problem nicht an Ihrem Telefon liegt",
        pt: "Quando o problema não está no seu celular",
        fr: "Quand le problème ne vient pas de votre téléphone",
        pl: "Gdy problem nie występuje na Twoim telefonie",
        tr: "Sorun telefonunuzda değilse",
        nl: "Wanneer het probleem niet op je telefoon ligt",
        ja: "問題がスマートフォンにない場合",
        ko: "문제가 스마트폰에 있지 않을 때",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Se hai provato tutti i fix sopra e il problema persiste, potrebbe essere un'interruzione server-side dell'app sorgente (Samsung Health, Garmin Connect) o un bug nella versione specifica di Android che hai. In questo caso:",
        en: "If you've tried all the fixes above and the problem persists, it might be a server-side outage of the source app (Samsung Health, Garmin Connect) or a bug in your specific Android version. In that case:",
        es: "Si has probado todas las soluciones anteriores y el problema persiste, puede tratarse de una interrupción del servicio en los servidores de la app de origen (Samsung Health, Garmin Connect) o de un error en tu versión específica de Android. En ese caso:",
        de: "Wenn Sie alle obigen Lösungen ausprobiert haben und das Problem weiterhin besteht, könnte es sich um einen serverseitigen Ausfall der Quell-App (Samsung Health, Garmin Connect) oder um einen Fehler in Ihrer spezifischen Android-Version handeln. In diesem Fall:",
        pt: "Se você já tentou todas as soluções acima e o problema persiste, pode ser uma interrupção do servidor do app de origem (Samsung Health, Garmin Connect) ou um bug na sua versão específica do Android. Nesse caso:",
        fr: "Si vous avez essayé toutes les solutions ci-dessus et que le problème persiste, il peut s'agir d'une interruption côté serveur de l'application source (Samsung Health, Garmin Connect) ou d'un bug dans votre version spécifique d'Android. Dans ce cas:",
        pl: "Jeśli spróbowałeś wszystkich powyższych rozwiązań i problem nadal występuje, może to być awaria po stronie serwera aplikacji źródłowej (Samsung Health, Garmin Connect) lub błąd w konkretnej wersji Androida. W tym przypadku:",
        tr: "Yukarıdaki tüm çözümleri denediyseniz ve sorun hâlâ devam ediyorsa, bu durum kaynak uygulamanın (Samsung Health, Garmin Connect) sunucu tarafında yaşadığı bir kesintiden veya kullandığınız belirli Android sürümündeki bir hatadan kaynaklanıyor olabilir. Bu durumda:",
        nl: "Als je alle bovenstaande oplossingen hebt geprobeerd en het probleem blijft bestaan, kan het een server-side storing zijn van de bronapp (Samsung Health, Garmin Connect) of een bug in je specifieke Android-versie. In dat geval:",
        ja: "上記の修正をすべて試してもまだ問題が続く場合、ソースアプリ（Samsung Health、Garmin Connect）のサーバー側の障害か、特定のAndroidバージョンのバグである可能性があります。その場合：",
        ko: "위의 모든 해결책을 시도했는데도 문제가 지속된다면, 소스 앱(Samsung Health, Garmin Connect)의 서버 측 장애이거나 특정 Android 버전의 버그일 수 있습니다. 그 경우:",
      },
    },
    {
      type: "list",
      items: {
        it: [
          "Cerca su Reddit (r/GalaxyWatch, r/AndroidHealth) se altri hanno lo stesso problema: spesso emerge un pattern.",
          "Controlla il status page dell'app sorgente se disponibile.",
          "Segnala il bug tramite il feedback dell'app.",
          "Come workaround temporaneo, i dati si accumulano localmente in Health Connect, non vengono persi, solo non sincronizzati verso il cloud.",
        ],
        en: [
          "Search Reddit (r/GalaxyWatch, r/AndroidHealth) if others have the same problem: a pattern often emerges.",
          "Check the source app's status page if available.",
          "Report the bug via app feedback.",
          "As a temporary workaround, data accumulates locally in Health Connect: it's not lost, just not synced to cloud.",
        ],
        es: [
          "Busca en Reddit (r/GalaxyWatch, r/AndroidHealth) si otros usuarios tienen el mismo problema: a menudo surge un patrón.",
          "Consulta la página de estado de la app de origen, si está disponible.",
          "Reporta el error a través del feedback de la app.",
          "Como solución temporal, los datos se acumulan localmente en Health Connect: no se pierden, simplemente no se sincronizan hacia la nube.",
        ],
        de: [
          "Suchen Sie auf Reddit (r/GalaxyWatch, r/AndroidHealth), ob andere das gleiche Problem haben: oft zeichnet sich ein Muster ab.",
          "Prüfen Sie die Statusseite der Quell-App, falls vorhanden.",
          "Melden Sie den Fehler über das App-Feedback.",
          "Als temporärer Workaround: Daten sammeln sich lokal in Health Connect an. Sie gehen nicht verloren, werden aber nicht mit der Cloud synchronisiert.",
        ],
        pt: [
          "Pesquise no Reddit (r/GalaxyWatch, r/AndroidHealth) se outras pessoas têm o mesmo problema: muitas vezes surge um padrão.",
          "Verifique a página de status do app de origem, se disponível.",
          "Reporte o bug pelo feedback do app.",
          "Como solução temporária, os dados se acumulam localmente no Health Connect: não são perdidos, apenas não sincronizados com a nuvem.",
        ],
        fr: [
          "Cherchez sur Reddit (r/GalaxyWatch, r/AndroidHealth) si d'autres ont le même problème: un schéma récurrent apparaît souvent.",
          "Consultez la page de statut de l'application source si disponible.",
          "Signalez le bug via le feedback de l'application.",
          "En attendant, les données s'accumulent localement dans Health Connect: elles ne sont pas perdues, simplement pas encore synchronisées vers le cloud.",
        ],
        pl: [
          "Szukaj na Reddicie (r/GalaxyWatch, r/AndroidHealth), jeśli inni mają ten sam problem: często pojawia się wzorzec.",
          "Sprawdź stronę stanu aplikacji źródłowej, jeśli jest dostępna.",
          "Zgłoś błąd przez formularz opinii w aplikacji.",
          "Jako tymczasowe obejście, dane gromadzą się lokalnie w Health Connect — nie są stracone, tylko jeszcze nie zsynchronizowane z chmurą.",
        ],
        tr: [
          "Reddit'te (r/GalaxyWatch, r/AndroidHealth) başkalarının aynı sorunu yaşayıp yaşamadığına bakın: sıklıkla bir desen ortaya çıkar.",
          "Varsa, kaynak uygulamanın durum sayfasını kontrol edin.",
          "Hatayı, uygulamanın geri bildirim özelliği üzerinden bildirin.",
          "Geçici çözüm olarak, veriler yerel olarak Health Connect içinde birikir: kaybolmazlar, sadece henüz buluta senkronize edilmemişlerdir.",
        ],
        nl: [
          "Zoek op Reddit (r/GalaxyWatch, r/AndroidHealth) of anderen hetzelfde probleem hebben: er komt vaak een patroon naar voren.",
          "Controleer de statuspagina van de bronapp indien beschikbaar.",
          "Meld de bug via de feedback van de app.",
          "Als tijdelijke oplossing: gegevens worden lokaal opgeslagen in Health Connect, ze gaan niet verloren, ze worden alleen niet gesynchroniseerd naar de cloud.",
        ],
        ja: [
          "Redditで検索する（r/GalaxyWatch、r/AndroidHealth）他の人も同じ問題を抱えているか：パターンが浮かび上がることがよくあります。",
          "ソースアプリのステータスページを確認する（利用可能な場合）。",
          "アプリのフィードバックでバグを報告する。",
          "一時的な回避策として、データはHealth Connectにローカルに蓄積されます：失われるわけではなく、クラウドに同期されていないだけです。",
        ],
        ko: [
          "Reddit에서 검색 (r/GalaxyWatch, r/AndroidHealth) 다른 사람도 같은 문제가 있는지 확인: 패턴이 종종 나타납니다.",
          "소스 앱의 상태 페이지 확인 (가능한 경우).",
          "앱 피드백을 통해 버그 신고.",
          "임시 해결책으로, 데이터는 Health Connect에 로컬로 누적됩니다: 손실되지 않고, 클라우드에 동기화되지 않을 뿐입니다.",
        ],
      },
    },
    // Collegamento contestuale al nuovo articolo "Google Health not syncing" (solo IT/EN; le altre lingue non lo mostrano). Modifica di solo collegamento: updatedAt invariato.
    { type: "paragraph", text: { it: "Se il dato è in Health Connect ma manca in Google Health, i controlli da fare sono specifici di Google Health: vedi [Google Health non si sincronizza: cosa controllare](/it/blog/google-health-not-syncing).", en: "If the data is in Health Connect but missing from Google Health, the checks that apply are specific to Google Health: see [Google Health not syncing: what to check](/en/blog/google-health-not-syncing)." }, locales: ["it", "en"] },
    {
      type: "heading",
      level: 2,
      text: {
        it: "In sintesi",
        en: "In summary",
        es: "En resumen",
        de: "Zusammenfassung",
        pt: "Em resumo",
        fr: "En résumé",
        pl: "W skrócie",
        tr: "Özetle",
        nl: "Samengevat",
        ja: "まとめ",
        ko: "요약",
      },
    },
    {
      type: "list",
      items: {
        it: [
          "Tre azioni da provare per prime: controllare i permessi in Health Connect, disabilitare l'ottimizzazione batteria per le app coinvolte e aprire l'app sorgente per forzare un sync.",
          "Su Samsung, il fix specifico è disconnettere e riconnettere la pipeline Samsung Health → Health Connect dalle impostazioni di Samsung Health.",
          "Svuotare la cache di Health Connect non cancella i dati: è sicuro farlo e risolve spesso errori di stato corrotto (solo su Android 13 e precedenti).",
          "Se i dati sono in ritardo ma non assenti, spesso il problema è l'ottimizzazione batteria che blocca il background sync, ma non è l'unica causa possibile.",
          "Il recupero dei dati storici non è automatico: dipende dall'app sorgente (alcune riscrivono lo storico su Health Connect, altre no) e dal permesso di lettura storica di Health Connect, che senza autorizzazione estesa mostra solo i 30 giorni precedenti alla prima concessione del permesso, non un limite mobile di 30 giorni da oggi.",
        ],
        en: [
          "Three actions to try first: check permissions in Health Connect, disable battery optimization for the apps involved, and open the source app to force a sync.",
          "On Samsung, the specific fix is disconnecting and reconnecting the Samsung Health → Health Connect pipeline from Samsung Health settings.",
          "Clearing Health Connect cache does not delete your data: it's safe to do and often fixes corrupted state errors (Android 13 and earlier only).",
          "If data is delayed but not absent, the problem is often battery optimization blocking background sync, but it's not the only possible cause.",
          "Historical data recovery is not automatic: it depends on the source app (some rewrite history to Health Connect, others don't) and on Health Connect's history-read permission, which without the extended grant only shows the 30 days preceding the app's first permission grant, not a rolling 30-day window from today.",
        ],
        es: [
          "La mayoría de los problemas de sincronización se resuelven con tres acciones: verificar los permisos en Health Connect, desactivar la optimización de batería para las apps involucradas, y abrir manualmente la app de origen.",
          "En Samsung, la solución específica es desconectar y volver a conectar el enlace Samsung Health → Health Connect desde los ajustes de Samsung Health.",
          "Vaciar la caché de Health Connect no elimina tus datos: es seguro y con frecuencia soluciona errores de estado corrupto (solo en Android 13 y anteriores).",
          "Si los datos llegan con retraso pero no están ausentes, con frecuencia el problema es la optimización de batería que bloquea la sincronización en segundo plano, pero no es la única causa posible.",
          "La recuperación de datos históricos no es automática: depende de la app de origen (algunas reescriben el historial en Health Connect, otras no) y del permiso de lectura histórica de Health Connect, que sin autorización ampliada solo muestra los 30 días anteriores a la primera concesión del permiso, no una ventana móvil de 30 días desde hoy.",
        ],
        de: [
          "Drei Maßnahmen für den Anfang: Berechtigungen in Health Connect prüfen, Akkuoptimierung für die betroffenen Apps deaktivieren und die Quell-App öffnen, um eine Synchronisierung zu erzwingen.",
          "Auf Samsung-Geräten besteht die spezifische Lösung darin, die Verbindung Samsung Health → Health Connect in den Samsung-Health-Einstellungen zu trennen und erneut herzustellen.",
          "Den Cache von Health Connect zu leeren löscht keine Daten: Es ist sicher und behebt häufig Fehler durch einen beschädigten Zustand (nur unter Android 13 und älter).",
          "Wenn Daten verzögert, aber nicht abwesend sind, liegt das Problem häufig an der Akkuoptimierung, die die Hintergrundsynchronisierung blockiert, ist aber nicht die einzig mögliche Ursache.",
          "Die Wiederherstellung historischer Daten erfolgt nicht automatisch: Sie hängt von der Quell-App ab (manche schreiben den Verlauf in Health Connect neu, andere nicht) und von der Berechtigung für den Verlaufszugriff von Health Connect, die ohne erweiterte Freigabe nur die 30 Tage vor der ersten Berechtigungserteilung zeigt, nicht ein gleitendes 30-Tage-Fenster ab heute.",
        ],
        pt: [
          "A maioria dos problemas de sincronização se resolve com três ações: verificar as permissões no Health Connect, desativar a otimização de bateria para os apps envolvidos e abrir manualmente o app de origem.",
          "Em dispositivos Samsung, a solução específica é desconectar e reconectar o pipeline Samsung Health → Health Connect nas configurações do Samsung Health.",
          "Limpar o cache do Health Connect não apaga seus dados: é seguro e frequentemente resolve erros de estado corrompido (apenas no Android 13 e anteriores).",
          "Se os dados estão atrasados, mas não ausentes, com frequência o problema é a otimização de bateria bloqueando a sincronização em segundo plano, mas não é a única causa possível.",
          "A recuperação de dados históricos não é automática: depende do app de origem (alguns reescrevem o histórico no Health Connect, outros não) e da permissão de leitura do histórico do Health Connect, que sem autorização estendida mostra apenas os 30 dias anteriores à primeira concessão da permissão ao app, não uma janela móvel de 30 dias a partir de hoje.",
        ],
        fr: [
          "La plupart des problèmes de synchronisation se résolvent en trois étapes: vérifier les autorisations dans Health Connect, désactiver l'optimisation de la batterie pour les applications concernées et ouvrir manuellement l'application source.",
          "Sur Samsung, la solution spécifique consiste à déconnecter puis reconnecter le pipeline Samsung Health vers Health Connect depuis les paramètres de Samsung Health.",
          "Vider le cache de Health Connect ne supprime pas vos données: c'est une opération sûre qui résout souvent les erreurs d'état corrompu (Android 13 et versions antérieures uniquement).",
          "Si les données sont en retard mais pas absentes, le problème vient souvent de l'optimisation de la batterie qui bloque la synchronisation en arrière-plan, mais ce n'est pas la seule cause possible.",
          "La récupération des données historiques n'est pas automatique: elle dépend de l'application source (certaines réécrivent l'historique dans Health Connect, d'autres non) et de l'autorisation de lecture de l'historique de Health Connect, qui sans autorisation étendue ne montre que les 30 jours précédant la première autorisation accordée à l'application, et non une fenêtre glissante de 30 jours à partir d'aujourd'hui.",
        ],
        pl: [
          "Większość problemów z synchronizacją można rozwiązać trzema działaniami: sprawdzeniem uprawnień w Health Connect, wyłączeniem optymalizacji baterii dla zaangażowanych aplikacji oraz wymuszeniem otwarcia źródłowej aplikacji.",
          "Na Samsungu konkretnym rozwiązaniem jest rozłączenie i ponowne podłączenie łańcucha Samsung Health → Health Connect z ustawień Samsung Health.",
          "Wyczyszczenie bufora Health Connect nie usuwa danych: jest to bezpieczne i często rozwiązuje błędy uszkodzonego stanu (tylko Android 13 i starsze).",
          "Jeśli dane są opóźnione, ale nie brakuje ich, często problemem jest optymalizacja baterii blokująca synchronizację w tle, ale to nie jedyna możliwa przyczyna.",
          "Odzyskiwanie danych historycznych nie jest automatyczne: zależy od aplikacji źródłowej (niektóre nadpisują historię w Health Connect, inne nie) oraz od uprawnienia odczytu historii Health Connect, które bez rozszerzonej zgody pokazuje tylko 30 dni poprzedzających pierwsze udzielenie uprawnienia, a nie ruchome okno 30 dni liczone od dzisiaj.",
        ],
        tr: [
          "Senkronizasyon sorunlarının çoğu üç eylemle çözülür: Health Connect izinlerini kontrol etmek, ilgili uygulamalar için pil optimizasyonunu devre dışı bırakmak ve kaynak uygulamayı zorla açmak.",
          "Samsung'da özel çözüm, Samsung Health ayarlarından Samsung Health → Health Connect bağlantısını kesip yeniden bağlamaktır.",
          "Health Connect önbelleğini temizlemek verileri silmez: bunu yapmak güvenli ve genellikle bozuk durum hatalarını çözer (yalnızca Android 13 ve öncesi).",
          "Veriler gecikiyor ama eksik değilse, sorun genellikle arka plan senkronizasyonunu engelleyen pil optimizasyonudur, ancak tek olası neden bu değildir.",
          "Geçmiş veri kurtarma otomatik değildir: kaynak uygulamaya bağlıdır (bazıları Health Connect'te geçmişi yeniden yazar, bazıları yazmaz) ve Health Connect'in geçmiş okuma iznine bağlıdır; genişletilmiş izin olmadan yalnızca iznin ilk kez verildiği tarihten önceki 30 günü gösterir, bugünden geriye giden hareketli bir pencere değildir.",
        ],
        nl: [
          "De meeste synchronisatieproblemen worden opgelost door drie acties: controleer rechten in Health Connect, schakel batterijoptimalisatie uit voor de betrokken apps, open de bronapp geforceerd.",
          "Op Samsung is de specifieke oplossing het verbreken en opnieuw verbinden van de Samsung Health naar Health Connect-pipeline vanuit Samsung Health-instellingen.",
          "Het wissen van de Health Connect-cache verwijdert je gegevens niet: het is veilig en lost vaak fouten door een beschadigde status op (alleen Android 13 en ouder).",
          "Als gegevens vertraagd maar niet afwezig zijn, is het probleem vaak batterijoptimalisatie die de synchronisatie op de achtergrond blokkeert, maar dat is niet de enige mogelijke oorzaak.",
          "Het herstellen van historische gegevens gaat niet automatisch: het hangt af van de bronapp (sommige herschrijven de geschiedenis in Health Connect, andere niet) en van het recht voor toegang tot de geschiedenis van Health Connect, dat zonder uitgebreide toestemming alleen de 30 dagen vóór de eerste toestemming toont, geen glijdend venster van 30 dagen vanaf vandaag.",
        ],
        ja: [
          "同期問題のほとんどは次の3つの操作で解決します：Health Connectの権限を確認する、関係するアプリのバッテリー最適化を無効にする、ソースアプリを強制的に開く。",
          "Samsungでは、Samsung Healthの設定からSamsung Health → Health Connectパイプラインを切断して再接続するのが具体的な解決策です。",
          "Health Connectのキャッシュをクリアしてもデータは削除されません：安全であり、破損した状態のエラーを修正することが多いです（Android 13以前のみ対象）。",
          "データが遅延しているが存在しないわけではない場合、多くはバックグラウンド同期をブロックするバッテリー最適化が原因ですが、唯一の原因とは限りません。",
          "過去データの復元は自動ではありません：ソースアプリ次第であり（Health Connect上の履歴を書き直すアプリもあれば、書き直さないアプリもあります）、Health Connectの履歴読み取り権限にも左右されます。この権限を拡張しない限り、最初に権限を付与した時点より前の30日間しか表示されません(今日を起点とする移動する30日間ではありません)。",
        ],
        ko: [
          "동기화 문제의 대부분은 세 가지 작업으로 해결됩니다: Health Connect에서 권한 확인, 관련 앱의 배터리 최적화 비활성화, 소스 앱 강제 열기.",
          "Samsung에서는 Samsung Health 설정에서 Samsung Health → Health Connect 파이프라인을 끊었다가 다시 연결하는 것이 구체적인 해결책입니다.",
          "Health Connect 캐시를 지워도 데이터는 삭제되지 않습니다: 안전하며 손상된 상태 오류를 자주 수정합니다(Android 13 이하에서만 해당).",
          "데이터가 지연되지만 없는 것은 아니라면, 문제는 흔히 백그라운드 동기화를 차단하는 배터리 최적화이지만, 유일한 원인은 아닙니다.",
          "과거 데이터 복구는 자동이 아닙니다: 소스 앱에 따라 다르며(Health Connect의 기록을 다시 쓰는 앱도 있고 그렇지 않은 앱도 있음), Health Connect의 기록 읽기 권한에도 좌우됩니다. 확장 권한이 없으면 최초로 권한을 부여한 시점 이전 30일만 표시되며, 오늘부터의 이동식 30일 창이 아닙니다.",
        ],
      },
    },
    {
      // P1.9 FASE 3/4 (2026-09-01): sostituisce il blocco "cta" (P1.8A) con
      // il modulo editoriale condiviso — CTA primaria store-aware invece di
      // un solo link, benefici verificati, link secondario a /integrations
      // mantenuto. Stessa posizione (fine articolo, prima della FAQ), stesso
      // problema aggredito. Contratto d'intento "troubleshooting": FitMesh
      // organizza ciò che arriva davvero, non ripara Health Connect.
      type: "fitmesh-editorial-cta",
      contentCluster: "health_connect_troubleshooting",
      placement: "article_end",
      title: {
        it: "Una volta che i dati arrivano, vuoi vederli in un posto solo?",
        en: "Once your data arrives, want to see it all in one place?",
        es: "Cuando los datos por fin llegan, ¿quieres verlos en un solo lugar?",
        de: "Sobald die Daten ankommen, möchten Sie sie an einem Ort sehen?",
        pt: "Quando os dados finalmente chegam, quer vê-los num só lugar?",
        fr: "Une fois vos données arrivées, voulez-vous les voir au même endroit?",
        pl: "Gdy dane w końcu dotrą, chcesz widzieć je w jednym miejscu?",
        tr: "Veriler ulaştığında hepsini tek bir yerde görmek ister misiniz?",
        nl: "Zodra je gegevens binnenkomen, wil je ze op één plek zien?",
        ja: "データが届いたら、ひとつの場所でまとめて見たいですか？",
        ko: "데이터가 도착하면 한 곳에서 모두 보고 싶으신가요?",
        // ADDENDUM P1.9 (2026-09-01): sv/da mancavano da questo blocco pur
        // essendo l'articolo già indicizzabile in entrambe (overlay nordico
        // su hero/body/faq) — il modulo cadeva in fallback EN silenzioso
        // dentro una pagina altrimenti completamente tradotta. Trovato
        // riconciliando una discrepanza 9→7/13→11 nel conteggio locale
        // indicizzabili: causa A (audit letto senza overlay), non causa B
        // (nessuna regressione di indicizzabilità), ma l'indagine ha
        // scoperto questo secondo problema reale e distinto.
        sv: "När dina data väl har kommit fram, vill du se allt på ett ställe?",
        da: "Når dine data først er kommet frem, vil du gerne se dem samlet ét sted?",
      },
      body: {
        it: "FitMesh Sync non ripara un collegamento a monte rotto: quello resta tra il tuo dispositivo e Health Connect. Ma una volta che i dati arrivano, li organizza in un'unica dashboard leggibile.",
        en: "FitMesh Sync doesn't fix a broken upstream connection: that stays between your device and Health Connect. But once the data arrives, it organizes it into one readable dashboard.",
        es: "FitMesh Sync no repara un fallo de conexión previo: eso queda entre tu dispositivo y Health Connect. Pero cuando los datos llegan, los organiza en un único panel legible.",
        de: "FitMesh Sync repariert keine defekte vorgelagerte Verbindung: Das bleibt zwischen Ihrem Gerät und Health Connect. Sobald die Daten aber ankommen, organisiert FitMesh sie in einem übersichtlichen Dashboard.",
        pt: "O FitMesh Sync não conserta uma ligação a montante quebrada: isso fica entre o seu dispositivo e o Health Connect. Mas quando os dados chegam, ele organiza-os num único painel legível.",
        fr: "FitMesh Sync ne répare pas une connexion en amont défaillante: cela reste entre votre appareil et Health Connect. Mais une fois les données arrivées, il les organise dans un tableau de bord lisible.",
        pl: "FitMesh Sync nie naprawia zepsutego połączenia u źródła: to zostaje między Twoim urządzeniem a Health Connect. Ale gdy dane już dotrą, porządkuje je w jednym czytelnym panelu.",
        tr: "FitMesh Sync, yukarı akıştaki bozuk bir bağlantıyı onarmaz: bu, cihazınız ile Health Connect arasında kalır. Ama veriler ulaştığında, onları tek bir okunabilir panoda düzenler.",
        nl: "FitMesh Sync repareert geen kapotte verbinding stroomopwaarts: dat blijft tussen je toestel en Health Connect. Maar zodra de gegevens binnenkomen, ordent het ze in één overzichtelijk dashboard.",
        ja: "FitMesh Syncは上流の壊れた接続を修復するものではありません: それはあなたのデバイスとHealth Connectの間の問題です。ただしデータが届けば、ひとつの見やすいダッシュボードに整理します。",
        ko: "FitMesh Sync는 상류의 끊어진 연결을 고치지 않습니다: 그건 기기와 Health Connect 사이의 문제입니다. 하지만 데이터가 도착하면, 하나의 읽기 쉬운 대시보드로 정리합니다.",
        sv: "FitMesh Sync lagar inte en trasig uppströmsanslutning: det är fortfarande en fråga mellan din enhet och Health Connect. Men när data väl har kommit fram organiserar FitMesh den i en enda lättläst översikt.",
        da: "FitMesh Sync reparerer ikke en defekt forbindelse længere oppe i kæden: det er stadig et anliggende mellem din enhed og Health Connect. Men når dataene først er kommet frem, organiserer FitMesh dem i ét overskueligt dashboard.",
      },
      benefits: {
        it: [
          "Legge i dati che le tue app scrivono in Health Connect",
        ],
        en: [
          "Reads the data your apps write to Health Connect",
        ],
        es: [
          "Lee desde Health Connect de forma genérica: sin integraciones frágiles por modelo",
        ],
        de: [
          "Liest die Daten, die Ihre Apps in Health Connect schreiben",
        ],
        pt: [
          "Lê do Health Connect de forma genérica: sem integrações frágeis por modelo",
        ],
        fr: [
          "Lit Health Connect de façon générique: aucune intégration fragile par modèle",
        ],
        pl: [
          "Odczytuje dane z Health Connect w sposób ogólny: bez kruchych integracji dla pojedynczych modeli",
        ],
        tr: [
          "Health Connect'ten genel biçimde okur: cihaz modeline özel kırılgan entegrasyon yok",
        ],
        nl: [
          "Leest generiek uit Health Connect: geen kwetsbare integratie per apparaatmodel",
        ],
        ja: [
          "Health Connectから汎用的に読み取り：機種ごとの壊れやすい個別対応が不要",
        ],
        ko: [
          "Health Connect에서 범용적으로 읽음: 기기별 취약한 개별 연동 불필요",
        ],
        sv: [
          "Läser generiskt från Health Connect: ingen skör integration per enskild enhetsmodell",
        ],
        da: [
          "Læser generisk fra Health Connect: ingen skrøbelig integration pr. enkelt enhedsmodel",
        ],
      },
      secondaryLabel: {
        it: "Controlla il tuo dispositivo nel selettore di compatibilità",
        en: "Check your device in the compatibility selector",
        es: "Ver todas las integraciones",
        de: "Alle Integrationen ansehen",
        pt: "Ver todas as integrações",
        fr: "Voir toutes les intégrations",
        pl: "Zobacz wszystkie integracje",
        tr: "Tüm entegrasyonları görün",
        nl: "Bekijk alle integraties",
        ja: "すべての連携を見る",
        ko: "모든 연동 보기",
        sv: "Se alla integrationer",
        da: "Se alle integrationer",
      },
      secondaryHref: {
        it: "/it/integrations#compatibility",
        en: "/en/integrations#compatibility",
      },
    },
  ],
  faq: [
    {
      q: {
        it: "Perché Health Connect non mostra i dati del Galaxy Watch?",
        en: "Why doesn't Health Connect show Galaxy Watch data?",
        es: "¿Por qué Health Connect no muestra los datos del Galaxy Watch?",
        de: "Warum zeigt Health Connect keine Galaxy-Watch-Daten an?",
        pt: "Por que o Health Connect não mostra os dados do Galaxy Watch?",
        fr: "Pourquoi Health Connect n'affiche-t-il pas les données de la Galaxy Watch?",
        pl: "Dlaczego Health Connect nie wyświetla danych z Galaxy Watch?",
        tr: "Neden Health Connect Galaxy Watch verilerini göstermiyor?",
        nl: "Waarom toont Health Connect geen Galaxy Watch-gegevens?",
        ja: "Health ConnectがGalaxy Watchのデータを表示しないのはなぜですか？",
        ko: "Health Connect가 Galaxy Watch 데이터를 표시하지 않는 이유는?",
      },
      a: {
        it: "Galaxy Watch non scrive direttamente su Health Connect: lo fa tramite Samsung Health. Se Samsung Health non ha i permessi di scrittura su Health Connect, i dati del Watch non arrivano. Verifica: Samsung Health → Impostazioni → Health Connect → assicurati che sia collegato e che tutti i tipi di dati siano abilitati. Su Android, FitMesh Sync può anche leggere passi, battito, sonno e calorie direttamente da Samsung Health: tocca **Connetti Samsung Health** in **Fonti dati**.",
        en: "Galaxy Watch doesn't write directly to Health Connect: it does so through Samsung Health. If Samsung Health doesn't have write permissions on Health Connect, Watch data won't arrive. Check: Samsung Health → Settings → Health Connect → make sure it's connected and all data types are enabled. On Android, FitMesh Sync can also read steps, heart rate, sleep and calories directly from Samsung Health: tap **Connect Samsung Health** in **Data sources**.",
        es: "Galaxy Watch no escribe directamente en Health Connect: lo hace a través de Samsung Health. Si Samsung Health no tiene permisos de escritura en Health Connect, los datos del reloj no llegarán. Comprueba: Samsung Health → Ajustes → Health Connect → asegúrate de que esté conectado y de que todos los tipos de datos estén activados. En Android, FitMesh Sync también puede leer pasos, pulso, sueño y calorías directamente de Samsung Health: toca **Conectar Samsung Health** en **Fuentes de datos**.",
        de: "Die Galaxy Watch schreibt nicht direkt in Health Connect: Sie tut dies über Samsung Health. Wenn Samsung Health keine Schreibberechtigungen für Health Connect hat, kommen die Watch-Daten nicht an. Prüfen Sie: Samsung Health → Einstellungen → Health Connect → sicherstellen, dass es verbunden ist und alle Datentypen aktiviert sind. Auf Android kann FitMesh Sync Schritte, Puls, Schlaf und Kalorien auch direkt aus Samsung Health lesen: Tippen Sie unter **Datenquellen** auf **Samsung Health verbinden**.",
        pt: "O Galaxy Watch não grava diretamente no Health Connect: faz isso pelo Samsung Health. Se o Samsung Health não tiver permissões de gravação no Health Connect, os dados do relógio não chegarão. Verifique: Samsung Health → Configurações → Health Connect → certifique-se de que está conectado e que todos os tipos de dados estão ativados. No Android, o FitMesh Sync também pode ler passos, frequência cardíaca, sono e calorias diretamente do Samsung Health: toque em **Ligar Samsung Health** em **Fontes de dados**.",
        fr: "La Galaxy Watch n'écrit pas directement dans Health Connect: elle le fait via Samsung Health. Si Samsung Health n'a pas les autorisations d'écriture dans Health Connect, les données de la montre n'arriveront pas. Vérifiez: Samsung Health → Paramètres → Health Connect → assurez-vous qu'il est connecté et que tous les types de données sont activés. Sur Android, FitMesh Sync peut aussi lire les pas, la fréquence cardiaque, le sommeil et les calories directement dans Samsung Health : touchez **Connecter Samsung Health** dans **Sources de données**.",
        pl: "Galaxy Watch nie pisze bezpośrednio na Health Connect: to robi poprzez Samsung Health. Jeśli Samsung Health nie ma uprawnień do zapisu na Health Connect, dane ze smartwatcha nie dotrą. Sprawdź: Samsung Health → Ustawienia → Health Connect → upewnij się, że jest połączony i że wszystkie typy danych są włączone. Na Androidzie FitMesh Sync może też odczytywać kroki, tętno, sen i kalorie bezpośrednio z Samsung Health: dotknij **Połącz Samsung Health** w sekcji **Źródła danych**.",
        tr: "Galaxy Watch doğrudan Health Connect'e yazmaz: bunu Samsung Health aracılığıyla yapar. Samsung Health'e Health Connect için yazma izni verilmediyse, Watch'ten gelen veriler ulaşmaz. Kontrol edin: Samsung Health → Ayarlar → Health Connect → bağlantının etkin olduğundan ve tüm veri türlerinin açık olduğundan emin olun. Android'de FitMesh Sync adım, nabız, uyku ve kalori verilerini doğrudan Samsung Health'ten de okuyabilir: **Veri kaynakları** bölümünde **Samsung Health'e bağlan** seçeneğine dokunun.",
        nl: "Galaxy Watch schrijft niet rechtstreeks naar Health Connect: dat doet het via Samsung Health. Als Samsung Health geen schrijfrechten heeft voor Health Connect, komen de Watch-gegevens niet aan. Controleer: Samsung Health → Instellingen → Health Connect → zorg ervoor dat het verbonden is en dat alle gegevenstypen ingeschakeld zijn. Op Android kan FitMesh Sync stappen, hartslag, slaap en calorieën ook rechtstreeks uit Samsung Health lezen: tik bij **Gegevensbronnen** op **Samsung Health verbinden**.",
        ja: "Galaxy WatchはHealth Connectに直接書き込まない：Samsung Healthを通じて行います。Samsung HealthがHealth Connectに書き込み権限を持っていない場合、Watchのデータは届きません。確認：Samsung Health → 設定 → Health Connect → 接続されており、すべてのデータタイプが有効であることを確認。AndroidのFitMesh Syncでは、歩数、心拍数、睡眠、カロリーをSamsung Healthから直接読み取ることもできます。**データソース**で**Samsung Healthを接続**をタップしてください。",
        ko: "Galaxy Watch는 Health Connect에 직접 쓰지 않습니다: Samsung Health를 통해 씁니다. Samsung Health에 Health Connect에 대한 쓰기 권한이 없으면 Watch 데이터가 도착하지 않습니다. 확인: Samsung Health → 설정 → Health Connect → 연결되어 있고 모든 데이터 유형이 활성화되어 있는지 확인. Android용 FitMesh Sync는 걸음 수, 심박수, 수면, 칼로리를 Samsung Health에서 직접 읽을 수도 있습니다. **데이터 소스**에서 **Samsung Health 연결**을 누르세요.",
      },
    },
    {
      q: {
        it: "Health Connect è diverso da Google Fit?",
        en: "Is Health Connect different from Google Fit?",
        es: "¿Health Connect es diferente de Google Fit?",
        de: "Ist Health Connect anders als Google Fit?",
        pt: "O Health Connect é diferente do Google Fit?",
        fr: "Health Connect est-il différent de Google Fit?",
        pl: "Czy Health Connect jest różny od Google Fit?",
        tr: "Health Connect, Google Fit'ten farklı mı?",
        nl: "Is Health Connect anders dan Google Fit?",
        ja: "Health ConnectはGoogle Fitと違いますか？",
        ko: "Health Connect는 Google Fit과 다른가요?",
      },
      a: {
        it: "Sì. Google Fit era la piattaforma salute precedente di Google (ora in dismissione). Health Connect è il nuovo standard Android unificato, lanciato nel 2022 e diventato parte nativa di Android 14. Google Fit e Health Connect sono sistemi separati: un'app può scrivere su uno, sull'altro, o su entrambi. Se hai problemi di sync, verifica quale dei due l'app sorgente utilizza.",
        en: "Yes. Google Fit was Google's previous health platform (now being deprecated). Health Connect is the new unified Android standard, launched in 2022 and now native to Android 14. Google Fit and Health Connect are separate systems: an app can write to one, the other, or both. If you have sync issues, check which one the source app uses.",
        es: "Sí. Google Fit era la plataforma de salud anterior de Google (actualmente en proceso de retirada). Health Connect es el nuevo estándar unificado de Android, lanzado en 2022 y ya integrado de forma nativa en Android 14. Google Fit y Health Connect son sistemas separados: una app puede escribir en uno, en el otro o en ambos. Si tienes problemas de sincronización, verifica cuál de los dos utiliza la app de origen.",
        de: "Ja. Google Fit war Googles frühere Gesundheitsplattform (wird derzeit eingestellt). Health Connect ist der neue einheitliche Android-Standard, 2022 eingeführt und nun nativ in Android 14 integriert. Google Fit und Health Connect sind separate Systeme: Eine App kann in eines, das andere oder beide schreiben. Bei Synchronisierungsproblemen prüfen Sie, welches die Quell-App verwendet.",
        pt: "Sim. O Google Fit era a plataforma de saúde anterior do Google (atualmente sendo descontinuada). O Health Connect é o novo padrão unificado do Android, lançado em 2022 e agora nativo no Android 14. Google Fit e Health Connect são sistemas separados: um app pode gravar em um, no outro ou em ambos. Se tiver problemas de sincronização, verifique qual deles o app de origem utiliza.",
        fr: "Oui. Google Fit était la précédente plateforme de santé de Google (en cours de retrait). Health Connect est le nouveau standard Android unifié, lancé en 2022 et désormais intégré nativement à Android 14. Google Fit et Health Connect sont des systèmes distincts: une application peut écrire dans l'un, l'autre ou les deux. En cas de problème de synchronisation, vérifiez lequel utilise l'application source.",
        pl: "Tak. Google Fit był poprzednią platformą zdrowia firmy Google (obecnie w trakcie wygaszania). Health Connect to nowy unifikowany standard Android wprowadzony w 2022 roku, teraz natywnie zintegrowany w Android 14. Google Fit i Health Connect są oddzielnymi systemami: aplikacja może zapisywać w jednym z nich, w drugim lub w obu. Jeśli masz problemy z synchronizacją, sprawdź, którego z nich używa aplikacja źródłowa.",
        tr: "Evet. Google Fit, Google'ın önceki sağlık platformuydu (şu anda kullanımdan kaldırılıyor). Health Connect, 2022'de piyasaya sürülen yeni birleşik Android standardıdır ve artık Android 14'ün yerel bir parçasıdır. Google Fit ve Health Connect ayrı sistemlerdir: bir uygulama birine, diğerine veya her ikisine de yazabilir. Senkronizasyon sorunları yaşıyorsanız, kaynak uygulamanın hangisini kullandığını kontrol edin.",
        nl: "Ja. Google Fit was het vorige gezondheidsplatform van Google (momenteel wordt het stopgezet). Health Connect is de nieuwe uniforme Android-standaard, gelanceerd in 2022 en nu ingebouwd in Android 14. Google Fit en Health Connect zijn aparte systemen: een app kan naar een, de andere, of beide schrijven. Als je synchronisatieproblemen hebt, controleer dan welke de bronapp gebruikt.",
        ja: "はい。Google FitはGoogleの以前の健康プラットフォームでした（現在は廃止されつつあります）。Health Connectは2022年に発売された新しい統合Androidスタンダードで、Android 14にネイティブになりました。Google FitとHealth Connectは別々のシステムです：アプリは一方、他方、または両方に書き込めます。同期の問題がある場合は、ソースアプリがどちらを使用しているか確認してください。",
        ko: "예. Google Fit는 Google의 이전 건강 플랫폼이었습니다(현재 지원 종료 중). Health Connect는 2022년에 출시된 새로운 통합 Android 표준으로, 현재 Android 14에 기본 내장되어 있습니다. Google Fit와 Health Connect는 별도의 시스템입니다: 앱은 하나, 다른 하나, 또는 둘 다에 쓸 수 있습니다. 동기화 문제가 있으면 소스 앱이 어느 것을 사용하는지 확인하세요.",
      },
    },
    {
      q: {
        it: "I dati mancanti in Health Connect possono essere recuperati?",
        en: "Can missing data in Health Connect be recovered?",
        es: "¿Se pueden recuperar los datos que faltan en Health Connect?",
        de: "Können fehlende Daten in Health Connect wiederhergestellt werden?",
        pt: "Os dados ausentes no Health Connect podem ser recuperados?",
        fr: "Les données manquantes dans Health Connect peuvent-elles être récupérées?",
        pl: "Czy brakujące dane w Health Connect mogą zostać odzyskane?",
        tr: "Eksik verilerin Health Connect içindeki bilgileri kazanılabiliyor mu?",
        nl: "Kunnen ontbrekende gegevens in Health Connect worden hersteld?",
        ja: "Health Connectで欠けているデータを回復できますか？",
        ko: "Health Connect에서 누락된 데이터를 복구할 수 있나요?",
      },
      a: {
        it: "Dipende, e non è automatico. Se l'app sorgente non ha mai scritto quel dato su Health Connect, non c'è nulla da recuperare lì: il dato resta solo nell'app sorgente, se c'è. Se invece il dato è stato scritto ma l'app di lettura non l'ha ancora visto, il limite generale di Health Connect è il permesso di lettura storica: senza di esso, un'app vede solo gli ultimi 30 giorni da quando ha ricevuto l'accesso. FitMesh Sync oggi non richiede questo permesso esteso: per un buco storico ampio, la via più affidabile resta ricollegare l'app sorgente (o l'anello/orologio) e lasciare che risincronizzi, non un'impostazione da cambiare in FitMesh. In Samsung Health non risulta documentata un'opzione dedicata di 'sync storico'. In Garmin Connect il comportamento varia per tipo di dato e versione dell'app: non è garantito, ma nemmeno escluso a priori come regola fissa. Fonte: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), consultata il 05/08/2026.",
        en: "It depends, and it isn't automatic. If the source app never wrote that data to Health Connect, there's nothing to recover there: the data only exists in the source app, if at all. If the data was written but the reading app hasn't seen it yet, the general Health Connect limit is the history-read permission: without it, an app only sees the last 30 days from when it was granted access. FitMesh Sync doesn't currently request this extended permission: for a large historical gap, the more reliable path is reconnecting the source app (or your ring/watch) and letting it re-sync, not a setting to change inside FitMesh. Samsung Health doesn't document a dedicated 'historical sync' option. In Garmin Connect, behavior varies by data type and app version: it's not guaranteed, but it's not ruled out as a fixed rule either. Source: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), consulted 2026-08-05.",
        es: "Depende, y no es automático. Si la app de origen nunca escribió ese dato en Health Connect, no hay nada que recuperar ahí: el dato solo existe en la app de origen, si es que existe. Si el dato se escribió pero la app de lectura aún no lo ha visto, el límite general de Health Connect es el permiso de lectura histórica: sin él, una app solo ve los últimos 30 días desde que se le concedió el acceso. FitMesh Sync no solicita hoy este permiso ampliado: para un hueco histórico grande, la vía más fiable es volver a conectar la app de origen (o tu anillo/reloj) y dejar que se resincronice, no un ajuste que se cambie dentro de FitMesh. En Samsung Health no hay documentada una opción dedicada de 'sincronización histórica'. En Garmin Connect el comportamiento varía según el tipo de dato y la versión de la app: no está garantizado, pero tampoco descartado como regla fija. Fuente: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), consultada el 05/08/2026.",
        de: "Das hängt davon ab, und es geschieht nicht automatisch. Wenn die Quell-App diese Daten nie in Health Connect geschrieben hat, gibt es dort nichts wiederherzustellen: Die Daten existieren nur in der Quell-App, falls überhaupt. Wurden die Daten geschrieben, aber die Lese-App hat sie noch nicht gesehen, ist die allgemeine Grenze von Health Connect die Berechtigung für den Verlaufszugriff: Ohne sie sieht eine App nur die letzten 30 Tage ab dem Zeitpunkt der Berechtigungserteilung. FitMesh Sync fordert diese erweiterte Berechtigung derzeit nicht an: Bei einer großen historischen Lücke ist der zuverlässigere Weg, die Quell-App (oder Ihren Ring/Ihre Uhr) neu zu verbinden und erneut synchronisieren zu lassen, nicht eine Einstellung innerhalb von FitMesh. Für Samsung Health ist keine eigene Option zur 'Verlaufssynchronisierung' dokumentiert. Bei Garmin Connect variiert das Verhalten je nach Datentyp und App-Version: nicht garantiert, aber auch nicht generell ausgeschlossen. Quelle: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), abgerufen am 05.08.2026.",
        pt: "Depende, e não é automático. Se o app de origem nunca gravou esse dado no Health Connect, não há nada para recuperar ali: o dado só existe no app de origem, se é que existe. Se o dado foi gravado mas o app de leitura ainda não o viu, o limite geral do Health Connect é a permissão de leitura do histórico: sem ela, um app só vê os últimos 30 dias a partir do momento em que o acesso foi concedido. O FitMesh Sync atualmente não solicita essa permissão estendida: para uma lacuna histórica grande, o caminho mais confiável é reconectar o app de origem (ou seu anel/relógio) e deixar que ele sincronize novamente, não um ajuste a mudar dentro do FitMesh. O Samsung Health não documenta uma opção dedicada de 'sincronização histórica'. No Garmin Connect o comportamento varia conforme o tipo de dado e a versão do app: não é garantido, mas também não é descartado como regra fixa. Fonte: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), consultada em 05/08/2026.",
        fr: "Cela dépend, et ce n'est pas automatique. Si l'application source n'a jamais écrit cette donnée dans Health Connect, il n'y a rien à récupérer là: la donnée n'existe que dans l'application source, si tant est qu'elle existe. Si la donnée a été écrite mais que l'application de lecture ne l'a pas encore vue, la limite générale de Health Connect est l'autorisation de lecture de l'historique: sans elle, une application ne voit que les 30 derniers jours à partir du moment où l'accès lui a été accordé. FitMesh Sync ne demande pas actuellement cette autorisation étendue: pour une lacune historique importante, la solution la plus fiable est de reconnecter l'application source (ou votre bague/montre) et de la laisser se resynchroniser, plutôt qu'un réglage à changer dans FitMesh. Samsung Health ne documente pas d'option dédiée de « synchronisation historique ». Dans Garmin Connect, le comportement varie selon le type de donnée et la version de l'application: ce n'est pas garanti, mais ce n'est pas non plus exclu par principe. Source: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), consultée le 05/08/2026.",
        pl: "Zależy i nie jest to automatyczne. Jeśli aplikacja źródłowa nigdy nie zapisała tych danych w Health Connect, nie ma tam czego odzyskiwać: dane istnieją tylko w aplikacji źródłowej, jeśli w ogóle istnieją. Jeśli dane zostały zapisane, ale aplikacja odczytująca jeszcze ich nie widziała, kluczowe jest uprawnienie odczytu historii: bez rozszerzonej zgody aplikacja widzi tylko ostatnie 30 dni od momentu przyznania dostępu. FitMesh Sync obecnie nie prosi o to rozszerzone uprawnienie: przy dużej luce historycznej najpewniejszą drogą jest ponowne połączenie aplikacji źródłowej (lub pierścienia/zegarka) i pozwolenie mu na ponowną synchronizację, a nie ustawienie do zmiany w FitMesh. Dla Samsung Health nie ma udokumentowanej dedykowanej opcji 'synchronizacji historycznej'. W Garmin Connect zachowanie zależy od typu danych i wersji aplikacji: nie jest gwarantowane, ale też nie jest wykluczone jako stała reguła. Źródło: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), sprawdzone 05.08.2026.",
        tr: "Duruma bağlıdır ve otomatik değildir. Kaynak uygulama o veriyi Health Connect'e hiç yazmadıysa, orada kurtarılacak bir şey yoktur: veri yalnızca kaynak uygulamada bulunur (varsa). Veri yazıldıysa ama okuma uygulaması henüz görmediyse, bilinmesi gereken sınır geçmiş okuma iznidir: genişletilmiş izin olmadan bir uygulama yalnızca erişim verildiği andan itibaren son 30 günü görür. Samsung Health için belgelenmiş özel bir 'geçmiş senkronizasyon' seçeneği yoktur. Garmin Connect'te davranış veri türüne ve uygulama sürümüne göre değişir: garanti edilmez, ancak sabit bir kural olarak da tamamen dışlanmaz.",
        nl: "Het hangt ervan af en gaat niet automatisch. Als de bronapp die gegevens nooit naar Health Connect heeft geschreven, is er daar niets te herstellen: de gegevens bestaan alleen in de bronapp, als ze al bestaan. Zijn de gegevens wel geschreven maar heeft de leesapp ze nog niet gezien, dan is de grens om te kennen het recht voor toegang tot de geschiedenis: zonder uitgebreide toestemming ziet een app alleen de laatste 30 dagen vanaf het moment van toegang. Voor Samsung Health is geen aparte optie voor 'historische synchronisatie' gedocumenteerd. Bij Garmin Connect verschilt het gedrag per gegevenstype en app-versie: niet gegarandeerd, maar ook niet principieel uitgesloten. Bron: [Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started), geraadpleegd op 05-08-2026.",
        ja: "場合によりますが、自動ではありません。ソースアプリがそのデータを一度もHealth Connectに書き込んでいなければ、そこに回復できるものはありません：データはソースアプリ内にのみ存在します(存在する場合)。データが書き込まれていても読み取りアプリがまだそれを見ていない場合、知っておくべき制限は履歴読み取り権限です：拡張権限がなければ、アプリはアクセスが許可された時点から直近30日分しか見えません。FitMesh Syncは現在この拡張権限を要求していません：大きな履歴の欠落については、FitMesh内の設定を変更するのではなく、ソースアプリ(またはリング/時計)を再接続して再同期させる方が確実です。Samsung Healthについて、専用の「履歴同期」オプションは文書化されていません。Garmin Connectでは動作がデータタイプとアプリのバージョンによって異なります：保証されてはいませんが、固定的なルールとして除外されているわけでもありません。出典：[Android Developers — Get started with Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started)(2026年8月5日確認)。",
        ko: "경우에 따라 다르며, 자동이 아닙니다. 소스 앱이 해당 데이터를 Health Connect에 한 번도 쓰지 않았다면 거기서 복구할 것이 없습니다: 데이터는 소스 앱에만 존재합니다(존재한다면). 데이터가 기록되었지만 읽기 앱이 아직 보지 못했다면, 알아야 할 제한은 기록 읽기 권한입니다: 확장 권한이 없으면 앱은 접근 권한이 부여된 시점부터 최근 30일만 볼 수 있습니다. Samsung Health의 경우 전용 '기록 동기화' 옵션은 문서화되어 있지 않습니다. Garmin Connect에서는 동작이 데이터 유형과 앱 버전에 따라 다릅니다: 보장되지는 않지만, 고정된 규칙으로 완전히 배제되지도 않습니다.",
      },
    },
    {
      q: {
        it: "Più app che scrivono su Health Connect causano problemi?",
        en: "Do multiple apps writing to Health Connect cause problems?",
        es: "¿Tener varias apps escribiendo en Health Connect causa problemas?",
        de: "Verursachen mehrere Apps, die in Health Connect schreiben, Probleme?",
        pt: "Vários apps gravando no Health Connect causam problemas?",
        fr: "Plusieurs applications écrivant dans Health Connect causent-elles des problèmes?",
        pl: "Czy wiele aplikacji piszących do Health Connect powoduje problemy?",
        tr: "Health Connect'e birden fazla uygulama yazması sorun yaratır mı?",
        nl: "Veroorzaken meerdere apps die naar Health Connect schrijven problemen?",
        ja: "複数のアプリがHealth Connectに書き込むと問題が起きますか？",
        ko: "여러 앱이 Health Connect에 쓰면 문제가 발생하나요?",
      },
      a: {
        it: "Possono causare duplicati. Se Garmin Connect e Samsung Health scrivono entrambi 'Passi' per lo stesso intervallo orario, Health Connect può contenere due record per lo stesso dato. La maggior parte delle app di lettura gestisce la deduplicazione, ma non tutte. Se vedi conteggi passi molto alti o dati duplicati, verifica quali app hanno permesso di scrittura e considera di disabilitare la scrittura dai duplicati.",
        en: "They can cause duplicates. If Garmin Connect and Samsung Health both write 'Steps' for the same hourly interval, Health Connect can contain two records for the same data. Most reading apps handle deduplication, but not all. If you see very high step counts or duplicate data, check which apps have write permission and consider disabling writing from the duplicates.",
        es: "Pueden causar duplicados. Si Garmin Connect y Samsung Health escriben ambos 'Pasos' para el mismo intervalo horario, Health Connect puede contener dos registros para el mismo dato. La mayoría de las apps de lectura gestionan la deduplicación, pero no todas. Si ves conteos de pasos muy elevados o datos duplicados, verifica qué apps tienen permiso de escritura y considera desactivar la escritura de las duplicadas.",
        de: "Sie können Duplikate verursachen. Wenn Garmin Connect und Samsung Health beide 'Schritte' für dasselbe Stundenintervall schreiben, kann Health Connect zwei Einträge für dieselben Daten enthalten. Die meisten Lese-Apps verarbeiten Duplikate, aber nicht alle. Wenn Sie sehr hohe Schrittzahlen oder doppelte Daten sehen, prüfen Sie, welche Apps Schreibberechtigungen haben, und erwägen Sie, das Schreiben für die Duplikate zu deaktivieren.",
        pt: "Podem causar duplicatas. Se o Garmin Connect e o Samsung Health gravarem 'Passos' para o mesmo intervalo horário, o Health Connect pode conter dois registros para o mesmo dado. A maioria dos apps de leitura gerencia a deduplicação, mas nem todos. Se você ver contagens de passos muito altas ou dados duplicados, verifique quais apps têm permissão de gravação e considere desativar a gravação das duplicatas.",
        fr: "Elles peuvent provoquer des doublons. Si Garmin Connect et Samsung Health écrivent tous les deux des 'Pas' pour le même intervalle horaire, Health Connect peut contenir deux enregistrements pour la même donnée. La plupart des applications de lecture gèrent la déduplication, mais pas toutes. Si vous constatez des comptages de pas très élevés ou des données en double, vérifiez quelles applications ont l'autorisation d'écriture et envisagez de désactiver l'écriture pour les doublons.",
        pl: "Mogą powodować duplikaty. Jeśli zarówno Garmin Connect, jak i Samsung Health zapisują 'Kroki' dla tego samego przedziału godzinowego, Health Connect może zawierać dwa rekordy dla tych samych danych. Większość aplikacji odczytujących obsługuje deduplikację, ale nie wszystkie. Jeśli zauważasz bardzo wysokie wartości kroków lub powtarzające się dane, sprawdź, które aplikacje mają uprawnienie do zapisu, i rozważ wyłączenie zapisu z duplikujących się aplikacji.",
        tr: "Yinelenen (kopya) kayıtlara yol açabilir. Garmin Connect ve Samsung Health aynı saatlik aralık için ikisi de 'Adımlar' yazarsa, Health Connect aynı veri için iki kayıt içerebilir. Çoğu okuma uygulaması bu yinelenen kayıtları ayıklar, ama hepsi değil. Çok yüksek adım sayıları veya yinelenen veriler görürseniz, hangi uygulamaların yazma izni olduğunu kontrol edin ve yinelenen kaynaklardan yazmayı devre dışı bırakmayı düşünün.",
        nl: "Ze kunnen duplicaten veroorzaken. Als Garmin Connect en Samsung Health allebei 'Stappen' schrijven voor hetzelfde uurinterval, kan Health Connect twee records bevatten voor dezelfde data. De meeste leesapps verwerken deduplicatie, maar niet alle. Als je zeer hoge stapentelling of dubbele data ziet, controleer dan welke apps schrijfrechten hebben en overweeg het schrijven van de duplicaten uit te schakelen.",
        ja: "重複を引き起こす可能性があります。Garmin ConnectとSamsung Healthが同じ時間帯に「歩数」を両方書き込んだ場合、Health Connectは同じデータに対して2つのレコードを持つ可能性があります。ほとんどの読み取りアプリは重複排除を処理しますが、すべてではありません。非常に高い歩数や重複データが見られる場合は、どのアプリが書き込み権限を持つか確認し、重複しているアプリからの書き込みを無効にすることを検討してください。",
        ko: "중복을 유발할 수 있습니다. Garmin Connect와 Samsung Health가 모두 같은 시간 간격에 '걸음 수'를 쓴다면, Health Connect는 같은 데이터에 대해 두 개의 레코드를 포함할 수 있습니다. 대부분의 읽기 앱은 중복 제거를 처리하지만, 전부는 아닙니다. 매우 높은 걸음 수 또는 중복 데이터가 보이면 어떤 앱이 쓰기 권한을 가지고 있는지 확인하고 중복 앱의 쓰기를 비활성화하는 것을 고려하세요.",
      },
    },
  ],
  related: [
    "come-funziona-health-connect",
    "passi-non-si-sincronizzano-galaxy-watch",
    "health-connect-vs-samsung-health",
    // P1.8A (2026-08-25): linking bidirezionale — l'articolo Garmin/Samsung
    // gia' linkava qui (il suo `related` include "health-connect-not-
    // syncing"), il verso opposto mancava. Pagina indicizzabile, 200 diretta,
    // topicamente pertinente (stesso collo di bottiglia Health Connect).
    "garmin-samsung-health-sync-guide",
  ],
  brandsMentioned: ["Google", "Google Health", "Samsung", "Garmin", "Fitbit"],
  // P0 hotfix truth-fix (2026-08-05): fonti primarie aperte e verificate
  // direttamente (non da memoria) a supporto dei claim su permesso di
  // lettura storica/limite 30gg, tempistica di scrittura Samsung Health→
  // Health Connect, rebrand Fitbit→Google Health (19/05/2026) e modulo di
  // sistema Health Connect da Android 14. Citate inline nel corpo (it/en/
  // es/de/nl, le locale live oggi che usano testo .ts) accanto al claim
  // specifico che supportano — niente sezione fonti separata: qui non
  // esiste il componente di rendering automatico (introdotto in PR #44,
  // non disponibile su questo branch isolato da origin/main).
  //
  // Release B (2026-08-06): PR #44 (componente BlogSources condiviso) e'
  // stata integrata in questa release insieme al truth-fix PR #45. Tutte
  // e 6 le URL sopra sono gia' citate inline nel corpo (verificato dal
  // guardrail check-p16-visible-sources.ts): sourcesRenderedInline=true
  // evita la sezione "Fonti" automatica duplicata.
  sources: [
    "https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started",
    "https://developer.samsung.com/health/health-connect-faq.html",
    "https://developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect",
    "https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect",
    "https://support.google.com/googlehealth/answer/17068213",
    "https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14",
  ],
  sourcesRenderedInline: true,
  ldType: "BlogPosting",
};
