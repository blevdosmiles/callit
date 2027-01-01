-- CallIt! · Garde-fous de la base (06/12/2026, revue de sécurité).
-- À coller dans Supabase → SQL Editor → Run, APRÈS tous les autres fichiers de ce dossier. On peut le relancer sans risque.
-- À relancer aussi chaque fois qu'un fichier plus ancien de ce dossier est relancé : il remettrait ses anciennes règles.
--
-- Ce que fait ce fichier :
--   1. limites par jour sur les tables où l'on écrit sans compte (testeurs, retours, exemples, avis des boutiques),
--      par visiteur et pour tout le monde, et bornes par compte sur quelques tables personnelles ;
--   2. Social : forme des données d'une publication, texte figé après publication, votes et prix attachés à leur
--      publication, profil suspendu, signalements, image de profil ;
--   3. photos : chacun peut lire (donc supprimer) ses propres fichiers, nombre d'envois par jour, place totale ;
--   4. avis des boutiques et parrainage : deux réglages ;
--   5. droits du serveur du site sur les tables qu'il lit.
-- Rien n'est lisible depuis l'appli dans les nouvelles tables (règles par ligne actives, aucun droit donné).

-- ══════════ 1. Limites par jour ══════════════════════════════════════════════════════════════════════════════════

-- Rôle de la demande en cours quand elle arrive par l'API : 'anon', 'authenticated' ou 'service_role'.
-- Vide depuis le SQL Editor.
create or replace function public.gf_role() returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role');
$$;
revoke all on function public.gf_role() from public, anon, authenticated;

