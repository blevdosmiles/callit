-- CallIt! · « Salles », le côté social (28/11/2026, fil « Ajouter un fil social avec les salles 3D »).
-- À coller dans Supabase → SQL Editor → Run (une seule fois ; le fichier peut être relancé sans casse).
-- Règles validées par Jérémie le 28/11/2026 :
--   · rien n'est public par défaut : on publie soi-même une carte, une analyse ou sa salle ;
--   · le social est ouvert à 15 ans et plus (case cochée au choix du pseudo) ;
--   · un contenu signalé par 3 personnes différentes est masqué tout seul, en attendant la décision du modérateur ;
--   · aucune adresse, aucun téléphone, aucun e-mail dans les textes (refusés par la base) ;
--   · tout disparaît avec le compte (on delete cascade) ou quand on supprime son post.
-- Les modérateurs sont les comptes de public.stats_admins (déjà illisible depuis l'appli).

-- ---------- Outils ----------
-- Un texte contient-il des coordonnées (e-mail, téléphone, lien) ? Refusé partout dans le social.
create or replace function public.sl_coordonnees(t text) returns boolean
language sql immutable set search_path = '' as $$
  select t is not null and (
    t ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'                       -- e-mail
    or regexp_replace(t, '[\s.\-()/]', '', 'g') ~ '\+?\d{8,}'          -- téléphone (8 chiffres ou plus)
    or t ~* '(https?://|www\.)'                                        -- lien
  );
$$;

-- ---------- Profils : le pseudo public ----------
create table if not exists public.sl_profils (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  pseudo text not null check (pseudo ~ '^[A-Za-z0-9._-]{3,20}$'),
  quinze_ans boolean not null check (quinze_ans),          -- « J'ai 15 ans ou plus »
  suspendu boolean not null default false,
  cree timestamptz not null default now()
);
create unique index if not exists sl_profils_pseudo on public.sl_profils (lower(pseudo));
alter table public.sl_profils enable row level security;
revoke all on public.sl_profils from anon, authenticated;
grant select (user_id, pseudo, cree) on public.sl_profils to anon, authenticated;
grant insert (pseudo, quinze_ans) on public.sl_profils to authenticated;
grant update (pseudo) on public.sl_profils to authenticated;
grant delete on public.sl_profils to authenticated;
drop policy if exists "pseudos visibles" on public.sl_profils;
create policy "pseudos visibles" on public.sl_profils for select to anon, authenticated using (not suspendu or user_id = (select auth.uid()));
drop policy if exists "mon profil" on public.sl_profils;
create policy "mon profil" on public.sl_profils for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "mon profil modif" on public.sl_profils;
create policy "mon profil modif" on public.sl_profils for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "mon profil suppr" on public.sl_profils;
create policy "mon profil suppr" on public.sl_profils for delete to authenticated using (user_id = (select auth.uid()));

-- Peut publier, commenter, voter : un profil (15 ans et plus) non suspendu
create or replace function public.sl_peut() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sl_profils where user_id = auth.uid() and not suspendu);
$$;
revoke all on function public.sl_peut() from public, anon;
grant execute on function public.sl_peut() to authenticated;

-- ---------- Blocages et abonnements ----------
create table if not exists public.sl_blocages (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  bloque uuid not null references auth.users on delete cascade,
  primary key (user_id, bloque)
);
alter table public.sl_blocages enable row level security;
grant select, insert, delete on public.sl_blocages to authenticated;
drop policy if exists "mes blocages" on public.sl_blocages;
create policy "mes blocages" on public.sl_blocages for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and bloque <> user_id);

