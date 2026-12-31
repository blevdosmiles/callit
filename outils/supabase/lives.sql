-- CallIt! · Lives annoncés par les vendeurs (14/12/2026, fil « Permettre aux vendeurs d'annoncer leur live »)
-- À coller dans Supabase → SQL Editor → Run (une seule fois ; on peut le relancer sans danger).
--
-- Un vendeur annonce son live (eBay Live, Whatnot, TikTok ou autre) : titre, date et heure, lien, cartes au programme.
-- Chaque membre qui a une de ces cartes dans ses envies reçoit « Ta carte passe en live » sur son téléphone, puis un
-- rappel au début. Les notifications partent du Worker (cloudflare/lives.js), jamais de l'appli.
-- Annoncer un live est réservé à CallIt! Pro (décision de Jérémie du 14/12) : aucun paiement n'existe encore, donc
-- aujourd'hui seuls les comptes Pro de credits_est_pro (testeurs du test fermé) et les admins de #/stats peuvent annoncer.
-- Pas de messagerie ni d'échange : le membre ouvre le live sur la plateforme du vendeur.

-- ── Lien accepté pour chaque plateforme (même règle dans lives.js) ─────────────────────────────────────────────
create or replace function public.lives_lien_ok(plateforme text, lien text) returns boolean
language sql immutable set search_path = '' as $$
  select lien is not null and char_length(lien) <= 300 and lien !~ '[\s<>"'']'
    and case plateforme
      when 'ebay' then lien ~* '^https://([a-z0-9-]+\.)*ebay\.(com|fr|it|de|es|co\.uk|at|ch|nl|be|ie|pl|ca|com\.au)(/|$)'
      when 'whatnot' then lien ~* '^https://([a-z0-9-]+\.)*whatnot\.com(/|$)'
      when 'tiktok' then lien ~* '^https://([a-z0-9-]+\.)*tiktok\.com(/|$)'
      when 'autre' then lien ~* '^https://([a-z0-9-]+\.)*(youtube\.com|youtu\.be|twitch\.tv|instagram\.com|facebook\.com|fb\.watch|kick\.com)(/|$)'
      else false end;
$$;

-- ── Qui peut annoncer : Pro (ou testeur) et admins ──────────────────────────────────────────────────────────────
create or replace function public.lives_peut(uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if uid is null then return false; end if;
  if exists (select 1 from public.stats_admins a where a.user_id = uid) then return true; end if;
  if to_regprocedure('public.credits_est_pro(uuid)') is not null then
    return coalesce((select public.credits_est_pro(uid)), false);
  end if;
  return false;
end;
$$;
revoke all on function public.lives_peut(uuid) from public, anon, authenticated;

-- ── Les lives ───────────────────────────────────────────────────────────────────────────────────────────────────
-- cartes : [{ "k": clé de la carte, "n": { "fr": nom, "en": …, "it": …, "de": …, "es": … } }] (noms pour le texte des notifications)
create table if not exists public.lives (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  plateforme text not null check (plateforme in ('ebay', 'whatnot', 'tiktok', 'autre')),
  titre text not null check (char_length(titre) between 3 and 80),
  debut timestamptz not null,
  lien text not null,
  jeu text not null default 'pkm' check (char_length(jeu) <= 20),
  cartes jsonb not null default '[]' check (jsonb_typeof(cartes) = 'array' and jsonb_array_length(cartes) <= 40 and octet_length(cartes::text) <= 20000),
  rappel boolean not null default true,
  annule boolean not null default false,
  masque boolean not null default false,       -- caché après 3 signalements (ou par Jérémie)
  annonce_envoyee boolean not null default false,
  debut_envoye boolean not null default false,
  cree timestamptz not null default now(),
  constraint lives_lien check (public.lives_lien_ok(plateforme, lien))
);
create index if not exists lives_debut on public.lives (debut) where not annule and not masque;
create index if not exists lives_a_annoncer on public.lives (cree) where not annonce_envoyee;
alter table public.lives enable row level security;
-- L'appli ne peut écrire que ces colonnes : les cases « déjà envoyé » et « caché » restent au serveur
revoke all on public.lives from anon, authenticated;
grant select on public.lives to anon, authenticated;
grant insert (plateforme, titre, debut, lien, jeu, cartes, rappel) on public.lives to authenticated;
grant update (plateforme, titre, debut, lien, cartes, rappel, annule) on public.lives to authenticated;
grant delete on public.lives to authenticated;

drop policy if exists "lives visibles" on public.lives;
create policy "lives visibles" on public.lives for select to anon, authenticated
  using ((not annule and not masque and debut > now() - interval '6 hours') or (select auth.uid()) = user_id);
-- (version en service : garde-fous-3.sql)
drop policy if exists "annoncer mon live" on public.lives;
create policy "annoncer mon live" on public.lives for insert to authenticated
  with check ((select auth.uid()) = user_id and public.lives_peut((select auth.uid())));
drop policy if exists "modifier mon live" on public.lives;
create policy "modifier mon live" on public.lives for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "retirer mon live" on public.lives;
create policy "retirer mon live" on public.lives for delete to authenticated using ((select auth.uid()) = user_id);

-- Garde-fous : date entre maintenant et 30 jours, 5 annonces par jour, 10 lives à venir au plus ;
-- une nouvelle heure remet le rappel du début à envoyer.
create or replace function public.lives_controle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.debut is distinct from old.debut then
    if new.debut < now() - interval '15 minutes' or new.debut > now() + interval '30 days' then
      raise exception 'date du live hors limites' using errcode = '22023';
    end if;
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.lives where user_id = new.user_id and cree > now() - interval '1 day') >= 5
       or (select count(*) from public.lives where user_id = new.user_id and not annule and debut > now()) >= 10 then
      raise exception 'trop de lives annoncés' using errcode = '54000';
    end if;
  end if;
  -- L'heure déplacée ne remet pas « début envoyé » à zéro : sinon un vendeur renvoyait « le live commence » aux membres
  -- autant de fois qu'il déplaçait son live (17/12/2026). Un live déplacé avant son début n'a encore rien envoyé.
  return new;
end;
$$;
drop trigger if exists lives_controle on public.lives;
create trigger lives_controle before insert or update on public.lives for each row execute function public.lives_controle();

-- ── « Me prévenir au début du live » (membre) ───────────────────────────────────────────────────────────────────
create table if not exists public.lives_rappels (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  live_id bigint not null references public.lives on delete cascade,
  cree timestamptz not null default now(),
  primary key (user_id, live_id)
);
alter table public.lives_rappels enable row level security;
grant select, insert, delete on public.lives_rappels to authenticated;
drop policy if exists "mes rappels de lives" on public.lives_rappels;
create policy "mes rappels de lives" on public.lives_rappels for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ── « Signaler ce live » : caché tout seul au 3e signalement (version en service de lives_signale : garde-fous-3.sql) ──
create table if not exists public.lives_signalements (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  live_id bigint not null references public.lives on delete cascade,
  raison text not null check (char_length(raison) <= 40),
  cree timestamptz not null default now(),
  primary key (user_id, live_id)
);
alter table public.lives_signalements enable row level security;
grant insert on public.lives_signalements to authenticated;
drop policy if exists "signaler un live" on public.lives_signalements;
create policy "signaler un live" on public.lives_signalements for insert to authenticated with check ((select auth.uid()) = user_id);
create or replace function public.lives_signale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.lives_signalements where live_id = new.live_id) >= 3 then
    update public.lives set masque = true where id = new.live_id;
  end if;
  return new;
