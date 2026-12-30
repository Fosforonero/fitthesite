import { CONNECTIONS, CONNECTION_VALUE_LABEL, type ConnectionValue } from "@/lib/integrations/connections";
import type { Locale } from "@/lib/i18n";

/** «Android: ... / iPhone: ...» per una scheda provider. Nulla se la tabella non ha la riga. */
export function ConnectionFacts({ slug, lc }: { slug: string; lc: Locale }) {
  const row = CONNECTIONS.find((r) => r.names.some((n) => n.slug === slug));
  if (!row) return null;
  const line = (platform: string, values: readonly ConnectionValue[]) => (
    <div className="flex items-baseline justify-between gap-6 border-b border-divider py-4">
      <dt className="text-text-secondary">{platform}</dt>
      <dd className="text-right font-medium text-text-primary">
        {values.map((v) => (
          <span key={v} className="block">{CONNECTION_VALUE_LABEL[v][lc]}</span>
        ))}
      </dd>
    </div>
  );
  return (
    <div className="lg:col-span-5">
      <dl className="border-t border-text-muted/60">
        {line("Android", row.android)}
        {line("iPhone", row.ios)}
      </dl>
      {row.note && <p className="mt-4 text-sm leading-relaxed text-text-secondary">{row.note[lc]}</p>}
    </div>
  );
}