-- Bloqué dans un sens ou dans l'autre : on ne se voit plus
create or replace function public.sl_bloque(autre uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (select 1 from public.sl_blocages b
    where (b.user_id = auth.uid() and b.bloque = autre) or (b.user_id = autre and b.bloque = auth.uid()));
$$;
revoke all on function public.sl_bloque(uuid) from public;
grant execute on function public.sl_bloque(uuid) to anon, authenticated;

create table if not exists public.sl_abonnements (
  suiveur uuid not null default auth.uid() references auth.users on delete cascade,
  suivi uuid not null references auth.users on delete cascade,
  cree timestamptz not null default now(),
  primary key (suiveur, suivi),
  check (suiveur <> suivi)
);
alter table public.sl_abonnements enable row level security;
grant select on public.sl_abonnements to anon, authenticated;
grant insert, delete on public.sl_abonnements to authenticated;
-- (version en service, réservée aux membres : garde-fous-3.sql)
drop policy if exists "abonnements visibles" on public.sl_abonnements;
create policy "abonnements visibles" on public.sl_abonnements for select to anon, authenticated using (true);
drop policy if exists "suivre" on public.sl_abonnements;
create policy "suivre" on public.sl_abonnements for insert to authenticated with check (suiveur = (select auth.uid()) and public.sl_peut() and not public.sl_bloque(suivi));
drop policy if exists "ne plus suivre" on public.sl_abonnements;
create policy "ne plus suivre" on public.sl_abonnements for delete to authenticated using (suiveur = (select auth.uid()));

-- ---------- Salles publiques ----------
-- La salle telle que son propriétaire l'a rangée (etat) et ce qu'elle montre (donnees, sans aucun prix),
-- plus une vignette (image JPEG dans le stockage « social »). Une salle par compte.
create table if not exists public.sl_salles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  etat jsonb,
  donnees jsonb not null,
  vignette text check (vignette is null or length(vignette) <= 300),
  cache boolean not null default false,
  maj timestamptz not null default now(),
  check (pg_column_size(donnees) < 1500000 and (etat is null or pg_column_size(etat) < 300000))
);
alter table public.sl_salles enable row level security;
revoke all on public.sl_salles from anon, authenticated;
grant select (user_id, etat, donnees, vignette, maj) on public.sl_salles to anon, authenticated;
grant insert (user_id, etat, donnees, vignette, maj), update (user_id, etat, donnees, vignette, maj) on public.sl_salles to authenticated; -- user_id : pour l'upsert (la règle impose le sien)
grant delete on public.sl_salles to authenticated;
drop policy if exists "salles visibles" on public.sl_salles;
create policy "salles visibles" on public.sl_salles for select to anon, authenticated
  using (user_id = (select auth.uid()) or (not cache and not public.sl_bloque(user_id)));
drop policy if exists "ma salle" on public.sl_salles;
create policy "ma salle" on public.sl_salles for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut());
drop policy if exists "ma salle modif" on public.sl_salles;
create policy "ma salle modif" on public.sl_salles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.sl_peut());
drop policy if exists "ma salle suppr" on public.sl_salles;
create policy "ma salle suppr" on public.sl_salles for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- Publications ----------
-- kind : 'salle' (j'ai rendu ma salle publique ou je l'ai changée), 'carte' (photos d'une carte), 'analyse' (photos d'une analyse CallIt!),
--        'classeur' (photos d'un classeur, sans la 3D).
-- carte : { jeu, cle, nom, info, note, photos:[8 au plus], roles:[recto, verso, angle ×4, surface ×2] } ; jamais de prix.
-- a_grader : la publication pose la question « À grader ? » (votes oui/non + note facultative).
-- grade : { etat: 'envoyee'|'recue', societe, note, cert, quand } rempli par l'auteur quand la carte part puis revient.
create table if not exists public.sl_posts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('salle', 'carte', 'analyse', 'classeur')),
  jeu text check (jeu is null or length(jeu) <= 12),
  carte jsonb check (carte is null or pg_column_size(carte) < 4000),
  texte text check (texte is null or (length(texte) <= 500 and not public.sl_coordonnees(texte))),
  a_grader boolean not null default false,
  pour text not null default 'tous' check (pour in ('tous', 'abonnes')),
  commentaires_ok boolean not null default true,
  grade jsonb check (grade is null or pg_column_size(grade) < 600),
  cache boolean not null default false,
  cree timestamptz not null default now()
);
create index if not exists sl_posts_cree on public.sl_posts (cree desc);
create index if not exists sl_posts_user on public.sl_posts (user_id, cree desc);
alter table public.sl_posts enable row level security;
revoke all on public.sl_posts from anon, authenticated;
grant select (id, user_id, kind, jeu, carte, texte, a_grader, pour, commentaires_ok, grade, cree) on public.sl_posts to anon, authenticated;
grant insert (kind, jeu, carte, texte, a_grader, pour, commentaires_ok) on public.sl_posts to authenticated;
grant update (texte, pour, commentaires_ok, grade) on public.sl_posts to authenticated;
grant delete on public.sl_posts to authenticated;
drop policy if exists "posts visibles" on public.sl_posts;
create policy "posts visibles" on public.sl_posts for select to anon, authenticated using (
  user_id = (select auth.uid())
  or (not cache and not public.sl_bloque(user_id)
      and (pour = 'tous' or exists (select 1 from public.sl_abonnements a where a.suiveur = (select auth.uid()) and a.suivi = sl_posts.user_id)))
);
drop policy if exists "publier" on public.sl_posts;
create policy "publier" on public.sl_posts for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut());
drop policy if exists "mon post modif" on public.sl_posts;
create policy "mon post modif" on public.sl_posts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "mon post suppr" on public.sl_posts;
create policy "mon post suppr" on public.sl_posts for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- J'aime, commentaires, votes « À grader ? » ----------
create table if not exists public.sl_aime (
  post_id bigint not null references public.sl_posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (post_id, user_id)
);
alter table public.sl_aime enable row level security;
grant select on public.sl_aime to anon, authenticated;
grant insert, delete on public.sl_aime to authenticated;
-- (version en service, réservée aux membres : garde-fous-3.sql)
drop policy if exists "aime visibles" on public.sl_aime;
create policy "aime visibles" on public.sl_aime for select to anon, authenticated using (true);
drop policy if exists "aimer" on public.sl_aime;
create policy "aimer" on public.sl_aime for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id)); -- seulement un post que je peux voir
drop policy if exists "ne plus aimer" on public.sl_aime;
create policy "ne plus aimer" on public.sl_aime for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.sl_commentaires (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.sl_posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  texte text not null check (length(texte) between 1 and 500 and not public.sl_coordonnees(texte)),
  cache boolean not null default false,
  cree timestamptz not null default now()
);
create index if not exists sl_commentaires_post on public.sl_commentaires (post_id, cree);
alter table public.sl_commentaires enable row level security;
revoke all on public.sl_commentaires from anon, authenticated;
grant select (id, post_id, user_id, texte, cree) on public.sl_commentaires to anon, authenticated;
grant insert (post_id, texte) on public.sl_commentaires to authenticated;
grant delete on public.sl_commentaires to authenticated;
drop policy if exists "commentaires visibles" on public.sl_commentaires;
create policy "commentaires visibles" on public.sl_commentaires for select to anon, authenticated using (
  user_id = (select auth.uid()) or (not cache and not public.sl_bloque(user_id) and exists (select 1 from public.sl_posts p where p.id = post_id)));
