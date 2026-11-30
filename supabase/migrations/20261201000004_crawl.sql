-- =====================================================================
-- Grant Monitor — migracja 0004: crawl (F1 krok 1)
-- Prywatne buckety Storage na surowe snapshoty i pliki + atomowe planowanie crawla.
-- =====================================================================

-- Buckety prywatne: brak polityk na storage.objects = dostęp tylko service_role (worker).
insert into storage.buckets (id, name, public)
values ('snapshots', 'snapshots', false), ('documents', 'documents', false)
on conflict (id) do nothing;

-- SECURITY DEFINER: wywołuje service_role (cron /api/cron/schedule-crawl), a pgmq nie jest dostępne
-- dla tej roli bezpośrednio. Funkcja w jednej transakcji wybiera należne źródła (SKIP LOCKED — dwa crony
-- nie wezmą tego samego), przesuwa next_check_at i wrzuca joby do kolejki crawl. Wykonuje tylko service_role.
create or replace function public.enqueue_due_sources(p_limit int default 50)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count int := 0;
begin
  for v_id in
    with due as (
      select s.id from public.sources s
       where s.status = 'active' and s.scope_approved and s.next_check_at <= now()
       order by s.next_check_at
       limit greatest(least(coalesce(p_limit, 50), 500), 1)
       for update skip locked
    )
    update public.sources s
       set next_check_at = now() + make_interval(mins => s.check_interval_minutes)
      from due where s.id = due.id
    returning s.id
  loop
    perform pgmq.send('crawl', jsonb_build_object('source_id', v_id));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.enqueue_due_sources(int) from public, anon, authenticated;
grant execute on function public.enqueue_due_sources(int) to service_role;
