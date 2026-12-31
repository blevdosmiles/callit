-- CallIt! · Garde-fous de la base, suite (31/12/2026, revue de sécurité).
-- À coller dans Supabase → SQL Editor → Run, APRÈS tous les autres fichiers de ce dossier, sauf garde-fous-3.sql, qui vient
-- ensuite. On peut le relancer sans risque.
-- À relancer aussi si un fichier plus ancien est relancé : plusieurs fonctions ci-dessous reprennent les siennes.
--
-- Ce que fait ce fichier :
--   1. photos : un nom de fichier déjà utilisé ne ressert pas ;
--   2. messages privés : carte jointe contrôlée comme le texte, signalement réservé au destinataire ;
--   3. équipe : ses noms et sa mention sont réservés ; noms des cartes publiées : même règle que le message ;
--   4. boutique du profil : un nouveau site repasse par la vérification ;
--   5. lives : textes contrôlés, 5 annonces par jour pour de bon, masquage automatique selon la règle du Social ;
--   6. analyses offertes : profil non suspendu, 8 photos en plus au plus, comme dans l'appli ;
--   7. avis des boutiques : 5 par connexion, par boutique et par jour ; signalements comptés par connexion ;
--   8. plafond du jour des analyses, suivi comme les autres limites ;
--   9. réparations : droits oubliés (photos d'erreurs, boutique du profil, annonces et rappels des lives) et avis sur les
--      boutiques d'Overture Maps.

-- ══════════ 1. Photos (stockages « social » et « erreurs ») ══════════════════════════════════════════════════════

-- L'appli envoie chaque photo sous un nom tiré au hasard, puis enregistre ce qui la montre. Le nom d'une photo déjà montrée
-- (publication, salle, erreur d'impression) ne sert donc plus à un autre fichier.
create index if not exists sl_posts_photos on public.sl_posts using gin ((carte -> 'photos'));
create or replace function public.sl_photo_neuve() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.bucket_id = 'social' and (exists (select 1 from public.sl_posts p where p.carte -> 'photos' ? new.name)
                                 or exists (select 1 from public.sl_salles s where s.vignette = new.name)))
     or (new.bucket_id = 'erreurs' and exists (select 1 from public.erreurs_photos e where e.chemin = new.name)) then
    raise exception 'photo deja utilisee' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.sl_photo_neuve() from public, anon, authenticated;
drop trigger if exists sl_photo_neuve on storage.objects;
create trigger sl_photo_neuve before insert on storage.objects for each row
  when (new.bucket_id in ('social', 'erreurs')) execute function public.sl_photo_neuve();

-- ══════════ 2. Messages privés ═══════════════════════════════════════════════════════════════════════════════════

-- Carte jointe : le texte gardé est fait du nom et du set de la carte, ceux que montre la conversation. La règle des messages
-- (sl_msg_ok) et la modération lisent ainsi la même chose que le destinataire.
create or replace function public.sl_message_carte() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.carte is not null then
    new.texte := left(coalesce(nullif(concat_ws(' · ', nullif(btrim(new.carte ->> 'n'), ''), nullif(btrim(new.carte ->> 's'), '')), ''), new.texte), 1000);
  end if;
  return new;
end $$;
revoke all on function public.sl_message_carte() from public, anon, authenticated;
drop trigger if exists sl_message_carte on public.sl_messages;
create trigger sl_message_carte before insert on public.sl_messages for each row execute function public.sl_message_carte();

-- Signaler un message : réservé à celui qui l'a reçu
drop policy if exists "message recu" on public.sl_signalements;
create policy "message recu" on public.sl_signalements as restrictive for insert to authenticated
  with check (cible <> 'message' or exists (select 1 from public.sl_messages m
    where m.id = case when sl_signalements.cible_id ~ '^[0-9]{1,18}$' then sl_signalements.cible_id::bigint end
      and m.a = (select auth.uid())));

-- ══════════ 3. Équipe ════════════════════════════════════════════════════════════════════════════════════════════

-- Pseudos et noms de groupes qui feraient croire à un compte de CallIt! : réservés aux comptes de stats_admins.
-- L'appli répond alors « déjà pris » (même code qu'un nom en double). Les chiffres mis à la place des lettres sont lus comme elles.
create or replace function public.sl_nom_equipe(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(n ~ 'ca[li]{3}t' or n in ('admin', 'administrateur', 'administrator', 'administrador', 'amministratore',
      'moderateur', 'moderator', 'moderador', 'moderatore', 'moderation', 'support', 'supporto', 'soporte', 'assistenza',
      'staff', 'equipe', 'officiel', 'official', 'oficial', 'ufficiale', 'offiziell'), false)
  from (select regexp_replace(translate(lower(t), '0134578', 'oieastb'), '[^a-z]', '', 'g') as n) x;
$$;
revoke all on function public.sl_nom_equipe(text) from public, anon, authenticated;
create or replace function public.sl_nom_reserve() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and public.sl_nom_equipe(to_jsonb(new) ->> tg_argv[0])
     and not exists (select 1 from public.stats_admins where user_id = (select auth.uid())) then
    raise exception 'nom reserve' using errcode = '23505';
  end if;
  return new;
end $$;
revoke all on function public.sl_nom_reserve() from public, anon, authenticated;
drop trigger if exists sl_nom_reserve on public.sl_profils;
create trigger sl_nom_reserve before insert or update of pseudo on public.sl_profils for each row execute function public.sl_nom_reserve('pseudo');
drop trigger if exists sl_nom_reserve on public.sl_groupes;
create trigger sl_nom_reserve before insert or update of nom on public.sl_groupes for each row execute function public.sl_nom_reserve('nom');

-- « Analyse faite par l'équipe CallIt! sur ses photos » (carte.par) : l'équipe la pose depuis le SQL Editor, jamais l'appli.
-- Le nom de la carte ou du classeur suit la même règle que le message : ni e-mail, ni téléphone, ni lien.
drop policy if exists "mention equipe" on public.sl_posts;
create policy "mention equipe" on public.sl_posts as restrictive for insert to authenticated
  with check (carte is null or (not (carte ? 'par') and not public.sl_coordonnees(carte ->> 'nom')
    and coalesce(carte ->> 'info', '') !~* '(@|https?:|www\.)'));

-- ══════════ 4. Boutique du profil ════════════════════════════════════════════════════════════════════════════════

-- Nouveau nom, nouvelle ville ou nouveau site : la vérification tombe, l'équipe regarde à nouveau. Un site simplement
-- retiré ne change rien au reste. Reprend la fonction de boutiques-profil.sql (même règle dans social.js, ecrireBoutique).
create or replace function public.sl_boutique_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.nom is distinct from old.nom or new.ville is distinct from old.ville
     or (new.site is not null and new.site is distinct from old.site) then
    delete from public.sl_boutiques_verifiees where user_id = new.user_id;
  elsif new.site is distinct from old.site then
    update public.sl_boutiques_verifiees set site = null where user_id = new.user_id;
  end if;
  return new;
end;
$$;

-- ══════════ 5. Lives ═════════════════════════════════════════════════════════════════════════════════════════════

-- Le titre et les noms des cartes sont publics et partent dans les notifications : ni e-mail, ni téléphone, ni lien.
create or replace function public.lives_textes_ok(titre text, cartes jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select not public.sl_coordonnees(titre) and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(cartes) = 'array' then cartes else '[]'::jsonb end) c
      left join lateral jsonb_each(case when jsonb_typeof(c -> 'n') = 'object' then c -> 'n' else '{}'::jsonb end) n on true
    where jsonb_typeof(c) <> 'object' or jsonb_typeof(n.value) <> 'string'
      or char_length(n.value #>> '{}') > 160 or public.sl_coordonnees(n.value #>> '{}'));
$$;
alter table public.lives drop constraint if exists lives_textes;
alter table public.lives add constraint lives_textes check (public.lives_textes_ok(titre, cartes));
-- Un live s'annule, comme dans l'appli (annule = true) : il compte toujours dans les 5 annonces par jour.
revoke delete on public.lives from authenticated;
drop policy if exists "retirer mon live" on public.lives;

-- Masqué au 3e signalement fiable, comme les publications (sl_signaleur_fiable, garde-fous.sql). Reprend la fonction de lives.sql.
-- (version en service : garde-fous-3.sql)
create or replace function public.lives_signale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.lives_signalements s where s.live_id = new.live_id and public.sl_signaleur_fiable(s.user_id)) >= 3 then
    update public.lives set masque = true where id = new.live_id;
  end if;
  return new;
end;
$$;

-- ══════════ 6. Analyses offertes ═════════════════════════════════════════════════════════════════════════════════

-- Reprend la fonction d'analyse_unique.sql : le profil ne doit pas être suspendu, et 8 photos en plus au plus (lumiere.js, MAXP).
create or replace function public.credits_analyse_social(mode text, photos integer default 0, faces integer default 1) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); g public.credits_reglages; cout integer; jour_total integer; deja integer; t uuid;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  if mode not in ('rapide', 'precise') then return json_build_object('ok', false, 'raison', 'demande'); end if;
  if not exists (select 1 from public.sl_profils p where p.user_id = uid and not p.suspendu) then return json_build_object('ok', false, 'raison', 'profil'); end if;
  photos := greatest(0, least(coalesce(photos, 0), 8)); faces := greatest(1, least(coalesce(faces, 1), 2));
  select * into g from public.credits_reglages where id = 1;
  if not g.actif then return json_build_object('ok', false, 'raison', 'ferme'); end if;
  cout := g.cout_rapide + photos * g.cout_photo;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select count(*) into deja from public.credits_journal where user_id = uid and jour = current_date and usage = 'social_offert';
  if deja >= 3 then return json_build_object('ok', false, 'raison', 'social_max'); end if;
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + cout > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour'); end if;
  insert into public.credits_journal (user_id, usage, nb) values (uid, 'social_offert', cout);
  insert into public.credits_tickets (user_id, modele, appels)
    values (uid, 'claude-sonnet-5-5', faces * 2 + photos) returning id into t;
  return json_build_object('ok', true, 'ticket', t, 'cout', 0, 'offert', true);
