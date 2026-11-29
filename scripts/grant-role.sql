-- Nadanie roli platformy (brief F0 §4: role nadaje ręcznie admin — SQL w panelu Supabase).
-- Użycie: podmień e-mail i rolę ('admin' | 'verifier' | 'sdr'), uruchom w SQL Editor projektu grantmonitor-prod.
-- Użytkownik musi najpierw raz zalogować się magic linkiem (/login), żeby istniał w auth.users.
insert into public.platform_roles (user_id, role)
select u.id, 'admin'::public.platform_role
from auth.users u
where u.email = lower('ADRES@xperteo.pl')
on conflict do nothing
returning user_id, role, granted_at;
