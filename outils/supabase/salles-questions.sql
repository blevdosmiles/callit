-- CallIt! · Social : une question par publication (Jérémie, 05/12/2026, après le 1er post du Social : « distinguer les cartes
-- à grader de cartes qu'on veut juste partager ou raconter une histoire », puis « le prix, la note, l'état »).
-- question : 'grader' (vote oui/non, comme a_grader), 'prix' (« Ton prix ? » : chacun donne son prix, gardé en euros, affiché
-- dans la devise de celui qui regarde ; avec carte.propose = prix proposé en euros : « Bonne affaire ? », vote oui/non), 'etat' (chacun donne une note), 'histoire' (texte jusqu'à 1 500 signes, sans vote), 'montrer'.
-- Les anciennes publications n'ont pas de question : l'appli la déduit de a_grader.
-- À lancer une fois dans Supabase (SQL Editor), après salles.sql.

alter table public.sl_posts add column if not exists question text check (question is null or question in ('grader', 'prix', 'etat', 'histoire', 'montrer'));
alter table public.sl_posts drop constraint if exists sl_posts_texte_check;
alter table public.sl_posts add constraint sl_posts_texte_check check (texte is null or (length(texte) <= 1500 and not public.sl_coordonnees(texte)));
grant select (question) on public.sl_posts to anon, authenticated;
grant insert (question) on public.sl_posts to authenticated;

-- « Quel état ? » : une note sans oui/non, dans la même table que les votes (la moyenne des notes sort déjà dans le fil)
alter table public.sl_votes alter column oui drop not null;
drop policy if exists "voter" on public.sl_votes;
create policy "voter" on public.sl_votes for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id and p.user_id <> (select auth.uid()) and coalesce(p.grade->>'etat', '') <> 'recue'
    and ((p.a_grader and oui is not null) or (p.question = 'etat' and note is not null)
      or (p.question = 'prix' and (p.carte->>'propose') is not null and oui is not null))));

-- « Combien ça vaut ? » : un prix par membre, en euros
create table if not exists public.sl_prix (
  post_id bigint not null references public.sl_posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  eur numeric(10,2) not null check (eur > 0 and eur < 1000000),
  cree timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.sl_prix enable row level security;
grant select on public.sl_prix to anon, authenticated;
grant insert, update, delete on public.sl_prix to authenticated;
-- (version en service, réservée aux membres : garde-fous-3.sql)
drop policy if exists "prix visibles" on public.sl_prix;
create policy "prix visibles" on public.sl_prix for select to anon, authenticated using (true);
drop policy if exists "donner un prix" on public.sl_prix;
create policy "donner un prix" on public.sl_prix for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id and p.question = 'prix' and p.user_id <> (select auth.uid())));
drop policy if exists "mon prix modif" on public.sl_prix;
create policy "mon prix modif" on public.sl_prix for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "mon prix suppr" on public.sl_prix;
create policy "mon prix suppr" on public.sl_prix for delete to authenticated using (user_id = (select auth.uid()));

-- Le fil : + question, nombre de prix, fourchette (quartiles dès 4 prix, sinon plus bas / plus haut), mon prix ;
-- onglets 'prix', 'etat', 'histoire' en plus
drop function if exists public.sl_fil(text, text, bigint, uuid, bigint);
create or replace function public.sl_fil(onglet text default 'pour', jeu_choisi text default null, avant bigint default null, qui uuid default null, un bigint default null)
returns table (id bigint, user_id uuid, pseudo text, kind text, jeu text, carte jsonb, texte text, a_grader boolean, pour text,
  commentaires_ok boolean, grade jsonb, cree timestamptz, aime int, j_aime boolean, nb_com int, oui int, non int, note_moy numeric, mon_vote jsonb, vignette text, suivi boolean,
  question text, nb_notes int, prix_n int, prix_bas numeric, prix_haut numeric, mon_prix numeric)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.user_id, pr.pseudo, p.kind, p.jeu, p.carte, p.texte, p.a_grader, p.pour, p.commentaires_ok, p.grade, p.cree,
    (select count(*)::int from public.sl_aime a where a.post_id = p.id),
    exists (select 1 from public.sl_aime a where a.post_id = p.id and a.user_id = auth.uid()),
    (select count(*)::int from public.sl_commentaires c where c.post_id = p.id),
    (select count(*)::int from public.sl_votes v where v.post_id = p.id and v.oui),
    (select count(*)::int from public.sl_votes v where v.post_id = p.id and not v.oui),
    (select round(avg(v.note), 1) from public.sl_votes v where v.post_id = p.id and v.note is not null),
    (select jsonb_build_object('oui', v.oui, 'note', v.note) from public.sl_votes v where v.post_id = p.id and v.user_id = auth.uid()),
    (select s.vignette from public.sl_salles s where s.user_id = p.user_id and p.kind = 'salle'),
    exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = p.user_id),
    p.question,
    (select count(*)::int from public.sl_votes v where v.post_id = p.id and v.note is not null),
    x.n, x.bas, x.haut,
    (select q.eur from public.sl_prix q where q.post_id = p.id and q.user_id = auth.uid())
  from public.sl_posts p join public.sl_profils pr on pr.user_id = p.user_id
  left join lateral (select count(*)::int as n,
      case when count(*) >= 4 then percentile_cont(0.25) within group (order by q.eur) else min(q.eur) end::numeric as bas,
      case when count(*) >= 4 then percentile_cont(0.75) within group (order by q.eur) else max(q.eur) end::numeric as haut
    from public.sl_prix q where q.post_id = p.id) x on true
  where (avant is null or p.id < avant)
    and (un is null or p.id = un)
    and (jeu_choisi is null or p.jeu = jeu_choisi or p.kind = 'salle')
    and case onglet
      when 'abos' then exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = p.user_id)
      when 'moi' then p.user_id = auth.uid()
      when 'grader' then p.a_grader
      when 'prix' then p.question = 'prix'
      when 'etat' then p.question = 'etat'
      when 'histoire' then p.question = 'histoire'
      when 'profil' then p.user_id = qui
      else true end
  order by p.id desc
  limit 20;
$$;
grant execute on function public.sl_fil(text, text, bigint, uuid, bigint) to anon, authenticated;

-- Répondre à un commentaire (Jérémie, 05/12/2026) : un seul niveau, la réponse s'affiche en retrait sous le commentaire.
alter table public.sl_commentaires add column if not exists reponse_a bigint references public.sl_commentaires on delete cascade;
create index if not exists sl_commentaires_reponse on public.sl_commentaires (reponse_a) where reponse_a is not null;
grant select (reponse_a) on public.sl_commentaires to anon, authenticated;
grant insert (reponse_a) on public.sl_commentaires to authenticated;
drop policy if exists "commenter" on public.sl_commentaires;
create policy "commenter" on public.sl_commentaires for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id and p.commentaires_ok)
  and reponse_a is null); -- réponses : voir salles-commentaires-reparer.sql (06/12/2026), l'ancienne règle bloquait tout commentaire
