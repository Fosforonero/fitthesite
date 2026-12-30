import Link from "next/link";
import { DeviceDrawing } from "@/components/integrations/DeviceDrawing";
import {
  CONNECTIONS,
  CONNECTIONS_COPY,
  CONNECTION_VALUE_LABEL,
  connectionName,
  type ConnectionValue,
} from "@/lib/integrations/connections";
import type { Locale } from "@/lib/i18n";
import { PROVIDERS_BY_SLUG } from "@/lib/providers/data";
import { providerLinkHref } from "@/lib/providers/indexability";

/** Il colore ripete quello che la parola dice gia': non porta informazione da solo. */
const TONE: Record<ConnectionValue, string> = {
  direct: "text-brand-aqua font-medium",
  bluetooth: "text-brand-aqua font-medium",
  trial: "text-warning font-medium",
  limited: "text-warning",
  healthConnect: "text-text-primary",
  appleHealth: "text-text-primary",
  notAvailable: "text-text-muted",
  unverified: "text-text-muted",
};

function Cell({ values, lc }: { values: readonly ConnectionValue[]; lc: Locale }) {
  return (
    <td className="py-5 pl-3 sm:pl-6 align-top text-[13px] sm:text-sm leading-snug">
      {values.map((v) => (
        <span key={v} className={`block ${TONE[v]} [&+span]:mt-1`}>
          {CONNECTION_VALUE_LABEL[v][lc]}
        </span>
      ))}
    </td>
  );
}

export function ConnectionsTable({
  locale: lc,
  homeOnly = false,
  captionId,
}: {
  locale: Locale;
  homeOnly?: boolean;
  /** id del titolo che descrive la tabella. */
  captionId: string;
}) {
  const rows = homeOnly ? CONNECTIONS.filter((r) => r.home) : CONNECTIONS;
  return (
    <table aria-labelledby={captionId} className="w-full table-fixed border-collapse text-left">
      <colgroup>
        <col className="w-[46%] sm:w-[56%]" />
        <col className="w-[27%] sm:w-[22%]" />
        <col className="w-[27%] sm:w-[22%]" />
      </colgroup>
      <thead>
        <tr className="border-b border-text-muted/60 text-[13px] sm:text-sm text-text-secondary">
          <th scope="col" className="pb-3 font-medium">{CONNECTIONS_COPY.device[lc]}</th>
          <th scope="col" className="pb-3 pl-3 sm:pl-6 font-medium">Android</th>
          <th scope="col" className="pb-3 pl-3 sm:pl-6 font-medium">iPhone</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} id={homeOnly ? undefined : row.id} className="scroll-mt-24 border-b border-divider">
            <th scope="row" className="py-5 align-top font-normal">
              <span className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 sm:gap-x-4">
                <DeviceDrawing id={row.id} />
                <span className="font-display text-base sm:text-lg font-semibold leading-snug text-text-primary">
                  {row.names.map((n, i) => {
                    const provider = n.slug ? PROVIDERS_BY_SLUG[n.slug] : undefined;
                    const href = provider ? providerLinkHref(provider, lc) : null;
                    const label = connectionName(n, lc);
                    return (
                      <span key={label}>
                        {i > 0 && ", "}
                        {href ? (
                          <Link
                            href={href}
                            prefetch={false}
                            className="underline decoration-divider decoration-1 underline-offset-4 transition-colors duration-200 hover:decoration-brand-aqua motion-reduce:transition-none"
                          >
                            {label}
                          </Link>
                        ) : (
                          label
                        )}
                      </span>
                    );
                  })}
                </span>
                {row.note && (
                  <span className="col-span-2 mt-2 max-w-[52ch] text-[13px] leading-relaxed text-text-secondary sm:col-span-1 sm:col-start-2 sm:mt-1 sm:text-sm">
                    {row.note[lc]}
                  </span>
                )}
              </span>
            </th>
            <Cell values={row.android} lc={lc} />
            <Cell values={row.ios} lc={lc} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}
