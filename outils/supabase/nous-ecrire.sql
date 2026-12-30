-- « Nous écrire » (30/12/2026) : une conversation entre un visiteur et l'équipe, avec ou sans compte.
-- À lancer une fois dans le SQL Editor de Supabase, après garde-fous.sql. Peut être relancé sans rien perdre.
-- Tant qu'il n'est pas lancé, l'appli range les messages dans « retours », comme avant (nous-ecrire.js).
--
-- Aucune table n'est lisible depuis l'appli : tout passe par les fonctions ci-dessous.
--   Visiteur : sa conversation est celle de son compte, ou celle de la clé tirée au hasard sur son appareil. À la connexion,
--              la conversation de l'appareil rejoint celle du compte ; après la déconnexion, elle n'est plus montrée.
--   Équipe   : les comptes de stats_admins, sur l'écran #/messages.
-- Effacement : un an après le message (à chaque envoi), et tout de suite si le compte est supprimé.

create table if not exists public.aide_fils (
  id       bigint generated always as identity primary key,
  cle      text unique,                                            -- empreinte de la clé de l'appareil, jamais la clé
  user_id  uuid unique references auth.users on delete cascade,
  langue   text check (length(langue) <= 10),
  cree     timestamptz not null default now(),
  vu_lui   timestamptz not null default now(),
  vu_nous  timestamptz,
  check (cle is not null or user_id is not null)
);
create table if not exists public.aide_messages (
  id       bigint generated always as identity primary key,
  fil      bigint not null references public.aide_fils on delete cascade,
  de_nous  boolean not null default false,
  texte    text not null default '' check (length(texte) <= 3000),
  capture  text check (capture is null or (capture ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and length(capture) < 600000)),
  page     text check (length(page) <= 200),
  appareil text check (length(appareil) <= 300),
  cree     timestamptz not null default now(),
  check (texte <> '' or capture is not null)
);
create index if not exists aide_messages_fil on public.aide_messages (fil, id);
create index if not exists aide_messages_cree on public.aide_messages (cree);
alter table public.aide_fils enable row level security;
alter table public.aide_messages enable row level security;
revoke all on public.aide_fils, public.aide_messages from anon, authenticated;
-- Le serveur du site prévient par notification (cloudflare/alertes.js) : il lit, il n'écrit pas
grant select on public.aide_fils, public.aide_messages to service_role;

-- Limites par jour (garde-fous.sql), seulement pour les visiteurs : nos réponses ne sont pas comptées
insert into public.gf_reglages (nom, par_qui, en_tout, mo) values ('aide_messages', 40, 400, 25) on conflict (nom) do nothing;
drop trigger if exists gf_limite on public.aide_messages;
create trigger gf_limite before insert on public.aide_messages for each row when (not new.de_nous) execute function public.gf_limite();

-- La conversation de celui qui demande (null s'il n'en a pas)
create or replace function public.aide_mon_fil(p_cle uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); h text := encode(sha256(convert_to(p_cle::text, 'UTF8')), 'hex'); f bigint; a bigint;
begin
  if u is null then return (select id from public.aide_fils where cle = h and user_id is null); end if;
  select id into f from public.aide_fils where user_id = u;
  select id into a from public.aide_fils where cle = h and user_id is null;
  if a is null then return f; end if;
  if f is null then update public.aide_fils set user_id = u, cle = null where id = a; return a; end if;
  update public.aide_messages set fil = f where fil = a;
  update public.aide_fils set vu_nous = null where id = f and exists (select 1 from public.aide_fils where id = a and vu_nous is null);
  delete from public.aide_fils where id = a;
  return f;
end $$;
revoke all on function public.aide_mon_fil(uuid) from public, anon, authenticated;