-- Marque du visiteur pour la journée : 5 signes tirés de son adresse IP et de la date (une adresse IPv6 est réduite à
-- son réseau). L'adresse elle-même n'est jamais gardée, et des milliers d'adresses donnent la même marque.
-- Sans adresse fiable dans la demande : pas de marque, donc pas de limite par visiteur (la limite du jour reste).
create or replace function public.gf_visiteur() returns text
language plpgsql stable set search_path = '' as $$
declare t text; a inet;
begin
  t := btrim(coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', ''));
  if t = '' then return null; end if;
  a := t::inet;
  a := set_masklen(a, case when family(a) = 4 then 32 when a << inet '::ffff:0:0/96' then 128 else 64 end);
  return left(encode(sha256(convert_to((now() at time zone 'utc')::date::text || '|' || host(network(a)), 'UTF8')), 'hex'), 5);
exception when others then
  return null;
end $$;
revoke all on function public.gf_visiteur() from public, anon, authenticated;

-- Réglages : une ligne par table surveillée. Pour en changer un :
--   update public.gf_reglages set en_tout = 500 where nom = 'testeurs';
-- La ligne « photos » règle les deux stockages de photos (partie 3) : par_qui = photos par jour et par compte,
-- mo = place totale que les photos peuvent prendre (l'offre gratuite de Supabase s'arrête à 1 Go).
create table if not exists public.gf_reglages (
  nom     text primary key,
  par_qui integer not null default 0 check (par_qui >= 0),  -- lignes par jour pour un même visiteur (0 = sans limite)
  en_tout integer not null default 0 check (en_tout >= 0),  -- lignes par jour, tout le monde réuni (0 = sans limite)
  mo      integer not null default 0 check (mo >= 0)        -- mégaoctets par jour, tout le monde réuni (0 = sans limite)
);
alter table public.gf_reglages enable row level security;
revoke all on public.gf_reglages from anon, authenticated;
-- relancer le fichier garde un réglage changé à la main
insert into public.gf_reglages (nom, par_qui, en_tout, mo) values
  ('testeurs', 10, 300, 0),
  ('retours', 30, 300, 25),
  ('exemples_defauts', 300, 1500, 40),
  ('boutiques_avis', 200, 5000, 0),
  ('boutiques_commentaires', 40, 2000, 0),
  ('boutiques_signalements', 40, 2000, 0),
  ('photos', 160, 0, 850)
on conflict (nom) do nothing;

-- Compteurs du jour (heure UTC) : qui = '' pour tout le monde, sinon la marque du visiteur.
-- Gardés 2 jours : ceux d'aujourd'hui et ceux d'hier. Le ménage se fait à chaque envoi et à chaque appel de gf_etat
-- (le serveur du site l'appelle toutes les 5 minutes).
create table if not exists public.gf_compteurs (
  jour   date not null,
  nom    text not null,
  qui    text not null,
  n      integer not null default 0,
  octets bigint not null default 0,
  primary key (jour, nom, qui)
);
alter table public.gf_compteurs enable row level security;
revoke all on public.gf_compteurs from anon, authenticated;

-- Avant chaque ligne ajoutée par l'appli : on compte, et on refuse au-delà du réglage. Un refus annule aussi le
-- compte : seules les lignes vraiment ajoutées sont comptées. Le SQL Editor et le serveur du site ne sont pas limités.
create or replace function public.gf_limite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  g public.gf_reglages; j date := (now() at time zone 'utc')::date; v text; t integer; o bigint; taille bigint;
begin
  if coalesce(public.gf_role(), '') not in ('anon', 'authenticated') then return new; end if;
  select * into g from public.gf_reglages where nom = tg_table_name;
  if not found then return new; end if;
  taille := pg_column_size(new);
  v := public.gf_visiteur();
  if v is not null and g.par_qui > 0 then
    insert into public.gf_compteurs as c (jour, nom, qui, n, octets) values (j, tg_table_name, v, 1, taille)
      on conflict (jour, nom, qui) do update set n = c.n + 1, octets = c.octets + excluded.octets
      returning c.n into t;
    if t > g.par_qui then
      raise exception 'trop d''envois aujourd''hui' using errcode = 'P0001', hint = 'limite par visiteur';
    end if;
  end if;
  if g.en_tout > 0 or g.mo > 0 then
    insert into public.gf_compteurs as c (jour, nom, qui, n, octets) values (j, tg_table_name, '', 1, taille)
      on conflict (jour, nom, qui) do update set n = c.n + 1, octets = c.octets + excluded.octets
      returning c.n, c.octets into t, o;
    if (g.en_tout > 0 and t > g.en_tout) or (g.mo > 0 and o > g.mo::bigint * 1048576) then
      raise exception 'trop d''envois aujourd''hui' using errcode = 'P0001', hint = 'limite du jour';
    end if;
  end if;
  delete from public.gf_compteurs where jour < j - 1;
  return new;
end $$;
revoke all on function public.gf_limite() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['testeurs', 'retours', 'exemples_defauts', 'boutiques_avis', 'boutiques_commentaires', 'boutiques_signalements'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists gf_limite on public.%I', t);
      execute format('create trigger gf_limite before insert on public.%I for each row execute function public.gf_limite()', t);
    end if;
  end loop;
end $$;

-- Où en sont les compteurs du jour : select public.gf_etat(); dans le SQL Editor. Aussi pour les comptes de stats_admins
-- et pour le serveur du site, qui prévient avant qu'une limite soit atteinte.
-- Seulement des nombres : aucune marque, aucune adresse. Fait aussi le ménage des compteurs de plus de 2 jours.
-- Version en service : garde-fous-2.sql (avec les crédits d'analyse du jour).
create or replace function public.gf_etat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j date := (now() at time zone 'utc')::date; ph jsonb;
begin
  if coalesce(public.gf_role(), '') in ('anon', 'authenticated')
     and not exists (select 1 from public.stats_admins where user_id = (select auth.uid())) then
    raise exception 'acces refuse' using errcode = '42501';
  end if;
  delete from public.gf_compteurs where jour < j - 1;
  begin
    select jsonb_build_object('par_qui', r.par_qui, 'mo', r.mo,
        'octets', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o where o.bucket_id in ('social', 'erreurs')),
        'n', (select count(*) from storage.objects o where o.bucket_id in ('social', 'erreurs') and o.created_at >= j))
      into ph from public.gf_reglages r where r.nom = 'photos';
  exception when others then
    ph := null;
  end;
  return jsonb_build_object(
    'jour', j,
    'adresse_vue', public.gf_visiteur() is not null,
    'photos', ph,
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object('nom', r.nom, 'par_qui', r.par_qui, 'en_tout', r.en_tout, 'mo', r.mo,
          'n', coalesce(c.n, 0), 'octets', coalesce(c.octets, 0),
          'visiteurs', (select count(*) from public.gf_compteurs v where v.jour = j and v.nom = r.nom and v.qui <> '')) order by r.nom)
      from public.gf_reglages r left join public.gf_compteurs c on c.jour = j and c.nom = r.nom and c.qui = ''
      where r.nom <> 'photos'), '[]'::jsonb));
