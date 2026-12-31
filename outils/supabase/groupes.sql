-- CallIt! · Social : groupes de fans (13/12/2026, Jérémie : « des petits groupes sur le social, entre fans de Psyduck, de Gengar,
-- de Neo Genesis… laisser la possibilité aux gens de faire des groupes »). Maquette validée : apercus/groupes-fans/.
-- Règles validées le 13/12/2026 :
--   - tout compte qui a un pseudo peut créer un groupe, 3 au plus ; tous les groupes sont publics (pas de groupe privé) ;
--   - le nom et la description passent le contrôle automatique (cloudflare/moderation.js), comme les publications ;
--   - une publication dans un groupe est une publication normale (même contrôle, mêmes signalements) avec son groupe ;
--   - le créateur peut sortir une publication hors sujet de son groupe (elle reste sur le profil de son auteur) ;
--   - un groupe se signale ; masqué tout seul au 3e signalement fiable, comme le reste ;
--   - pas de liste des membres (même règle que pour les abonnés, 04/12/2026) : seulement leur nombre.
-- À lancer dans le SQL Editor Supabase APRÈS salles.sql, salles-questions.sql, garde-fous.sql et profil-messages.sql.
-- Peut être relancé sans risque.

-- ---------- Les groupes ----------
create table if not exists public.sl_groupes (
  id bigint generated always as identity primary key,
  createur uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null check (length(btrim(nom)) between 3 and 40 and not public.sl_coordonnees(nom)),
  texte text check (texte is null or (length(texte) <= 300 and not public.sl_coordonnees(texte))),
  sujet text not null default 'autre' check (sujet in ('pokemon', 'set', 'illustrateur', 'autre')),
  cle text check (cle is null or length(cle) <= 80),            -- d94 (Pokémon n° 94), code du set, nom de l'illustrateur
  image text check (public.sl_av_ok(image)),                     -- image officielle d'une carte (mêmes hébergeurs que l'image de profil)
  jeu text check (jeu is null or jeu ~ '^[a-z]{2,6}$'),
  cache boolean not null default false,
  controle text check (controle in ('ok', 'refuse')),
  cree timestamptz not null default now()
);
create unique index if not exists sl_groupes_nom on public.sl_groupes (lower(btrim(nom)));
create index if not exists sl_groupes_createur on public.sl_groupes (createur);
create index if not exists sl_groupes_controle on public.sl_groupes (cree) where controle is null;
alter table public.sl_groupes enable row level security;
revoke all on public.sl_groupes from anon, authenticated;
grant select (id, createur, nom, texte, sujet, cle, image, jeu, cree) on public.sl_groupes to anon, authenticated;
grant insert (nom, texte, sujet, cle, image, jeu) on public.sl_groupes to authenticated;
grant update (nom, texte, image) on public.sl_groupes to authenticated;
grant delete on public.sl_groupes to authenticated;
-- Le contrôle automatique (cloudflare/moderation.js, clé de service) lit et note les groupes.
grant select, update on public.sl_groupes to service_role;
drop policy if exists "groupes visibles" on public.sl_groupes;
create policy "groupes visibles" on public.sl_groupes for select to anon, authenticated
  using (createur = (select auth.uid()) or (not cache and not public.sl_bloque(createur)));
drop policy if exists "creer un groupe" on public.sl_groupes;
create policy "creer un groupe" on public.sl_groupes for insert to authenticated with check (createur = (select auth.uid()) and public.sl_peut());
drop policy if exists "mon groupe modif" on public.sl_groupes;
create policy "mon groupe modif" on public.sl_groupes for update to authenticated using (createur = (select auth.uid())) with check (createur = (select auth.uid()) and public.sl_peut());
drop policy if exists "fermer mon groupe" on public.sl_groupes;
create policy "fermer mon groupe" on public.sl_groupes for delete to authenticated using (createur = (select auth.uid()));

-- 3 groupes par compte ; un nom ou une description changés repassent le contrôle automatique
create or replace function public.sl_avant_groupe() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.nom := btrim(new.nom); new.texte := nullif(btrim(coalesce(new.texte, '')), '');
  if tg_op = 'INSERT' then
    if (select count(*) from public.sl_groupes where createur = new.createur) >= 3 then raise exception 'trop de groupes'; end if;
    new.controle := null; new.cache := false;
  elsif new.nom is distinct from old.nom or new.texte is distinct from old.texte then
    new.controle := null;
  end if;
  return new;
end $$;
revoke all on function public.sl_avant_groupe() from public, anon, authenticated;
drop trigger if exists sl_avant_groupe on public.sl_groupes;
create trigger sl_avant_groupe before insert or update on public.sl_groupes for each row execute function public.sl_avant_groupe();

