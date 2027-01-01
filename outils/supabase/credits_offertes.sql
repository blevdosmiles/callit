-- CallIt! · Combien d'analyses offertes il reste aujourd'hui au membre connecté (1/1/2027).
-- À coller dans Supabase → SQL Editor → Run, avant ou après la mise en ligne de l'appli. Se relance sans risque.
--
-- « Lancer l'analyse » écrit son prix à gauche du bouton, mais les 3 premières du jour sont offertes (credits_analyse_social) et
-- l'appli ne le savait pas : elle aurait annoncé « 30 crédits » pour une analyse gratuite. Sans ce fichier, elle n'écrit rien.
-- Lecture seule : même compte et mêmes conditions que credits_analyse_social (garde-fous-2.sql), à changer ensemble. Ne change ni
-- les prix, ni la limite. Revenir en arrière : drop function public.credits_offertes();
create or replace function public.credits_offertes() returns integer
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.sl_profils p where p.user_id = (select auth.uid()) and not p.suspendu)
    then greatest(0, 3 - (select count(*)::integer from public.credits_journal j
      where j.user_id = (select auth.uid()) and j.jour = current_date and j.usage = 'social_offert'))
    else 0 end;
$$;
revoke all on function public.credits_offertes() from public, anon;
grant execute on function public.credits_offertes() to authenticated;
