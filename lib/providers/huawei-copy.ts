/**
 * Testi della scheda HUAWEI Health. Le frasi su limiti, requisiti e dati sono
 * quelle gia' pubblicate nell'articolo della 3.13.0: si leggono da li', cosi'
 * una correzione vale in entrambi i posti. Si importano i JSON e non il modulo
 * dell'articolo, che dipende da product-facts e quindi dal catalogo provider.
 */
import da from "@/lib/launch-3130-article/copy/da.json";
import de from "@/lib/launch-3130-article/copy/de.json";
import en from "@/lib/launch-3130-article/copy/en.json";
import es from "@/lib/launch-3130-article/copy/es.json";
import fi from "@/lib/launch-3130-article/copy/fi.json";
import fr from "@/lib/launch-3130-article/copy/fr.json";
import it from "@/lib/launch-3130-article/copy/it.json";
import ja from "@/lib/launch-3130-article/copy/ja.json";
import ko from "@/lib/launch-3130-article/copy/ko.json";
import nl from "@/lib/launch-3130-article/copy/nl.json";
import no from "@/lib/launch-3130-article/copy/no.json";
import pl from "@/lib/launch-3130-article/copy/pl.json";
import pt from "@/lib/launch-3130-article/copy/pt.json";
import sv from "@/lib/launch-3130-article/copy/sv.json";
import tr from "@/lib/launch-3130-article/copy/tr.json";
import type { Locale } from "@/lib/i18n";

const COPY = { it, en, es, de, pt, fr, pl, tr, nl, ja, ko, sv, da, no, fi };
type Key = "huawei.p1" | "huawei.p2" | "huawei.p3" | "huawei.p4" | "table.huawei" | "where.huawei";
type Text = Record<Locale, string>;

const each = (f: (c: (typeof COPY)[Locale]) => string): Text =>
  Object.fromEntries(Object.entries(COPY).map(([lc, c]) => [lc, f(c)])) as Text;

/** Il testo senza il grassetto dell'articolo. */
const plain = (key: Key) => each((c) => c[key].replace(/\*\*/g, ""));

/** «**Titolo.** resto» diviso in titolo e corpo. */
const LEAD = /^\*\*(.+?)[.。]?\*\*\s*/;

export const HUAWEI_COPY = {
  tagline: each((c) => `${c["table.huawei"]}. ${c["where.huawei"]}.`),
  reads: plain("huawei.p1"),
  dataStays: each((c) => c["huawei.p2"].replace(LEAD, "")),
  requirements: plain("huawei.p3"),
  notOnlyForThis: plain("huawei.p4"),
  requirementsTitle: each((c) => c["huawei.p3"].match(LEAD)?.[1] ?? ""),
  requirementsBody: each((c) => c["huawei.p3"].replace(LEAD, "")),
};
