-- Crédits de scan et parrainage de CallIt! (choix de Jérémie du 29/11/2026)
-- À coller dans Supabase → SQL Editor → Run, APRÈS ia_testeurs.sql et ia_gratuit.sql. On peut le relancer sans risque.
--
-- Un seul solde pour toute l'IA :
--   - chaque mois, des crédits offerts (gratuit_mois, ou pro_mois pour un compte Pro ou testeur), non reportés ;
--   - des crédits gagnés (parrainage, participation, top 3 du mois), gardés bonus_jours jours, utilisés après ceux du mois.
-- Ce que coûte chaque usage : cout_live (lecture Live / scan photo), cout_rapide, cout_precise, cout_photo (photo en plus).
-- Rien de payant ici : l'achat de crédits viendra avec Stripe, après la réponse du comptable.
--
-- Garde-fous :
--   - crédits gagnés : plafond par compte et par mois pour chaque motif, et plafond GLOBAL du mois (bonus_mois_max) ;
--   - parrainage : adresse confirmée, adresses jetables refusées, compte filleul de moins de 7 jours, un seul parrain,
--     pas le même appareil que le parrain, récompense seulement après la 1re vraie analyse du filleul, 10 filleuls/mois ;
--   - analyses : plafond global du jour (credits_jour_max, tous comptes) et interrupteur « actif ».
-- Aucune table n'est lisible ni modifiable depuis l'appli (RLS sans règle) : seules les fonctions ci-dessous y touchent.

-- ── Réglages (une seule ligne) ────────────────────────────────────────────────────────────────────────────────
create table if not exists public.credits_reglages (
  id integer primary key default 1 check (id = 1),
  actif            boolean not null default true,
  gratuit_mois     integer not null default 300,   -- compte gratuit, par mois
  pro_mois         integer not null default 4000,  -- CallIt! Pro (et testeurs), par mois
  cout_live        integer not null default 1,     -- une lecture de carte (Live, scan photo)
  cout_rapide      integer not null default 10,    -- Analyse complète Rapide
  cout_precise     integer not null default 80,    -- Analyse complète Précise
  cout_photo       integer not null default 10,    -- chaque photo en plus (Analyse poussée)
  parrain          integer not null default 200,   -- pour le parrain, par filleul récompensé
  filleul          integer not null default 200,   -- pour le filleul
  parrain_max_mois integer not null default 10,    -- filleuls récompensés par mois et par parrain
  participation_max_mois integer not null default 300, -- crédits de participation par compte et par mois
  top3             integer[] not null default '{1000,600,400}', -- top 3 du classement du mois
  bonus_jours      integer not null default 90,    -- durée de vie des crédits gagnés
  bonus_mois_max   integer not null default 25000, -- plafond GLOBAL des crédits gagnés distribués par mois (≈ 50 €)
  credits_jour_max integer not null default 30000  -- plafond GLOBAL des crédits utilisés par jour (≈ 60 €)
);
insert into public.credits_reglages (id) values (1) on conflict (id) do nothing;
alter table public.credits_reglages enable row level security;

-- ── Utilisation : une ligne par compte et par mois (crédits du mois utilisés) ──────────────────────────────────
create table if not exists public.credits_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  mois    date not null,
  n       integer not null default 0,
  primary key (user_id, mois)
);
alter table public.credits_usage enable row level security;

-- ── Crédits gagnés : un lot par gain, entamé du plus ancien au plus récent ─────────────────────────────────────
create table if not exists public.credits_bonus (
  id      bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  motif   text not null check (motif in ('parrain', 'filleul', 'participation', 'top3_mois', 'geste')),
  nb      integer not null check (nb > 0),
  reste   integer not null check (reste >= 0),
  cree    timestamptz not null default now(),
  expire  timestamptz not null
);
create index if not exists credits_bonus_user on public.credits_bonus (user_id, expire);
alter table public.credits_bonus enable row level security;

-- ── Journal : chaque dépense (pour #/stats et pour comprendre une réclamation) ───────────────────────────────
create table if not exists public.credits_journal (
  id      bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  jour    date not null default current_date,
  usage   text not null,
  nb      integer not null,
  cree    timestamptz not null default now()
);
create index if not exists credits_journal_jour on public.credits_journal (jour);
alter table public.credits_journal enable row level security;

-- ── Tickets : une analyse payée donne droit à quelques appels au relais IA, pendant 15 minutes ───────────────
create table if not exists public.credits_tickets (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  modele  text not null,
  appels  integer not null,
  expire  timestamptz not null default now() + interval '15 minutes'
);
alter table public.credits_tickets enable row level security;

-- ── Parrainage ────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.parrain_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code    text not null unique
);
alter table public.parrain_codes enable row level security;

