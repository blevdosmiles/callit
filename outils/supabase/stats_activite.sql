-- 29/11/2026 : « Activité des visiteurs » sur #/stats (demandé par Jérémie après ses posts Facebook).
-- Analyses complètes et lectures de carte faites par les AUTRES comptes (les comptes de public.stats_admins sont retirés),
-- aujourd'hui (heure de Paris) et en tout, et les nouveaux comptes. Seulement des nombres, jamais qui.
-- Les dépenses sont dans public.credits_journal (credits.sql) : rien n'y est noté avant le 29/11/2026 vers 17 h 40 (Paris).
-- À lancer une fois dans Supabase → SQL Editor (Run).
create or replace function public.stats_activite() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  jour date := (now() at time zone 'Europe/Paris')::date;
  debut timestamptz := jour::timestamp at time zone 'Europe/Paris';
begin
  if not exists (select 1 from public.stats_admins where user_id = (select auth.uid())) then
    raise exception 'acces refuse' using errcode = '42501';
  end if;
  return (
    with j as (
      select user_id, usage, cree from public.credits_journal
      where user_id not in (select user_id from public.stats_admins)
    ), u as (
      select id, created_at from auth.users where id not in (select user_id from public.stats_admins)
    )
    select jsonb_build_object(
      'maj', now(),
      'depuis', (select min(cree) from public.credits_journal),
      'analyses_jour', (select count(*) from j where usage like 'analyse%' and cree >= debut),
      'analyses_total', (select count(*) from j where usage like 'analyse%'),
      'analyseurs_jour', (select count(distinct user_id) from j where usage like 'analyse%' and cree >= debut),
      'analyseurs_total', (select count(distinct user_id) from j where usage like 'analyse%'),
      'lectures_jour', (select count(*) from j where usage = 'lecture' and cree >= debut),
      'lectures_total', (select count(*) from j where usage = 'lecture'),
      'comptes_jour', (select count(*) from u where created_at >= debut),
      'comptes_total', (select count(*) from u)
    )
  );
end;
$$;
revoke all on function public.stats_activite() from public, anon;
grant execute on function public.stats_activite() to authenticated;
