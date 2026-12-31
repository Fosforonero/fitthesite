/**
 * HeroVisual — two-phone hero con SCREENSHOT REALI dell'app Android
 * (3.13.0, dati di esempio, catturati il 29/12/2026).
 *
 * Front phone: Home (giorno, cinque indici, Recovery Index)
 * Back phone:  passi e calorie degli ultimi 7 giorni
 *
 * Asset: public/screens/{it,en}/*-3130.jpg, schermo INTERO 1080×2400, con barra
 * di stato e barra dell'app. Non ritagliarli: senza le barre le schede
 * finiscono contro gli angoli della cornice.
 */

import Image from "next/image";

export default function HeroVisual({ locale = "en" }: { locale?: "it" | "en" }) {
  // Screenshot per-locale: catturati dall'app con la lingua corrispondente.
  const base = `/screens/${locale === "it" ? "it" : "en"}`;
  const homeAlt =
    locale === "it"
      ? "Home dell'app FitMesh Sync con i cinque indici del giorno e il Recovery Index degli ultimi 7 giorni"
      : "FitMesh Sync app home with the day's five scores and the Recovery Index for the last 7 days";
  // Addendum Bing (2026-08-06): questo screenshot mostra contenuto reale e
  // distinto dal phone frontale (passi e calorie degli ultimi 7
  // giorni) — non e' un pattern/texture decorativo, quindi alt="" era un
  // segnale "immagine senza testo alternativo" legittimo per Bing anche se
  // l'elemento resta intenzionalmente aria-hidden (il contenitore <div>
  // sotto, non questo file): il phone frontale porta gia' la descrizione
  // primaria per la tecnologia assistiva, e l'aria-hidden evita di far
  // leggere due mockup ridondanti in sequenza a uno screen reader. L'alt
  // qui sotto resta comunque corretto e verificabile per i crawler che
  // leggono l'HTML grezzo senza applicare l'albero di accessibilita'.
  const stepsAlt =
    locale === "it"
      ? "Passi e calorie bruciate degli ultimi 7 giorni nell'app FitMesh Sync"
      : "Steps and calories burned over the last 7 days in the FitMesh Sync app";

  return (
    <div className="relative w-full max-w-[460px] mx-auto lg:mx-0 h-[580px] sm:h-[710px] lg:h-[720px]">
      {/* Brand gradient glow */}
      <div
        aria-hidden
        className="absolute inset-x-0 -inset-y-16 -z-10 blur-[80px] opacity-50"
        style={{
          background:
            "radial-gradient(60% 60% at 70% 30%, #21E6C1 0%, transparent 60%), radial-gradient(60% 60% at 30% 80%, #1DA1FF 0%, transparent 65%)",
        }}
      />

      {/* ── Phone B (retro, passi e calorie) ── */}
      <div
        className="absolute hidden sm:block top-[70px] -right-[36px] lg:right-[-26px] w-[226px] rotate-[6deg] origin-bottom-left z-0 opacity-90"
        aria-hidden
      >
        <PhoneFrame src={`${base}/steps-3130.jpg`} alt={stepsAlt} priority={false} />
      </div>

      {/* ── Phone A (fronte, Home) ── */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 w-[254px] sm:w-[312px] z-10">
        <PhoneFrame
          src={`${base}/home-3130.jpg`}
          alt={homeAlt}
          priority
        />
      </div>
    </div>
  );
}

/* ───────── Phone shell: cornice + schermo intero 1080×2400 ─────────
 * Raggi in % della larghezza (cqw), cosi' la curva resta uguale a ogni misura. */

export function PhoneFrame({
  src,
  alt,
  priority = false,
}: {
  src: string;
  alt: string;
  priority?: boolean;
}) {
  return (
    <div className="w-full [container-type:inline-size]">
      <div className="rounded-[12cqw] p-[2.2cqw] bg-[#0b0f16] ring-1 ring-inset ring-white/20 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.85)]">
        <div className="rounded-[9.8cqw] overflow-hidden bg-[#04070f]">
          <Image
            src={src}
            alt={alt}
            width={1080}
            height={2400}
            priority={priority}
            className="w-full h-auto block"
            sizes="(max-width: 640px) 270px, 312px"
          />
        </div>
      </div>
    </div>
  );
}