end;
$$;

-- ══════════ 7. Avis des boutiques (donnés sans compte, un par appareil) ══════════════════════════════════════════

-- Une même connexion donne l'avis de 5 appareils au plus par boutique et par jour (heure UTC). Changer d'avis ne compte pas.
create or replace function public.gf_boutique() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j date := (now() at time zone 'utc')::date; v text; debut text := 'boutique ' || new.shop_id || ' ';
begin
  if coalesce(public.gf_role(), '') not in ('anon', 'authenticated') then return new; end if;
  v := public.gf_visiteur();
  if v is null then return new; end if;
  insert into public.gf_compteurs (jour, nom, qui, n) values (j, debut || left(md5(new.appareil::text), 8), v, 1) on conflict do nothing;
  if (select count(*) from public.gf_compteurs c where c.jour = j and c.qui = v and starts_with(c.nom, debut)) > 5 then
    raise exception 'trop d''avis aujourd''hui' using errcode = 'P0001', hint = 'limite par boutique';
  end if;
  return new;
end $$;
revoke all on function public.gf_boutique() from public, anon, authenticated;
drop trigger if exists gf_boutique on public.boutiques_avis;
create trigger gf_boutique before insert on public.boutiques_avis for each row execute function public.gf_boutique();
drop trigger if exists gf_boutique on public.boutiques_commentaires;
create trigger gf_boutique before insert on public.boutiques_commentaires for each row execute function public.gf_boutique();