end $$;
revoke all on function public.gf_etat() from public, anon;
grant execute on function public.gf_etat() to authenticated, service_role;

-- ── Bornes par compte ───────────────────────────────────────────────────────────────────────────────────────────

-- Collection, envies, dossiers et decks : 100 000 lignes et 60 Mo au plus par compte (très au-dessus d'une vraie
-- collection). Contrôlé une fois par envoi, pas à chaque ligne.
create or replace function public.gf_collection() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); n bigint; o bigint;
begin
  if u is null or coalesce(public.gf_role(), '') <> 'authenticated' then return null; end if;
  select count(*), coalesce(sum(pg_column_size(data)), 0) into n, o from public.collection_items where user_id = u;
  if n > 100000 or o > 60 * 1048576 then
    raise exception 'collection trop grande' using errcode = 'P0001';
  end if;
  return null;
end $$;
revoke all on function public.gf_collection() from public, anon, authenticated;
drop trigger if exists gf_collection on public.collection_items;
create trigger gf_collection after insert or update on public.collection_items
  for each statement execute function public.gf_collection();

-- Téléphones à prévenir : un jeton de taille normale, et les 30 plus récents par compte (les plus anciens laissent la place)
create or replace function public.gf_appareils() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if length(new.jeton) > 4096 then raise exception 'jeton trop long' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.appareils where user_id = new.user_id and jeton = new.jeton)
     and (select count(*) from public.appareils where user_id = new.user_id) >= 30 then
    delete from public.appareils a where a.user_id = new.user_id and a.jeton in (
      select b.jeton from public.appareils b where b.user_id = new.user_id order by b.maj desc offset 29);
  end if;
  return new;
end $$;
revoke all on function public.gf_appareils() from public, anon, authenticated;
drop trigger if exists gf_appareils on public.appareils;
create trigger gf_appareils before insert on public.appareils for each row execute function public.gf_appareils();

-- Rappels « Me prévenir » : 500 au plus par compte ; ceux des sorties passées depuis un mois laissent la place
create or replace function public.gf_rappels() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.rappels_sorties where user_id = new.user_id and sortie = new.sortie)
     and (select count(*) from public.rappels_sorties where user_id = new.user_id) >= 500 then
    delete from public.rappels_sorties where user_id = new.user_id and jour < current_date - 30;
    if (select count(*) from public.rappels_sorties where user_id = new.user_id) >= 500 then
      raise exception 'trop de rappels' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.gf_rappels() from public, anon, authenticated;
drop trigger if exists gf_rappels on public.rappels_sorties;
create trigger gf_rappels before insert on public.rappels_sorties for each row execute function public.gf_rappels();

-- Appareils notés pour le parrainage : les 30 plus récents par compte (les plus anciens laissent la place)
create or replace function public.gf_credits_appareils() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if length(new.appareil) > 128 then return null; end if;
  if not exists (select 1 from public.credits_appareils where user_id = new.user_id and appareil = new.appareil)
     and (select count(*) from public.credits_appareils where user_id = new.user_id) >= 30 then
    delete from public.credits_appareils a where a.user_id = new.user_id and a.appareil in (
      select b.appareil from public.credits_appareils b where b.user_id = new.user_id order by b.vu desc offset 29);
  end if;
  return new;
end $$;
revoke all on function public.gf_credits_appareils() from public, anon, authenticated;
do $$
begin
  if to_regclass('public.credits_appareils') is not null then
    drop trigger if exists gf_credits_appareils on public.credits_appareils;
    create trigger gf_credits_appareils before insert on public.credits_appareils
      for each row execute function public.gf_credits_appareils();
  end if;
end $$;

-- ══════════ 2. Social ════════════════════════════════════════════════════════════════════════════════════════════