create or replace function public.aide_ecrire(p_cle uuid, p_texte text, p_capture text, p_page text, p_langue text, p_appareil text) returns void
language plpgsql security definer set search_path = '' as $$
declare f bigint;
begin
  if p_cle is null then raise exception 'cle manquante'; end if;
  f := public.aide_mon_fil(p_cle);
  if f is null then
    insert into public.aide_fils (cle, user_id, langue)
      values (case when auth.uid() is null then encode(sha256(convert_to(p_cle::text, 'UTF8')), 'hex') end, auth.uid(), left(p_langue, 10))
      returning id into f;
  end if;
  insert into public.aide_messages (fil, texte, capture, page, appareil)
    values (f, btrim(coalesce(p_texte, '')), nullif(p_capture, ''), left(p_page, 200), left(p_appareil, 300));
  update public.aide_fils set langue = left(p_langue, 10) where id = f;
  delete from public.aide_messages where cree < now() - interval '1 year';
  delete from public.aide_fils x where x.cree < now() - interval '1 year' and not exists (select 1 from public.aide_messages m where m.fil = x.id);
end $$;

-- p_vu : la conversation est ouverte à l'écran (les réponses sont lues). Sinon, on ne rend que le nombre de réponses pas lues.
create or replace function public.aide_lire(p_cle uuid, p_vu boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f bigint := public.aide_mon_fil(p_cle); n integer; l jsonb;
begin
  if f is null then return jsonb_build_object('n', 0, 'l', '[]'::jsonb); end if;
  select count(*) into n from public.aide_messages m join public.aide_fils x on x.id = m.fil where m.fil = f and m.de_nous and m.cree > x.vu_lui;
  if not coalesce(p_vu, false) then return jsonb_build_object('n', n, 'l', '[]'::jsonb); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nous', t.de_nous, 'texte', t.texte, 'capture', t.capture, 'cree', t.cree) order by t.id), '[]'::jsonb) into l
    from (select * from public.aide_messages where fil = f order by id desc limit 60) t;
  update public.aide_fils set vu_lui = now() where id = f;
  return jsonb_build_object('n', n, 'l', l);
end $$;

-- ---------- Équipe ----------
create or replace function public.aide_verifier() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'reserve' using errcode = '42501'; end if;
end $$;
revoke all on function public.aide_verifier() from public, anon, authenticated;

create or replace function public.aide_boite() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.aide_verifier();
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.mid desc), '[]'::jsonb) from (
    select x.id, x.langue, x.user_id is not null as compte, m.id as mid, m.texte, m.de_nous as nous, m.cree,
      (select count(*) from public.aide_messages z where z.fil = x.id and not z.de_nous and (x.vu_nous is null or z.cree > x.vu_nous)) as n
    from public.aide_fils x join lateral (select * from public.aide_messages z where z.fil = x.id order by z.id desc limit 1) m on true
    order by m.id desc limit 200) t);
end $$;

create or replace function public.aide_ouvrir(p_fil bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l jsonb;
begin
  perform public.aide_verifier();
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nous', t.de_nous, 'texte', t.texte, 'capture', t.capture, 'page', t.page, 'appareil', t.appareil, 'cree', t.cree) order by t.id), '[]'::jsonb) into l
    from (select * from public.aide_messages where fil = p_fil order by id desc limit 60) t;
  update public.aide_fils set vu_nous = now() where id = p_fil;
  return l;
end $$;

create or replace function public.aide_repondre(p_fil bigint, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.aide_verifier();
  insert into public.aide_messages (fil, de_nous, texte) values (p_fil, true, btrim(p_texte));
end $$;

create or replace function public.aide_effacer(p_fil bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.aide_verifier();
  delete from public.aide_fils where id = p_fil;
end $$;

revoke all on function public.aide_ecrire(uuid, text, text, text, text, text), public.aide_lire(uuid, boolean) from public;
grant execute on function public.aide_ecrire(uuid, text, text, text, text, text), public.aide_lire(uuid, boolean) to anon, authenticated;
revoke all on function public.aide_boite(), public.aide_ouvrir(bigint), public.aide_repondre(bigint, text), public.aide_effacer(bigint) from public, anon;
grant execute on function public.aide_boite(), public.aide_ouvrir(bigint), public.aide_repondre(bigint, text), public.aide_effacer(bigint) to authenticated;
notify pgrst, 'reload schema';
