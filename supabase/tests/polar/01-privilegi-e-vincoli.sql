-- ============================================================================
-- Polar: privilegi, RLS e vincoli di 20261110130000_polar_connessioni.sql,
-- misurati sui DATI (non solo con has_table_privilege), sul PG17 di Supabase.
--
-- Eseguito da supabase/tests/polar/prova-migration-polar.sh come `postgres`
-- (non superuser, come in produzione) DOPO la migration. Ogni prova negativa
-- gira in un sotto-blocco con EXCEPTION che cattura SOLO l'errore atteso: un
-- accesso riuscito arriva al `raise exception 'ROSSO ...'` e fa fallire psql.
-- Utenti sintetici, nessun dato reale. Alla fine le righe di prova si tolgono.
-- ============================================================================
\set ON_ERROR_STOP on

insert into auth.users (id) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2')
on conflict (id) do nothing;

-- 1. Catalogo: RLS attiva, nessuna policy, commento presente.
do $$
declare r record;
begin
  for r in select c.relname, c.relrowsecurity, c.relforcerowsecurity,
                  (select count(*) from pg_policy p where p.polrelid = c.oid) as n_pol,
                  obj_description(c.oid, 'pg_class') as commento
             from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname in ('polar_connessioni', 'polar_transazioni')
  loop
    if not r.relrowsecurity then raise exception 'ROSSO: RLS spenta su %', r.relname; end if;
    if r.n_pol <> 0 then raise exception 'ROSSO: % ha % policy', r.relname, r.n_pol; end if;
    if r.commento is null then raise exception 'ROSSO: % senza commento', r.relname; end if;
  end loop;
  if (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname in ('polar_connessioni', 'polar_transazioni')) <> 2 then
    raise exception 'ROSSO: le due tabelle non ci sono';
  end if;
  raise notice 'ok     catalogo: RLS attiva, zero policy, commenti presenti';
end $$;

-- 2. Matrice dei privilegi.
do $$
declare t text; ruolo text; p text;
begin
  foreach t in array array['public.polar_connessioni', 'public.polar_transazioni'] loop
    foreach ruolo in array array['anon', 'authenticated', 'public'] loop
      foreach p in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
        if (ruolo = 'public' and exists (
              select 1 from aclexplode((select relacl from pg_class where oid = t::regclass)) a
               where a.grantee = 0 and a.privilege_type = p))
           or (ruolo <> 'public' and has_table_privilege(ruolo, t, p)) then
          raise exception 'ROSSO: % ha % su %', ruolo, p, t;
        end if;
      end loop;
    end loop;
    foreach p in array array['SELECT','INSERT','UPDATE','DELETE'] loop
      if not has_table_privilege('service_role', t, p) then
        raise exception 'ROSSO: service_role senza % su %', p, t;
      end if;
    end loop;
    if has_table_privilege('service_role', t, 'TRUNCATE') then
      raise exception 'ROSSO: service_role ha TRUNCATE su %', t;
    end if;
  end loop;
  raise notice 'ok     privilegi: anon/authenticated/PUBLIC zero, service_role solo S/I/U/D';
end $$;

-- 3. Sui dati: anon non legge e non scrive.
set role anon;
do $$
begin
  begin perform 1 from public.polar_connessioni; raise exception 'ROSSO: anon legge polar_connessioni';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.polar_transazioni; raise exception 'ROSSO: anon legge polar_transazioni';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.polar_connessioni (user_id, stato) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'collegato');
    raise exception 'ROSSO: anon scrive polar_connessioni';
  exception when insufficient_privilege then null; end;
  raise notice 'ok     anon: lettura e scrittura rifiutate (42501)';
end $$;
reset role;

