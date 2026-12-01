/**
 * Guardrail sulle FIRME delle route di Next.js, non sul loro comportamento.
 *
 * Il 1/12/2026 `next build` su ec432cbf e' fallito:
 *
 *   Route "app/api/v1/garmin/webhook/activities/route.ts" has an invalid
 *   "POST" export: Type "Request | undefined" is not a valid type for the
 *   function's first argument.
 *
 * Sette route dichiaravano `POST(req?: Request)`. Ne' `tsc --noEmit` ne' la
 * suite lo vedevano: il controllo lo fa solo `next build`, con i file che
 * genera in `.next/types/app/**`, e la CI non esegue `next build`. Un merge
 * avrebbe dato un deploy fallito.
 *
 * Questo test rifa' lo stesso controllo con il compilatore TypeScript, sui
 * file veri, senza `.next`: per ogni `app/**\/route.ts` e per ogni handler
 * HTTP esportato (GET, HEAD, OPTIONS, POST, PUT, DELETE, PATCH)
 *
 *  - il primo parametro non e' opzionale e il suo tipo e' assegnabile a
 *    `Request | NextRequest` (la regola di Next: niente `undefined`);
 *  - il secondo parametro, se c'e', e' assegnabile al contesto di Next
 *    `{ params: Promise<SegmentParams> }` (quindi non opzionale nemmeno lui);
 *  - non ci sono altri parametri;
 *  - il valore restituito e' `Response | void` o una sua Promise.
 *
 * I tipi di confronto sono copiati dal file che Next 15.5 genera per ogni
 * route (`.next/types/app/.../route.ts`): se Next li cambia, va cambiato
 * anche qui. Il controllo positivo in fondo dimostra che il test sa
 * diventare rosso: compila route finte con le firme sbagliate e pretende il
 * rosso, e una route finta corretta e pretende il verde.
 */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const RADICE = path.resolve(__dirname, "..");
const METODI = new Set(["GET", "HEAD", "OPTIONS", "POST", "PUT", "DELETE", "PATCH"]);
const NOMI_ROUTE = new Set(["route.ts", "route.tsx", "route.js"]);

/** I tipi di riferimento, come nel validatore generato da Next 15.5. */
const RIFERIMENTO = path.join(RADICE, "__firme_next_riferimento__.ts");
const TESTO_RIFERIMENTO = `
import type { NextRequest } from "next/server";
type SegmentParams<T extends Object = any> = T extends Record<string, any>
  ? { [K in keyof T]: T[K] extends string ? string | string[] | undefined : never }
  : T;
export type PrimoArgomento = Request | NextRequest;
export type ContestoRoute = { params: Promise<SegmentParams> };
export type Restituito = Response | void | never | Promise<Response | void | never>;
`;

/** Route finte per il controllo positivo: non esistono sul disco. */
const FINTE: Record<string, string> = {
  "__finte__/opzionale/route.ts": `export async function POST(req?: Request): Promise<Response> { return new Response(String(!!req)); }`,
  "__finte__/con-undefined/route.ts": `export async function POST(req: Request | undefined): Promise<Response> { return new Response(String(!!req)); }`,
  "__finte__/predefinito/route.ts": `export async function GET(req: Request = new Request("https://x.invalid")): Promise<Response> { return new Response(req.url); }`,
  "__finte__/contesto-opzionale/route.ts": `export async function GET(req: Request, ctx?: { params: Promise<{ id: string }> }): Promise<Response> { return new Response(req.url + String(!!ctx)); }`,
  "__finte__/contesto-sbagliato/route.ts": `export async function PATCH(req: Request, ctx: { params: { id: string } }): Promise<Response> { return new Response(req.url + ctx.params.id); }`,
  "__finte__/tre-parametri/route.ts": `export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }, x: number): Promise<Response> { return new Response(req.url + String(x) + String(!!ctx)); }`,
  "__finte__/freccia-opzionale/route.ts": `export const DELETE = async (req?: Request): Promise<Response> => new Response(String(!!req));`,
  "__finte__/alias-opzionale/route.ts": `async function gestore(req?: Request): Promise<Response> { return new Response(String(!!req)); }\nexport { gestore as OPTIONS };`,
  "__finte__/corretta/route.ts": [
    `import type { NextRequest } from "next/server";`,
    `export async function GET(): Promise<Response> { return new Response("ok"); }`,
    `export async function POST(_req: Request): Promise<Response> { return new Response("ok"); }`,
    `export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> { const { id } = await ctx.params; return new Response(req.url + id); }`,
    `export const PUT = async (req: Request) => new Response(req.url);`,
    `async function gestore(req: Request): Promise<Response> { return new Response(req.url); }`,
    `export { gestore as HEAD };`,
  ].join("\n"),
};
const ATTESI_FINTE: Record<string, string[]> = {
  "__finte__/opzionale/route.ts": ["POST"],
  "__finte__/con-undefined/route.ts": ["POST"],
  "__finte__/predefinito/route.ts": ["GET"],
  "__finte__/contesto-opzionale/route.ts": ["GET"],
  "__finte__/contesto-sbagliato/route.ts": ["PATCH"],
  "__finte__/tre-parametri/route.ts": ["PUT"],
  "__finte__/freccia-opzionale/route.ts": ["DELETE"],
  "__finte__/alias-opzionale/route.ts": ["OPTIONS"],
  "__finte__/corretta/route.ts": [],
};

