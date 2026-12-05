-- CallIt! · Analyse complète offerte à ceux qui publient dans le Social (Jérémie, 05/12/2026 : « autant offrir des analyses
-- au début […] pour ceux qui publient sur le social, ça nous permet de faire venir des gens »).
-- Même ticket que credits_analyse (le relais IA ne change pas), mais rien n'est retiré du solde du membre.
-- Garde-fous : il faut un profil Social (sl_profils), 3 analyses offertes par jour et par membre, et le plafond global du
-- jour (credits_jour_max) compte aussi ces analyses (ligne « social_offert » dans credits_journal).
-- À lancer une fois dans Supabase (SQL Editor), après credits.sql et salles.sql.
create or replace function public.credits_analyse_social(mode text, photos integer default 0, faces integer default 1) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); g public.credits_reglages; cout integer; jour_total integer; deja integer; t uuid;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  if mode not in ('rapide', 'precise') then return json_build_object('ok', false, 'raison', 'demande'); end if;
  if not exists (select 1 from public.sl_profils p where p.user_id = uid) then return json_build_object('ok', false, 'raison', 'profil'); end if;
  photos := greatest(0, least(coalesce(photos, 0), 16)); faces := greatest(1, least(coalesce(faces, 1), 2));
  select * into g from public.credits_reglages where id = 1;
  if not g.actif then return json_build_object('ok', false, 'raison', 'ferme'); end if;
  cout := case when mode = 'precise' then g.cout_precise else g.cout_rapide end + photos * g.cout_photo;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select count(*) into deja from public.credits_journal where user_id = uid and jour = current_date and usage = 'social_offert';
  if deja >= 3 then return json_build_object('ok', false, 'raison', 'social_max'); end if;
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + cout > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour'); end if;
  insert into public.credits_journal (user_id, usage, nb) values (uid, 'social_offert', cout);
  insert into public.credits_tickets (user_id, modele, appels)
    values (uid, case when mode = 'precise' then 'claude-sonnet-5-5' else 'claude-haiku-5-5' end, faces * 2) returning id into t;
  return json_build_object('ok', true, 'ticket', t, 'cout', 0, 'offert', true);
end;
$$;
revoke all on function public.credits_analyse_social(text, integer, integer) from public, anon;
grant execute on function public.credits_analyse_social(text, integer, integer) to authenticated;
