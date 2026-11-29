-- =====================================================================
-- Grant Monitor — migracja 0001: schemat bazowy
-- Zasady (CLAUDE.md §3.2): RLS na każdej tabeli, search_path = '' w funkcjach,
-- SECURITY DEFINER tylko z uzasadnieniem + REVOKE FROM PUBLIC, anon, authenticated.
-- Przegląd F0 (2026-11-29): poprawki M1–M10 opisane w docs/DECYZJE.md (ADR-009).
-- Testy RLS: tests/db/rls.test.ts (vitest, lokalny stos Supabase).
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
-- pgmq i pg_cron włączane w osobnej migracji 0002 (wymagają konfiguracji w panelu Supabase).

-- ---------------------------------------------------------------------
-- ENUMY
-- ---------------------------------------------------------------------
create type public.institution_kind as enum
  ('ministry','managing_authority','intermediate_body','agency','fund','labour_office','psf_operator','lgd','other');

create type public.program_level as enum
  ('national','regional','kpo','national_fund','eu_direct','interreg','cap','other');

create type public.source_kind as enum
  ('call_list','call_page','schedule_document','schedule_page','news_list','control_aggregator');

create type public.source_status as enum
  ('draft','active','paused','needs_attention','retired');

create type public.call_status as enum
  ('planned','announced','open','suspended','closed','results','cancelled','archived');

create type public.selection_mode as enum
  ('competitive','non_competitive','continuous','unknown');

create type public.date_precision as enum
  ('exact','month','quarter','half_year','estimated','continuous','unknown');

create type public.verification_status as enum
  ('unverified','ai_extracted','human_verified','needs_recheck');

create type public.state_aid_type as enum
  ('de_minimis','gber','none','mixed','unknown');

create type public.company_size as enum ('micro','small','medium','large');

create type public.doc_role as enum
  ('announcement','rules','criteria','application_template','attachment','results','faq','schedule','other');

create type public.parse_status as enum
  ('pending','processing','done','failed','needs_ocr','skipped');

create type public.call_event_type as enum
  ('created','announced','opened','deadline_changed','budget_changed','suspended','resumed',
   'closed','results_published','cancelled','corrected','archived');

create type public.requirement_kind as enum
  ('eligibility','eligible_cost','ineligible_cost','priority','required_attachment','other');

create type public.lead_status as enum
  ('new','contacting','qualified','disqualified','listed','sold','returned','won','lost');

create type public.lead_timeline as enum ('0_3m','3_6m','6_12m','12m_plus','unknown');

create type public.consent_type as enum
  ('data_processing','share_with_partners','marketing_email','marketing_phone');

create type public.platform_role as enum ('admin','verifier','sdr');

create type public.org_role as enum ('owner','admin','member');

create type public.offer_type as enum ('shared','exclusive','meeting');

create type public.point_reason as enum
  ('package_purchase','plan_monthly','lead_purchase','refund','adjustment');

-- ---------------------------------------------------------------------
-- FUNKCJE POMOCNICZE
-- ---------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- UŻYTKOWNICY I ROLE
-- ---------------------------------------------------------------------
create table public.platform_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.platform_role not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
alter table public.platform_roles enable row level security;

-- SECURITY DEFINER: potrzebne, żeby polityki RLS innych tabel mogły sprawdzić rolę
-- bez rekurencji RLS na platform_roles. Zwraca tylko bool dla auth.uid().
create or replace function public.has_platform_role(p_role public.platform_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_roles
    where user_id = auth.uid() and (role = p_role or role = 'admin')
  );
$$;
revoke all on function public.has_platform_role(public.platform_role) from public, anon, authenticated;
grant execute on function public.has_platform_role(public.platform_role) to authenticated;

create policy platform_roles_self_read on public.platform_roles
  for select to authenticated using (user_id = auth.uid() or public.has_platform_role('admin'));

-- ---------------------------------------------------------------------
-- SŁOWNIKI
-- ---------------------------------------------------------------------
create table public.dict_beneficiary_types (
  code text primary key,          -- np. 'msp', 'duze_przedsiebiorstwo', 'jst', 'ngo', 'uczelnia', 'rolnik', 'osoba_fizyczna'
  label text not null,
  is_business boolean not null default false
);
create table public.dict_project_goals (
  code text primary key,          -- np. 'maszyny', 'br', 'oze', 'efektywnosc_energetyczna', 'cyfryzacja', 'eksport', 'szkolenia'
  label text not null,
  seo_slug text not null unique
);
alter table public.dict_beneficiary_types enable row level security;
alter table public.dict_project_goals enable row level security;
create policy dict_bt_read on public.dict_beneficiary_types for select to anon, authenticated using (true);
create policy dict_pg_read on public.dict_project_goals for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------
-- INSTYTUCJE, PROGRAMY, DZIAŁANIA
-- ---------------------------------------------------------------------
create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  kind public.institution_kind not null default 'other',
  voivodeship text,                 -- kod TERYT województwa 2-cyfrowy, null = krajowa
  website text,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,        -- 'FENG', 'FEnIKS', 'FEDS', 'KPO', 'NFOSIGW', 'KFS' ...
  name text not null,
  perspective text,                 -- '2021-2027', '2023-2027', 'KPO', null dla krajowych bez perspektywy
  level public.program_level not null,
  voivodeship text,
  managing_institution_id uuid references public.institutions(id),
  website text,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.program_measures (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs(id) on delete cascade,
  code text not null,               -- 'FENG.01.01'
  name text not null,
  description text,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (program_id, code)
);