drop policy if exists "commenter" on public.sl_commentaires;
create policy "commenter" on public.sl_commentaires for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id and p.commentaires_ok));
drop policy if exists "mon commentaire suppr" on public.sl_commentaires;
-- on efface son commentaire, et l'auteur du post peut effacer ceux de son post
create policy "mon commentaire suppr" on public.sl_commentaires for delete to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.sl_posts p where p.id = post_id and p.user_id = (select auth.uid())));

-- Anti-spam : 30 commentaires par heure, 20 publications par jour
create or replace function public.sl_limite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'sl_commentaires' and (select count(*) from public.sl_commentaires where user_id = new.user_id and cree > now() - interval '1 hour') >= 30 then
    raise exception 'trop de commentaires' using errcode = 'P0001';
  end if;
  if tg_table_name = 'sl_posts' and (select count(*) from public.sl_posts where user_id = new.user_id and cree > now() - interval '1 day') >= 20 then
    raise exception 'trop de publications' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists sl_limite on public.sl_commentaires;
create trigger sl_limite before insert on public.sl_commentaires for each row execute function public.sl_limite();
drop trigger if exists sl_limite on public.sl_posts;
create trigger sl_limite before insert on public.sl_posts for each row execute function public.sl_limite();

create table if not exists public.sl_votes (
  post_id bigint not null references public.sl_posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  oui boolean not null,                                            -- « à grader » oui / non
  note numeric(3,1) check (note is null or (note between 1 and 10 and note * 2 = round(note * 2))),
  cree timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.sl_votes enable row level security;
grant select on public.sl_votes to anon, authenticated;            -- l'historique des votes est visible des membres (« Bon œil »)
grant insert, update, delete on public.sl_votes to authenticated; -- update complet pour l'upsert ; la règle « mon vote modif » garde son propre vote
-- (version en service, réservée aux membres : garde-fous-3.sql)
drop policy if exists "votes visibles" on public.sl_votes;
create policy "votes visibles" on public.sl_votes for select to anon, authenticated using (true);
drop policy if exists "voter" on public.sl_votes;
create policy "voter" on public.sl_votes for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_posts p where p.id = post_id and p.a_grader and p.user_id <> (select auth.uid()) and coalesce(p.grade->>'etat', '') <> 'recue'));
drop policy if exists "mon vote modif" on public.sl_votes;
create policy "mon vote modif" on public.sl_votes for update to authenticated using (user_id = (select auth.uid())
  and exists (select 1 from public.sl_posts p where p.id = post_id and coalesce(p.grade->>'etat', '') <> 'recue')) with check (user_id = (select auth.uid()));
