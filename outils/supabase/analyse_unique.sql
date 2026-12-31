-- CallIt! · Un seul mode d'Analyse complète (choix de Jérémie, 15/12/2026 : « il ne doit pas y avoir de mode précis,
-- juste un mode », puis « 1 analyse par jour, Pro 10 » sur la carte de décision).
-- Toute analyse payée ou offerte donne maintenant le même ticket : la lecture qui compte et mesure, au prix unique
-- cout_rapide (10 crédits). Avec 300 crédits offerts par mois, un compte gratuit a 30 analyses par mois, soit 1 par jour
-- en moyenne ; un compte Pro (4 000 crédits) en a 400 par mois, soit 13 par jour en moyenne.
-- Le paramètre « mode » reste accepté ('rapide' ou 'precise') pour les applis pas encore mises à jour : il ne change plus rien.
-- Chaque photo en plus est lue seule, avec la même demande : le ticket donne un appel de plus par photo (faces * 2 + photos).
-- Seules ces deux fonctions changent (corps repris de credits.sql et credits_lecture.sql). Le relais IA ne change pas.
-- À lancer une fois dans Supabase (SQL Editor), AVANT la mise en ligne de l'appli. Peut être relancé sans risque.
-- Revenir en arrière : relancer credits.sql puis credits_lecture.sql.

create or replace function public.credits_analyse(mode text, photos integer default 0, faces integer default 1) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); g public.credits_reglages; cout integer; jour_total integer; t uuid; d json;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  if mode not in ('rapide', 'precise') then return json_build_object('ok', false, 'raison', 'demande'); end if;
  photos := greatest(0, least(coalesce(photos, 0), 16)); faces := greatest(1, least(coalesce(faces, 1), 2));
  select * into g from public.credits_reglages where id = 1;
  cout := g.cout_rapide + photos * g.cout_photo;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + cout > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour'); end if;
  if not public.credits_retirer(uid, cout, 'analyse_' || mode) then
    d := public.credits_droits(uid);
    return json_build_object('ok', false, 'raison', coalesce(d->>'raison', 'solde'), 'reste', coalesce((d->>'reste')::int, 0), 'cout', cout);
  end if;
  insert into public.credits_tickets (user_id, modele, appels)
    values (uid, 'claude-sonnet-5-5', faces * 2 + photos) returning id into t;
  delete from public.credits_tickets where expire < now() - interval '1 day';
  perform public.parrain_recompenser(uid);
  d := public.credits_droits(uid);
  return json_build_object('ok', true, 'ticket', t, 'cout', cout, 'reste', (d->>'reste')::int);
end;
$$;
revoke all on function public.credits_analyse(text, integer, integer) from public, anon;
grant execute on function public.credits_analyse(text, integer, integer) to authenticated;

-- version en service de credits_analyse_social : garde-fous-2.sql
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
  cout := g.cout_rapide + photos * g.cout_photo;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select count(*) into deja from public.credits_journal where user_id = uid and jour = current_date and usage = 'social_offert';
  if deja >= 3 then return json_build_object('ok', false, 'raison', 'social_max'); end if;
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + cout > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour'); end if;
  insert into public.credits_journal (user_id, usage, nb) values (uid, 'social_offert', cout);
  insert into public.credits_tickets (user_id, modele, appels)
    values (uid, 'claude-sonnet-5-5', faces * 2 + photos) returning id into t;
  return json_build_object('ok', true, 'ticket', t, 'cout', 0, 'offert', true);
end;
$$;
revoke all on function public.credits_analyse_social(text, integer, integer) from public, anon;
grant execute on function public.credits_analyse_social(text, integer, integer) to authenticated;
