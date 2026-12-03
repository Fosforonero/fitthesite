-- ============================================================================
-- IL MURO SU WORKOUTS UPDATE: SENZA DIRITTO NON SI RISCRIVE UN ALLENAMENTO
--
-- Regola di Matteo (26/09/2026): dopo i 14 giorni di prova, senza un diritto
-- attivo non entrano dati salute nuovi. Si blocca l'ingresso, non l'accesso:
-- lo storico resta consultabile.
--
-- ── IL VARCO CHE SI CHIUDE ─────────────────────────────────────────────────
--
-- Policy viva letta in produzione il 26/09 (accesso-sync-audit-26set.md):
--
--   workouts UPDATE «users update own workouts notes» TO authenticated
--     using      (user_id = (select auth.uid()) and is_canonical is true)
--     with check (user_id = (select auth.uid()) and is_canonical is true)
--
-- Nonostante il nome, non limita le colonne, e authenticated ha UPDATE su
-- tutte e 19. Chi ha la prova scaduta puo' quindi:
--   - con un PATCH PostgREST, riscrivere calorie, distanza, frequenza,
--     start_ms/end_ms di un proprio allenamento canonico;
--   - chiamando upsert_workouts_v189 direttamente, passare dal ramo fuzzy
--     (UPDATE semplice) e allargare/arricchire la sessione.
-- 20260816100824 l'aveva lasciata fuori apposta («serve a modificare le
-- NOTE»), ma nessun client modifica le note: la policy serve solo ai due rami
-- di aggiornamento di upsert_workouts_v189, che e' SECURITY INVOKER.
--
-- ── LA CHIUSURA ────────────────────────────────────────────────────────────
--
-- Stesso USING (proprietario e riga canonica: lo storico resta immutabile),
-- diritto nel WITH CHECK. NON nello USING: li' la riga diventerebbe invisibile
-- all'UPDATE, che toccherebbe 0 righe in silenzio, e la RPC restituirebbe NULL
-- come se avesse scritto. Con il WITH CHECK il rifiuto e' esplicito: 42501.
--
-- In piu', due correzioni di scope ruoli, senza toccare nessun predicato:
--   - «users insert own workouts» e' a PUBLIC (la CREATE di 20260816100824
--     non ha TO): la si riporta ad authenticated;
--   - le due policy di scrittura di fitness_metrics sono gia' ad authenticated
--     in produzione (20260825120001 e' arrivata); l'ALTER si ripete comunque,
--     e' idempotente e rende questa migration corretta anche su un database in
--     cui 120001 mancasse.
--
-- ── FORMA ──────────────────────────────────────────────────────────────────
--
-- Un SOLO blocco DO: precondizioni, modifica e postcondizione. Se una
-- qualunque verifica fallisce, il blocco si annulla per intero, in autocommit
-- come dentro una transazione esterna. Nessun begin/commit nudo
-- (tests/integrazione-190/21-nessuna-transazione-nelle-migration.sh).
--
-- Le precondizioni pretendono lo stato vivo ESATTO (nomi, ruoli, espressioni):
-- e' cio' che rende esatto il rollback in
-- supabase/rollback/20260926160000_workouts_update_richiede_diritto.rollback.sql.
-- Se la produzione fosse diversa da quella letta il 26/09, la migration si
-- rifiuta invece di indovinare. E' idempotente: sullo stato gia' corretto non
-- cambia niente e ripete solo la postcondizione.
--
-- ── COSA NON CAMBIA ────────────────────────────────────────────────────────
--
-- - SELECT: nessuna policy di lettura toccata.
-- - Chi ha diritto: il predicato vale true, upsert e PATCH funzionano come prima.
-- - service_role, postgres, pg_cron, GDPR, riparazioni: bypassano la RLS.
-- - Nessuna colonna, nessun privilegio, nessun trigger, nessuna funzione.
--
-- Prova: supabase/tests/reset-pg17/16-muro-accesso-14gg.sql (matrice per
-- motivo di accesso, prima e dopo) e supabase/tests/reset-pg17/muro-accesso-14gg/.
-- ============================================================================
do $muro$
declare
  -- Forme deparsate da pg_policies, confrontate senza spazi e senza maiuscole.
  c_using_vivo constant text :=
    '((user_id = ( SELECT auth.uid() AS uid)) AND (is_canonical IS TRUE))';
  c_check_nuovo constant text :=
    '((user_id = ( SELECT auth.uid() AS uid)) AND (is_canonical IS TRUE) AND user_has_active_entitlement(user_id))';

  v_n int;
  v_nome text;
  v_ruoli name[];
  v_permissive text;
  v_using text;
  v_check text;
  v_gia_applicata boolean;
  v_senza_diritto text;
  v_non_scoped text;
  v_diritto_in_using text;
begin
  -- ── 0. Precondizioni ──────────────────────────────────────────────────────
  if to_regprocedure('public.user_has_active_entitlement(uuid)') is null then
    raise exception 'precondizione: public.user_has_active_entitlement(uuid) assente';
  end if;

  select count(*) into v_n
    from pg_catalog.pg_policies
   where schemaname = 'public' and tablename = 'workouts' and cmd in ('UPDATE', 'ALL');
  if v_n <> 1 then
    raise exception 'precondizione: attesa UNA sola policy UPDATE/ALL su workouts, trovate %. Rileggere pg_policies: le policy permissive si combinano in OR.', v_n;
  end if;

  select policyname, roles, permissive, qual, with_check
    into v_nome, v_ruoli, v_permissive, v_using, v_check
    from pg_catalog.pg_policies
   where schemaname = 'public' and tablename = 'workouts' and cmd in ('UPDATE', 'ALL');

  if v_nome = 'users update own workouts notes'
     and v_ruoli = '{authenticated}'::name[]
     and v_permissive = 'PERMISSIVE'
     and lower(regexp_replace(v_using, '\s+', '', 'g')) = lower(regexp_replace(c_using_vivo, '\s+', '', 'g'))
     and lower(regexp_replace(v_check, '\s+', '', 'g')) = lower(regexp_replace(c_using_vivo, '\s+', '', 'g'))
  then
    v_gia_applicata := false;
  elsif v_nome = 'users update own workouts'
     and v_ruoli = '{authenticated}'::name[]
     and v_permissive = 'PERMISSIVE'
     and lower(regexp_replace(v_using, '\s+', '', 'g')) = lower(regexp_replace(c_using_vivo, '\s+', '', 'g'))
     and lower(regexp_replace(v_check, '\s+', '', 'g')) = lower(regexp_replace(c_check_nuovo, '\s+', '', 'g'))
  then
    v_gia_applicata := true;
  else
    raise exception 'precondizione: la policy UPDATE di workouts non e'' quella letta in produzione il 26/09 (trovata «%» ruoli % % using % with check %). Il rollback non sarebbe esatto: fermarsi e rileggere.',
      v_nome, v_ruoli, v_permissive, v_using, v_check;
  end if;

  select count(*) into v_n
    from pg_catalog.pg_policies
   where schemaname = 'public'
     and (tablename, policyname, cmd) in (
       ('workouts',        'users insert own workouts', 'INSERT'),
       ('fitness_metrics', 'users insert own metrics',  'INSERT'),
       ('fitness_metrics', 'users update own metrics',  'UPDATE'))
     and coalesce(with_check, '') like '%user_has_active_entitlement%';
  if v_n <> 3 then
    raise exception 'precondizione: attese le 3 policy di scrittura gia'' murate (workouts INSERT, fitness_metrics INSERT e UPDATE), trovate %', v_n;
  end if;

  -- ── 1. workouts UPDATE: stesso USING, diritto nel WITH CHECK ─────────────
  if v_gia_applicata then
    raise notice 'workouts UPDATE: gia'' murata, niente da cambiare';
  else
    drop policy "users update own workouts notes" on public.workouts;
    create policy "users update own workouts"
      on public.workouts
      as permissive
      for update
      to authenticated
      using (user_id = (select auth.uid()) and is_canonical is true)
      with check (
        user_id = (select auth.uid())
        and is_canonical is true
        and public.user_has_active_entitlement(user_id)
      );
    raise notice 'workouts UPDATE: «users update own workouts notes» sostituita da «users update own workouts» con il diritto nel WITH CHECK';
  end if;

  -- ── 2. Scope dei ruoli (solo TO, nessun predicato toccato) ────────────────
  alter policy "users insert own workouts" on public.workouts to authenticated;
  alter policy "users insert own metrics" on public.fitness_metrics to authenticated;
  alter policy "users update own metrics" on public.fitness_metrics to authenticated;

  -- ── 3. Postcondizione ────────────────────────────────────────────────────
  -- (a) ogni policy di scrittura chiama l'autorita' nel WITH CHECK. Una sola
  --     policy permissiva senza il predicato annullerebbe il muro (OR); anche
  --     le restrittive si contano, per non dover ragionare su quale sia quale.
  select string_agg(tablename || ' / ' || policyname || ' (' || cmd || ')', ', ' order by tablename, policyname)
    into v_senza_diritto
    from pg_catalog.pg_policies
   where schemaname = 'public' and tablename in ('fitness_metrics', 'workouts')
     and cmd in ('INSERT', 'UPDATE', 'ALL')
     and coalesce(with_check, '') not like '%user_has_active_entitlement%';
  if v_senza_diritto is not null then
    raise exception 'postcondizione: muro incompleto, policy di scrittura senza diritto nel WITH CHECK: %', v_senza_diritto;
  end if;

  -- (b) il diritto NON sta nello USING di un UPDATE: li' negherebbe in
  --     silenzio (0 righe, RPC che restituisce NULL) invece che con 42501.
  select string_agg(tablename || ' / ' || policyname, ', ' order by tablename, policyname)
    into v_diritto_in_using
    from pg_catalog.pg_policies
   where schemaname = 'public' and tablename in ('fitness_metrics', 'workouts')
     and cmd in ('UPDATE', 'ALL')
     and coalesce(qual, '') like '%user_has_active_entitlement%';
  if v_diritto_in_using is not null then
    raise exception 'postcondizione: diritto nello USING di un UPDATE (negherebbe in silenzio): %', v_diritto_in_using;
  end if;

  -- (c) ogni policy di scrittura e' riservata ad authenticated.
  select string_agg(tablename || ' / ' || policyname || ' ' || roles::text, ', ' order by tablename, policyname)
    into v_non_scoped
    from pg_catalog.pg_policies
   where schemaname = 'public' and tablename in ('fitness_metrics', 'workouts')
     and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
     and roles <> '{authenticated}'::name[];
  if v_non_scoped is not null then
    raise exception 'postcondizione: policy di scrittura non riservate ad authenticated: %', v_non_scoped;
  end if;

  -- (d) lo USING dell'UPDATE di workouts e' rimasto quello vivo.
  select count(*) into v_n
    from pg_catalog.pg_policies
   where schemaname = 'public' and tablename = 'workouts' and cmd in ('UPDATE', 'ALL')
     and lower(regexp_replace(qual, '\s+', '', 'g')) = lower(regexp_replace(c_using_vivo, '\s+', '', 'g'));
  if v_n <> 1 then
    raise exception 'postcondizione: lo USING dell''UPDATE di workouts non e'' piu'' quello vivo (proprietario e riga canonica)';
  end if;

  raise notice 'muro completo su fitness_metrics e workouts: 4 policy di scrittura, tutte con il diritto nel WITH CHECK e riservate ad authenticated';
end
$muro$;
