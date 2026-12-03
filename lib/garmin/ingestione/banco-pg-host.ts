/**
 * 27/11/2026: guardia del banco PG dell'HOST per ingestione.pg.test.ts.
 *
 * La suite scrive come `postgres` (utenti finti in auth.users, voci, update
 * di servizio). Deve girare SOLO sul PostgreSQL usa-e-getta creato dallo
 * script del banco host in supabase/tests/garmin/, mai su un server
 * qualunque raggiungibile da un socket dell'host. (Il nome dello script non
 * compare qui di proposito: confini.test.ts tratta questo file come codice di
 * produzione e vieta i riferimenti ai mezzi di prova; lo importa solo
 * ingestione.pg.test.ts.) Due cancelli:
 *
 *  1. dichiarazione (sincrona, decide se la suite parte): socket
 *     `/tmp/garsock.XXXXXX` (mktemp dello script), porta 55000-55899
 *     (intervallo dello script), database `garmin_banco_usa_e_getta` e una
 *     marca casuale di 32 cifre esadecimali. Qualunque altra forma: la suite
 *     resta SALTATA, senza nessuna connessione.
 *  2. identita' (asincrona, prima di OGNI altra query): il server raggiunto
 *     deve avere quel database con il commento `garmin-banco-usa-e-getta
 *     <marca>` scritto dallo script, la cartella dati sotto `garmin-pg.*`,
 *     il socket dichiarato e nessun ascolto TCP. Se no: errore, nessuna
 *     scrittura.
 */

export const DB_BANCO_HOST = "garmin_banco_usa_e_getta";
/** Prefisso del commento del database scritto dallo script, seguito dalla marca. */
export const MARCA_COMMENTO = "garmin-banco-usa-e-getta";
export const PORTA_BANCO_MIN = 55000;
export const PORTA_BANCO_MAX = 55899;
const RE_SOCKET = /^\/tmp\/garsock\.[A-Za-z0-9]{6}$/;
const RE_MARCA = /^[0-9a-f]{32}$/;
const RE_DATI = /\/garmin-pg\.[A-Za-z0-9]{6}\/dati$/;

export type BancoHost = { socket: string; porta: string; db: string; marca: string };

type Env = Record<string, string | undefined>;

export function bancoHostDichiarato(env: Env): BancoHost | null {
  const socket = env.GARMIN02_PG_HOST_SOCKET ?? "";
  const porta = env.GARMIN02_PG_HOST_PORT ?? "";
  const db = env.GARMIN02_PG_HOST_DB ?? "";
  const marca = env.GARMIN02_PG_HOST_MARCA ?? "";
  if (!RE_SOCKET.test(socket) || !/^\d{5}$/.test(porta)) return null;
  const n = Number(porta);
  if (n < PORTA_BANCO_MIN || n > PORTA_BANCO_MAX) return null;
  if (db !== DB_BANCO_HOST || !RE_MARCA.test(marca)) return null;
  return { socket, porta, db, marca };
}

/** SQL dell'identita': una riga JSON, eseguita come `postgres`. */
export const SQL_IDENTITA_BANCO = `select json_build_object(
  'db', current_database(),
  'commento', (select pg_catalog.shobj_description(d.oid, 'pg_database') from pg_catalog.pg_database d where d.datname = current_database()),
  'dati', current_setting('data_directory'),
  'socket', current_setting('unix_socket_directories'),
  'listen', current_setting('listen_addresses'))::text`;

export async function verificaIdentitaBancoHost(
  banco: BancoHost,
  interroga: (sql: string) => Promise<string>,
): Promise<void> {
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(await interroga(SQL_IDENTITA_BANCO)) as Record<string, unknown>;
  } catch {
    throw new Error("banco PG non riconosciuto: identita' illeggibile");
  }
  const ok = c.db === banco.db
    && c.commento === `${MARCA_COMMENTO} ${banco.marca}`
    && typeof c.dati === "string" && RE_DATI.test(c.dati)
    && c.socket === banco.socket
    && c.listen === "";
  if (!ok) {
    throw new Error("banco PG non riconosciuto: non e' il PostgreSQL usa-e-getta dello script del banco host");
  }
}