alter table public.institutions enable row level security;
alter table public.programs enable row level security;
alter table public.program_measures enable row level security;
create policy inst_read on public.institutions for select to anon, authenticated using (true);
create policy prog_read on public.programs for select to anon, authenticated using (true);
create policy meas_read on public.program_measures for select to anon, authenticated using (true);
create policy inst_staff_write on public.institutions for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));
create policy prog_staff_write on public.programs for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));
create policy meas_staff_write on public.program_measures for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));

-- ---------------------------------------------------------------------
-- ŹRÓDŁA I CRAWL
-- ---------------------------------------------------------------------
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id),
  program_id uuid references public.programs(id),
  name text not null,
  url text not null unique,
  source_kind public.source_kind not null,
  status public.source_status not null default 'draft',
  scope_approved boolean not null default false,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  approval_note text,               -- wymagane przy zatwierdzeniu (constraint niżej)
  check_interval_minutes int not null default 360
    check (check_interval_minutes between 30 and 720),  -- lekcja: tygodniowe interwały gubią krótkie nabory
  next_check_at timestamptz not null default now(),
  last_checked_at timestamptz,
  last_changed_at timestamptz,
  consecutive_failures int not null default 0,
  fetch_mode text not null default 'http' check (fetch_mode in ('http','headless')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sources_approval_complete check (
    scope_approved = false or (approved_by is not null and approved_at is not null and length(coalesce(approval_note,'')) >= 10)
  )
);
create index sources_due_idx on public.sources (next_check_at) where status = 'active' and scope_approved;

create table public.source_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  http_status int,
  error_code text,
  error_message text,
  bytes int,
  content_hash text,
  changed boolean
);
create index source_runs_source_idx on public.source_runs (source_id, started_at desc);

create table public.source_snapshots (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources(id) on delete cascade,
  run_id uuid references public.source_runs(id) on delete set null,
  url text not null,
  captured_at timestamptz not null default now(),
  content_hash text not null,
  storage_path text,                -- surowy HTML w Storage
  extracted_text text check (length(extracted_text) <= 200000),
  unique (source_id, content_hash)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  url text not null,
  title text,
  file_type text not null check (file_type in ('pdf','docx','doc','xlsx','xls','odt','ods','zip','html','other')),
  sha256 text,
  size_bytes bigint,
  storage_path text,
  parse_status public.parse_status not null default 'pending',
  parse_error text,
  parsed_text text,
  page_count int,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (url)
);

-- Fragmenty dokumentów pod wyszukiwanie semantyczne i Grant Advisora.
-- Wymiar wektora zależny od modelu embeddingów — decyzja ADR-004. Zmiana wymiaru = nowa migracja.
create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_index int not null,
  page_from int,
  page_to int,
  heading text,
  content text not null,
  embedding extensions.vector(1024),
  unique (document_id, chunk_index)
);

alter table public.sources enable row level security;
alter table public.source_runs enable row level security;
alter table public.source_snapshots enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;

create policy sources_staff on public.sources for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));
create policy runs_staff on public.source_runs for select to authenticated using (public.has_platform_role('verifier'));
create policy snaps_staff on public.source_snapshots for select to authenticated using (public.has_platform_role('verifier'));
-- metadane dokumentów są publiczne (lista załączników na karcie naboru); tekst czytamy tylko przez RPC
create policy docs_public_read on public.documents for select to anon, authenticated using (true);
create policy chunks_staff on public.document_chunks for select to authenticated using (public.has_platform_role('verifier'));
-- Kolumn parsed_text/parse_error/storage_path nie wystawiamy anonom.
-- UWAGA: REVOKE na kolumnach NIE działa przy grancie tabelowym (Supabase domyślnie daje anon SELECT na tabeli).
-- Dlatego: odbieramy grant tabelowy i nadajemy kolumnowy. Test RLS musi to potwierdzić.
-- M1 (przegląd F0): to samo dotyczy `authenticated` — polityka docs_public_read obejmuje też zalogowanych bez roli.
-- Personel czyta parsed_text przez RPC (F1) albo worker przez service_role.
revoke select on public.documents from anon, authenticated;
grant select (id, source_id, url, title, file_type, size_bytes, parse_status, page_count, first_seen_at, last_seen_at)
  on public.documents to anon, authenticated;