-- ── Forme des données libres d'une publication ──────────────────────────────────────────────────────────────────
-- grade : { etat: 'envoyee' | 'recue', societe, quand, et pour 'recue' : note (1 à 10 par demi-point) et cert }.
-- La société commence par une majuscule (PSA, CGC, Beckett, PCA, Collect Aura, Autre… une société ajoutée dans l'appli
-- passe sans toucher à ce fichier) ; le numéro de certificat est celui que l'appli accepte.
create or replace function public.sl_grade_ok(g jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select g is null or coalesce((
    case when jsonb_typeof(g) <> 'object' then false
         when g ->> 'etat' is null or g ->> 'etat' not in ('envoyee', 'recue') then false
         when jsonb_typeof(g -> 'societe') is distinct from 'string' or g ->> 'societe' !~ '^[A-Z][A-Za-z0-9 .-]{1,29}$' then false
         when jsonb_typeof(g -> 'quand') is distinct from 'string'
           or g ->> 'quand' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then false
         when g ->> 'etat' = 'envoyee' then not (g ? 'note') and not (g ? 'cert')
         when jsonb_typeof(g -> 'note') is distinct from 'number' or jsonb_typeof(g -> 'cert') is distinct from 'string' then false
         else (g ->> 'note')::numeric between 1 and 10 and (g ->> 'note')::numeric * 2 = round((g ->> 'note')::numeric * 2)
              and g ->> 'cert' ~ '^[A-Za-z0-9-]{4,20}$'
    end), false);
$$;
grant execute on function public.sl_grade_ok(jsonb) to anon, authenticated, service_role;

-- carte : un objet ; photos = liste de 8 noms de fichiers du stockage « social » au plus ; roles = liste de 8 mots au plus.
-- Les autres champs (nom, note, lien…) restent libres : l'appli les remet en forme à l'affichage.
create or replace function public.sl_carte_ok(c jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select c is null or coalesce((
    case when jsonb_typeof(c) <> 'object' then false
         when c ? 'photos' and (jsonb_typeof(c -> 'photos') <> 'array' or jsonb_array_length(c -> 'photos') > 8) then false
         when c ? 'roles' and (jsonb_typeof(c -> 'roles') <> 'array' or jsonb_array_length(c -> 'roles') > 8) then false
         else not exists (select 1 from jsonb_array_elements(coalesce(c -> 'photos', '[]'::jsonb)) e
                          where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[0-9a-f-]{36}/[a-z0-9-]{6,60}\.jpg$')
          and not exists (select 1 from jsonb_array_elements(coalesce(c -> 'roles', '[]'::jsonb)) e
                          where jsonb_typeof(e) not in ('string', 'null') or length(e #>> '{}') > 20)
    end), false);
$$;
grant execute on function public.sl_carte_ok(jsonb) to anon, authenticated, service_role;

-- Une valeur déjà en base qui n'aurait pas la bonne forme est mise de côté ici (rien n'est perdu), puis retirée de la
-- publication : sans suivi de gradation pour « grade » ; masquée et à valider par l'équipe pour « carte ».
create table if not exists public.sl_ecarts (
  id      bigint generated always as identity primary key,
  post_id bigint not null,
  colonne text not null,
  valeur  jsonb,
  quand   timestamptz not null default now()
);
alter table public.sl_ecarts enable row level security;
revoke all on public.sl_ecarts from anon, authenticated;

alter table public.sl_posts drop constraint if exists sl_posts_grade_forme;
alter table public.sl_posts drop constraint if exists sl_posts_carte_forme;
insert into public.sl_ecarts (post_id, colonne, valeur)
  select id, 'grade', grade from public.sl_posts where not public.sl_grade_ok(grade);
update public.sl_posts set grade = null where not public.sl_grade_ok(grade);
insert into public.sl_ecarts (post_id, colonne, valeur)
  select id, 'carte', carte from public.sl_posts where not public.sl_carte_ok(carte);
update public.sl_posts set carte = null, cache = true, a_valider = true where not public.sl_carte_ok(carte);
alter table public.sl_posts add constraint sl_posts_grade_forme check (public.sl_grade_ok(grade));
alter table public.sl_posts add constraint sl_posts_carte_forme check (public.sl_carte_ok(carte));

-- ── Texte figé après publication ────────────────────────────────────────────────────────────────────────────────
-- Le texte d'une publication ne se modifie pas après coup (l'appli ne le propose pas).
revoke update (texte) on public.sl_posts from authenticated;

-- ── Votes et prix : attachés à leur publication ─────────────────────────────────────────────────────────────────
create or replace function public.sl_fixe() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.post_id is distinct from old.post_id or new.user_id is distinct from old.user_id then
    raise exception 'cette ligne ne change pas de publication' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.sl_fixe() from public, anon, authenticated;
drop trigger if exists sl_fixe on public.sl_votes;
create trigger sl_fixe before update on public.sl_votes for each row execute function public.sl_fixe();
do $$
begin
  if to_regclass('public.sl_prix') is not null then
    drop trigger if exists sl_fixe on public.sl_prix;
    create trigger sl_fixe before update on public.sl_prix for each row execute function public.sl_fixe();
  end if;
end $$;

-- ── Profil suspendu : il ne se supprime pas pour être recréé ────────────────────────────────────────────────────
-- (supprimer son compte entier reste possible : fonction supprimer_mon_compte)
drop policy if exists "profil suspendu garde" on public.sl_profils;
create policy "profil suspendu garde" on public.sl_profils as restrictive for delete to authenticated using (not suspendu);

-- ── Signalements ────────────────────────────────────────────────────────────────────────────────────────────────
-- 20 signalements par jour et par compte (version en service : garde-fous-3.sql)
create or replace function public.gf_signalements() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.sl_signalements where user_id = new.user_id and cree > now() - interval '1 day') >= 20 then
    raise exception 'trop de signalements' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.gf_signalements() from public, anon, authenticated;
drop trigger if exists gf_signalements on public.sl_signalements;
create trigger gf_signalements before insert on public.sl_signalements for each row execute function public.gf_signalements();

-- Quand l'équipe tranche (sl_moderer) : un signalement dont le contenu est gardé est noté « rejeté »
alter table public.sl_signalements add column if not exists rejete boolean not null default false;
create or replace function public.sl_signalement_juge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.traite and not old.traite then
    new.rejete := case new.cible
      when 'post' then exists (select 1 from public.sl_posts where id::text = new.cible_id and not cache)
      when 'commentaire' then exists (select 1 from public.sl_commentaires where id::text = new.cible_id and not cache)
      when 'salle' then exists (select 1 from public.sl_salles where user_id::text = new.cible_id and not cache)
      else exists (select 1 from public.sl_profils where user_id::text = new.cible_id and not suspendu) end;
  end if;
  return new;
end $$;
revoke all on function public.sl_signalement_juge() from public, anon, authenticated;
drop trigger if exists sl_signalement_juge on public.sl_signalements;
create trigger sl_signalement_juge before update on public.sl_signalements for each row execute function public.sl_signalement_juge();

-- Masquage automatique à 3 personnes différentes (règle du 28/11/2026), précisé : un signalement compte si son auteur a
-- un compte de 3 jours ou plus et moins de 3 signalements rejetés par l'équipe en 90 jours. Les autres signalements
-- arrivent quand même à l'équipe (#/salles/moderation). (version en service : garde-fous-3.sql)
create or replace function public.sl_signaleur_fiable(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users a where a.id = u and a.created_at < now() - interval '3 days')
     and (select count(*) from public.sl_signalements s where s.user_id = u and s.rejete and s.cree > now() - interval '90 days') < 3;
$$;
revoke all on function public.sl_signaleur_fiable(uuid) from public, anon, authenticated;

create or replace function public.sl_masquage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(distinct s.user_id) from public.sl_signalements s
      where s.cible = new.cible and s.cible_id = new.cible_id and not s.traite and public.sl_signaleur_fiable(s.user_id)) >= 3 then
    if new.cible = 'post' then update public.sl_posts set cache = true where id::text = new.cible_id;
    elsif new.cible = 'commentaire' then update public.sl_commentaires set cache = true where id::text = new.cible_id;
    elsif new.cible = 'salle' then update public.sl_salles set cache = true where user_id::text = new.cible_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists sl_masquage on public.sl_signalements;
create trigger sl_masquage after insert on public.sl_signalements for each row execute function public.sl_masquage();

-- ── Image de profil : seulement l'image officielle d'une carte ──────────────────────────────────────────────────
-- Même liste d'hébergeurs que dans l'appli (social.js, AV_HOTES) ; sur callitcards.com, le dossier des images de cartes.
-- Un jeu qui arrive avec un nouvel hébergeur : l'ajouter aux deux endroits.
-- Cette règle remplace celle de salles-avatar.sql, dont le motif n'était pas accepté par la base (une répétition va
-- jusqu'à 255, il demandait 300) : aucune image de profil ne pouvait s'enregistrer.
create or replace function public.sl_av_ok(u text) returns boolean
language sql immutable set search_path = '' as $$
  select u is null or (
    length(u) <= 400
    and u ~ ('^https://(callitcards\.com/img|www\.callitcards\.com/img|assets\.tcgdex\.net|images\.pokemontcg\.io|img\.cardcorpus\.com'
         || '|cards\.scryfall\.io|en\.onepiece-cardgame\.com|api\.lorcana\.ravensburger\.com|cmsassets\.rgpub\.io'
         || '|legendstory-production-s3-public\.s3\.amazonaws\.com)/[A-Za-z0-9/_.%~+-]+$')
    and u !~* '(\.|%2e)(\.|%2e)');
$$;
grant execute on function public.sl_av_ok(text) to anon, authenticated, service_role;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sl_profils' and column_name = 'av_img') then
    alter table public.sl_profils drop constraint if exists sl_profils_av_img_check;
    alter table public.sl_profils drop constraint if exists sl_profils_av_img_hote;
    update public.sl_profils set av_img = null where not public.sl_av_ok(av_img);
    alter table public.sl_profils add constraint sl_profils_av_img_hote check (public.sl_av_ok(av_img));
  end if;
end $$;

-- ══════════ 3. Photos (stockages « social » et « erreurs ») ══════════════════════════════════════════════════════

-- Chacun peut lire la liste de ses propres fichiers : Supabase le demande pour pouvoir les supprimer
-- (suppression d'une publication, suppression du compte).
drop policy if exists "mes photos lire" on storage.objects;
create policy "mes photos lire" on storage.objects for select to authenticated
  using (bucket_id in ('social', 'erreurs') and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Une photo envoyée ne se remplace pas ensuite (l'appli ne le fait jamais) : on la supprime, ou on en envoie une autre.
drop policy if exists "social mes photos modif" on storage.objects;

-- Réglage « photos » (partie 1) : 160 photos par jour et par compte (20 publications de 8 photos), et plus aucune photo
-- acceptée quand les deux stockages pèsent 850 Mo. Un souci de lecture ne bloque jamais l'envoi.
create or replace function public.sl_photos_ok() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare u text := (select auth.uid())::text; g public.gf_reglages; n bigint; o bigint;
begin
  if u is null then return false; end if;
  select * into g from public.gf_reglages where nom = 'photos';
  if not found then return true; end if;
  select count(*) filter (where ob.name like u || '/%' and ob.created_at > now() - interval '1 day'),
         coalesce(sum((ob.metadata ->> 'size')::bigint), 0)
    into n, o from storage.objects ob where ob.bucket_id in ('social', 'erreurs');
  return (g.par_qui = 0 or n < g.par_qui) and (g.mo = 0 or o < g.mo::bigint * 1048576);
exception when others then
  return true;
end $$;
revoke all on function public.sl_photos_ok() from public, anon;
grant execute on function public.sl_photos_ok() to authenticated;
drop policy if exists "photos par jour" on storage.objects;
create policy "photos par jour" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('social', 'erreurs') or public.sl_photos_ok());

-- ══════════ 4. Avis des boutiques et parrainage ═════════════════════════════════════════════════════════════════

-- Fonctions des avis de boutiques : chemin de recherche fermé (les tables temporaires passent en dernier)
do $$
declare f text;
begin
  foreach f in array array['boutique_garde(uuid)', 'boutique_totaux(text)', 'boutique_avis_donner(text, uuid, boolean)',
    'boutique_etiquettes_donner(text, uuid, text[])', 'boutiques_avis_lire(text[])',
    'boutique_commentaire_donner(text, uuid, text, text)', 'boutique_commentaires_lire(text, uuid)',
    'boutique_commentaire_signaler(bigint, uuid)'] loop
    if to_regprocedure('public.' || f) is not null then
      execute format('alter function public.%s set search_path = public, pg_temp', f);
    end if;
  end loop;
end $$;

-- Parrainage : l'appareil est toujours demandé (l'appli l'envoie déjà), et aucun appareil du filleul ne doit être un
-- appareil du parrain. Même fonction que dans credits.sql, avec ces deux contrôles en plus.
do $$
begin
  if to_regclass('public.parrainages') is null then return; end if;
  execute $f$
create or replace function public.parrain_lier(code text, appareil text default null) returns json
language plpgsql volatile security definer set search_path = '' as $body$
#variable_conflict use_column
declare uid uuid := (select auth.uid()); u record; par uuid; dom text;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  select id, email, created_at, email_confirmed_at into u from auth.users where id = uid;
  if u.email_confirmed_at is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  if exists (select 1 from public.parrainages where filleul = uid) then return json_build_object('ok', false, 'raison', 'deja'); end if;
  if u.created_at < now() - interval '7 days' then return json_build_object('ok', false, 'raison', 'ancien'); end if;
  select user_id into par from public.parrain_codes where parrain_codes.code = upper(trim(parrain_lier.code));
  if par is null or par = uid then return json_build_object('ok', false, 'raison', 'code'); end if;
  dom := lower(split_part(u.email, '@', 2));
  if exists (select 1 from public.parrain_domaines_refuses where domaine = dom) then return json_build_object('ok', false, 'raison', 'adresse'); end if;
  -- l'appareil est demandé, et noté pour ce compte
  if parrain_lier.appareil is null or length(parrain_lier.appareil) not between 16 and 128 then
    return json_build_object('ok', false, 'raison', 'appareil');
  end if;
  insert into public.credits_appareils (user_id, appareil) values (uid, parrain_lier.appareil) on conflict do nothing;
  -- même appareil que le parrain (celui envoyé, ou un appareil déjà noté pour ce compte) : pas de parrainage
  if exists (select 1 from public.credits_appareils a where a.user_id = par
             and (a.appareil = parrain_lier.appareil
                  or a.appareil in (select f.appareil from public.credits_appareils f where f.user_id = uid))) then
    return json_build_object('ok', false, 'raison', 'appareil');
  end if;
  -- pas de parrainage croisé (A parraine B, B parraine A)
  if exists (select 1 from public.parrainages where filleul = par and parrain = uid) then return json_build_object('ok', false, 'raison', 'code'); end if;
  insert into public.parrainages (filleul, parrain) values (uid, par);
  return json_build_object('ok', true);
end;
$body$;
$f$;
  revoke all on function public.parrain_lier(text, text) from public, anon;
  grant execute on function public.parrain_lier(text, text) to authenticated;
end $$;

-- ══════════ 5. Droits du serveur du site ═════════════════════════════════════════════════════════════════════════

-- Dans ce projet, une table créée par un fichier SQL n'est lisible par personne tant qu'un fichier ne le dit pas, pas même
-- par la clé de service (vu le 06/12/2026 sur la table testeurs : les mails automatiques étaient refusés).
-- Le serveur du site (cloudflare/) et la fonction notifier travaillent avec cette clé. On écrit donc ici ce qu'ils lisent
-- et modifient : contrôle automatique du Social, rappels de sorties, alertes, notifications. Rien d'autre.
do $$
declare d record;
begin
  for d in select * from (values
      ('sl_posts', 'select, update'), ('sl_commentaires', 'select, update'), ('sl_salles', 'select, update'),   -- cloudflare/moderation.js
      ('stats_admins', 'select'), ('testeurs', 'select, update'),                                                -- alertes.js, invitations.js
      ('rappels_sorties', 'select, update'), ('sorties_annoncees', 'select, insert'),                            -- rappels.js
      ('appareils', 'select, delete')                                                                            -- rappels.js, fonction notifier
    ) as v(nom, droits) loop
    if to_regclass('public.' || d.nom) is not null then
      execute format('grant %s on public.%I to service_role', d.droits, d.nom);
    end if;
  end loop;
end $$;