-- ---------- Les membres ----------
create table if not exists public.sl_groupe_membres (
  groupe_id bigint not null references public.sl_groupes on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  rejoint timestamptz not null default now(),
  primary key (groupe_id, user_id)
);
create index if not exists sl_groupe_membres_user on public.sl_groupe_membres (user_id);
alter table public.sl_groupe_membres enable row level security;
revoke all on public.sl_groupe_membres from anon, authenticated;
-- chacun ne lit que ses propres lignes (ses groupes) : la liste des membres n'est jamais montrée, seulement leur nombre.
-- anon : droit de lecture sans aucune règle, donc aucune ligne ; sans ce droit, sl_fil (qui cite la table) échouerait sans compte.
grant select on public.sl_groupe_membres to anon;
grant select, delete on public.sl_groupe_membres to authenticated;
grant insert (groupe_id) on public.sl_groupe_membres to authenticated;
drop policy if exists "mes groupes" on public.sl_groupe_membres;
create policy "mes groupes" on public.sl_groupe_membres for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "rejoindre" on public.sl_groupe_membres;
create policy "rejoindre" on public.sl_groupe_membres for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_groupes g where g.id = groupe_id)); -- seulement un groupe que je peux voir
drop policy if exists "quitter" on public.sl_groupe_membres;
create policy "quitter" on public.sl_groupe_membres for delete to authenticated using (user_id = (select auth.uid()));

-- 100 groupes au plus par compte
create or replace function public.sl_avant_membre() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.sl_groupe_membres where user_id = new.user_id) >= 100 then raise exception 'trop de groupes'; end if;
  return new;
end $$;
revoke all on function public.sl_avant_membre() from public, anon, authenticated;
drop trigger if exists sl_avant_membre on public.sl_groupe_membres;
create trigger sl_avant_membre before insert on public.sl_groupe_membres for each row execute function public.sl_avant_membre();

-- le créateur est membre de son groupe dès la création
create or replace function public.sl_apres_groupe() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sl_groupe_membres (groupe_id, user_id) values (new.id, new.createur) on conflict do nothing;
  return new;
end $$;
revoke all on function public.sl_apres_groupe() from public, anon, authenticated;
drop trigger if exists sl_apres_groupe on public.sl_groupes;
create trigger sl_apres_groupe after insert on public.sl_groupes for each row execute function public.sl_apres_groupe();

