-- CallIt! · Garde-fous de la base, fin (31/12/2026, suite de la revue de sécurité).
-- À coller dans Supabase → SQL Editor → Run, APRÈS tous les autres fichiers de ce dossier, garde-fous-2.sql compris.
-- On peut le relancer sans risque. À relancer aussi si un fichier plus ancien est relancé : plusieurs fonctions et règles
-- ci-dessous reprennent les siennes (sl_fil, sl_moderation, sl_moderer, lives_signale…).
--
-- Ce que fait ce fichier :
--   1. signalements : une seule liste pour l'équipe (#/salles/moderation), avec les lives et les avis de boutiques, et les
--      mêmes règles partout ;
--   2. serveur du site : ce qui attend l'équipe, pour la prévenir sur son téléphone (cloudflare/equipe.js) ;
--   3. abonnements, « j'aime », votes et prix : un visiteur sans compte ne reçoit que les totaux.

-- Schéma à part pour les calculs internes : l'API de Supabase ne montre que « public », une fonction d'ici ne s'appelle donc
-- que depuis une autre fonction de la base.
create schema if not exists prive;
revoke all on schema prive from public;
grant usage on schema prive to anon, authenticated, service_role;

-- ══════════ 1. Signalements ══════════════════════════════════════════════════════════════════════════════════════

-- Lives : un signalement est traité une fois, comme dans le Social, et rejeté quand l'équipe garde le live
alter table public.lives_signalements add column if not exists traite boolean not null default false;
alter table public.lives_signalements add column if not exists rejete boolean not null default false;
revoke insert on public.lives_signalements from authenticated;
grant insert (user_id, live_id, raison) on public.lives_signalements to authenticated;
-- Avis de boutiques : la date du signalement range la liste, le plus récent en premier
alter table public.boutiques_signalements add column if not exists cree timestamptz not null default now();

-- 20 signalements par jour et par compte, lives compris. Reprend gf_signalements de garde-fous.sql.
create or replace function public.gf_signalements() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.sl_signalements where user_id = new.user_id and cree > now() - interval '1 day')
     + (select count(*) from public.lives_signalements where user_id = new.user_id and cree > now() - interval '1 day') >= 20 then
    raise exception 'trop de signalements' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.gf_signalements() from public, anon, authenticated;
drop trigger if exists gf_signalements on public.lives_signalements;
create trigger gf_signalements before insert on public.lives_signalements for each row execute function public.gf_signalements();

-- Un signalement compte pour le masquage automatique si son auteur a un compte de 3 jours ou plus et moins de 3 signalements
-- rejetés en 90 jours, lives compris. Reprend sl_signaleur_fiable de garde-fous.sql.
create or replace function public.sl_signaleur_fiable(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users a where a.id = u and a.created_at < now() - interval '3 days')
     and (select count(*) from public.sl_signalements s where s.user_id = u and s.rejete and s.cree > now() - interval '90 days')
       + (select count(*) from public.lives_signalements s where s.user_id = u and s.rejete and s.cree > now() - interval '90 days') < 3;
$$;
revoke all on function public.sl_signaleur_fiable(uuid) from public, anon, authenticated;

-- Live masqué au 3e signalement fiable pas encore traité. Reprend lives_signale de garde-fous-2.sql.
create or replace function public.lives_signale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.lives_signalements s where s.live_id = new.live_id and not s.traite and public.sl_signaleur_fiable(s.user_id)) >= 3 then
    update public.lives set masque = true where id = new.live_id;
  end if;
  return new;
end;
$$;

-- Annoncer un live demande un profil non suspendu, comme publier. Reprend la règle de garde-fous-2.sql.
drop policy if exists "annoncer mon live" on public.lives;
create policy "annoncer mon live" on public.lives for insert to authenticated
  with check ((select auth.uid()) = user_id and public.lives_droit() and public.sl_peut());