create table if not exists public.parrainages (
  filleul    uuid primary key references auth.users (id) on delete cascade,
  parrain    uuid not null references auth.users (id) on delete cascade,
  cree       timestamptz not null default now(),
  statut     text not null default 'en_attente' check (statut in ('en_attente', 'recompense', 'plafond', 'refuse')),
  traite_le  timestamptz
);
create index if not exists parrainages_parrain on public.parrainages (parrain, traite_le);
alter table public.parrainages enable row level security;

-- Appareils vus pour chaque compte (empreinte hachée d'un identifiant tiré au hasard par l'appli, rien de personnel)
create table if not exists public.credits_appareils (
  user_id  uuid not null references auth.users (id) on delete cascade,
  appareil text not null,
  vu       timestamptz not null default now(),
  primary key (user_id, appareil)
);
alter table public.credits_appareils enable row level security;

-- Domaines d'adresses jetables refusés pour le parrainage (on peut en ajouter : insert into public.parrain_domaines_refuses values ('…');)
create table if not exists public.parrain_domaines_refuses (domaine text primary key);
insert into public.parrain_domaines_refuses (domaine) values
  ('yopmail.com'), ('yopmail.fr'), ('yopmail.net'), ('mailinator.com'), ('guerrillamail.com'), ('guerrillamail.net'),
  ('sharklasers.com'), ('10minutemail.com'), ('10minutemail.net'), ('temp-mail.org'), ('tempmail.com'), ('tempmail.net'),
  ('trashmail.com'), ('trashmail.fr'), ('getnada.com'), ('dispostable.com'), ('maildrop.cc'), ('mohmal.com'),
  ('jetable.org'), ('throwawaymail.com'), ('fakeinbox.com'), ('mailnesia.com'), ('mintemail.com'), ('emailondeck.com'),
  ('tempail.com'), ('mail.tm'), ('mail.gw'), ('burnermail.io'), ('spamgourmet.com'), ('moakt.com'), ('tmpmail.org'),
  ('minuteinbox.com'), ('crazymailing.com'), ('luxusmail.org'), ('inboxkitten.com'), ('tempr.email'), ('discard.email')
on conflict do nothing;
alter table public.parrain_domaines_refuses enable row level security;

