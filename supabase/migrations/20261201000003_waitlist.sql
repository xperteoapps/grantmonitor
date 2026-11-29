-- =====================================================================
-- Grant Monitor — migracja 0003: lista oczekujących („Wkrótce”) z double opt-in
-- Decyzja D3 (F0): lista żyje w alert_subscriptions (source='waitlist') — bez tymczasowych tabel.
-- CLAUDE.md §3.12: honeypot (aplikacja), rate-limit per IP-hash, klucz idempotencji, normalizacja,
-- zgody append-only z wersją treści, całość w jednej transakcji (RPC).
-- RPC wywołuje wyłącznie serwer (service_role); klient nie ma dostępu.
-- =====================================================================

-- Klucz idempotencji dla formularzy publicznych
alter table public.lead_submission_log add column idempotency_key text;
create unique index lead_submission_log_idem_uidx on public.lead_submission_log (endpoint, idempotency_key)
  where idempotency_key is not null;

-- Treść zgody v1 — PROJEKT do akceptacji Mata (zmiana treści = nowa wersja, nigdy UPDATE).
insert into public.consent_texts (consent_type, version, body) values
  ('marketing_email', 'waitlist-2026-12-v1',
   'Wyrażam zgodę na otrzymywanie od Xperteo (administrator serwisu grantmonitor.pl) wiadomości e-mail '
   || 'z informacją o uruchomieniu serwisu Grant Monitor oraz o nowych naborach na dotacje. '
   || 'Zgodę mogę wycofać w każdej chwili, klikając link w stopce wiadomości.');

-- ---------------------------------------------------------------------
-- Zapis na listę
-- ---------------------------------------------------------------------
create or replace function public.waitlist_subscribe(
  p_email text,
  p_consent_text_id uuid,
  p_token_hash text,
  p_ip_hash text,
  p_user_agent text,
  p_idempotency_key text,
  p_max_per_hour int default 5
)
returns table (status text, subscription_id uuid, send_email boolean)
language plpgsql set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_ct public.consent_type;
  v_recent int;
  v_sub public.alert_subscriptions%rowtype;
begin
  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    return query select 'invalid_email'::text, null::uuid, false; return;
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'token hash must be sha256 hex' using errcode = '22023';
  end if;
  if p_ip_hash is null or length(p_ip_hash) < 32 then
    raise exception 'ip hash required' using errcode = '22023';
  end if;

  select ct.consent_type into v_ct from public.consent_texts ct where ct.id = p_consent_text_id;
  if v_ct is distinct from 'marketing_email'::public.consent_type then
    return query select 'invalid_consent'::text, null::uuid, false; return;
  end if;

  -- Idempotencja: ten sam klucz = ta sama odpowiedź bez skutków ubocznych
  if p_idempotency_key is not null and exists (
       select 1 from public.lead_submission_log l
        where l.endpoint = 'waitlist' and l.idempotency_key = p_idempotency_key) then
    return query select 'duplicate'::text, null::uuid, false; return;
  end if;

  -- Rate-limit per IP-hash (okno 1 h)
  select count(*) into v_recent from public.lead_submission_log l
   where l.endpoint = 'waitlist' and l.ip_hash = p_ip_hash and l.created_at > now() - interval '1 hour';
  if v_recent >= p_max_per_hour then
    return query select 'rate_limited'::text, null::uuid, false; return;
  end if;

  insert into public.lead_submission_log (endpoint, ip_hash, idempotency_key)
  values ('waitlist', p_ip_hash, p_idempotency_key);

  select * into v_sub from public.alert_subscriptions s
   where s.email = v_email and s.source = 'waitlist' for update;

  -- Zgoda zawsze zapisywana (dowód każdego wyrażenia), append-only
  insert into public.consents (email, consent_type, consent_text_id, granted, ip_hash, user_agent)
  values (v_email, v_ct, p_consent_text_id, true, p_ip_hash, left(p_user_agent, 500));

  if v_sub.id is null then
    insert into public.alert_subscriptions (email, source, confirm_token_hash, confirm_expires_at, confirm_sent_count)
    values (v_email, 'waitlist', p_token_hash, now() + interval '48 hours', 1)
    returning * into v_sub;
    return query select 'pending'::text, v_sub.id, true; return;
  end if;

  if v_sub.confirmed_at is not null and v_sub.unsubscribed_at is null then
    return query select 'already_confirmed'::text, v_sub.id, false; return;
  end if;

  if v_sub.unsubscribed_at is null and v_sub.confirm_sent_count >= 5 then
    return query select 'too_many_attempts'::text, v_sub.id, false; return;
  end if;

  update public.alert_subscriptions s
     set confirm_token_hash = p_token_hash,
         confirm_expires_at = now() + interval '48 hours',
         confirm_sent_count = case when s.unsubscribed_at is not null then 1 else s.confirm_sent_count + 1 end,
         confirmed_at = null,
         unsubscribed_at = null
   where s.id = v_sub.id;
  return query select 'pending'::text, v_sub.id, true;
end $$;
revoke all on function public.waitlist_subscribe(text, uuid, text, text, text, text, int) from public, anon, authenticated;
grant execute on function public.waitlist_subscribe(text, uuid, text, text, text, text, int) to service_role;

-- ---------------------------------------------------------------------
-- Potwierdzenie (link z e-maila zawiera surowy token; w bazie tylko SHA-256)
-- ---------------------------------------------------------------------
create or replace function public.waitlist_confirm(p_token_hash text)
returns text language plpgsql set search_path = '' as $$
declare
  v_sub public.alert_subscriptions%rowtype;
begin
  select * into v_sub from public.alert_subscriptions s
   where s.confirm_token_hash = p_token_hash for update;
  if v_sub.id is null then return 'invalid'; end if;
  if v_sub.confirmed_at is not null then return 'already_confirmed'; end if;
  if v_sub.confirm_expires_at < now() then return 'expired'; end if;
  update public.alert_subscriptions s
     set confirmed_at = now(), confirm_token_hash = null, confirm_expires_at = null
   where s.id = v_sub.id;
  return 'confirmed';
end $$;
revoke all on function public.waitlist_confirm(text) from public, anon, authenticated;
grant execute on function public.waitlist_confirm(text) to service_role;

-- ---------------------------------------------------------------------
-- Wypisanie: wycofanie zgody = nowy wiersz granted=false (docs/02 §2.9)
-- ---------------------------------------------------------------------
create or replace function public.waitlist_unsubscribe(p_unsubscribe_token text)
returns text language plpgsql set search_path = '' as $$
declare
  v_sub public.alert_subscriptions%rowtype;
  v_text uuid;
begin
  select * into v_sub from public.alert_subscriptions s
   where s.unsubscribe_token = p_unsubscribe_token for update;
  if v_sub.id is null then return 'invalid'; end if;
  if v_sub.unsubscribed_at is not null then return 'already_unsubscribed'; end if;
  update public.alert_subscriptions s set unsubscribed_at = now() where s.id = v_sub.id;
  select ct.id into v_text from public.consent_texts ct
   where ct.consent_type = 'marketing_email' order by ct.valid_from desc limit 1;
  insert into public.consents (email, consent_type, consent_text_id, granted)
  values (v_sub.email, 'marketing_email', v_text, false);
  return 'unsubscribed';
end $$;
revoke all on function public.waitlist_unsubscribe(text) from public, anon, authenticated;
grant execute on function public.waitlist_unsubscribe(text) to service_role;
