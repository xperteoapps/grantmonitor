-- Smoke test RLS i ograniczeń schematu 0001 (uruchamiany przez scripts/test-db-local.sh).
-- Oczekiwane wyniki są w komentarzach. Docelowo przenieść do vitest/pgTAP (Faza 0).
\set ON_ERROR_STOP 0
insert into public.funding_calls(slug,title,verification_status) values ('a','Nabór testowy A','ai_extracted'),('b','Nabór ukryty B','unverified');
update public.funding_calls set closes_at='2027-01-31', budget_amount=1000000 where slug='a';
insert into public.documents(url,file_type,parsed_text) values ('https://x/r.pdf','pdf','tajny tekst');
insert into public.consent_texts(consent_type,version,body) values ('data_processing','1','tresc');
insert into public.consents(consent_type,consent_text_id,granted) select 'data_processing',id,true from public.consent_texts;
select 'events_for_a (oczekiwane 3)', count(*) from public.funding_call_events e join public.funding_calls c on c.id=e.call_id where c.slug='a';
-- OCZEKIWANY BŁĄD: interwał > 720
insert into public.sources(name,url,source_kind,check_interval_minutes) values ('x','https://x/1','call_list',10080);
-- OCZEKIWANY BŁĄD: zatwierdzenie bez approved_by/notatki
insert into public.sources(name,url,source_kind,scope_approved) values ('y','https://x/2','call_list',true);
-- OCZEKIWANY BŁĄD: consents append-only
update public.consents set granted=false;
set role anon;
select 'anon_calls (oczekiwane 1)', count(*) from public.funding_calls;
select 'anon_leads (oczekiwane 0)', count(*) from public.leads;
select 'anon_doc_meta (oczekiwane 1)', count(*) from (select id,url,title from public.documents) d;
-- OCZEKIWANY BŁĄD: permission denied (parsed_text)
select parsed_text from public.documents;
-- OCZEKIWANY BŁĄD: permission denied for function
select public.has_platform_role('admin');
reset role;
set role authenticated;
select 'auth_no_role_leads (oczekiwane 0)', count(*) from public.leads;
select 'auth_no_role_sources (oczekiwane 0)', count(*) from public.sources;
reset role;
