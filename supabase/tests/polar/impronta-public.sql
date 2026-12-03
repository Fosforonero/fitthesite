-- Impronta dello schema `public` per il confronto prima/dopo della migration
-- Polar e del suo rollback: relazioni (tipo, RLS, ACL, commento), colonne,
-- vincoli, indici, policy, trigger, sequenze. Solo catalogo, nessuna riga.
-- Piu' l'ACL dello schema e i default privileges: in un Supabase appena
-- creato `public` e' vuoto, e un'impronta vuota non misurerebbe niente.
-- Righe ordinate: due impronte uguali sono due stati uguali.
select riga from (
  select 'schema public acl=' || coalesce(array_to_string(array(select x::text from unnest(n.nspacl) x order by 1), ' '), '-') as riga
    from pg_namespace n where n.nspname = 'public'
  union all
  select 'defacl ' || pg_get_userbyid(d.defaclrole) || ' ' || d.defaclobjtype::text || ' '
         || array_to_string(array(select x::text from unnest(d.defaclacl) x order by 1), ' ')
    from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace where n.nspname = 'public'
  union all
  select 'rel ' || c.relname || ' kind=' || c.relkind::text || ' rls=' || c.relrowsecurity
         || ' force=' || c.relforcerowsecurity
         || ' acl=' || coalesce(array_to_string(array(select x::text from unnest(c.relacl) x order by 1), ' '), '-')
         || ' commento=' || coalesce(obj_description(c.oid, 'pg_class'), '-')
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
  union all
  select 'col ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
         || ' notnull=' || a.attnotnull || ' def=' || coalesce(pg_get_expr(d.adbin, d.adrelid), '-')
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
   where n.nspname = 'public' and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
  union all
  select 'con ' || c.relname || '.' || con.conname || ' ' || pg_get_constraintdef(con.oid)
    from pg_constraint con join pg_class c on c.oid = con.conrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
  union all
  select 'idx ' || pg_get_indexdef(i.indexrelid)
    from pg_index i join pg_class c on c.oid = i.indrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
  union all
  select 'pol ' || c.relname || '.' || p.polname || ' ' || p.polcmd::text || ' '
         || coalesce(pg_get_expr(p.polqual, p.polrelid), '-') || ' / '
         || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '-')
    from pg_policy p join pg_class c on c.oid = p.polrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
  union all
  select 'trg ' || c.relname || '.' || t.tgname
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and not t.tgisinternal
  union all
  select 'fn ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
) t order by riga;