-- ---------------------------------------------------------------------
-- NABORY (jedyny model naborów — CLAUDE.md §3.8)
-- ---------------------------------------------------------------------
create table public.funding_calls (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  call_number text,                 -- znormalizowany, np. 'FENG.01.01-IP.02-001/26' — twardy klucz dedup
  title text not null,
  program_id uuid references public.programs(id),
  measure_id uuid references public.program_measures(id),
  institution_id uuid references public.institutions(id),
  primary_source_id uuid references public.sources(id),
  status public.call_status not null default 'announced',
  selection_mode public.selection_mode not null default 'unknown',
  announced_at date,
  opens_at date,
  closes_at date,
  date_precision public.date_precision not null default 'unknown',
  budget_amount numeric(16,2) check (budget_amount >= 0),
  currency text not null default 'PLN',
  funding_rate_min numeric(5,2) check (funding_rate_min between 0 and 100),
  funding_rate_max numeric(5,2) check (funding_rate_max between 0 and 100),
  min_project_value numeric(16,2),
  max_project_value numeric(16,2),
  min_support_amount numeric(16,2),
  max_support_amount numeric(16,2),
  own_contribution_min_pct numeric(5,2),
  state_aid public.state_aid_type not null default 'unknown',
  company_sizes public.company_size[] not null default '{}',
  voivodeships text[] not null default '{}',   -- kody TERYT; pusta tablica = cała Polska
  counties text[] not null default '{}',
  summary text,
  official_url text,
  application_url text,
  verification_status public.verification_status not null default 'ai_extracted',
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  extraction_confidence numeric(3,2),
  prompt_version text,
  search_tsv tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint funding_rate_order check (funding_rate_min is null or funding_rate_max is null or funding_rate_min <= funding_rate_max),
  constraint dates_order check (opens_at is null or closes_at is null or opens_at <= closes_at)
);
create unique index funding_calls_call_number_uidx on public.funding_calls (call_number) where call_number is not null;
create index funding_calls_status_closes_idx on public.funding_calls (status, closes_at);
create index funding_calls_voiv_gin on public.funding_calls using gin (voivodeships);
create index funding_calls_tsv_gin on public.funding_calls using gin (search_tsv);
create trigger funding_calls_updated_at before update on public.funding_calls
  for each row execute function public.tg_set_updated_at();

create table public.call_beneficiary_types (
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  beneficiary_code text not null references public.dict_beneficiary_types(code),
  primary key (call_id, beneficiary_code)
);
create table public.call_project_goals (
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  goal_code text not null references public.dict_project_goals(code),
  primary key (call_id, goal_code)
);
create table public.call_requirements (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  kind public.requirement_kind not null,
  text text not null,
  evidence_quote text,
  document_id uuid references public.documents(id) on delete set null,
  sort_order int not null default 0
);
-- Kryteria oceny — fundament Grant Advisora
create table public.call_evaluation_criteria (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  code text,
  name text not null,
  kind text not null check (kind in ('formal','access','merit','bonus','ranking')),
  max_points numeric(6,2),
  min_points_required numeric(6,2),
  description text,
  document_id uuid references public.documents(id) on delete set null,
  sort_order int not null default 0
);
create table public.call_documents (
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  role public.doc_role not null default 'attachment',
  primary key (call_id, document_id)
);

-- Harmonogramy: nabory planowane, zanim pojawi się ogłoszenie
create table public.call_schedule_entries (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  program_id uuid references public.programs(id),
  measure_code text,
  title text not null,
  beneficiary_text text,
  planned_opens_at date,
  planned_closes_at date,
  date_precision public.date_precision not null default 'month',
  budget_amount numeric(16,2),
  schedule_version_date date,       -- data uchwały/aktualizacji harmonogramu
  linked_call_id uuid references public.funding_calls(id) on delete set null,
  is_current boolean not null default true,  -- false = zastąpiony nowszą wersją harmonogramu
  raw_row jsonb,                    -- surowy wiersz do audytu (dopuszczalny jsonb: nie jest czytany przez logikę biznesową)
  created_at timestamptz not null default now()
);
create index schedule_current_idx on public.call_schedule_entries (planned_opens_at) where is_current;