-- Tout ce qui est signalé et pas encore traité, une ligne par contenu. Un contenu déjà supprimé n'y est plus.
create or replace function prive.signales()
returns table (cible text, cible_id text, nb int, dernier timestamptz, motifs jsonb, contenu jsonb)
language sql stable security definer set search_path = '' as $$
  select * from (
    select s.cible, s.cible_id, count(*)::int as nb, max(s.cree) as dernier,
      jsonb_agg(jsonb_build_object('motif', s.motif, 'texte', s.texte) order by s.cree desc) as motifs,
      case s.cible
        when 'post' then (select jsonb_build_object('texte', p.texte, 'carte', p.carte, 'cache', p.cache, 'auteur', p.user_id, 'pseudo', pr.pseudo) from public.sl_posts p left join public.sl_profils pr on pr.user_id = p.user_id where p.id::text = s.cible_id)
        when 'commentaire' then (select jsonb_build_object('texte', c.texte, 'cache', c.cache, 'auteur', c.user_id, 'pseudo', pr.pseudo) from public.sl_commentaires c left join public.sl_profils pr on pr.user_id = c.user_id where c.id::text = s.cible_id)
        when 'salle' then (select jsonb_build_object('vignette', sa.vignette, 'cache', sa.cache, 'auteur', sa.user_id, 'pseudo', pr.pseudo) from public.sl_salles sa left join public.sl_profils pr on pr.user_id = sa.user_id where sa.user_id::text = s.cible_id)
        when 'message' then (select jsonb_build_object('texte', m.texte, 'auteur', m.de, 'pseudo', pr.pseudo) from public.sl_messages m left join public.sl_profils pr on pr.user_id = m.de where m.id::text = s.cible_id)
        when 'groupe' then (select jsonb_build_object('texte', g.nom || coalesce(' · ' || g.texte, ''), 'image', g.image, 'cache', g.cache, 'auteur', g.createur, 'pseudo', pr.pseudo) from public.sl_groupes g left join public.sl_profils pr on pr.user_id = g.createur where g.id::text = s.cible_id)
        else (select jsonb_build_object('pseudo', pr.pseudo, 'auteur', pr.user_id) from public.sl_profils pr where pr.user_id::text = s.cible_id) end as contenu
    from public.sl_signalements s where not s.traite group by s.cible, s.cible_id
    union all
    select 'live', l.id::text, count(*)::int, max(s.cree), jsonb_agg(jsonb_build_object('motif', s.raison) order by s.cree desc),
      jsonb_build_object('texte', l.titre, 'lien', l.lien, 'debut', l.debut, 'annule', l.annule, 'cache', l.masque, 'auteur', l.user_id,
        'pseudo', (select pr.pseudo from public.sl_profils pr where pr.user_id = l.user_id))
    from public.lives_signalements s join public.lives l on l.id = s.live_id where not s.traite group by l.id
    union all
    select 'avis', c.id::text, c.signalements, coalesce((select max(s.cree) from public.boutiques_signalements s where s.commentaire = c.id), c.created_at), '[]'::jsonb,
      jsonb_build_object('texte', c.texte, 'cache', c.masque, 'auteur', c.user_id, 'pseudo', (select pr.pseudo from public.sl_profils pr where pr.user_id = c.user_id))
    from public.boutiques_commentaires c where c.signalements > 0) t
  where t.contenu is not null;
$$;
revoke all on function prive.signales() from public, anon, authenticated;

-- La liste de l'équipe. Reprend sl_moderation de groupes.sql avec les lives et les avis de boutiques.
create or replace function public.sl_moderation() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t) order by t.dernier desc) from prive.signales() t), '[]'::jsonb);
end $$;
revoke all on function public.sl_moderation() from public, anon;
grant execute on function public.sl_moderation() to authenticated;

-- La décision de l'équipe. Reprend sl_moderer de groupes.sql avec deux lignes de plus :
--   live : garder = le remontrer ; retirer = l'annuler (il disparaît aussi chez son vendeur, qui peut nous écrire) ;
--   avis de boutique : garder = le remontrer et repartir de zéro ; retirer = l'effacer.
-- Suspendre un compte annule aussi ses lives à venir.
create or replace function public.sl_moderer(c text, cid text, action text) returns void
language plpgsql security definer set search_path = '' as $$
declare auteur uuid;
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  if c = 'post' then select user_id into auteur from public.sl_posts where id::text = cid;
  elsif c = 'commentaire' then select user_id into auteur from public.sl_commentaires where id::text = cid;
  elsif c = 'message' then select de into auteur from public.sl_messages where id::text = cid;
  elsif c = 'groupe' then select createur into auteur from public.sl_groupes where id::text = cid;
  elsif c = 'live' then select user_id into auteur from public.lives where id::text = cid;
  elsif c = 'avis' then select user_id into auteur from public.boutiques_commentaires where id::text = cid;
  elsif c in ('salle', 'profil') then auteur := cid::uuid; end if;
  if action = 'garder' then
    if c = 'post' then
      update public.sl_posts set cache = false, a_valider = false, verifie = true where id::text = cid;
      update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id = auteur and exists (select 1 from public.sl_posts where id::text = cid and kind = 'salle');
    elsif c = 'commentaire' then update public.sl_commentaires set cache = false where id::text = cid;
    elsif c = 'groupe' then update public.sl_groupes set cache = false, controle = 'ok' where id::text = cid;
    elsif c = 'salle' then update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id::text = cid;
    elsif c = 'live' then update public.lives set masque = false where id::text = cid;
    elsif c = 'avis' then
      update public.boutiques_signalements set compte = false where commentaire::text = cid;
      update public.boutiques_commentaires set masque = false, signalements = 0 where id::text = cid; end if;
  elsif action in ('retirer', 'suspendre') then
    if c = 'post' then delete from public.sl_posts where id::text = cid;
    elsif c = 'commentaire' then delete from public.sl_commentaires where id::text = cid;
    elsif c = 'message' then delete from public.sl_messages where id::text = cid;
    elsif c = 'groupe' then delete from public.sl_groupes where id::text = cid;
    elsif c = 'salle' then delete from public.sl_salles where user_id::text = cid; delete from public.sl_posts where user_id::text = cid and kind = 'salle';
    elsif c = 'live' then update public.lives set masque = true, annule = true where id::text = cid;
    elsif c = 'avis' then delete from public.boutiques_commentaires where id::text = cid; end if;
    if action = 'suspendre' and auteur is not null then
      update public.sl_profils set suspendu = true where user_id = auteur;
      update public.lives set masque = true, annule = true where user_id = auteur and not annule and debut > now() - interval '6 hours';
    end if;
  else raise exception 'action inconnue'; end if;
  update public.sl_signalements set traite = true where cible = c and cible_id = cid and not traite;
  if c = 'live' then update public.lives_signalements set traite = true, rejete = (action = 'garder') where live_id::text = cid and not traite; end if;