function routeSulDisco(): string[] {
  const trovate: string[] = [];
  const visita = (dir: string) => {
    for (const nome of readdirSync(dir)) {
      if (nome === "node_modules" || nome.startsWith(".")) continue;
      const pieno = path.join(dir, nome);
      if (statSync(pieno).isDirectory()) visita(pieno);
      else if (NOMI_ROUTE.has(nome)) trovate.push(path.relative(RADICE, pieno).split(path.sep).join("/"));
    }
  };
  visita(path.join(RADICE, "app"));
  return trovate.sort();
}

type Violazione = { route: string; metodo: string; motivi: string[] };

function opzioniTsconfig(): ts.CompilerOptions {
  const letto = ts.readConfigFile(path.join(RADICE, "tsconfig.json"), ts.sys.readFile);
  if (letto.error) throw new Error(ts.flattenDiagnosticMessageText(letto.error.messageText, "\n"));
  const analizzato = ts.parseJsonConfigFileContent(letto.config, ts.sys, RADICE);
  return { ...analizzato.options, noEmit: true, incremental: false, tsBuildInfoFile: undefined, plugins: [] };
}

/** Il parametro e' dichiarato opzionale (`?`), con un valore predefinito o come resto? */
function dichiarazioneOpzionale(p: ts.Symbol): string | null {
  const d = p.valueDeclaration;
  if (!d || !ts.isParameter(d)) return null;
  if (d.questionToken) return "dichiarato opzionale con ?";
  if (d.initializer) return "ha un valore predefinito";
  if (d.dotDotDotToken) return "e' un parametro resto";
  return null;
}