end;
$$;
drop trigger if exists lives_signale on public.lives_signalements;
create trigger lives_signale after insert on public.lives_signalements for each row execute function public.lives_signale();

-- ── Pour l'écran du vendeur ─────────────────────────────────────────────────────────────────────────────────────
-- Ai-je le droit d'annoncer ? (le bouton « Publier » ou le bloc « Réservé à CallIt! Pro »)
create or replace function public.lives_droit() returns boolean
language sql stable security definer set search_path = '' as $$ select public.lives_peut(auth.uid()); $$;
revoke all on function public.lives_droit() from public, anon;
grant execute on function public.lives_droit() to authenticated;

-- Combien de membres ont au moins une de ces cartes dans leurs envies (un nombre, jamais qui)
create or replace function public.lives_attente(cles text[]) returns integer
language sql stable security definer set search_path = '' as $$
  select case when not public.lives_peut(auth.uid()) or cardinality(cles) > 40 then 0 else
    (select count(distinct w.user_id)::int from public.collection_items w
      where w.kind = 'wish' and not w.deleted and w.user_id <> auth.uid() and w.data->>'key' = any(cles)) end;
$$;
revoke all on function public.lives_attente(text[]) from public, anon;
grant execute on function public.lives_attente(text[]) to authenticated;
create index if not exists collection_items_envies on public.collection_items ((data->>'key')) where kind = 'wish' and not deleted;

-- 15/12/2026 : vendeur ou boutique, choisi avec le pseudo (ou dans Mon profil), montré sur le profil.
-- Annoncer un live le met à « vendeur » s'il n'avait rien choisi.
alter table public.sl_profils add column if not exists vend text check (vend in ('vendeur', 'boutique'));
grant select (vend) on public.sl_profils to anon, authenticated;
grant insert (vend) on public.sl_profils to authenticated;
grant update (vend) on public.sl_profils to authenticated;

-- 15/12/2026 : réseaux des vendeurs et boutiques, montrés sur leur profil. Seulement les plateformes de vente en live
-- (mêmes adresses que les lives), en https, une par plateforme. Pas de site perso, pas de numéro, pas d'adresse.
create or replace function public.sl_reseaux_ok(r jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select r is null or (jsonb_typeof(r) = 'object' and not exists (
    select 1 from jsonb_each(r) e where jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') > 200 or (e.value #>> '{}') ~ '[\s<>"'']'
      or not case e.key
        when 'ebay' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*ebay\.(com|fr|it|de|es|co\.uk|at|ch|nl|be|ie|pl|ca|com\.au)/'
        when 'whatnot' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*whatnot\.com/'
        when 'tiktok' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*tiktok\.com/'
        when 'instagram' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*instagram\.com/'
        when 'youtube' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*(youtube\.com|youtu\.be)/'
        when 'twitch' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*twitch\.tv/'
        when 'facebook' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*facebook\.com/'
        when 'kick' then (e.value #>> '{}') ~* '^https://([a-z0-9-]+\.)*kick\.com/'
        else false end));
$$;
alter table public.sl_profils add column if not exists reseaux jsonb;
alter table public.sl_profils drop constraint if exists sl_profils_reseaux_ok;
-- réseaux seulement pour un vendeur ou une boutique
alter table public.sl_profils add constraint sl_profils_reseaux_ok check (public.sl_reseaux_ok(reseaux) and (reseaux is null or vend is not null));
grant select (reseaux) on public.sl_profils to anon, authenticated;
grant update (reseaux) on public.sl_profils to authenticated;