drop policy if exists "mon vote suppr" on public.sl_votes;
create policy "mon vote suppr" on public.sl_votes for delete to authenticated using (user_id = (select auth.uid())
  and exists (select 1 from public.sl_posts p where p.id = post_id and coalesce(p.grade->>'etat', '') <> 'recue'));

-- ---------- Signalements ----------
create table if not exists public.sl_signalements (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  cible text not null check (cible in ('post', 'commentaire', 'salle', 'profil')),
  cible_id text not null check (length(cible_id) <= 60),
  motif text not null check (motif in ('insulte', 'choquant', 'arnaque', 'perso', 'autre')),
  texte text check (texte is null or length(texte) <= 500),
  cree timestamptz not null default now(),
  traite boolean not null default false,
  unique (user_id, cible, cible_id)
);
alter table public.sl_signalements enable row level security;
revoke all on public.sl_signalements from anon, authenticated;
grant insert (cible, cible_id, motif, texte) on public.sl_signalements to authenticated;
drop policy if exists "signaler" on public.sl_signalements;
create policy "signaler" on public.sl_signalements for insert to authenticated with check (user_id = (select auth.uid()));

-- 3 personnes différentes signalent la même chose : masquée tout de suite, le modérateur décide ensuite
create or replace function public.sl_masquage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(distinct user_id) from public.sl_signalements where cible = new.cible and cible_id = new.cible_id and not traite) >= 3 then
    if new.cible = 'post' then update public.sl_posts set cache = true where id::text = new.cible_id;
    elsif new.cible = 'commentaire' then update public.sl_commentaires set cache = true where id::text = new.cible_id;
    elsif new.cible = 'salle' then update public.sl_salles set cache = true where user_id::text = new.cible_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists sl_masquage on public.sl_signalements;
create trigger sl_masquage after insert on public.sl_signalements for each row execute function public.sl_masquage();

-- ---------- Fil ----------
-- Une page du fil, avec pseudos et compteurs. onglet : 'pour' (tout le monde), 'abos' (les gens que je suis), 'grader' (« À grader ? »), 'moi', 'profil'.
-- La sécurité reste celle des tables (security invoker) : on ne voit que ce que l'on a le droit de voir.
create or replace function public.sl_fil(onglet text default 'pour', jeu_choisi text default null, avant bigint default null, qui uuid default null, un bigint default null)
returns table (id bigint, user_id uuid, pseudo text, kind text, jeu text, carte jsonb, texte text, a_grader boolean, pour text,
  commentaires_ok boolean, grade jsonb, cree timestamptz, aime int, j_aime boolean, nb_com int, oui int, non int, note_moy numeric, mon_vote jsonb, vignette text, suivi boolean)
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
    exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = p.user_id)
  from public.sl_posts p join public.sl_profils pr on pr.user_id = p.user_id
  where (avant is null or p.id < avant)
    and (un is null or p.id = un)
    and (jeu_choisi is null or p.jeu = jeu_choisi or p.kind = 'salle')
    and case onglet
      when 'abos' then exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = p.user_id)
      when 'moi' then p.user_id = auth.uid()
      when 'grader' then p.a_grader
      when 'profil' then p.user_id = qui
      else true end
  order by p.id desc
  limit 20;
$$;
grant execute on function public.sl_fil(text, text, bigint, uuid, bigint) to anon, authenticated;