-- ── Fonctions internes (jamais appelables depuis l'appli) ──────────────────────────────────────────────────────

-- Compte Pro (fonction pro_actif de la PR Stripe si elle existe) ou testeur du test fermé
create or replace function public.credits_est_pro(uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p boolean := false; mail text;
begin
  if to_regprocedure('public.pro_actif(uuid)') is not null then
    execute 'select public.pro_actif($1)' into p using uid;
    if coalesce(p, false) then return true; end if;
  end if;
  select u.email into mail from auth.users u where u.id = uid;
  return exists (select 1 from public.ia_testeurs t where lower(t.email) = lower(mail) and t.actif);
end;
$$;
revoke all on function public.credits_est_pro(uuid) from public, anon, authenticated;

-- Solde du compte, sans rien compter
create or replace function public.credits_droits(uid uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.credits_reglages; pro boolean; quota integer; utilise integer; bonus integer; prochain timestamptz;
begin
  select * into g from public.credits_reglages where id = 1;
  if uid is null or not exists (select 1 from auth.users u where u.id = uid and u.email_confirmed_at is not null) then
    return json_build_object('acces', false, 'raison', 'connexion');
  end if;
  pro := public.credits_est_pro(uid);
  quota := case when pro then g.pro_mois else g.gratuit_mois end;
  select coalesce(sum(n), 0) into utilise from public.credits_usage where user_id = uid and mois = date_trunc('month', current_date)::date;
  select coalesce(sum(reste), 0), min(expire) into bonus, prochain from public.credits_bonus where user_id = uid and reste > 0 and expire > now();
  return json_build_object('acces', coalesce(g.actif, false), 'raison', case when g.actif then null else 'ferme' end,
    'offre', case when pro then 'pro' else 'gratuit' end,
    'mois', quota, 'mois_reste', greatest(0, quota - utilise), 'bonus', bonus, 'bonus_expire', prochain,
    'reste', greatest(0, quota - utilise) + bonus,
    'renouvelle', (date_trunc('month', current_date) + interval '1 month')::date,
    'couts', json_build_object('live', g.cout_live, 'rapide', g.cout_rapide, 'precise', g.cout_precise, 'photo', g.cout_photo));
end;
$$;
revoke all on function public.credits_droits(uuid) from public, anon, authenticated;

-- Retire nb crédits : ceux du mois d'abord, puis les crédits gagnés qui expirent le plus tôt. Renvoie false si pas assez.
create or replace function public.credits_retirer(uid uuid, nb integer, usage text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare d json; du_mois integer; a_prendre integer := nb; l record; m date := date_trunc('month', current_date)::date;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || uid::text));
  d := public.credits_droits(uid);
  if not (d->>'acces')::boolean or (d->>'reste')::int < nb then return false; end if;
  du_mois := least(nb, (d->>'mois_reste')::int);
  if du_mois > 0 then
    insert into public.credits_usage (user_id, mois, n) values (uid, m, du_mois)
      on conflict (user_id, mois) do update set n = public.credits_usage.n + du_mois;
    a_prendre := a_prendre - du_mois;
  end if;
  for l in select b.id, b.reste as r from public.credits_bonus b
           where b.user_id = uid and b.reste > 0 and b.expire > now() order by b.expire, b.id for update loop
    exit when a_prendre <= 0;
    update public.credits_bonus set reste = reste - least(l.r, a_prendre) where id = l.id;
    a_prendre := a_prendre - least(l.r, a_prendre);
  end loop;
  insert into public.credits_journal (user_id, usage, nb) values (uid, usage, nb);
  return true;
end;
$$;
revoke all on function public.credits_retirer(uuid, integer, text) from public, anon, authenticated;

-- Donne des crédits gagnés (appelée par le parrainage ici, et par le compteur de points du fil « avis des visiteurs »).
-- Respecte le plafond du motif par compte et par mois, et le plafond global du mois. Renvoie le nombre réellement donné.
create or replace function public.crediter(uid uuid, nb integer, motif text) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare g public.credits_reglages; deja integer; global integer; donne integer := nb; debut timestamptz := date_trunc('month', now());
begin
  if uid is null or nb is null or nb <= 0 then return 0; end if;
  select * into g from public.credits_reglages where id = 1;
  if not g.actif then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('credits_global'));
  if motif = 'participation' then
    select coalesce(sum(b.nb), 0) into deja from public.credits_bonus b where b.user_id = uid and b.motif = 'participation' and b.cree >= debut;
    donne := least(donne, g.participation_max_mois - deja);
  end if;
  select coalesce(sum(b.nb), 0) into global from public.credits_bonus b where b.cree >= debut;
  donne := least(donne, g.bonus_mois_max - global);
  if donne <= 0 then return 0; end if;
  insert into public.credits_bonus (user_id, motif, nb, reste, expire)
    values (uid, motif, donne, donne, now() + make_interval(days => g.bonus_jours));
  return donne;
end;
$$;
revoke all on function public.crediter(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.crediter(uuid, integer, text) to service_role;

-- 1re vraie analyse d'un filleul : on récompense le filleul et son parrain (si le parrain n'a pas atteint son plafond du mois)
create or replace function public.parrain_recompenser(uid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare p public.parrainages; g public.credits_reglages; n integer;
begin
  select * into p from public.parrainages where filleul = uid and statut = 'en_attente' for update;
  if not found then return; end if;
  select * into g from public.credits_reglages where id = 1;
  select count(*) into n from public.parrainages where parrain = p.parrain and statut = 'recompense' and traite_le >= date_trunc('month', now());
  perform public.crediter(uid, g.filleul, 'filleul');
  if n < g.parrain_max_mois then
    perform public.crediter(p.parrain, g.parrain, 'parrain');
    update public.parrainages set statut = 'recompense', traite_le = now() where filleul = uid;
  else
    update public.parrainages set statut = 'plafond', traite_le = now() where filleul = uid;
  end if;
end;
$$;
revoke all on function public.parrain_recompenser(uuid) from public, anon, authenticated;

-- ── Fonctions de l'appli (comptes connectés) ──────────────────────────────────────────────────────────────────

-- Code de parrainage du compte (créé au premier appel) : 7 caractères sans lettres ambiguës
create or replace function public.parrain_mon_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); c text; i integer := 0;
begin
  if uid is null then return null; end if;
  select code into c from public.parrain_codes where user_id = uid;
  if found then return c; end if;
  loop
    c := translate(upper(substr(encode(extensions.gen_random_bytes(8), 'base64'), 1, 7)), '+/=O0I1L', 'ABCDEFGH');
    begin
      insert into public.parrain_codes (user_id, code) values (uid, c);
      return c;
    exception when unique_violation then
      i := i + 1; if i > 5 then return null; end if;
    end;
  end loop;
end;
$$;
revoke all on function public.parrain_mon_code() from public, anon;
grant execute on function public.parrain_mon_code() to authenticated;

-- Où en est le compte : solde, coûts, code de parrainage, filleuls du mois. appareil : empreinte de l'appareil (facultatif).
create or replace function public.credits_statut(appareil text default null) returns json
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := (select auth.uid()); d jsonb; g public.credits_reglages;
begin
  if uid is null then return json_build_object('acces', false, 'raison', 'connexion'); end if;
  if credits_statut.appareil is not null and length(credits_statut.appareil) between 16 and 128 then
    insert into public.credits_appareils (user_id, appareil) values (uid, credits_statut.appareil)
      on conflict (user_id, appareil) do update set vu = now();
  end if;
  select * into g from public.credits_reglages where id = 1;
  d := public.credits_droits(uid)::jsonb;
  return (d || jsonb_build_object(
    'code', (select code from public.parrain_codes where user_id = uid),
    'filleuls_mois', (select count(*) from public.parrainages where parrain = uid and statut = 'recompense' and traite_le >= date_trunc('month', now())),
    'filleuls_attente', (select count(*) from public.parrainages where parrain = uid and statut = 'en_attente'),
    'parrain_max_mois', g.parrain_max_mois, 'gain_parrain', g.parrain, 'gain_filleul', g.filleul,
    'mon_parrainage', (select statut from public.parrainages where filleul = uid)))::json;
end;
$$;
revoke all on function public.credits_statut(text) from public, anon;
grant execute on function public.credits_statut(text) to authenticated;

-- Un nouveau compte arrivé par le lien d'un membre : on note le parrain (la récompense viendra après sa 1re analyse)
create or replace function public.parrain_lier(code text, appareil text default null) returns json
language plpgsql volatile security definer set search_path = '' as $$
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
  -- même appareil que le parrain (ou que le compte qui l'a parrainé) : pas de parrainage
  if parrain_lier.appareil is not null and exists (select 1 from public.credits_appareils a where a.user_id = par and a.appareil = parrain_lier.appareil) then
    return json_build_object('ok', false, 'raison', 'appareil');
  end if;
  if parrain_lier.appareil is not null and length(parrain_lier.appareil) between 16 and 128 then
    insert into public.credits_appareils (user_id, appareil) values (uid, parrain_lier.appareil) on conflict do nothing;
  end if;
  -- pas de parrainage croisé (A parraine B, B parraine A)
  if exists (select 1 from public.parrainages where filleul = par and parrain = uid) then return json_build_object('ok', false, 'raison', 'code'); end if;
  insert into public.parrainages (filleul, parrain) values (uid, par);
  return json_build_object('ok', true);
end;
$$;
revoke all on function public.parrain_lier(text, text) from public, anon;
grant execute on function public.parrain_lier(text, text) to authenticated;

-- Paie une Analyse complète : mode 'rapide' ou 'precise', photos = photos en plus (0 à 16), faces = 1 ou 2.
-- Renvoie un ticket que le relais IA accepte pour cette analyse (2 appels par face, 15 minutes).
create or replace function public.credits_analyse(mode text, photos integer default 0, faces integer default 1) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); g public.credits_reglages; cout integer; jour_total integer; t uuid; d json;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  if mode not in ('rapide', 'precise') then return json_build_object('ok', false, 'raison', 'demande'); end if;
  photos := greatest(0, least(coalesce(photos, 0), 16)); faces := greatest(1, least(coalesce(faces, 1), 2));
  select * into g from public.credits_reglages where id = 1;
  cout := case when mode = 'precise' then g.cout_precise else g.cout_rapide end + photos * g.cout_photo;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + cout > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour'); end if;
  if not public.credits_retirer(uid, cout, 'analyse_' || mode) then
    d := public.credits_droits(uid);
    return json_build_object('ok', false, 'raison', coalesce(d->>'raison', 'solde'), 'reste', coalesce((d->>'reste')::int, 0), 'cout', cout);
  end if;
  insert into public.credits_tickets (user_id, modele, appels)
    values (uid, case when mode = 'precise' then 'claude-sonnet-5-5' else 'claude-haiku-5-5' end, faces * 2) returning id into t;
  delete from public.credits_tickets where expire < now() - interval '1 day';
  perform public.parrain_recompenser(uid);
  d := public.credits_droits(uid);
  return json_build_object('ok', true, 'ticket', t, 'cout', cout, 'reste', (d->>'reste')::int);
end;
$$;
revoke all on function public.credits_analyse(text, integer, integer) from public, anon;
grant execute on function public.credits_analyse(text, integer, integer) to authenticated;

-- Le relais IA utilise un appel d'un ticket (au nom du compte connecté) : renvoie le modèle payé
create or replace function public.credits_ticket(ticket uuid) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); m text;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  update public.credits_tickets set appels = appels - 1
    where id = ticket and user_id = uid and appels > 0 and expire > now() returning modele into m;
  if m is null then return json_build_object('ok', false, 'raison', 'ticket'); end if;
  return json_build_object('ok', true, 'modele', m);
