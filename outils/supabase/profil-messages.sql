-- Profil enrichi et messages entre abonnés mutuels (13/12/2026, fil « Enrichir le profil des collectionneurs »).
-- À lancer une fois dans le SQL Editor de Supabase, AVANT de mettre en ligne la PR (sans ce fichier, les blocs restent vides).

-- ---------- Goûts affichés sur le profil ----------
-- gouts = ce que le joueur collectionne (jeux, langues), ses Pokémon préférés, ses sets, les illustrateurs qu'il suit.
-- Écrit par l'appli depuis l'appareil du joueur (préférés, collection, illustrateurs suivis), visible de tous. null = rien de montré.
alter table public.sl_profils
  add column if not exists gouts jsonb check (gouts is null or (jsonb_typeof(gouts) = 'object' and pg_column_size(gouts) <= 8000));
grant select (gouts) on public.sl_profils to anon, authenticated;
grant update (gouts) on public.sl_profils to authenticated;

-- ---------- Messages privés ----------
-- Seulement entre deux comptes qui se suivent l'un l'autre, jamais entre comptes bloqués, sans numéro de téléphone,
-- adresse mail ni lien (même règle dans social.js, msgRefus). Chacun ne lit que les messages qu'il a envoyés ou reçus.
create table if not exists public.sl_messages (
  id bigint generated always as identity primary key,
  de uuid not null default auth.uid() references auth.users on delete cascade,
  a uuid not null references auth.users on delete cascade,
  texte text not null check (length(texte) between 1 and 1000),
  carte jsonb check (carte is null or (jsonb_typeof(carte) = 'object' and pg_column_size(carte) <= 1200)),
  cree timestamptz not null default now(),
  lu timestamptz,
  check (de <> a)
);
create index if not exists sl_messages_a on public.sl_messages (a, cree desc);
create index if not exists sl_messages_de on public.sl_messages (de, cree desc);
alter table public.sl_messages enable row level security;
revoke all on public.sl_messages from anon, authenticated;
grant select on public.sl_messages to authenticated;
grant insert (a, texte, carte) on public.sl_messages to authenticated;
grant update (lu) on public.sl_messages to authenticated;

-- Les deux se suivent
create or replace function public.sl_mutuels(autre uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and exists (select 1 from public.sl_abonnements where suiveur = auth.uid() and suivi = autre)
    and exists (select 1 from public.sl_abonnements where suiveur = autre and suivi = auth.uid());
$$;
revoke all on function public.sl_mutuels(uuid) from public, anon;
grant execute on function public.sl_mutuels(uuid) to authenticated;

-- Pas de lien, d'adresse mail, de pseudo d'un autre réseau (@…) ni de numéro de téléphone (9 chiffres ou plus, espaces, points
-- et tirets compris). Les numéros de cartes (« 199/165 ») et les prix passent.
create or replace function public.sl_msg_ok(t text) returns boolean
language sql immutable set search_path = '' as $$
  select t !~* '(https?:|www\.|wa\.me|t\.me|[a-z0-9-]+\.(com|fr|it|net|org|io|me|gg|co|uk|de|es|be|ch|eu|ly|link|app|shop|store)(\M|/))'
    and t !~ '@[A-Za-z0-9_.-]{2,}'
    and t !~ '(\+?[0-9][ .-]?){9,}';
$$;
grant execute on function public.sl_msg_ok(text) to authenticated;

drop policy if exists "mes messages" on public.sl_messages;
create policy "mes messages" on public.sl_messages for select to authenticated using (de = (select auth.uid()) or a = (select auth.uid()));
drop policy if exists "ecrire" on public.sl_messages;
create policy "ecrire" on public.sl_messages for insert to authenticated
  with check (de = (select auth.uid()) and public.sl_peut() and not public.sl_bloque(a) and public.sl_mutuels(a) and public.sl_msg_ok(texte));
drop policy if exists "lu" on public.sl_messages;
create policy "lu" on public.sl_messages for update to authenticated using (a = (select auth.uid())) with check (a = (select auth.uid()));

-- Pas plus de 60 messages par heure et par compte
create or replace function public.sl_messages_limite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.sl_messages where de = new.de and cree > now() - interval '1 hour') >= 60 then
    raise exception 'trop de messages';
  end if;
  return new;
end $$;
drop trigger if exists sl_messages_limite on public.sl_messages;
create trigger sl_messages_limite before insert on public.sl_messages for each row execute function public.sl_messages_limite();

-- ---------- Signaler un message ----------
alter table public.sl_signalements drop constraint if exists sl_signalements_cible_check;
alter table public.sl_signalements add constraint sl_signalements_cible_check check (cible in ('post', 'commentaire', 'salle', 'profil', 'message'));

-- La modération voit le message signalé (texte + auteur) ; reprend sl_moderation de salles.sql avec la ligne « message »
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
        else (select jsonb_build_object('pseudo', pr.pseudo, 'auteur', pr.user_id) from public.sl_profils pr where pr.user_id::text = s.cible_id) end) x
    from public.sl_signalements s where not s.traite group by s.cible, s.cible_id) t), '[]'::jsonb);
end $$;
revoke all on function public.sl_moderation() from public, anon;
grant execute on function public.sl_moderation() to authenticated;

-- Reprend sl_moderer de salles-validation.sql avec la ligne « message » (retirer = effacer le message)
create or replace function public.sl_moderer(c text, cid text, action text) returns void
language plpgsql security definer set search_path = '' as $$
declare auteur uuid;
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  if c = 'post' then select user_id into auteur from public.sl_posts where id::text = cid;
  elsif c = 'commentaire' then select user_id into auteur from public.sl_commentaires where id::text = cid;
  elsif c = 'message' then select de into auteur from public.sl_messages where id::text = cid;
  elsif c = 'salle' then auteur := cid::uuid;
  elsif c = 'profil' then auteur := cid::uuid; end if;
  if action = 'garder' then
    if c = 'post' then
      update public.sl_posts set cache = false, a_valider = false, verifie = true where id::text = cid;
      update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id = auteur and exists (select 1 from public.sl_posts where id::text = cid and kind = 'salle');
    elsif c = 'commentaire' then update public.sl_commentaires set cache = false where id::text = cid;
    elsif c = 'salle' then update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id::text = cid; end if;
  elsif action in ('retirer', 'suspendre') then
    if c = 'post' then delete from public.sl_posts where id::text = cid;
    elsif c = 'commentaire' then delete from public.sl_commentaires where id::text = cid;
    elsif c = 'message' then delete from public.sl_messages where id::text = cid;
    elsif c = 'salle' then delete from public.sl_salles where user_id::text = cid; delete from public.sl_posts where user_id::text = cid and kind = 'salle'; end if;
    if action = 'suspendre' and auteur is not null then update public.sl_profils set suspendu = true where user_id = auteur; end if;
  else raise exception 'action inconnue'; end if;
  update public.sl_signalements set traite = true where cible = c and cible_id = cid;
end $$;
revoke all on function public.sl_moderer(text, text, text) from public, anon;
grant execute on function public.sl_moderer(text, text, text) to authenticated;