end $$;
revoke all on function public.sl_moderer(text, text, text) from public, anon;
grant execute on function public.sl_moderer(text, text, text) to authenticated;

-- ══════════ 2. Ce qui attend l'équipe ════════════════════════════════════════════════════════════════════════════

-- Lu toutes les 5 minutes par le serveur du site (cloudflare/equipe.js), qui prévient l'équipe d'une nouveauté. Rien du contenu
-- n'est donné : une clé, le genre et le motif. Les publications retenues y entrent quand leur photo est jugée douteuse, ou
-- quand le contrôle automatique n'a rien répondu en 30 minutes.
create or replace function public.sl_equipe_attente() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('cle', t.genre || ':' || t.id, 'genre', t.genre, 'motif', t.motif) order by t.quand desc), '[]'::jsonb) from (
    select s.cible as genre, s.cible_id as id, s.motifs -> 0 ->> 'motif' as motif, s.dernier as quand from prive.signales() s
    union all
    select 'photo', p.id::text, null, p.cree from public.sl_posts p where p.a_valider and (p.suspect or p.cree < now() - interval '30 minutes')
    union all
    select 'erreur', e.id::text, null, e.cree from public.erreurs_photos e where e.statut = 'attente'
    union all
    select 'boutique', b.user_id::text, null, b.cree from public.sl_boutiques b join public.sl_profils p on p.user_id = b.user_id
      where p.vend = 'boutique' and not p.suspendu and not exists (select 1 from public.sl_boutiques_verifiees v where v.user_id = b.user_id)
    order by 4 desc limit 200) t;
$$;
revoke all on function public.sl_equipe_attente() from public, anon, authenticated;
grant execute on function public.sl_equipe_attente() to service_role;

-- ══════════ 3. Seulement les totaux pour un visiteur sans compte ═════════════════════════════════════════════════

-- Qui suit, aime, vote ou donne un prix : les membres le voient, comme avant. Un visiteur sans compte n'a que les nombres,
-- donnés par les fonctions ci-dessous.
alter policy "abonnements visibles" on public.sl_abonnements to authenticated;
alter policy "aime visibles" on public.sl_aime to authenticated;
alter policy "aime com visibles" on public.sl_aime_com to authenticated;
alter policy "votes visibles" on public.sl_votes to authenticated;
alter policy "prix visibles" on public.sl_prix to authenticated;

-- Totaux d'une publication. rep : combien de votes pour chaque état (« Quel état ? »), { "7.0": 3, "6.0": 1 }
create or replace function prive.totaux(post bigint)
returns table (aime int, oui int, non int, nb_notes int, note_moy numeric, rep jsonb, prix_n int, prix_bas numeric, prix_haut numeric)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.sl_aime a where a.post_id = post),
    v.oui, v.non, v.nb, v.moy,
    (select jsonb_object_agg(r.note, r.n) from (select w.note, count(*)::int as n from public.sl_votes w where w.post_id = post and w.note is not null group by w.note) r),
    x.n, x.bas, x.haut
  from (select count(*) filter (where w.oui)::int as oui, count(*) filter (where not w.oui)::int as non, count(w.note)::int as nb, round(avg(w.note), 1) as moy
      from public.sl_votes w where w.post_id = post) v,
    (select count(*)::int as n,
        case when count(*) >= 4 then percentile_cont(0.25) within group (order by q.eur) else min(q.eur) end::numeric as bas,
        case when count(*) >= 4 then percentile_cont(0.75) within group (order by q.eur) else max(q.eur) end::numeric as haut
      from public.sl_prix q where q.post_id = post) x;