end;
$$;
revoke all on function public.credits_ticket(uuid) from public, anon;
grant execute on function public.credits_ticket(uuid) to authenticated;

-- Lecture de carte (Live, scan photo) : un crédit (cout_live) pris sur le même solde. Remplace le compteur des 30 lectures
-- de ia_gratuit.sql pour les comptes qui ne sont pas testeurs. Même forme de réponse qu'avant pour le relais.
create or replace function public.ia_consommer() returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid()); g public.credits_reglages; d json; jour_total integer;
begin
  if uid is null then return json_build_object('ok', false, 'raison', 'connexion'); end if;
  select * into g from public.credits_reglages where id = 1;
  perform pg_advisory_xact_lock(hashtext('credits_jour'));
  select coalesce(sum(nb), 0) into jour_total from public.credits_journal where jour = current_date;
  if jour_total + g.cout_live > g.credits_jour_max then return json_build_object('ok', false, 'raison', 'jour', 'reste', 0, 'offre', 'gratuit'); end if;
  if not public.credits_retirer(uid, g.cout_live, 'lecture') then
    d := public.credits_droits(uid);
    if not coalesce((d->>'acces')::boolean, false) then
      return json_build_object('ok', false, 'raison', case when d->>'raison' = 'connexion' then 'connexion' else 'pas_testeur' end);
    end if;
    return json_build_object('ok', false, 'raison', 'quota', 'reste', 0, 'offre', d->>'offre');
  end if;
  d := public.credits_droits(uid);
  -- « gratuit » force Haiku dans le relais ; « pro » laisse le choix Rapide / Précis comme avant pour les testeurs
  return json_build_object('ok', true, 'reste', (d->>'reste')::int, 'offre', d->>'offre');
