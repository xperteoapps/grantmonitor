-- Użycie: psql "$DB_URL" -At -F' ' -f scripts/schema-fingerprint.sql (lokalnie) i ta sama treść przez SQL Editor / MCP na prod.
-- Odcisk schematu public (porównanie lokalny stos ↔ prod). Komentarze i białe znaki w ciałach funkcji pomijane.
with parts as (
  select 'col' k, md5(string_agg(format('%s.%s:%s:%s:%s', table_name, column_name, data_type, is_nullable, coalesce(column_default,'')), '|' order by table_name, column_name)) h
    from information_schema.columns where table_schema = 'public'
  union all
  select 'rls', md5(string_agg(format('%s:%s:%s', c.relname, c.relrowsecurity, c.relforcerowsecurity), '|' order by c.relname))
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
  union all
  select 'pol', md5(string_agg(format('%s.%s:%s:%s:%s:%s', tablename, policyname, cmd, roles::text, coalesce(qual,''), coalesce(with_check,'')), '|' order by tablename, policyname))
    from pg_policies where schemaname = 'public'
  union all
  select 'fn', md5(string_agg(format('%s(%s):%s:%s:%s', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef, coalesce(p.proconfig::text,''),
           regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', ' ', 'g')), '|' order by p.proname, pg_get_function_identity_arguments(p.oid)))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
  union all
  select 'fnacl', md5(string_agg(format('%s(%s):%s:%s:%s', p.proname, pg_get_function_identity_arguments(p.oid),
           has_function_privilege('anon', p.oid, 'execute'), has_function_privilege('authenticated', p.oid, 'execute'), has_function_privilege('service_role', p.oid, 'execute')), '|' order by p.proname, pg_get_function_identity_arguments(p.oid)))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
  union all
  select 'tblacl', md5(string_agg(format('%s:%s:%s', grantee, table_name, privilege_type), '|' order by grantee, table_name, privilege_type))
    from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated')
  union all
  select 'colacl', md5(string_agg(format('%s:%s.%s:%s', grantee, table_name, column_name, privilege_type), '|' order by grantee, column_name, privilege_type))
    from information_schema.column_privileges where table_schema = 'public' and grantee in ('anon','authenticated') and table_name = 'documents'
  union all
  select 'idx', md5(string_agg(indexdef, '|' order by indexname)) from pg_indexes where schemaname = 'public'
  union all
  select 'con', md5(string_agg(format('%s:%s', conname, pg_get_constraintdef(oid)), '|' order by conname))
    from pg_constraint where connamespace = 'public'::regnamespace
  union all
  select 'trg', md5(string_agg(format('%s.%s:%s', c.relname, t.tgname, t.tgtype), '|' order by c.relname, t.tgname))
    from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
  union all
  select 'cron', md5(string_agg(format('%s:%s:%s', jobname, schedule, command), '|' order by jobname)) from cron.job
  union all
  select 'queues', md5(string_agg(queue_name, '|' order by queue_name)) from pgmq.list_queues()
  union all
  select 'seed', md5((select string_agg(code||label, '|' order by code) from public.dict_beneficiary_types) || (select string_agg(code||seo_slug, '|' order by code) from public.dict_project_goals)
                    || (select string_agg(consent_type||version||body, '|' order by version) from public.consent_texts where version like 'waitlist-%'))
)
select k, h from parts order by k;
