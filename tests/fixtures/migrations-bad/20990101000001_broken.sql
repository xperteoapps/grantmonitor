-- CELOWO ZEPSUTA MIGRACJA — fixture testu negatywnego strażnika (tests/unit/check-migrations.test.ts).
-- Każdy blok łamie jedną regułę CLAUDE.md §3.2.

-- R1: tabela bez RLS
create table public.oops_no_rls (id int primary key);

-- R2: funkcja bez search_path
create or replace function public.oops_no_search_path() returns int language sql as $$ select 1 $$;

-- R3: SECURITY DEFINER bez komentarza i z niepełnym REVOKE (brak authenticated)
create or replace function public.oops_definer() returns int language sql security definer set search_path = '' as $$ select 1 $$;
revoke all on function public.oops_definer() from public, anon;

-- R5: tygodniowy interwał
alter table public.sources alter column check_interval_minutes set default 10080;
update public.sources set check_interval_minutes = 10080;

-- R6: hurtowe zatwierdzanie
update public.sources set scope_approved = true;
