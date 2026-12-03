-- 193 (27/11/2026): rinnovo PROGRAMMATO dei token Garmin.
--
-- PERCHE'
-- Garmin Connect Developer Program, OAuth2 PKCE 2.0 §3 «Refresh Token»:
-- «Refresh tokens expire three months after they are created, so they must be
-- refreshed for an application to maintain access» (esempio di §2-§3:
-- `refresh_token_expires_in` 7775998). Senza un rinnovo proattivo, una
-- connessione ferma oltre 90 giorni non puo' piu' chiamare il DELETE
-- registration (§6) al «Disconnetti» o alla cancellazione dell'account.
--
-- COSA C'E' QUI
-- Una sola funzione di LETTURA, eseguibile solo da service_role: l'elenco
-- delle connessioni `attiva` il cui refresh scade entro la soglia (gia'
-- scaduti compresi, che il backend chiude come «da riautorizzare» senza
-- chiamare Garmin) e senza una lease di rinnovo viva. Il rinnovo vero passa
-- dalle funzioni gia' esistenti garmin_rinnovo_acquisisci / _conferma /
-- _rilascia (lease nel database: mai due rinnovi con lo stesso refresh).
-- Restituisce solo gli ID FitMesh: nessun token, nessun ID Garmin.
-- Un indice parziale sulle sole attive tiene la lettura giornaliera leggera.
--
-- Nessuna tabella nuova, nessun dato modificato. Rollback:
-- supabase/rollback/20261127120000_garmin_rinnovo_programmato_rollback.sql.
-- NON applicata al database live.

create index if not exists connessioni_attive_per_scadenza_refresh
  on garmin_privato.connessioni (refresh_scade_il)
  where stato = 'attiva';

create or replace function public.garmin_rinnovi_in_scadenza(
  p_ora timestamptz, p_soglia_s integer, p_limite integer
) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
           'esito', 'ok',
           'utenti', coalesce(jsonb_agg(x.user_id order by x.refresh_scade_il, x.user_id), '[]'::jsonb))
    from (
      select c.user_id, c.refresh_scade_il
        from garmin_privato.connessioni c
       where c.stato = 'attiva'
         and c.refresh_scade_il is not null
         and c.refresh_scade_il <= p_ora + make_interval(secs => greatest(p_soglia_s, 0))
         and (c.lease_id is null or c.lease_scade_il <= p_ora)
       order by c.refresh_scade_il, c.user_id
       limit greatest(p_limite, 0)
    ) x;
$$;

revoke all on function public.garmin_rinnovi_in_scadenza(timestamptz, integer, integer)
  from public, anon, authenticated;
grant execute on function public.garmin_rinnovi_in_scadenza(timestamptz, integer, integer)
  to service_role;

-- Postcondizione: nessun EXECUTE per anon/authenticated/PUBLIC.
do $$
begin
  if pg_catalog.has_function_privilege('anon', 'public.garmin_rinnovi_in_scadenza(timestamptz, integer, integer)', 'EXECUTE')
     or pg_catalog.has_function_privilege('authenticated', 'public.garmin_rinnovi_in_scadenza(timestamptz, integer, integer)', 'EXECUTE')
     or exists (
       select 1 from pg_catalog.pg_proc p,
              aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.oid = 'public.garmin_rinnovi_in_scadenza(timestamptz, integer, integer)'::regprocedure
          and a.grantee = 0) then
    raise exception 'GARMIN 193: garmin_rinnovi_in_scadenza eseguibile da chi non e'' service_role';
  end if;
end
$$;