end;
$$;
revoke all on function public.ia_consommer() from public, anon;
grant execute on function public.ia_consommer() to authenticated;

-- Statut pour le Live (même forme qu'avant : acces, testeur, offre, reste, quota, reste_jour, renouvelle) + le solde
create or replace function public.ia_statut() returns json
language plpgsql stable security definer set search_path = '' as $$
declare d json;
begin
  d := public.credits_droits((select auth.uid()));
  if not coalesce((d->>'acces')::boolean, false) then return json_build_object('acces', false, 'testeur', false, 'raison', d->>'raison'); end if;
  return (d::jsonb || jsonb_build_object('testeur', true, 'credits', true, 'quota', (d->>'mois')::int + (d->>'bonus')::int,
          'reste_jour', (d->>'reste')::int))::json;
end;
$$;
revoke all on function public.ia_statut() from public, anon;
grant execute on function public.ia_statut() to authenticated;

-- Réglages utiles :
-- Tout couper d'un coup :                  update public.credits_reglages set actif = false where id = 1;
-- Changer les crédits du mois :             update public.credits_reglages set gratuit_mois = 300, pro_mois = 4000 where id = 1;
-- Changer un coût :                         update public.credits_reglages set cout_precise = 80 where id = 1;
-- Offrir des crédits à quelqu'un (geste) :  select public.crediter((select id from auth.users where email = '…'), 100, 'geste');
-- Crédits utilisés par jour :               select jour, usage, sum(nb) from public.credits_journal group by 1, 2 order by 1 desc;
-- Crédits gagnés ce mois-ci, par motif :    select motif, sum(nb) from public.credits_bonus where cree >= date_trunc('month', now()) group by 1;
-- Parrainages :                             select statut, count(*) from public.parrainages group by 1;