-- 4. Sui dati: authenticated, con il claim del proprietario, non legge la PROPRIA riga.
do $$ begin
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-0000-4000-8000-0000000000a1","role":"authenticated"}', false);
end $$;
set role authenticated;
do $$
begin
  begin perform 1 from public.polar_connessioni where user_id = auth.uid();
    raise exception 'ROSSO: authenticated legge la propria connessione';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.polar_transazioni (user_id, state_hash, stato, scade_il)
      values (auth.uid(), 'h-auth', 'in_attesa', now() + interval '10 minutes');
    raise exception 'ROSSO: authenticated scrive una transazione';
  exception when insufficient_privilege then null; end;
  begin update public.polar_connessioni set stato = 'collegato';
    raise exception 'ROSSO: authenticated aggiorna';
  exception when insufficient_privilege then null; end;
  raise notice 'ok     authenticated (proprietario): lettura e scrittura rifiutate (42501)';
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claims', '', false); end $$;

-- 5. service_role: scrive e legge; i vincoli tengono.
set role service_role;
do $$
declare n int;
begin
  insert into public.polar_connessioni (user_id, stato, generazione, account_ref, token_cifrato)
    values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'collegato', 1, 'ref-sintetico-01', 'v1.x.y.z');
  insert into public.polar_transazioni (user_id, state_hash, stato, scade_il)
    values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'h-1', 'in_attesa', now() + interval '10 minutes');
  select count(*) into n from public.polar_connessioni;
  if n <> 1 then raise exception 'ROSSO: service_role legge % righe invece di 1', n; end if;

  begin insert into public.polar_connessioni (user_id, stato) values ('aaaaaaaa-0000-4000-8000-0000000000a2', 'boh');
    raise exception 'ROSSO: stato fuori elenco accettato';
  exception when check_violation then null; end;
  begin insert into public.polar_transazioni (user_id, state_hash, stato, scade_il)
      values ('aaaaaaaa-0000-4000-8000-0000000000a2', 'h-1', 'in_attesa', now());
    raise exception 'ROSSO: state_hash duplicato accettato';
  exception when unique_violation then null; end;
  begin insert into public.polar_connessioni (user_id, stato, account_ref)
      values ('aaaaaaaa-0000-4000-8000-0000000000a2', 'collegato', 'ref-sintetico-01');
    raise exception 'ROSSO: stesso account Polar attivo su due proprietari';
  exception when unique_violation then null; end;
  begin insert into public.polar_connessioni (user_id, stato, generazione) values ('aaaaaaaa-0000-4000-8000-0000000000a2', 'collegato', -1);
    raise exception 'ROSSO: generazione negativa accettata';
  exception when check_violation then null; end;
  begin insert into public.polar_connessioni (user_id, stato) values ('aaaaaaaa-0000-4000-8000-0000000000ff', 'collegato');
    raise exception 'ROSSO: proprietario inesistente accettato';
  exception when foreign_key_violation then null; end;
  -- Un account revocato non occupa l'indice: un altro proprietario puo' collegarlo.
  insert into public.polar_connessioni (user_id, stato, account_ref)
    values ('aaaaaaaa-0000-4000-8000-0000000000a2', 'revocato', 'ref-sintetico-01');
  begin truncate public.polar_transazioni;
    raise exception 'ROSSO: service_role puo'' fare TRUNCATE';
  exception when insufficient_privilege then null; end;
  raise notice 'ok     service_role: scrive e legge; check, unicita'', indice parziale, FK e TRUNCATE tengono';
end $$;
reset role;

-- 6. La cancellazione dell'account (delete_current_user, gdpr_process_deletions
--    cancellano auth.users) porta via le righe: la FK non la blocca.
do $$
declare n int;
begin
  delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
  select count(*) into n from public.polar_connessioni where user_id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
  if n <> 0 then raise exception 'ROSSO: connessione sopravvissuta alla cancellazione'; end if;
  select count(*) into n from public.polar_transazioni where user_id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
  if n <> 0 then raise exception 'ROSSO: transazione sopravvissuta alla cancellazione'; end if;
  raise notice 'ok     cancellazione di auth.users: righe Polar rimosse in cascata';
end $$;

-- Pulizia: nessuna riga di prova resta.
delete from public.polar_connessioni where user_id::text like 'aaaaaaaa-0000-4000-8000-0000000000a%';
delete from public.polar_transazioni where user_id::text like 'aaaaaaaa-0000-4000-8000-0000000000a%';
delete from auth.users where id::text like 'aaaaaaaa-0000-4000-8000-0000000000a%';