create table public.field_evidence (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  field_name text not null,
  value_text text,
  quote text not null,
  snapshot_id uuid references public.source_snapshots(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  url text,
  created_at timestamptz not null default now()
);

create table public.funding_call_events (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  event_type public.call_event_type not null,
  field_name text,
  old_value text,
  new_value text,
  occurred_at timestamptz not null default now(),
  actor text not null default 'system'   -- 'system' | 'extraction' | user id
);
create index call_events_call_idx on public.funding_call_events (call_id, occurred_at desc);

create table public.field_locks (
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  field_name text not null,
  locked_by uuid references auth.users(id),
  locked_at timestamptz not null default now(),
  primary key (call_id, field_name)
);

create table public.call_change_proposals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.funding_calls(id) on delete cascade,
  field_name text not null,
  current_value text,
  proposed_value text,
  evidence_quote text,
  extraction_run_id uuid,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- Trigger: zdarzenia przy zmianie kluczowych pól (historia naboru jak w kiedynabory/funduszach)
-- SECURITY DEFINER: trigger musi wstawić wiersz do funding_call_events, na której klienci (weryfikator)
-- nie mają polityki INSERT — historia ma być pisana wyłącznie przez trigger, nie ręcznie (M2, przegląd F0).
-- Funkcja trigger nie może być wywołana bezpośrednio (returns trigger); dodatkowo REVOKE niżej.
create or replace function public.tg_log_call_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.funding_call_events(call_id, event_type) values (new.id, 'created');
    return new;
  end if;
  if new.closes_at is distinct from old.closes_at or new.opens_at is distinct from old.opens_at then
    insert into public.funding_call_events(call_id, event_type, field_name, old_value, new_value)
    values (new.id, 'deadline_changed', 'opens_at/closes_at',
            concat_ws(' → ', old.opens_at, old.closes_at), concat_ws(' → ', new.opens_at, new.closes_at));
  end if;
  if new.budget_amount is distinct from old.budget_amount then
    insert into public.funding_call_events(call_id, event_type, field_name, old_value, new_value)
    values (new.id, 'budget_changed', 'budget_amount', old.budget_amount::text, new.budget_amount::text);
  end if;
  if new.status is distinct from old.status then
    insert into public.funding_call_events(call_id, event_type, field_name, old_value, new_value)
    values (new.id,
      case new.status
        when 'announced' then 'announced'::public.call_event_type
        when 'open' then 'opened'
        when 'suspended' then 'suspended'
        when 'closed' then 'closed'
        when 'results' then 'results_published'
        when 'cancelled' then 'cancelled'
        when 'archived' then 'archived'
        else 'corrected' end,
      'status', old.status::text, new.status::text);
  end if;
  return new;
end $$;
revoke all on function public.tg_log_call_changes() from public, anon, authenticated;
create trigger funding_calls_log after insert or update on public.funding_calls
  for each row execute function public.tg_log_call_changes();

alter table public.funding_calls enable row level security;
alter table public.call_beneficiary_types enable row level security;
alter table public.call_project_goals enable row level security;
alter table public.call_requirements enable row level security;
alter table public.call_evaluation_criteria enable row level security;
alter table public.call_documents enable row level security;
alter table public.call_schedule_entries enable row level security;
alter table public.field_evidence enable row level security;
alter table public.funding_call_events enable row level security;
alter table public.field_locks enable row level security;
alter table public.call_change_proposals enable row level security;

-- Publiczny odczyt: tylko nabory nieoznaczone jako unverified
create policy calls_public_read on public.funding_calls for select to anon, authenticated
  using (verification_status in ('ai_extracted','human_verified'));
create policy calls_staff_all on public.funding_calls for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));

create policy cbt_read on public.call_beneficiary_types for select to anon, authenticated using (true);
create policy cpg_read on public.call_project_goals for select to anon, authenticated using (true);
create policy creq_read on public.call_requirements for select to anon, authenticated using (true);
create policy ccrit_read on public.call_evaluation_criteria for select to anon, authenticated using (true);
create policy cdoc_read on public.call_documents for select to anon, authenticated using (true);
create policy sched_read on public.call_schedule_entries for select to anon, authenticated using (is_current);
create policy evid_read on public.field_evidence for select to anon, authenticated using (true);
create policy events_read on public.funding_call_events for select to anon, authenticated using (true);
create policy locks_staff on public.field_locks for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));
create policy proposals_staff on public.call_change_proposals for all to authenticated
  using (public.has_platform_role('verifier')) with check (public.has_platform_role('verifier'));
-- Zapisy do pozostałych tabel naborowych wykonuje worker (service_role omija RLS) lub weryfikator przez RPC.