-- Un avis écrit est masqué quand 3 connexions différentes l'ont signalé. Le compteur du jour (effacé après 2 jours) dit si la
-- connexion a déjà signalé cet avis ; avec le signalement, on garde seulement s'il compte. Reprend la fonction de boutiques_avis.sql.
alter table public.boutiques_signalements add column if not exists compte boolean not null default true;
create or replace function public.boutique_commentaire_signaler(p_id bigint, p_appareil uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k int; v text := gf_visiteur(); premier boolean := true;
begin
  if p_appareil is null then return; end if;
  if v is not null then
    insert into gf_compteurs (jour, nom, qui, n) values ((now() at time zone 'utc')::date, 'signal ' || p_id, v, 1) on conflict do nothing;
    premier := found;
  end if;
  insert into boutiques_signalements (commentaire, appareil, compte) values (p_id, p_appareil, premier) on conflict do nothing;
  select count(*) into k from boutiques_signalements where commentaire = p_id and compte;
  update boutiques_commentaires set signalements = k, masque = masque or k >= 3 where id = p_id;
end $$;

-- ══════════ 8. Plafond du jour des analyses ══════════════════════════════════════════════════════════════════════

-- Reprend gf_etat de garde-fous.sql avec une ligne « analyses » : crédits dépensés aujourd'hui sur credits_jour_max.
-- Le serveur du site prévient à 80 %, comme pour les autres limites (cloudflare/alertes.js). Pour changer le plafond :
--   update public.credits_reglages set credits_jour_max = 1000 where id = 1;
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
      where r.nom <> 'photos'), '[]'::jsonb)
    || coalesce((
      select jsonb_agg(jsonb_build_object('nom', 'analyses', 'par_qui', 0, 'en_tout', g.credits_jour_max, 'mo', 0,
          'n', (select coalesce(sum(k.nb), 0) from public.credits_journal k where k.jour = current_date), 'octets', 0, 'visiteurs', 0))
      from public.credits_reglages g where g.id = 1), '[]'::jsonb));