$$;
create or replace function prive.nb_abonnes(qui uuid) returns int
language sql stable security definer set search_path = '' as $$ select count(*)::int from public.sl_abonnements a where a.suivi = qui; $$;
create or replace function prive.aime_coms(post bigint) returns table (com_id bigint, n int)
language sql stable security definer set search_path = '' as $$
  select a.com_id, count(*)::int from public.sl_aime_com a join public.sl_commentaires c on c.id = a.com_id where c.post_id = post group by a.com_id;
$$;
revoke all on function prive.totaux(bigint), prive.nb_abonnes(uuid), prive.aime_coms(bigint) from public;
grant execute on function prive.totaux(bigint), prive.nb_abonnes(uuid), prive.aime_coms(bigint) to anon, authenticated, service_role;

-- Le fil. Reprend sl_fil de groupes.sql : mêmes publications et mêmes colonnes, avec les totaux d'au-dessus, et rep en plus.
-- Elle garde les droits de celui qui la demande : les règles de sl_posts décident toujours de ce qu'il voit.
drop function if exists public.sl_fil(text, text, bigint, uuid, bigint, bigint);
create function public.sl_fil(onglet text default 'pour', jeu_choisi text default null, avant bigint default null, qui uuid default null, un bigint default null, groupe bigint default null)
returns table (id bigint, user_id uuid, pseudo text, kind text, jeu text, carte jsonb, texte text, a_grader boolean, pour text,
  commentaires_ok boolean, grade jsonb, cree timestamptz, aime int, j_aime boolean, nb_com int, oui int, non int, note_moy numeric, mon_vote jsonb, vignette text, suivi boolean,
  question text, nb_notes int, prix_n int, prix_bas numeric, prix_haut numeric, mon_prix numeric, groupe_id bigint, groupe_nom text, rep jsonb)
language sql stable security invoker set search_path = '' as $$
  with f as (
    select p.id, p.user_id, pr.pseudo, p.kind, p.jeu, p.carte, p.texte, p.a_grader, p.pour, p.commentaires_ok, p.grade, p.cree, p.question, g.id as gid, g.nom as gnom
    from public.sl_posts p join public.sl_profils pr on pr.user_id = p.user_id
    left join public.sl_groupes g on g.id = p.groupe_id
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
    limit 20)
  select f.id, f.user_id, f.pseudo, f.kind, f.jeu, f.carte, f.texte, f.a_grader, f.pour, f.commentaires_ok, f.grade, f.cree,
    t.aime,
    exists (select 1 from public.sl_aime a where a.post_id = f.id and a.user_id = auth.uid()),
    (select count(*)::int from public.sl_commentaires c where c.post_id = f.id),
    t.oui, t.non, t.note_moy,
    (select jsonb_build_object('oui', v.oui, 'note', v.note) from public.sl_votes v where v.post_id = f.id and v.user_id = auth.uid()),
    (select s.vignette from public.sl_salles s where s.user_id = f.user_id and f.kind = 'salle'),
    exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = f.user_id),
    f.question, t.nb_notes, t.prix_n, t.prix_bas, t.prix_haut,
    (select q.eur from public.sl_prix q where q.post_id = f.id and q.user_id = auth.uid()),
    f.gid, f.gnom, t.rep
  from f cross join lateral prive.totaux(f.id) t
  order by f.id desc;
$$;
grant execute on function public.sl_fil(text, text, bigint, uuid, bigint, bigint) to anon, authenticated;

-- Abonnés d'un profil : le nombre, et ce qui me concerne (je le suis, il me suit)
create or replace function public.sl_abonnes(qui uuid) returns table (nb int, suivi boolean, suit_moi boolean)
language sql stable security invoker set search_path = '' as $$
  select prive.nb_abonnes(qui),
    exists (select 1 from public.sl_abonnements a where a.suiveur = auth.uid() and a.suivi = qui),
    exists (select 1 from public.sl_abonnements a where a.suiveur = qui and a.suivi = auth.uid());
$$;
revoke all on function public.sl_abonnes(uuid) from public;
grant execute on function public.sl_abonnes(uuid) to anon, authenticated;

-- « J'aime » des commentaires d'une publication : le nombre et le mien, seulement pour les commentaires que je peux voir
create or replace function public.sl_aime_coms(post bigint) returns table (com_id bigint, n int, moi boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, t.n, exists (select 1 from public.sl_aime_com a where a.com_id = c.id and a.user_id = auth.uid())
  from prive.aime_coms(post) t join public.sl_commentaires c on c.id = t.com_id;
$$;
revoke all on function public.sl_aime_coms(bigint) from public;
grant execute on function public.sl_aime_coms(bigint) to anon, authenticated;