-- ---------------------------------------------------------------------
-- LOGI AI I EKSTRAKCJI (CLAUDE.md §3.4 — żadnych cichych awarii)
-- ---------------------------------------------------------------------
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  purpose text not null,            -- 'extract_call','parse_schedule','triage','match_reason','ocr','advisor_section','selftest'
  model text not null,
  prompt_version text,
  status text not null default 'ok' check (status in ('ok','error','budget_blocked')),
  attempt int not null default 1,   -- numer próby (retry 429/5xx)
  provider_request_id text,         -- request-id Anthropic do zgłoszeń
  http_status int,
  provider_error_type text,
  provider_error_message text,
  input_tokens int,
  output_tokens int,
  cache_read_tokens int,
  cache_write_tokens int,
  cost_usd numeric(10,5),
  latency_ms int,
  ref_table text,
  ref_id uuid,
  created_at timestamptz not null default now()
);
create index ai_calls_created_idx on public.ai_calls (created_at desc);
create index ai_calls_errors_idx on public.ai_calls (created_at desc) where status <> 'ok';

create table public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid references public.source_snapshots(id) on delete set null,
  ai_call_id uuid references public.ai_calls(id) on delete set null,
  prompt_version text not null,
  status text not null check (status in ('ok','provider_error','invalid_json','validation_failed','skipped')),
  action text check (action in ('insert','update','proposal','skip_general','skip_expired','skip_duplicate','schedule_entries')),
  call_id uuid references public.funding_calls(id) on delete set null,
  validation_errors text[],
  result jsonb,                     -- surowy wynik modelu do audytu; logika czyta tylko zwalidowane kolumny
  created_at timestamptz not null default now()
);

create table public.pipeline_health (
  captured_at timestamptz primary key default now(),
  sources_active int,
  sources_checked_24h int,
  sources_needs_attention int,
  crawl_error_rate_24h numeric(5,2),
  extraction_error_rate_1h numeric(5,2),
  snapshots_unextracted_6h int,
  queue_crawl int,
  queue_extract int,
  queue_parse_doc int,
  new_calls_24h int,
  new_documents_24h int,
  ai_cost_usd_24h numeric(10,2)
);

alter table public.ai_calls enable row level security;
alter table public.extraction_runs enable row level security;
alter table public.pipeline_health enable row level security;
create policy ai_calls_staff on public.ai_calls for select to authenticated using (public.has_platform_role('admin'));
create policy extr_staff on public.extraction_runs for select to authenticated using (public.has_platform_role('verifier'));
create policy health_staff on public.pipeline_health for select to authenticated using (public.has_platform_role('verifier'));

-- ---------------------------------------------------------------------
-- FIRMY, LEADY, ZGODY
-- ---------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  nip text not null unique check (nip ~ '^[0-9]{10}$'),
  regon text,
  krs text,
  name text,
  legal_form text,
  pkd_main text,
  pkd_codes text[] not null default '{}',
  voivodeship text,
  county text,
  city text,
  postal_code text,
  registration_date date,
  vat_active boolean,
  size_declared public.company_size,
  had_eu_funding boolean,           -- z listy projektów FE / Kohesio
  enriched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.company_enrichments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null check (provider in ('gus_bir','krs','ceidg','vat_whitelist','fe_projects')),
  http_status int,
  raw jsonb,
  fetched_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  full_name text,
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  job_title text,
  created_at timestamptz not null default now()
);

create table public.lead_projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  description text not null check (length(description) >= 20),
  budget_pln numeric(16,2),
  own_contribution_ready boolean,
  timeline public.lead_timeline not null default 'unknown',
  location_voivodeship text,
  location_city text,
  has_advisor text check (has_advisor in ('yes','no','unknown')) default 'unknown',
  created_at timestamptz not null default now()
);
create table public.lead_project_goals (
  project_id uuid not null references public.lead_projects(id) on delete cascade,
  goal_code text not null references public.dict_project_goals(code),
  primary key (project_id, goal_code)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id),
  contact_id uuid references public.contacts(id),
  project_id uuid references public.lead_projects(id),
  origin text not null check (origin in ('nip_check','call_page_form','meta_lead_ads','google_ads_form','phone','partner_referral','manual')),
  origin_call_id uuid references public.funding_calls(id),
  utm_source text, utm_medium text, utm_campaign text, utm_content text, gclid text, fbclid text,
  status public.lead_status not null default 'new',
  score int check (score between 0 and 100),
  tier text check (tier in ('A','B','C')),
  idempotency_key text not null unique,
  ip_hash text,
  qualified_at timestamptz,
  qualified_by uuid references auth.users(id),
  disqualify_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_status_idx on public.leads (status, created_at desc);

create table public.lead_matches (
  lead_id uuid not null references public.leads(id) on delete cascade,
  call_id uuid references public.funding_calls(id) on delete cascade,
  schedule_entry_id uuid references public.call_schedule_entries(id) on delete cascade,
  score int not null check (score between 0 and 100),
  reason text,
  algo_version text not null,
  created_at timestamptz not null default now(),
  check (call_id is not null or schedule_entry_id is not null)
);