-- ---------- Publier dans un groupe ----------
-- Fermer un groupe ne supprime pas ses publications : elles restent sur le profil de leur auteur et dans le fil.
alter table public.sl_posts add column if not exists groupe_id bigint references public.sl_groupes on delete set null;
create index if not exists sl_posts_groupe on public.sl_posts (groupe_id, id desc) where groupe_id is not null;
grant select (groupe_id) on public.sl_posts to anon, authenticated;
grant insert (groupe_id) on public.sl_posts to authenticated;
-- seulement dans un groupe dont on est membre (et qui n'est pas masqué)
create or replace function public.sl_post_groupe() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.groupe_id is not null and not exists (
      select 1 from public.sl_groupe_membres m join public.sl_groupes g on g.id = m.groupe_id
      where m.groupe_id = new.groupe_id and m.user_id = new.user_id and not g.cache) then
    raise exception 'pas membre du groupe';
  end if;
  return new;
end $$;
revoke all on function public.sl_post_groupe() from public, anon, authenticated;
drop trigger if exists sl_post_groupe on public.sl_posts;
create trigger sl_post_groupe before insert on public.sl_posts for each row execute function public.sl_post_groupe();

-- Le créateur sort une publication hors sujet de son groupe (elle n'est pas supprimée)
create or replace function public.sl_groupe_retirer(pid bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.sl_posts p set groupe_id = null
    where p.id = pid and exists (select 1 from public.sl_groupes g where g.id = p.groupe_id and g.createur = auth.uid());
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke all on function public.sl_groupe_retirer(bigint) from public, anon;
grant execute on function public.sl_groupe_retirer(bigint) to authenticated;

-- ---------- Lire les groupes ----------
-- mes = mes groupes (les plus actifs d'abord) ; sinon tous les groupes visibles (les plus suivis d'abord), q = recherche dans le nom.
-- Le nombre de membres et de publications est compté ici : la liste des membres reste invisible.
create or replace function public.sl_groupes_liste(mes boolean default false, q text default null, un bigint default null)
returns table (id bigint, nom text, texte text, sujet text, cle text, image text, jeu text, createur uuid, createur_pseudo text,
  membres int, publications int, semaine int, membre boolean, dernier timestamptz, cree timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.id, g.nom, g.texte, g.sujet, g.cle, g.image, g.jeu, g.createur, pr.pseudo,
    (select count(*)::int from public.sl_groupe_membres m where m.groupe_id = g.id),
    (select count(*)::int from public.sl_posts p where p.groupe_id = g.id and not p.cache),
    (select count(*)::int from public.sl_posts p where p.groupe_id = g.id and not p.cache and p.cree > now() - interval '7 days'),
    exists (select 1 from public.sl_groupe_membres m where m.groupe_id = g.id and m.user_id = auth.uid()),
    (select max(p.cree) from public.sl_posts p where p.groupe_id = g.id and not p.cache),
    g.cree
  from public.sl_groupes g left join public.sl_profils pr on pr.user_id = g.createur
  where (g.createur = auth.uid() or (not g.cache and not public.sl_bloque(g.createur)))
    and (un is null or g.id = un)
    and (not mes or exists (select 1 from public.sl_groupe_membres m where m.groupe_id = g.id and m.user_id = auth.uid()))
    and (q is null or length(btrim(q)) < 2 or g.nom ilike '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by case when mes then coalesce((select max(p.cree) from public.sl_posts p where p.groupe_id = g.id and not p.cache), g.cree) end desc nulls last,
    (select count(*) from public.sl_groupe_membres m where m.groupe_id = g.id) desc, g.id desc
  limit 60;
$$;
revoke all on function public.sl_groupes_liste(boolean, text, bigint) from public;
grant execute on function public.sl_groupes_liste(boolean, text, bigint) to anon, authenticated;

-- ---------- Le fil ----------
-- Reprend sl_fil de salles-questions.sql : + le groupe de chaque publication, l'onglet « groupes » (les publications de mes groupes)
-- et le paramètre groupe (la page d'un groupe). Les anciennes versions de l'appli l'appellent sans groupe : rien ne change pour elles.
-- (version en service : garde-fous-3.sql)
drop function if exists public.sl_fil(text, text, bigint, uuid, bigint);
drop function if exists public.sl_fil(text, text, bigint, uuid, bigint, bigint);
create or replace function public.sl_fil(onglet text default 'pour', jeu_choisi text default null, avant bigint default null, qui uuid default null, un bigint default null, groupe bigint default null)
returns table (id bigint, user_id uuid, pseudo text, kind text, jeu text, carte jsonb, texte text, a_grader boolean, pour text,
  commentaires_ok boolean, grade jsonb, cree timestamptz, aime int, j_aime boolean, nb_com int, oui int, non int, note_moy numeric, mon_vote jsonb, vignette text, suivi boolean,
  question text, nb_notes int, prix_n int, prix_bas numeric, prix_haut numeric, mon_prix numeric, groupe_id bigint, groupe_nom text)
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
    (select q.eur from public.sl_prix q where q.post_id = p.id and q.user_id = auth.uid()),
    g.id, g.nom
  from public.sl_posts p join public.sl_profils pr on pr.user_id = p.user_id
  left join public.sl_groupes g on g.id = p.groupe_id
  left join lateral (select count(*)::int as n,
      case when count(*) >= 4 then percentile_cont(0.25) within group (order by q.eur) else min(q.eur) end::numeric as bas,
      case when count(*) >= 4 then percentile_cont(0.75) within group (order by q.eur) else max(q.eur) end::numeric as haut
    from public.sl_prix q where q.post_id = p.id) x on true
  where (avant is null or p.id < avant)
    and (un is null or p.id = un)
    and (groupe is null or p.groupe_id = groupe)
    and (jeu_choisi is null or p.jeu = jeu_choisi or p.kind = 'salle')
    and case onglet
      when 'abos' then exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = p.user_id)
      when 'groupes' then exists (select 1 from public.sl_groupe_membres m where m.groupe_id = p.groupe_id and m.user_id = auth.uid())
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
grant execute on function public.sl_fil(text, text, bigint, uuid, bigint, bigint) to anon, authenticated;

-- ---------- Signaler un groupe ----------
alter table public.sl_signalements drop constraint if exists sl_signalements_cible_check;
alter table public.sl_signalements add constraint sl_signalements_cible_check check (cible in ('post', 'commentaire', 'salle', 'profil', 'message', 'groupe'));

-- Reprend sl_masquage de garde-fous.sql avec la ligne « groupe »
create or replace function public.sl_masquage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(distinct s.user_id) from public.sl_signalements s
      where s.cible = new.cible and s.cible_id = new.cible_id and not s.traite and public.sl_signaleur_fiable(s.user_id)) >= 3 then
    if new.cible = 'post' then update public.sl_posts set cache = true where id::text = new.cible_id;
    elsif new.cible = 'commentaire' then update public.sl_commentaires set cache = true where id::text = new.cible_id;
    elsif new.cible = 'salle' then update public.sl_salles set cache = true where user_id::text = new.cible_id;
    elsif new.cible = 'groupe' then update public.sl_groupes set cache = true where id::text = new.cible_id;
    end if;
  end if;
  return new;
end $$;

-- Reprend sl_signalement_juge de garde-fous.sql avec les lignes « message » et « groupe »
create or replace function public.sl_signalement_juge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.traite and not old.traite then
    new.rejete := case new.cible
      when 'post' then exists (select 1 from public.sl_posts where id::text = new.cible_id and not cache)
      when 'commentaire' then exists (select 1 from public.sl_commentaires where id::text = new.cible_id and not cache)
      when 'salle' then exists (select 1 from public.sl_salles where user_id::text = new.cible_id and not cache)
      when 'message' then exists (select 1 from public.sl_messages where id::text = new.cible_id)
      when 'groupe' then exists (select 1 from public.sl_groupes where id::text = new.cible_id and not cache)
      else exists (select 1 from public.sl_profils where user_id::text = new.cible_id and not suspendu) end;
  end if;
  return new;
end $$;
revoke all on function public.sl_signalement_juge() from public, anon, authenticated;

-- Reprend sl_moderation de profil-messages.sql avec la ligne « groupe » (nom + description, image). (version en service : garde-fous-3.sql)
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
        when 'message' then (select jsonb_build_object('texte', m.texte, 'auteur', m.de, 'pseudo', pr.pseudo) from public.sl_messages m left join public.sl_profils pr on pr.user_id = m.de where m.id::text = s.cible_id)
        when 'groupe' then (select jsonb_build_object('texte', g.nom || coalesce(' · ' || g.texte, ''), 'image', g.image, 'cache', g.cache, 'auteur', g.createur, 'pseudo', pr.pseudo) from public.sl_groupes g left join public.sl_profils pr on pr.user_id = g.createur where g.id::text = s.cible_id)
        else (select jsonb_build_object('pseudo', pr.pseudo, 'auteur', pr.user_id) from public.sl_profils pr where pr.user_id::text = s.cible_id) end) x
    from public.sl_signalements s where not s.traite group by s.cible, s.cible_id) t), '[]'::jsonb);
