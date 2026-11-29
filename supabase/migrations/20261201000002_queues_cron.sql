-- =====================================================================
-- Grant Monitor — migracja 0002: kolejki pgmq + zadania pg_cron
-- CLAUDE.md §3.5: kolejki czytane przez workery (Vercel cron), które kończą pracę przy pustej kolejce.
-- pg_cron robi wyłącznie utrzymanie w bazie (bez wywołań HTTP aplikacji — docs/01 §2).
-- =====================================================================

create extension if not exists pgmq;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------
-- KOLEJKI
-- ---------------------------------------------------------------------
select pgmq.create('crawl');
select pgmq.create('extract');
select pgmq.create('parse_doc');
select pgmq.create('enrich');
select pgmq.create('notify');

-- Lista dozwolonych kolejek w jednym miejscu (wrappery nie przyjmują dowolnej nazwy).
create or replace function public.queue_assert_name(p_queue text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_queue is null or p_queue not in ('crawl','extract','parse_doc','enrich','notify') then
    raise exception 'unknown queue: %', p_queue using errcode = '22023';
  end if;
end $$;
revoke all on function public.queue_assert_name(text) from public, anon, authenticated;

-- SECURITY DEFINER: rola service_role (worker przez PostgREST) nie ma uprawnień do schematu pgmq;
-- wrapper udostępnia tylko wysyłkę do kolejek z białej listy. Wykonuje wyłącznie service_role.
create or replace function public.queue_send(p_queue text, p_message jsonb, p_delay_seconds int default 0)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  perform public.queue_assert_name(p_queue);
  select * into v_id from pgmq.send(p_queue, p_message, greatest(coalesce(p_delay_seconds, 0), 0));
  return v_id;
end $$;
revoke all on function public.queue_send(text, jsonb, int) from public, anon, authenticated;
grant execute on function public.queue_send(text, jsonb, int) to service_role;

-- SECURITY DEFINER: jak queue_send — odczyt z ustawieniem visibility timeout; tylko service_role.
create or replace function public.queue_read(p_queue text, p_vt_seconds int, p_qty int)
returns table (msg_id bigint, read_ct int, enqueued_at timestamptz, message jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.queue_assert_name(p_queue);
  if p_qty is null or p_qty < 1 or p_qty > 100 then
    raise exception 'qty out of range: %', p_qty using errcode = '22023';
  end if;
  return query
    select r.msg_id, r.read_ct, r.enqueued_at, r.message
    from pgmq.read(p_queue, greatest(coalesce(p_vt_seconds, 60), 1), p_qty) r;
end $$;
revoke all on function public.queue_read(text, int, int) from public, anon, authenticated;
grant execute on function public.queue_read(text, int, int) to service_role;

-- SECURITY DEFINER: usunięcie przetworzonej wiadomości; tylko service_role.
create or replace function public.queue_delete(p_queue text, p_msg_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_ok boolean;
begin
  perform public.queue_assert_name(p_queue);
  select * into v_ok from pgmq.delete(p_queue, p_msg_id);
  return v_ok;
end $$;
revoke all on function public.queue_delete(text, bigint) from public, anon, authenticated;
grant execute on function public.queue_delete(text, bigint) to service_role;

-- SECURITY DEFINER: przeniesienie wiadomości, która wyczerpała próby, do archiwum (dowód błędu); tylko service_role.
create or replace function public.queue_archive(p_queue text, p_msg_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_ok boolean;
begin
  perform public.queue_assert_name(p_queue);
  select * into v_ok from pgmq.archive(p_queue, p_msg_id);
  return v_ok;
end $$;
revoke all on function public.queue_archive(text, bigint) from public, anon, authenticated;
grant execute on function public.queue_archive(text, bigint) to service_role;

-- SECURITY DEFINER: długości kolejek dla panelu zdrowia i alertów; tylko service_role (personel czyta pipeline_health).
create or replace function public.queue_lengths()
returns table (queue_name text, queue_length bigint, oldest_msg_age_sec int)
language plpgsql security definer set search_path = '' as $$
begin
  return query
    select q.n, m.queue_length, m.oldest_msg_age_sec
    from unnest(array['crawl','extract','parse_doc','enrich','notify']) as q(n)
    cross join lateral pgmq.metrics(q.n) m;
end $$;
revoke all on function public.queue_lengths() from public, anon, authenticated;
grant execute on function public.queue_lengths() to service_role;

-- ---------------------------------------------------------------------
-- UTRZYMANIE (wywoływane przez pg_cron jako właściciel — bez SECURITY DEFINER)
-- ---------------------------------------------------------------------
create or replace function public.pipeline_health_snapshot()
returns void language plpgsql set search_path = '' as $$
declare
  v_runs_24h int;
  v_runs_err_24h int;
  v_extr_1h int;
  v_extr_err_1h int;
begin
  select count(*), count(*) filter (where r.error_code is not null or coalesce(r.http_status, 0) >= 400)
    into v_runs_24h, v_runs_err_24h
    from public.source_runs r where r.started_at > now() - interval '24 hours';
  select count(*), count(*) filter (where e.status <> 'ok' and e.status <> 'skipped')
    into v_extr_1h, v_extr_err_1h
    from public.extraction_runs e where e.created_at > now() - interval '1 hour';

  insert into public.pipeline_health (
    captured_at, sources_active, sources_checked_24h, sources_needs_attention,
    crawl_error_rate_24h, extraction_error_rate_1h, snapshots_unextracted_6h,
    queue_crawl, queue_extract, queue_parse_doc,
    new_calls_24h, new_documents_24h, ai_cost_usd_24h)
  values (
    date_trunc('minute', now()),
    (select count(*) from public.sources s where s.status = 'active' and s.scope_approved),
    (select count(*) from public.sources s where s.last_checked_at > now() - interval '24 hours'),
    (select count(*) from public.sources s where s.status = 'needs_attention'),
    case when v_runs_24h = 0 then 0 else round(100.0 * v_runs_err_24h / v_runs_24h, 2) end,
    case when v_extr_1h = 0 then 0 else round(100.0 * v_extr_err_1h / v_extr_1h, 2) end,
    (select count(*) from public.source_snapshots sn
       where sn.captured_at < now() - interval '6 hours'
         and not exists (select 1 from public.extraction_runs e where e.snapshot_id = sn.id)),
    (select ql.queue_length from public.queue_lengths() ql where ql.queue_name = 'crawl'),
    (select ql.queue_length from public.queue_lengths() ql where ql.queue_name = 'extract'),
    (select ql.queue_length from public.queue_lengths() ql where ql.queue_name = 'parse_doc'),
    (select count(*) from public.funding_calls c where c.created_at > now() - interval '24 hours'),
    (select count(*) from public.documents d where d.first_seen_at > now() - interval '24 hours'),
    (select coalesce(sum(a.cost_usd), 0) from public.ai_calls a where a.created_at > now() - interval '24 hours')
  )
  on conflict (captured_at) do nothing;
end $$;
revoke all on function public.pipeline_health_snapshot() from public, anon, authenticated;
grant execute on function public.pipeline_health_snapshot() to service_role;

-- Archiwizacja: zamknięte nabory 90 dni po terminie (docs/02 §2.4). Ciągłe nie wygasają automatycznie.
-- Zmiana statusu loguje się triggerem tg_log_call_changes (zdarzenie 'archived').
create or replace function public.archive_expired_calls()
returns int language plpgsql set search_path = '' as $$
declare
  v_count int;
begin
  update public.funding_calls c
     set status = 'archived'
   where c.status in ('closed','results','cancelled')
     and c.selection_mode <> 'continuous'
     and c.closes_at is not null
     and c.closes_at < current_date - 90;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.archive_expired_calls() from public, anon, authenticated;

-- Retencja logów technicznych (dane osobowe minimalizowane — docs/07).
create or replace function public.purge_technical_logs()
returns void language plpgsql set search_path = '' as $$
begin
  delete from public.lead_submission_log where created_at < now() - interval '30 days';
  delete from public.pipeline_health where captured_at < now() - interval '400 days';
  -- niepotwierdzone zapisy na listę po 30 dniach (zgody zostają jako dowód)
  delete from public.alert_subscriptions
   where confirmed_at is null and created_at < now() - interval '30 days';
end $$;
revoke all on function public.purge_technical_logs() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- HARMONOGRAMY pg_cron (nazwy = rzeczywista częstotliwość, CLAUDE.md §3.14)
-- cron.schedule z nazwą jest idempotentne (nadpisuje istniejące zadanie).
-- ---------------------------------------------------------------------
select cron.schedule('pipeline-health-hourly', '5 * * * *', 'select public.pipeline_health_snapshot()');
select cron.schedule('archive-expired-calls-daily', '15 2 * * *', 'select public.archive_expired_calls()');
select cron.schedule('purge-technical-logs-daily', '45 2 * * *', 'select public.purge_technical_logs()');

-- ---------------------------------------------------------------------
-- DEDUPLIKACJA ALERTÓW (src/lib/alerts.ts) — atomowo: true = wyślij, false = stłumiony w oknie
-- ---------------------------------------------------------------------
create or replace function public.alert_claim(p_key text, p_severity text, p_subject text, p_window_minutes int)
returns boolean language plpgsql set search_path = '' as $$
declare
  v_claimed boolean;
begin
  insert into public.alert_log as a (dedup_key, severity, subject)
  values (p_key, p_severity, left(p_subject, 300))
  on conflict (dedup_key) do update
     set last_sent_at = now(), severity = excluded.severity, subject = excluded.subject, suppressed_count = 0
   where a.last_sent_at < now() - make_interval(mins => greatest(p_window_minutes, 1))
  returning true into v_claimed;
  if v_claimed then return true; end if;
  update public.alert_log set suppressed_count = suppressed_count + 1 where dedup_key = p_key;
  return false;
end $$;
revoke all on function public.alert_claim(text, text, text, int) from public, anon, authenticated;
grant execute on function public.alert_claim(text, text, text, int) to service_role;

create or replace function public.alert_record_error(p_key text, p_error text)
returns void language sql set search_path = '' as $$
  update public.alert_log set last_error = left(p_error, 1000) where dedup_key = p_key;
$$;
revoke all on function public.alert_record_error(text, text) from public, anon, authenticated;
grant execute on function public.alert_record_error(text, text) to service_role;

-- Dzienny koszt AI (budżet w src/lib/ai/client.ts) — doba UTC
create or replace function public.ai_cost_today_usd()
returns numeric language sql stable set search_path = '' as $$
  select coalesce(sum(cost_usd), 0) from public.ai_calls where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;
revoke all on function public.ai_cost_today_usd() from public, anon, authenticated;
grant execute on function public.ai_cost_today_usd() to service_role;
