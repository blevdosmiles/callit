-- CallIt! · lecture rendue quand le service d'analyse refuse la demande (17/12/2026).
-- À lancer dans Supabase (SQL Editor) après credits.sql et credits_lecture.sql. Se relance sans risque.
--
-- Avant : une lecture était comptée avant l'appel à Anthropic, et restait comptée si Anthropic répondait par une erreur
-- (surcharge, demande refusée). Anthropic ne facture pas ces demandes : le membre perdait un crédit pour rien.
-- Maintenant le relais (supabase/functions/ia-relais) appelle ia_rendre dans ce seul cas.
--
-- Garde-fous (question de Jérémie : « quelqu'un pourrait vider des crédits comme ça ? ») :
--   - la fonction n'est ouverte qu'à la clé de service : ni un visiteur ni un compte connecté ne peut l'appeler ;
--   - elle ne rend que si une lecture de ce prix a été comptée à ce compte dans les 10 dernières minutes,
--     et jamais plus de lectures qu'il n'en a été compté sur cette durée ;
--   - 5 lectures rendues par compte et par jour au plus ;
--   - rien n'est rendu quand la connexion est coupée en route (le relais ne l'appelle pas) : la demande a pu être facturée.
-- Les crédits reviennent là où ils ont été pris en premier (ceux du mois), le reste en crédits gagnés (motif « geste »).

create or replace function public.ia_rendre(compte uuid, nb integer) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare m date := date_trunc('month', current_date)::date; g public.credits_reglages; comptees integer; rendues integer; du_mois integer; reste integer;
begin
  if compte is null or nb is null or nb <= 0 or nb > 400 then return false; end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || compte::text));
  if (select count(*) from public.credits_journal j where j.user_id = compte and j.jour = current_date and j.usage = 'rendu') >= 5 then return false; end if;
  select count(*) into comptees from public.credits_journal j
    where j.user_id = compte and j.usage = 'lecture' and j.nb = ia_rendre.nb and j.cree > now() - interval '10 minutes';
  select count(*) into rendues from public.credits_journal j
    where j.user_id = compte and j.usage = 'rendu' and j.nb = -ia_rendre.nb and j.cree > now() - interval '10 minutes';
  if comptees <= rendues then return false; end if;
  select least(ia_rendre.nb, coalesce((select u.n from public.credits_usage u where u.user_id = compte and u.mois = m), 0)) into du_mois;
  if du_mois > 0 then update public.credits_usage set n = n - du_mois where user_id = compte and mois = m; end if;
  reste := nb - du_mois;
  if reste > 0 then
    select * into g from public.credits_reglages where id = 1;
    insert into public.credits_bonus (user_id, motif, nb, reste, expire) values (compte, 'geste', reste, reste, now() + make_interval(days => g.bonus_jours));
  end if;
  insert into public.credits_journal (user_id, usage, nb) values (compte, 'rendu', -nb);
  return true;
end;
$$;
revoke all on function public.ia_rendre(uuid, integer) from public, anon, authenticated;
grant execute on function public.ia_rendre(uuid, integer) to service_role;