create table public.consent_texts (
  id uuid primary key default gen_random_uuid(),
  consent_type public.consent_type not null,
  version text not null,
  body text not null,
  valid_from timestamptz not null default now(),
  unique (consent_type, version)
);

-- Append-only: brak UPDATE/DELETE (trigger niżej). Wycofanie zgody = nowy wiersz granted=false.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  email text,
  consent_type public.consent_type not null,
  consent_text_id uuid not null references public.consent_texts(id),
  granted boolean not null,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);
create or replace function public.tg_consents_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'consents is append-only';
end $$;
create trigger consents_no_update before update or delete on public.consents
  for each row execute function public.tg_consents_append_only();
-- M3 (przegląd F0): TRUNCATE omija triggery wierszowe — osobny trigger na poziomie instrukcji.
create trigger consents_no_truncate before truncate on public.consents
  for each statement execute function public.tg_consents_append_only();

create table public.lead_submission_log (
  id bigint generated always as identity primary key,
  endpoint text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index lead_submission_log_ip_idx on public.lead_submission_log (ip_hash, created_at desc);

create table public.sdr_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  kind text not null check (kind in ('call','sms','email','note')),
  outcome text check (outcome in ('no_answer','callback','qualified','disqualified','wrong_number','other')),
  notes text,
  created_at timestamptz not null default now()
);

alter table public.companies enable row level security;
alter table public.company_enrichments enable row level security;
alter table public.contacts enable row level security;
alter table public.lead_projects enable row level security;
alter table public.lead_project_goals enable row level security;
alter table public.leads enable row level security;
alter table public.lead_matches enable row level security;
alter table public.consent_texts enable row level security;
alter table public.consents enable row level security;
alter table public.lead_submission_log enable row level security;
alter table public.sdr_activities enable row level security;

-- Dane leadów widzi tylko personel (sdr/admin). Partnerzy dostają dane WYŁĄCZNIE przez RPC po zakupie (Faza 4).
create policy companies_staff on public.companies for all to authenticated
  using (public.has_platform_role('sdr')) with check (public.has_platform_role('sdr'));
create policy enrich_staff on public.company_enrichments for select to authenticated using (public.has_platform_role('sdr'));
create policy contacts_staff on public.contacts for all to authenticated
  using (public.has_platform_role('sdr')) with check (public.has_platform_role('sdr'));
create policy lproj_staff on public.lead_projects for all to authenticated
  using (public.has_platform_role('sdr')) with check (public.has_platform_role('sdr'));
create policy lpg_staff on public.lead_project_goals for all to authenticated
  using (public.has_platform_role('sdr')) with check (public.has_platform_role('sdr'));
create policy leads_staff on public.leads for all to authenticated
  using (public.has_platform_role('sdr')) with check (public.has_platform_role('sdr'));
create policy lmatch_staff on public.lead_matches for select to authenticated using (public.has_platform_role('sdr'));
create policy ctext_read on public.consent_texts for select to anon, authenticated using (true);
create policy consents_staff_read on public.consents for select to authenticated using (public.has_platform_role('admin'));
create policy sdr_act_staff on public.sdr_activities for all to authenticated
  using (public.has_platform_role('sdr')) with check (public.has_platform_role('sdr') and user_id = auth.uid());
-- lead_submission_log: brak polityk = brak dostępu poza service_role (celowo)

-- ---------------------------------------------------------------------
-- ORGANIZACJE PARTNERÓW I GIEŁDA (tabele bazowe; RPC zakupu w migracji Fazy 4 z testami)
-- ---------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  nip text unique check (nip is null or nip ~ '^[0-9]{10}$'),  -- jedna organizacja na NIP (anty-nadużycia)
  plan text not null default 'free' check (plan in ('free','partner','partner_plus')),
  plan_valid_until timestamptz,
  created_at timestamptz not null default now()
);
create table public.organization_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.org_role not null default 'member',
  primary key (org_id, user_id)
);

-- SECURITY DEFINER: używane w politykach, unika rekurencji RLS na organization_members.
create or replace function public.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_members where org_id = p_org and user_id = auth.uid());
$$;
revoke all on function public.is_org_member(uuid) from public, anon, authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;