end $$;
revoke all on function public.sl_moderation() from public, anon;
grant execute on function public.sl_moderation() to authenticated;

-- Reprend sl_moderer de profil-messages.sql avec la ligne « groupe » (garder = le remontrer ; retirer = le fermer).
-- (version en service : garde-fous-3.sql)
create or replace function public.sl_moderer(c text, cid text, action text) returns void
language plpgsql security definer set search_path = '' as $$
declare auteur uuid;
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  if c = 'post' then select user_id into auteur from public.sl_posts where id::text = cid;
  elsif c = 'commentaire' then select user_id into auteur from public.sl_commentaires where id::text = cid;
  elsif c = 'message' then select de into auteur from public.sl_messages where id::text = cid;
  elsif c = 'groupe' then select createur into auteur from public.sl_groupes where id::text = cid;
  elsif c = 'salle' then auteur := cid::uuid;
  elsif c = 'profil' then auteur := cid::uuid; end if;
  if action = 'garder' then
    if c = 'post' then
      update public.sl_posts set cache = false, a_valider = false, verifie = true where id::text = cid;
      update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id = auteur and exists (select 1 from public.sl_posts where id::text = cid and kind = 'salle');
    elsif c = 'commentaire' then update public.sl_commentaires set cache = false where id::text = cid;
    elsif c = 'groupe' then update public.sl_groupes set cache = false, controle = 'ok' where id::text = cid;
    elsif c = 'salle' then update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id::text = cid; end if;
  elsif action in ('retirer', 'suspendre') then
    if c = 'post' then delete from public.sl_posts where id::text = cid;
    elsif c = 'commentaire' then delete from public.sl_commentaires where id::text = cid;
    elsif c = 'message' then delete from public.sl_messages where id::text = cid;
    elsif c = 'groupe' then delete from public.sl_groupes where id::text = cid;
    elsif c = 'salle' then delete from public.sl_salles where user_id::text = cid; delete from public.sl_posts where user_id::text = cid and kind = 'salle'; end if;
    if action = 'suspendre' and auteur is not null then update public.sl_profils set suspendu = true where user_id = auteur; end if;
  else raise exception 'action inconnue'; end if;
  update public.sl_signalements set traite = true where cible = c and cible_id = cid;
end $$;
revoke all on function public.sl_moderer(text, text, text) from public, anon;
grant execute on function public.sl_moderer(text, text, text) to authenticated;
