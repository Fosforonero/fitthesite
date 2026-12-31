/**
 * Recovery Index senza HRV (piano traffico 31/12/2026, pagina 7).
 * Il piano diceva «indice sul sonno»: nel codice il solo sonno non basta.
 * Fonte: features/dashboard/utils/recovery_index.dart, app 3.13.1+202.
 */
import type { BlogPost } from "../types";

export const post: BlogPost = {
  slug: "punteggio-recupero-senza-hrv",
  category: "guides",
  publishedAt: "2026-12-31",
  updatedAt: "2026-12-31",
  ldType: "BlogPosting",
  readMinutes: 4,
  hero: {
    kicker: { it: "Guida", en: "Guide" },
    title: {
      it: "Punteggio di recupero senza HRV: come si calcola",
      en: "Recovery score without HRV: how it is calculated",
    },
    subtitle: {
      it: "Se il tuo dispositivo non fornisce l'HRV, il Recovery Index di FitMesh usa sonno e frequenza cardiaca. Ecco i pesi e i limiti.",
      en: "If your device doesn't provide HRV, the FitMesh Recovery Index uses sleep and heart rate. Here are the weights and the limits.",
    },
  },
  seoTitle: {
    it: "Punteggio di recupero senza HRV",
    en: "Recovery Score Without HRV",
  },
  metaDescription: {
    it: "Come FitMesh calcola il recupero quando manca l'HRV: 65% frequenza cardiaca, 35% sonno, confronto con i tuoi valori abituali. Con esempio e limiti.",
    en: "How FitMesh calculates recovery when HRV is missing: 65% heart rate, 35% sleep, compared with your own usual values. With an example and the limits.",
  },
  primaryKeyword: { it: "punteggio recupero senza hrv", en: "recovery score without hrv" },
  secondaryKeywords: {
    it: ["recovery index calcolo", "indice di recupero smartwatch", "recupero sonno frequenza cardiaca", "hrv mancante"],
    en: ["recovery index calculation", "smartwatch recovery score", "recovery from sleep and heart rate", "missing hrv"],
  },
  coverAlt: {
    it: "Illustrazione di un cuore con una linea che sale",
    en: "Illustration of a heart with a rising line",
  },
  body: [
    {
      type: "paragraph",
      text: {
        it: "Sì, un punteggio di recupero si può calcolare anche senza HRV. In FitMesh Sync il Recovery Index usa il sonno e almeno un dato del cuore: HRV, frequenza cardiaca nel sonno o frequenza a riposo. Se manca l'HRV, la frequenza cardiaca ne prende il peso.",
        en: "Yes, a recovery score can be calculated without HRV. In FitMesh Sync, the Recovery Index uses sleep and at least one heart reading: HRV, heart rate during sleep or resting heart rate. If HRV is missing, heart rate takes over its weight.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Il solo sonno non basta. Senza un dato del cuore FitMesh non mostra il punteggio e indica che cosa manca.",
        en: "Sleep alone isn't enough. Without a heart reading, FitMesh doesn't show the score and tells you what's missing.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Quanto pesa ogni dato", en: "How much each reading counts" },
    },
    {
      type: "table",
      compact: true,
      headers: { it: ["Dato", "Con HRV", "Senza HRV"], en: ["Reading", "With HRV", "Without HRV"] },
      rows: [
        { it: ["HRV", "40%", "Assente"], en: ["HRV", "40%", "Missing"] },
        { it: ["Frequenza cardiaca", "25%", "65%"], en: ["Heart rate", "25%", "65%"] },
        { it: ["Sonno", "35%", "35%"], en: ["Sleep", "35%", "35%"] },
      ],
    },
    {
      type: "paragraph",
      text: {
        it: "Questi pesi li abbiamo scelti noi: non vengono da un indice clinico pubblicato. Temperatura, stress, passi e allenamenti restano fuori dal calcolo.",
        en: "We chose these weights: they don't come from a published clinical index. Temperature, stress, steps and workouts are left out.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Come si arriva al numero", en: "How the number is reached" },
    },
    {
      type: "list",
      items: {
        it: [
          "**Frequenza cardiaca.** Si usa la media durante il sonno, se ci sono almeno 6 misure distribuite su 3 ore. Altrimenti vale quella a riposo.",
          "**La tua media.** Il confronto è con i tuoi 30 giorni precedenti, dalla stessa fonte. Ne servono almeno 12 con dati.",
          "**Punti del cuore.** Un valore uguale alla tua media vale 65 punti su 100. Se è migliore sale fino a 85, se è peggiore scende.",
          "**Punti del sonno.** Fino a 3 ore vale 0, da 7 ore e mezza vale 100. I pisolini contano.",
        ],
        en: [
          "**Heart rate.** The average during sleep is used if there are at least 6 readings across 3 hours. Otherwise resting heart rate is used.",
          "**Your average.** The comparison is with your previous 30 days, from the same source. At least 12 of them need data.",
          "**Heart points.** A value equal to your average is worth 65 points out of 100. A better one goes up to 85, a worse one goes down.",
          "**Sleep points.** Up to 3 hours is worth 0, and 7 and a half hours or more is worth 100. Naps count.",
        ],
      },
    },
    {
      type: "callout",
      variant: "info",
      title: { it: "Un esempio senza HRV", en: "An example without HRV" },
      body: {
        it: "Hai dormito 7 ore e mezza e la frequenza cardiaca è uguale alla tua media. Il cuore dà 65 × 0,65, cioè circa 42 punti. Il sonno ne dà 100 × 0,35, cioè 35. Il Recovery Index è 77, dentro la fascia normale tra 65 e 79.",
        en: "You slept 7 and a half hours and your heart rate equals your average. The heart gives 65 × 0.65, about 42 points. Sleep gives 100 × 0.35, or 35. The Recovery Index is 77, inside the normal range of 65 to 79.",
      },
    },
    {
      type: "image",
      locales: ["it"],
      src: "/blog/screenshots/3-13-0/recovery-it.webp",
      alt: { it: "Scheda Recovery Index in FitMesh Sync con i punti di HRV, frequenza a riposo e sonno", en: "Recovery Index card in FitMesh Sync with points for HRV, resting heart rate and sleep" },
      caption: { it: "La scheda in un giorno in cui l'HRV è disponibile. Quando manca, il suo peso passa alla frequenza cardiaca.", en: "The card on a day when HRV is available. When it's missing, its weight moves to heart rate." },
      width: 824,
      height: 2225,
      narrow: true,
    },
    {
      type: "image",
      locales: ["en"],
      src: "/blog/screenshots/3-13-0/recovery-en.webp",
      alt: { it: "Scheda Recovery Index in FitMesh Sync con i punti di HRV, frequenza a riposo e sonno", en: "Recovery Index card in FitMesh Sync with points for HRV, resting heart rate and sleep" },
      caption: { it: "La scheda in un giorno in cui l'HRV è disponibile. Quando manca, il suo peso passa alla frequenza cardiaca.", en: "The card on a day when HRV is available. When it's missing, its weight moves to heart rate." },
      width: 824,
      height: 2225,
      narrow: true,
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Cosa si perde senza HRV", en: "What you lose without HRV" },
    },
    {
      type: "paragraph",
      text: {
        it: "Si perde un segnale. HRV e frequenza cardiaca possono muoversi in modo diverso, e con una sola delle due il punteggio dipende di più da quella misura. Confrontalo con i tuoi giorni precedenti, non con il punteggio di un'altra app o di un'altra persona. Per capire i singoli dati c'è la guida a [HRV, sonno e frequenza a riposo](/it/blog/metriche-recupero-hrv-sonno-frequenza-cardiaca).",
        en: "You lose one signal. HRV and heart rate can move differently, and with only one of them the score depends more on that reading. Compare it with your own previous days, not with another app's score or another person's. To understand each reading, see the guide to [HRV, sleep and resting heart rate](/en/blog/metriche-recupero-hrv-sonno-frequenza-cardiaca).",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Non usare il punteggio per diagnosticare un problema o decidere una cura. Se hai sintomi, parlane con un medico.",
        en: "Don't use the score to diagnose a problem or decide on treatment. If you have symptoms, talk to a doctor.",
      },
    },
    {
      type: "fitmesh-editorial-cta",
      contentCluster: "general",
      placement: "after_solution",
      title: { it: "Guarda il punteggio con i tuoi dati", en: "See the score with your own data" },
      body: {
        it: "Con almeno 12 giorni di sonno e battito già presenti dalla stessa fonte, il confronto può partire. Altrimenti i giorni si raccolgono durante la prova.",
        en: "With at least 12 days of sleep and heart rate already available from the same source, the comparison can start. Otherwise the days are collected during the trial.",
      },
      benefits: {
        it: ["14 giorni di prova", "Nessun addebito durante la prova", "Punti di ogni dato visibili"],
        en: ["14-day trial", "No charge during the trial", "Points shown for each reading"],
      },
      secondaryHref: { it: "/it/pricing", en: "/en/pricing" },
      secondaryLabel: { it: "Vedi i prezzi", en: "See pricing" },
    },
  ],
  faq: [
    {
      q: { it: "Perché non vedo ancora il Recovery Index?", en: "Why can't I see the Recovery Index yet?" },
      a: {
        it: "Può mancare il sonno, un dato del cuore o il minimo di 12 giorni dalla stessa fonte. La scheda dell'app indica che cosa manca.",
        en: "Sleep, a heart reading or the minimum of 12 days from the same source may be missing. The card in the app tells you which.",
      },
    },
    {
      q: { it: "Cosa succede se cambio dispositivo?", en: "What happens if I change devices?" },
      a: {
        it: "La media si costruisce sulla nuova fonte, quindi il numero può essere meno affidabile per qualche settimana.",
        en: "The average is rebuilt on the new source, so the number may be less reliable for a few weeks.",
      },
    },
    {
      q: { it: "Un anello Colmi fornisce l'HRV?", en: "Does a Colmi ring provide HRV?" },
      a: {
        it: "FitMesh legge il valore di HRV calcolato dall'anello, quando il modello lo fornisce. I dettagli sono nella [guida agli anelli Colmi](/it/blog/colmi-ring-fitmesh).",
        en: "FitMesh reads the HRV value calculated by the ring, when the model provides it. Details are in the [Colmi ring guide](/en/blog/colmi-ring-fitmesh).",
      },
    },
    {
      q: { it: "Dopo la prova devo pagare?", en: "Do I have to pay after the trial?" },
      a: {
        it: "Per continuare a usare l'app serve FitMesh Pro. La prova non attiva addebiti automatici: scegli tu nella pagina [Prezzi](/it/pricing) e confermi nello store.",
        en: "You need FitMesh Pro to keep using the app. The trial doesn't trigger automatic charges: compare the options on the [Pricing](/en/pricing) page and confirm in the store.",
      },
    },
  ],
  related: ["metriche-recupero-hrv-sonno-frequenza-cardiaca", "hrv-cose-significato-valori", "colmi-ring-fitmesh", "anello-smart-galaxy-watch-dati-insieme"],
  brandsMentioned: ["Colmi"],
};