function controllaFirme(relative: string[], virtuali: Record<string, string>): Violazione[] {
  const opzioni = opzioniTsconfig();
  const host = ts.createCompilerHost(opzioni, true);
  const virtualiAssoluti = new Map<string, string>([[RIFERIMENTO, TESTO_RIFERIMENTO]]);
  for (const [rel, testo] of Object.entries(virtuali)) virtualiAssoluti.set(path.join(RADICE, rel), testo);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (nome, lingua, ...resto) => {
    const v = virtualiAssoluti.get(path.resolve(nome));
    return v !== undefined ? ts.createSourceFile(nome, v, lingua, true) : getSourceFile(nome, lingua, ...resto);
  };
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (nome) => virtualiAssoluti.has(path.resolve(nome)) || fileExists(nome);
  const readFile = host.readFile.bind(host);
  host.readFile = (nome) => virtualiAssoluti.get(path.resolve(nome)) ?? readFile(nome);

  const radici = [...relative.map((r) => path.join(RADICE, r)), ...virtualiAssoluti.keys()];
  const programma = ts.createProgram({ rootNames: radici, options: opzioni, host });
  const checker = programma.getTypeChecker();

  const rif = programma.getSourceFile(RIFERIMENTO);
  if (!rif) throw new Error("file di riferimento non caricato");
  const diagRif = programma.getSemanticDiagnostics(rif);
  if (diagRif.length > 0) {
    throw new Error(`il riferimento non compila: ${diagRif.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " ")).join("; ")}`);
  }
  const tipoRif = (nome: string): ts.Type => {
    const decl = rif.statements.find((s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === nome);
    if (!decl) throw new Error(`manca ${nome} nel riferimento`);
    return checker.getTypeAtLocation(decl.name);
  };
  const PRIMO = tipoRif("PrimoArgomento");
  const CONTESTO = tipoRif("ContestoRoute");
  const RESTITUITO = tipoRif("Restituito");

  const violazioni: Violazione[] = [];
  for (const rel of [...relative, ...Object.keys(virtuali)]) {
    const sf = programma.getSourceFile(path.join(RADICE, rel));
    if (!sf) throw new Error(`route non caricata dal compilatore: ${rel}`);
    const modulo = checker.getSymbolAtLocation(sf);
    if (!modulo) continue; // nessun export: nessun handler
    for (const esportato of checker.getExportsOfModule(modulo)) {
      const metodo = esportato.getName();
      if (!METODI.has(metodo)) continue;
      // `export { gestore as GET }` e `export { GET } from "..."`: si guarda la funzione vera.
      const simbolo = esportato.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(esportato) : esportato;
      const tipo = checker.getTypeOfSymbolAtLocation(simbolo, sf);
      const firme = tipo.getCallSignatures();
      const motivi: string[] = [];
      if (firme.length !== 1) motivi.push(`${firme.length} firme di chiamata invece di una`);
      for (const firma of firme) {
        const params = firma.getParameters();
        if (params.length > 2) motivi.push(`${params.length} parametri: Next ne passa al massimo due`);
        const [primo, secondo] = params;
        if (primo) {
          const decl = dichiarazioneOpzionale(primo);
          if (decl) motivi.push(`primo parametro ${decl}`);
          const t = checker.getTypeOfSymbolAtLocation(primo, sf);
          if (!checker.isTypeAssignableTo(t, PRIMO)) {
            motivi.push(`primo parametro di tipo "${checker.typeToString(t)}", non assegnabile a Request | NextRequest`);
          }
        }
        if (secondo) {
          const decl = dichiarazioneOpzionale(secondo);
          if (decl) motivi.push(`secondo parametro ${decl}`);
          const t = checker.getTypeOfSymbolAtLocation(secondo, sf);
          if (!checker.isTypeAssignableTo(t, CONTESTO)) {
            motivi.push(`secondo parametro di tipo "${checker.typeToString(t)}", non assegnabile a { params: Promise<SegmentParams> }`);
          }
        }
        const r = firma.getReturnType();
        if (!checker.isTypeAssignableTo(r, RESTITUITO)) {
          motivi.push(`restituisce "${checker.typeToString(r)}", non Response | void (o una Promise)`);
        }
      }
      if (motivi.length > 0) violazioni.push({ route: rel, metodo, motivi: [...new Set(motivi)] });
    }
  }
  return violazioni.sort((a, b) => a.route.localeCompare(b.route) || a.metodo.localeCompare(b.metodo));
}

const descrivi = (v: Violazione[]) => v.map((x) => `${x.route} ${x.metodo}: ${x.motivi.join("; ")}`).join("\n");

describe("firme delle route di Next.js (lo stesso controllo di next build)", () => {
  const route = routeSulDisco();
  const virtuali = { ...FINTE };
  // Un solo programma per le route vere e per le finte: il costo e' il
  // caricamento delle dipendenze, non il controllo.
  let risultato: Violazione[] | null = null;
  const tutte = () => (risultato ??= controllaFirme(route, virtuali));

  it("trova le route sul disco, comprese le Garmin che ruppero next build il 1/12/2026", () => {
    expect(route.length).toBeGreaterThan(50);
    for (const r of [
      "app/api/v1/garmin/webhook/activities/route.ts",
      "app/api/v1/garmin/webhook/dailies/route.ts",
      "app/api/v1/garmin/webhook/deregistrations/route.ts",
      "app/api/v1/garmin/webhook/sleeps/route.ts",
      "app/api/v1/garmin/webhook/user-permissions/route.ts",
      "app/api/v1/oauth/garmin/exchange/route.ts",
      "app/api/v1/oauth/garmin/refresh/route.ts",
    ]) {
      expect(route, `manca ${r}`).toContain(r);
    }
  });

  it("ogni handler HTTP esportato ha una firma che next build accetta", () => {
    const vere = tutte().filter((v) => !v.route.startsWith("__finte__/"));
    expect(vere, `firme che next build rifiuta:\n${descrivi(vere)}`).toEqual([]);
  }, 180_000);

  it("controllo positivo: le route finte sbagliate sono rosse, quella corretta e' verde", () => {
    const finte = tutte().filter((v) => v.route.startsWith("__finte__/"));
    for (const [rel, metodi] of Object.entries(ATTESI_FINTE)) {
      const trovati = finte.filter((v) => v.route === rel).map((v) => v.metodo).sort();
      expect(trovati, `${rel}: ${descrivi(finte.filter((v) => v.route === rel))}`).toEqual([...metodi].sort());
    }
  }, 180_000);
});