-- « Bon œil » : sur les cartes revenues gradées (note reçue + certificat), combien de ses notes étaient à 1 point près
create or replace function public.sl_bon_oeil(qui uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('total', count(*), 'justes', count(*) filter (where abs(v.note - (p.grade->>'note')::numeric) <= 1))
  from public.sl_votes v join public.sl_posts p on p.id = v.post_id
  where v.user_id = qui and v.note is not null and p.grade->>'etat' = 'recue' and (p.grade->>'note') ~ '^\d+(\.\d)?$' and coalesce(p.grade->>'cert', '') <> '';
$$;
grant execute on function public.sl_bon_oeil(uuid) to anon, authenticated;

-- ---------- Modération (comptes de stats_admins) ----------
create or replace function public.sl_moderation() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  return coalesce((select jsonb_agg(x order by x->>'dernier' desc) from (
    select jsonb_build_object('cible', s.cible, 'cible_id', s.cible_id, 'nb', count(*), 'dernier', max(s.cree),
      'motifs', jsonb_agg(jsonb_build_object('motif', s.motif, 'texte', s.texte)),
      'contenu', case s.cible
        when 'post' then (select jsonb_build_object('texte', p.texte, 'carte', p.carte, 'cache', p.cache, 'auteur', p.user_id, 'pseudo', pr.pseudo) from public.sl_posts p left join public.sl_profils pr on pr.user_id = p.user_id where p.id::text = s.cible_id)
        when 'commentaire' then (select jsonb_build_object('texte', c.texte, 'cache', c.cache, 'auteur', c.user_id, 'pseudo', pr.pseudo) from public.sl_commentaires c left join public.sl_profils pr on pr.user_id = c.user_id where c.id::text = s.cible_id)
        when 'salle' then (select jsonb_build_object('vignette', sa.vignette, 'cache', sa.cache, 'auteur', sa.user_id, 'pseudo', pr.pseudo) from public.sl_salles sa left join public.sl_profils pr on pr.user_id = sa.user_id where sa.user_id::text = s.cible_id)
        else (select jsonb_build_object('pseudo', pr.pseudo, 'auteur', pr.user_id) from public.sl_profils pr where pr.user_id::text = s.cible_id) end) x
    from public.sl_signalements s where not s.traite group by s.cible, s.cible_id) t), '[]'::jsonb);
end $$;
revoke all on function public.sl_moderation() from public, anon;
grant execute on function public.sl_moderation() to authenticated;

-- action : 'garder' (remis visible), 'retirer' (supprimé), 'suspendre' (retiré + auteur suspendu)
create or replace function public.sl_moderer(c text, cid text, action text) returns void
language plpgsql security definer set search_path = '' as $$
declare auteur uuid;
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  if c = 'post' then select user_id into auteur from public.sl_posts where id::text = cid;
  elsif c = 'commentaire' then select user_id into auteur from public.sl_commentaires where id::text = cid;
  elsif c = 'salle' then auteur := cid::uuid;
  elsif c = 'profil' then auteur := cid::uuid; end if;
  if action = 'garder' then
    if c = 'post' then update public.sl_posts set cache = false where id::text = cid;
    elsif c = 'commentaire' then update public.sl_commentaires set cache = false where id::text = cid;
    elsif c = 'salle' then update public.sl_salles set cache = false where user_id::text = cid; end if;
  elsif action in ('retirer', 'suspendre') then
    if c = 'post' then delete from public.sl_posts where id::text = cid;
    elsif c = 'commentaire' then delete from public.sl_commentaires where id::text = cid;
    elsif c = 'salle' then delete from public.sl_salles where user_id::text = cid; delete from public.sl_posts where user_id::text = cid and kind = 'salle'; end if;
    if action = 'suspendre' and auteur is not null then update public.sl_profils set suspendu = true where user_id = auteur; end if;
  else raise exception 'action inconnue'; end if;
  update public.sl_signalements set traite = true where cible = c and cible_id = cid;
end $$;
revoke all on function public.sl_moderer(text, text, text) from public, anon;
grant execute on function public.sl_moderer(text, text, text) to authenticated;

-- ---------- Photos (vignettes des salles, photos des cartes publiées) ----------
-- Stockage Supabase « social » : lecture publique, chacun n'écrit que dans son dossier <son id>/, JPEG de 600 Ko au plus.
-- (Bêta : 1 Go gratuit. Si le trafic grossit, passer ces images sur Cloudflare R2, voir LISEZMOI.)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', true, 614400, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 614400, allowed_mime_types = array['image/jpeg'];
drop policy if exists "social mes photos" on storage.objects;
create policy "social mes photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'social' and (storage.foldername(name))[1] = (select auth.uid())::text and public.sl_peut());
drop policy if exists "social mes photos modif" on storage.objects;
create policy "social mes photos modif" on storage.objects for update to authenticated
  using (bucket_id = 'social' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "social mes photos suppr" on storage.objects;
create policy "social mes photos suppr" on storage.objects for delete to authenticated
  using (bucket_id = 'social' and (storage.foldername(name))[1] = (select auth.uid())::text);