create table public.partner_preferences (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  voivodeships text[] not null default '{}',
  goal_codes text[] not null default '{}',
  min_budget_pln numeric(16,2),
  max_leads_per_week int,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete restrict,
  delta int not null check (delta <> 0),
  reason public.point_reason not null,
  ref_id uuid,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.partner_preferences enable row level security;
alter table public.point_transactions enable row level security;

create policy org_member_read on public.organizations for select to authenticated
  using (public.is_org_member(id) or public.has_platform_role('admin'));
create policy orgm_member_read on public.organization_members for select to authenticated
  using (public.is_org_member(org_id) or public.has_platform_role('admin'));
create policy ppref_member on public.partner_preferences for all to authenticated
  using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
create policy points_member_read on public.point_transactions for select to authenticated
  using (public.is_org_member(org_id) or public.has_platform_role('admin'));
-- Zapis punktów WYŁĄCZNIE przez RPC transakcyjne (Faza 4). Brak polityk insert/update = zakaz z klienta.

-- ---------------------------------------------------------------------
-- ALERTY I E-MAILE
-- ---------------------------------------------------------------------
create table public.alert_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  source text not null default 'alerts' check (source in ('waitlist','alerts')),
  company_id uuid references public.companies(id) on delete set null,
  voivodeships text[] not null default '{}',
  goal_codes text[] not null default '{}',
  program_ids uuid[] not null default '{}',
  confirmed_at timestamptz,          -- double opt-in
  confirm_token_hash text unique,    -- SHA-256 tokenu z linku potwierdzającego (surowy token tylko w e-mailu)
  confirm_expires_at timestamptz,
  confirm_sent_count int not null default 0,
  unsubscribe_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Jeden aktywny zapis na e-mail i źródło (M6, przegląd F0)
create unique index alert_subscriptions_email_uidx on public.alert_subscriptions (email, source);
create table public.email_deliveries (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  recipient text not null,
  dedup_key text not null unique,
  status text not null default 'queued' check (status in ('queued','sent','failed','bounced')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now()
);
-- Deduplikacja alertów operacyjnych (src/lib/alerts.ts) — M10, przegląd F0
create table public.alert_log (
  dedup_key text primary key,
  severity text not null check (severity in ('info','warning','critical')),
  subject text not null,
  first_sent_at timestamptz not null default now(),
  last_sent_at timestamptz not null default now(),
  suppressed_count int not null default 0,
  last_error text
);

alter table public.alert_subscriptions enable row level security;
alter table public.email_deliveries enable row level security;
alter table public.alert_log enable row level security;
create policy alerts_staff on public.alert_subscriptions for select to authenticated using (public.has_platform_role('admin'));
create policy emails_staff on public.email_deliveries for select to authenticated using (public.has_platform_role('admin'));
create policy alert_log_staff on public.alert_log for select to authenticated using (public.has_platform_role('admin'));

-- ---------------------------------------------------------------------
-- updated_at — wspólny trigger
-- ---------------------------------------------------------------------
create trigger institutions_updated_at before update on public.institutions for each row execute function public.tg_set_updated_at();
create trigger programs_updated_at before update on public.programs for each row execute function public.tg_set_updated_at();
create trigger program_measures_updated_at before update on public.program_measures for each row execute function public.tg_set_updated_at();
create trigger sources_updated_at before update on public.sources for each row execute function public.tg_set_updated_at();
create trigger companies_updated_at before update on public.companies for each row execute function public.tg_set_updated_at();
create trigger leads_updated_at before update on public.leads for each row execute function public.tg_set_updated_at();
create trigger alert_subscriptions_updated_at before update on public.alert_subscriptions for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- INDEKSY NA KLUCZACH OBCYCH (M7, przegląd F0)
-- ---------------------------------------------------------------------
create index programs_managing_institution_idx on public.programs (managing_institution_id);
create index sources_institution_idx on public.sources (institution_id);
create index sources_program_idx on public.sources (program_id);
create index source_snapshots_run_idx on public.source_snapshots (run_id);
create index documents_source_idx on public.documents (source_id);
create index funding_calls_program_idx on public.funding_calls (program_id);
create index funding_calls_measure_idx on public.funding_calls (measure_id);
create index funding_calls_institution_idx on public.funding_calls (institution_id);
create index funding_calls_primary_source_idx on public.funding_calls (primary_source_id);
create index call_beneficiary_types_code_idx on public.call_beneficiary_types (beneficiary_code);
create index call_project_goals_code_idx on public.call_project_goals (goal_code);
create index call_requirements_call_idx on public.call_requirements (call_id);
create index call_requirements_document_idx on public.call_requirements (document_id);
create index call_eval_criteria_call_idx on public.call_evaluation_criteria (call_id);
create index call_eval_criteria_document_idx on public.call_evaluation_criteria (document_id);
create index call_documents_document_idx on public.call_documents (document_id);
create index schedule_source_idx on public.call_schedule_entries (source_id);
create index schedule_document_idx on public.call_schedule_entries (document_id);
create index schedule_program_idx on public.call_schedule_entries (program_id);
create index schedule_linked_call_idx on public.call_schedule_entries (linked_call_id);
create index field_evidence_call_idx on public.field_evidence (call_id);
create index field_evidence_snapshot_idx on public.field_evidence (snapshot_id);
create index field_evidence_document_idx on public.field_evidence (document_id);
create index call_change_proposals_call_idx on public.call_change_proposals (call_id);
create index extraction_runs_snapshot_idx on public.extraction_runs (snapshot_id);
create index extraction_runs_ai_call_idx on public.extraction_runs (ai_call_id);
create index extraction_runs_call_idx on public.extraction_runs (call_id);
create index extraction_runs_created_idx on public.extraction_runs (created_at desc);
create index company_enrichments_company_idx on public.company_enrichments (company_id);
create index contacts_company_idx on public.contacts (company_id);
create index lead_projects_company_idx on public.lead_projects (company_id);
create index lead_project_goals_code_idx on public.lead_project_goals (goal_code);
create index leads_company_idx on public.leads (company_id);
create index leads_contact_idx on public.leads (contact_id);
create index leads_project_idx on public.leads (project_id);
create index leads_origin_call_idx on public.leads (origin_call_id);
create index lead_matches_lead_idx on public.lead_matches (lead_id);
create index lead_matches_call_idx on public.lead_matches (call_id);
create index lead_matches_schedule_idx on public.lead_matches (schedule_entry_id);
create index consents_lead_idx on public.consents (lead_id);
create index consents_contact_idx on public.consents (contact_id);
create index consents_text_idx on public.consents (consent_text_id);
create index consents_email_idx on public.consents (email);
create index sdr_activities_lead_idx on public.sdr_activities (lead_id);
create index sdr_activities_user_idx on public.sdr_activities (user_id);
create index organization_members_user_idx on public.organization_members (user_id);
create index point_transactions_org_idx on public.point_transactions (org_id);
create index alert_subscriptions_company_idx on public.alert_subscriptions (company_id);

-- ---------------------------------------------------------------------
-- UTWARDZENIE GRANTÓW (przegląd F0)
-- Supabase domyślnie daje anon/authenticated ALL na nowych tabelach. RLS nie dotyczy TRUNCATE,
-- REFERENCES ani TRIGGER — odbieramy je wszystkim rolom klienckim.
-- ---------------------------------------------------------------------
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
-- M3: zgody — żadnej modyfikacji z klienta (trigger i tak blokuje, to druga warstwa)
revoke insert, update, delete on public.consents from anon, authenticated;

-- ---------------------------------------------------------------------
-- SEED SŁOWNIKÓW
-- ---------------------------------------------------------------------
insert into public.dict_beneficiary_types (code, label, is_business) values
  ('mikro','Mikroprzedsiębiorstwo',true),
  ('male','Małe przedsiębiorstwo',true),
  ('srednie','Średnie przedsiębiorstwo',true),
  ('duze','Duże przedsiębiorstwo',true),
  ('startup','Startup / firma w fazie zakładania',true),
  ('rolnik','Rolnik / gospodarstwo rolne',true),
  ('jst','Jednostka samorządu terytorialnego',false),
  ('ngo','Organizacja pozarządowa',false),
  ('uczelnia','Uczelnia / jednostka naukowa',false),
  ('ibo','Instytucja otoczenia biznesu',false),
  ('osoba_fizyczna','Osoba fizyczna',false),
  ('inne','Inne',false);

insert into public.dict_project_goals (code, label, seo_slug) values
  ('maszyny','Maszyny, urządzenia, linie produkcyjne','maszyny-i-urzadzenia'),
  ('budynki','Budowa / rozbudowa hali, budynku','budowa-hali'),
  ('br','Badania i rozwój, innowacje','badania-i-rozwoj'),
  ('oze','Odnawialne źródła energii','oze'),
  ('efektywnosc','Efektywność energetyczna, termomodernizacja','efektywnosc-energetyczna'),
  ('cyfryzacja','Cyfryzacja, oprogramowanie, automatyzacja','cyfryzacja'),
  ('eksport','Eksport, targi, internacjonalizacja','eksport'),
  ('szkolenia','Szkolenia i rozwój kadr','szkolenia'),
  ('gospodarka_obiegu','Gospodarka o obiegu zamkniętym','gospodarka-obiegu-zamknietego'),
  ('start','Założenie działalności','zalozenie-firmy'),
  ('turystyka','Turystyka, HoReCa, kultura','turystyka-horeca'),
  ('rolnictwo','Rolnictwo i przetwórstwo','rolnictwo'),
  ('zdrowie','Zdrowie, usługi medyczne','zdrowie'),
  ('dostepnosc','Dostępność','dostepnosc'),
  ('transport','Transport, flota niskoemisyjna','transport');