end $$;
revoke all on function public.gf_etat() from public, anon;
grant execute on function public.gf_etat() to authenticated, service_role;

-- ══════════ 9. Réparations ═══════════════════════════════════════════════════════════════════════════════════════

-- Droits oubliés : dans ce projet, une table n'est ouverte à personne tant qu'un fichier ne le dit pas, et l'appli recevait un
-- refus à chaque fois. Les règles par ligne (déjà en place) empêchent d'écrire pour un autre compte.
-- « J'ai cette erreur : envoyer ma photo » : un membre ajoute sa photo, rien d'autre (la lecture passe par ep_photos).
revoke all on public.erreurs_photos from anon, authenticated;
grant insert (jeu, erreur, chemin) on public.erreurs_photos to authenticated;
-- « Ma boutique » et « Me prévenir au début du live » : l'appli enregistre la ligne entière (upsert), compte compris.
grant insert (user_id), update (user_id) on public.sl_boutiques to authenticated;
grant update (user_id, live_id) on public.lives_rappels to authenticated;
-- Annoncer un live : la règle appelait lives_peut, fermée aux membres, et refusait tout le monde. lives_droit donne la même réponse.
-- (version en service : garde-fous-3.sql)
drop policy if exists "annoncer mon live" on public.lives;
create policy "annoncer mon live" on public.lives for insert to authenticated
  with check ((select auth.uid()) = user_id and public.lives_droit());
-- Le serveur du site (cloudflare/lives.js) lit les lives et les coche, lit les rappels demandés, le pseudo du vendeur et les envies.
grant select on public.lives, public.lives_rappels to service_role;
grant update (annonce_envoyee, debut_envoye) on public.lives to service_role;
grant select (user_id, pseudo) on public.sl_profils to service_role;
grant select (id, user_id, kind, data, deleted) on public.collection_items to service_role;

-- Boutiques d'Overture Maps (« o » + 32 caractères) : boutiques_avis.sql les accepte depuis le 28/11/2026, mais il n'avait pas
-- été relancé. On remplace seulement le contrôle de l'identifiant, dans les deux tables et les trois fonctions.
alter table public.boutiques_avis drop constraint if exists boutiques_avis_shop_id_check;
alter table public.boutiques_avis add constraint boutiques_avis_shop_id_check check (shop_id ~ '^([nwr][0-9]{1,12}|o[0-9a-f]{32})$');
alter table public.boutiques_commentaires drop constraint if exists boutiques_commentaires_shop_id_check;
alter table public.boutiques_commentaires add constraint boutiques_commentaires_shop_id_check check (shop_id ~ '^([nwr][0-9]{1,12}|o[0-9a-f]{32})$');
do $$
declare f text;
begin
  foreach f in array array['boutique_avis_donner(text, uuid, boolean)', 'boutique_etiquettes_donner(text, uuid, text[])',
    'boutique_commentaire_donner(text, uuid, text, text)'] loop
    execute replace(pg_get_functiondef(('public.' || f)::regprocedure), '''^[nwr][0-9]{1,12}$''', '''^([nwr][0-9]{1,12}|o[0-9a-f]{32})$''');
  end loop;
end $$;
