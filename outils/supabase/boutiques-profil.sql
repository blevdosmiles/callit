-- CallIt! · Boutiques sur le profil (16/12/2026, fil « Permettre aux vendeurs d'annoncer leur live », son « Code les boutiques »)
-- À coller dans Supabase → SQL Editor → Run, APRÈS lives.sql (colonne vend). On peut le relancer sans danger.
--
-- Un membre qui choisit « En boutique » donne le nom, la ville et le site (facultatif) de sa boutique.
-- Rien n'est montré aux autres tant que l'équipe ne l'a pas vérifiée dans #/salles/moderation :
-- alors le profil montre « ✓ Boutique », le nom, la ville et le site, et la boutique sort dans En voyage autour de sa ville.
-- Changer le nom, la ville ou le site (ou ne plus être « En boutique ») retire la vérification (garde-fous-2.sql pour le site).

-- ── Ce que le membre écrit : visible de lui seul tant que ce n'est pas vérifié ─────────────────────────
create table if not exists public.sl_boutiques (
  user_id uuid primary key default auth.uid() references public.sl_profils on delete cascade,
  nom text not null check (char_length(btrim(nom)) between 2 and 40 and nom !~ '[<>"\n\r\t]'),
  ville text not null check (char_length(btrim(ville)) between 2 and 40 and ville !~ '[<>"\n\r\t0-9@]'),
  site text check (site is null or (char_length(site) <= 100 and site ~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"'']*)?$')),
  cree timestamptz not null default now()
);
alter table public.sl_boutiques enable row level security;
revoke all on public.sl_boutiques from anon, authenticated;
grant select, delete on public.sl_boutiques to authenticated;
grant insert (nom, ville, site) on public.sl_boutiques to authenticated;
grant update (nom, ville, site) on public.sl_boutiques to authenticated;
drop policy if exists "ma boutique" on public.sl_boutiques;
create policy "ma boutique" on public.sl_boutiques for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.sl_profils p where p.user_id = (select auth.uid()) and p.vend = 'boutique'));

-- ── Boutiques vérifiées par l'équipe (avec le centre de leur ville, pour En voyage) : lisibles par tous ──
create table if not exists public.sl_boutiques_verifiees (
  user_id uuid primary key references public.sl_boutiques on delete cascade,
  nom text not null,
  ville text not null,
  site text,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  verifiee timestamptz not null default now()
);
create index if not exists sl_boutiques_verifiees_pos on public.sl_boutiques_verifiees (lat, lon);
alter table public.sl_boutiques_verifiees enable row level security;
revoke all on public.sl_boutiques_verifiees from anon, authenticated;
grant select on public.sl_boutiques_verifiees to anon, authenticated;
drop policy if exists "boutiques verifiees visibles" on public.sl_boutiques_verifiees;
-- (un compte suspendu n'a plus de profil visible ; En voyage passe par sl_boutiques_pres, qui l'écarte)
create policy "boutiques verifiees visibles" on public.sl_boutiques_verifiees for select to anon, authenticated using (true);

-- Nouveau nom ou nouvelle ville : la vérification tombe ; le site seul se met à jour (version en service : garde-fous-2.sql)
create or replace function public.sl_boutique_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.nom is distinct from old.nom or new.ville is distinct from old.ville then
    delete from public.sl_boutiques_verifiees where user_id = new.user_id;
  elsif new.site is distinct from old.site then
    update public.sl_boutiques_verifiees set site = new.site where user_id = new.user_id;
  end if;
  return new;
end;
$$;
drop trigger if exists sl_boutique_change on public.sl_boutiques;
create trigger sl_boutique_change after update on public.sl_boutiques for each row execute function public.sl_boutique_change();
-- Plus « En boutique » : la boutique (et sa vérification) est effacée
create or replace function public.sl_boutique_vend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.vend is distinct from 'boutique' then delete from public.sl_boutiques where user_id = new.user_id; end if;
  return new;
end;
$$;
drop trigger if exists sl_boutique_vend on public.sl_profils;
create trigger sl_boutique_vend after update of vend on public.sl_profils for each row execute function public.sl_boutique_vend();

-- ── Modération (comptes de stats_admins seulement) ──────────────────────────────────────────────────────
create or replace function public.sl_boutiques_a_verifier() returns table (user_id uuid, pseudo text, nom text, ville text, site text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins a where a.user_id = (select auth.uid())) then raise exception 'interdit'; end if;
  return query select b.user_id, p.pseudo, b.nom, b.ville, b.site from public.sl_boutiques b join public.sl_profils p on p.user_id = b.user_id
    where p.vend = 'boutique' and not p.suspendu and not exists (select 1 from public.sl_boutiques_verifiees v where v.user_id = b.user_id)
    order by b.cree limit 50;
end;
$$;
revoke all on function public.sl_boutiques_a_verifier() from public, anon;
grant execute on function public.sl_boutiques_a_verifier() to authenticated;

-- ok = true : vérifiée (avec le centre de la ville, trouvé par l'appli) ; ok = false : refusée (le profil repasse à « vendeur »)
create or replace function public.sl_boutique_verifier(uid uuid, ok boolean, p_lat double precision default null, p_lon double precision default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.sl_boutiques;
begin
  if not exists (select 1 from public.stats_admins a where a.user_id = (select auth.uid())) then raise exception 'interdit'; end if;
  select * into b from public.sl_boutiques where user_id = uid;
  if not found then raise exception 'pas de boutique'; end if;
  if ok then
    if p_lat is null or p_lon is null then raise exception 'ville non placée'; end if;
    insert into public.sl_boutiques_verifiees (user_id, nom, ville, site, lat, lon) values (uid, b.nom, b.ville, b.site, p_lat, p_lon)
      on conflict (user_id) do update set nom = excluded.nom, ville = excluded.ville, site = excluded.site, lat = excluded.lat, lon = excluded.lon, verifiee = now();
  else
    update public.sl_profils set vend = 'vendeur' where user_id = uid;  -- efface la boutique (sl_boutique_vend)
  end if;
end;
$$;
revoke all on function public.sl_boutique_verifier(uuid, boolean, double precision, double precision) from public, anon;
grant execute on function public.sl_boutique_verifier(uuid, boolean, double precision, double precision) to authenticated;

-- ── En voyage : boutiques vérifiées autour d'un point (rayon en km, 50 au plus) ─────────────────────────
create or replace function public.sl_boutiques_pres(p_lat double precision, p_lon double precision, p_km double precision) returns table (user_id uuid, pseudo text, nom text, ville text, site text, km double precision)
language sql stable security definer set search_path = '' as $$
  select * from (select v.user_id, p.pseudo, v.nom, v.ville, v.site,
    round((6371 * acos(least(1, greatest(-1, sin(radians(p_lat)) * sin(radians(v.lat)) + cos(radians(p_lat)) * cos(radians(v.lat)) * cos(radians(v.lon - p_lon))))))::numeric, 1)::double precision as km
  from public.sl_boutiques_verifiees v join public.sl_profils p on p.user_id = v.user_id and not p.suspendu
  where v.lat between p_lat - least(p_km, 50) / 111.0 - 0.05 and p_lat + least(p_km, 50) / 111.0 + 0.05) x
  where x.km <= least(p_km, 50) + 3   -- centre de la ville : quelques km de marge
  order by x.km limit 50;
$$;
revoke all on function public.sl_boutiques_pres(double precision, double precision, double precision) from public;
grant execute on function public.sl_boutiques_pres(double precision, double precision, double precision) to anon, authenticated;
