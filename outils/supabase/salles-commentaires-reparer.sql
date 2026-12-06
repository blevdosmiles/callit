-- CallIt! · Social : réparer l'envoi des commentaires (06/12/2026).
-- Depuis salles-questions.sql (05/12), la règle « commenter » relisait sl_commentaires pour vérifier une réponse :
-- Postgres refuse alors TOUT commentaire (erreur 42P17 « infinite recursion detected in policy ») et l'appli affiche
-- « Envoi impossible. Réessaie plus tard. ». En plus, « reponse_a » y désignait la colonne du commentaire relu (r.reponse_a)
-- au lieu de la réponse envoyée. La vérification passe par une petite fonction qui lit la table sans repasser par les règles.
-- À lancer une fois dans Supabase (SQL Editor).
create or replace function public.sl_com_racine(rid bigint, pid bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sl_commentaires r where r.id = rid and r.post_id = pid and r.reponse_a is null and not r.cache);
$$;
revoke all on function public.sl_com_racine(bigint, bigint) from public, anon;
grant execute on function public.sl_com_racine(bigint, bigint) to authenticated;

drop policy if exists "commenter" on public.sl_commentaires;
create policy "commenter" on public.sl_commentaires for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id and p.commentaires_ok)
  and (reponse_a is null or public.sl_com_racine(reponse_a, post_id)));
