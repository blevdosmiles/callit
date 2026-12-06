-- CallIt! · Prix d'une lecture de carte selon son mode et sa taille (décembre 2026)
--
-- Le relais IA (supabase/functions/ia-relais) donne à la base le modèle demandé et la taille de la demande, et la base
-- fixe le prix de la lecture :
--   - taille : 1 unité jusqu'à 5 photos envoyées, puis 1 de plus par tranche de 5 (4 unités au plus, comptées par le relais) ;
--   - mode Rapide : cout_live par unité (1 crédit : rien ne change pour une lecture normale) ;
--   - mode Précis : cout_live_precis par unité (20 crédits : ce modèle coûte 20 fois plus cher à CallIt! que le Rapide),
--     pour les comptes qui ont droit au Précis.
-- L'analyse offerte aux publications du Social (credits_social.sql) suit les mêmes droits pour le mode Précis.
--
-- À lancer une fois dans Supabase (SQL Editor), après credits.sql et credits_social.sql ; on peut le relancer sans risque.
-- Le relais déjà en ligne continue de marcher avant comme après (il appelle ia_consommer, qui ne change pas) ; le
-- nouveau relais appelle ia_lecture dès qu'elle existe. Pour changer le prix du Précis plus tard :
--   update public.credits_reglages set cout_live_precis = 20 where id = 1;

alter table public.credits_reglages add column if not exists cout_live_precis integer not null default 20; -- une lecture en mode Précis

-- Solde du compte, sans rien compter (comme dans credits.sql, avec le prix du Précis en plus dans les coûts : « live_precis »)
create or replace function public.credits_droits(uid uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.credits_reglages; pro boolean; quota integer; utilise integer; bonus integer; prochain timestamptz;
begin
  select * into g from public.credits_reglages where id = 1;
  if uid is null or not exists (select 1 from auth.users u where u.id = uid and u.email_confirmed_at is not null) then
    return json_build_object('acces', false, 'raison', 'connexion');
  end if;
  pro := public.credits_est_pro(uid);
  quota := case when pro then g.pro_mois else g.gratuit_mois end;
  select coalesce(sum(n), 0) into utilise from public.credits_usage where user_id = uid and mois = date_trunc('month', current_date)::date;
  select coalesce(sum(reste), 0), min(expire) into bonus, prochain from public.credits_bonus where user_id = uid and reste > 0 and expire > now();
  return json_build_object('acces', coalesce(g.actif, false), 'raison', case when g.actif then null else 'ferme' end,
    'offre', case when pro then 'pro' else 'gratuit' end,
    'mois', quota, 'mois_reste', greatest(0, quota - utilise), 'bonus', bonus, 'bonus_expire', prochain,
    'reste', greatest(0, quota - utilise) + bonus,
    'renouvelle', (date_trunc('month', current_date) + interval '1 month')::date,
    'couts', json_build_object('live', g.cout_live, 'live_precis', g.cout_live_precis, 'rapide', g.cout_rapide, 'precise', g.cout_precise, 'photo', g.cout_photo));
end;
$$;
revoke all on function public.credits_droits(uuid) from public, anon, authenticated;

-- Lecture de carte (Live, scan photo, question, pré-gradation) passée par le relais IA : même réponse que ia_consommer,
-- mais le prix suit le modèle et la taille. modele : celui que l'appli demande ; unites : taille comptée par le relais.
-- Un compte sans droit au Précis est toujours servi en Rapide par le relais : il paie le prix du Rapide.
-- Refus : « solde » quand il reste des crédits mais pas assez pour cette lecture, « quota » quand il n'en reste plus.
create or replace function public.ia_lecture(modele text, unites integer default 1) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid()); g public.credits_reglages; d json; jour_total integer; cout integer; reste integer;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  select * into g from public.credits_reglages where id = 1;
  d := public.credits_droits(uid);
  cout := greatest(1, least(coalesce(ia_lecture.unites, 1), 4))
        * case when ia_lecture.modele = 'claude-sonnet-5-5' and d->>'offre' = 'pro' then g.cout_live_precis else g.cout_live end;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + cout > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour', 'reste', 0, 'offre', 'gratuit'); end if;
  if not public.credits_retirer(uid, cout, 'lecture') then
    d := public.credits_droits(uid);
    if not coalesce((d->>'acces')::boolean, false) then
      return json_build_object('ok', false, 'raison', case when d->>'raison' = 'connexion' then 'connexion' else 'pas_testeur' end);
    end if;
    reste := coalesce((d->>'reste')::int, 0);
    return json_build_object('ok', false, 'raison', case when reste > 0 then 'solde' else 'quota' end, 'reste', reste, 'cout', cout, 'offre', d->>'offre');
  end if;
  d := public.credits_droits(uid);
  -- « gratuit » force Haiku dans le relais ; « pro » laisse le choix Rapide / Précis
  return json_build_object('ok', true, 'reste', (d->>'reste')::int, 'offre', d->>'offre', 'cout', cout);
end;
$$;
revoke all on function public.ia_lecture(text, integer) from public, anon;
grant execute on function public.ia_lecture(text, integer) to authenticated;

-- Analyse offerte aux publications du Social (credits_social.sql) : même fonction ; le mode Précis suit les droits du
-- compte, sinon l'analyse offerte se fait en Rapide (ce que l'appli propose déjà à ces comptes).
create or replace function public.credits_analyse_social(mode text, photos integer default 0, faces integer default 1) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); g public.credits_reglages; cout integer; jour_total integer; deja integer; t uuid;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  if mode not in ('rapide', 'precise') then return json_build_object('ok', false, 'raison', 'demande'); end if;
  if not exists (select 1 from public.sl_profils p where p.user_id = uid) then return json_build_object('ok', false, 'raison', 'profil'); end if;
  if mode = 'precise' and not public.credits_est_pro(uid) then mode := 'rapide'; end if;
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
