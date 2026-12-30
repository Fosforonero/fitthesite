/**
 * Figure della tabella dei dispositivi. Dicono che tipo di oggetto e' (orologio,
 * anello, fascia, telefono), non quale modello: nessun logo e nessuna forma
 * presa da un prodotto vero. Decorative: il nome sta scritto accanto.
 */
import type { ReactNode } from "react";

const strap = (
  <>
    <path d="M11 9.5 12 3h8l1 6.5" />
    <path d="M11 22.5 12 29h8l1-6.5" />
  </>
);

const DRAWINGS: Record<string, ReactNode> = {
  // Orologio tondo, due pulsanti, lancette
  samsung: (
    <>
      {strap}
      <circle cx="16" cy="16" r="8" />
      <path d="M24.4 13.2h1.4M24.4 18.8h1.4" />
      <path d="M16 11.5V16l3 2" />
    </>
  ),
  // Orologio tondo con corona e battito
  huawei: (
    <>
      {strap}
      <circle cx="16" cy="16" r="8" />
      <path d="M24.2 14.6h1.6v2.8h-1.6" />
      <path d="M10.8 16.4h2.4l1.6-3.2 2.4 5.6 1.4-2.4h2.6" />
    </>
  ),
  // Anello visto di tre quarti, con i sensori all'interno
  colmi: (
    <>
      <ellipse cx="16" cy="16" rx="11" ry="9.5" />
      <ellipse cx="16" cy="14.6" rx="7.8" ry="6.4" />
      <path d="M13 20.2v1.2M16 20.8v1.2M19 20.2v1.2" />
    </>
  ),
  // Orologio sportivo: cinque pulsanti e tacche
  garmin: (
    <>
      {strap}
      <circle cx="16" cy="16" r="8" />
      <path d="M7.8 11.6 6.6 11M7.6 16H6.2M7.8 20.4l-1.2.6M24.2 11.6l1.2-.6M24.2 20.4l1.2.6" />
      <path d="M16 10.4v1.4M16 20.2v1.4M10.4 16h1.4M20.2 16h1.4" />
    </>
  ),
  // Fascia cardio da petto
  polar: (
    <>
      <path d="M2.5 13.5c3 1 5 1.4 7.5 1.5M2.5 18.5c3 1 5 1.4 7.5 1.5M29.5 13.5c-3 1-5 1.4-7.5 1.5M29.5 18.5c-3 1-5 1.4-7.5 1.5" />
      <rect x="10" y="12.5" width="12" height="10" rx="5" />
      <path d="M12.8 17.6h1.8l1.2-2.4 1.6 4.4 1-2h1" />
    </>
  ),
  // Orologio a cupola, senza cinturino largo
  "wear-os": (
    <>
      <path d="M12.5 8.8 13.2 3h5.6l.7 5.8M12.5 23.2l.7 5.8h5.6l.7-5.8" />
      <circle cx="16" cy="16" r="8" />
      <circle cx="16" cy="16" r="5.4" />
      <path d="M24.2 15h1.6v2h-1.6" />
    </>
  ),
  // Smartband
  bands: (
    <>
      <path d="M12.5 7.5V3h7v4.5M12.5 24.5V29h7v-4.5" />
      <rect x="11" y="7.5" width="10" height="17" rx="5" />
      <path d="M14 13h4M14 16h4M14 19h2.4" />
    </>
  ),
  // Un anello e una fascia
  hubs: (
    <>
      <ellipse cx="10.5" cy="17.5" rx="7.5" ry="6.8" />
      <ellipse cx="10.5" cy="17.5" rx="5" ry="4.4" />
      <path d="M22 9V5h5v4M22 23v4h5v-4" />
      <rect x="20.8" y="9" width="7.4" height="14" rx="3.4" />
    </>
  ),
  // Percorso con partenza e arrivo
  strava: (
    <>
      <circle cx="7" cy="24" r="2.4" />
      <path d="M9.4 24H19a4 4 0 0 0 0-8h-6a4 4 0 0 1 0-8h6" />
      <path d="M21.5 13V4l6 2.4-6 2.6" />
    </>
  ),
  phone: (
    <>
      <rect x="9.5" y="3" width="13" height="26" rx="3" />
      <path d="M14 25.6h4" />
      <path d="M12.6 17.5v3M16 13.5v7M19.4 10v10.5" />
    </>
  ),
};

export const DRAWING_IDS = Object.keys(DRAWINGS);

export function DeviceDrawing({ id }: { id: string }) {
  const drawing = DRAWINGS[id];
  if (!drawing) return null;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 32 32"
      className="size-7 shrink-0 text-brand-aqua sm:size-9"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawing}
    </svg>
  );
}
