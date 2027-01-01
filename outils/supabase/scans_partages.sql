-- 01/01/2027 : images de cartes partagées pour entraîner notre propre lecture (« Aider à améliorer le scan ? », partage-scans.js).
-- À coller une fois dans Supabase → SQL Editor → Run, APRÈS garde-fous.sql, puis relancer menage.sql (effacement au bout d'un an).
-- On peut le relancer sans risque.
--
-- Une ligne = la carte seule, remise droite + la carte que la personne a confirmée. Envoyé SEULEMENT si elle a répondu « Oui »
-- (version du texte dans accord). Personne ne relit depuis l'appli. Supprimer son compte efface ses lignes.

create table if not exists public.scans_partages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users on delete cascade,
  appareil text not null check (length(appareil) between 8 and 64), -- le même numéro au hasard que exemples_defauts
  carte text not null check (length(carte) between 3 and 80),
  source text not null check (source in ('scan', 'album', 'classeur', 'live')),
  via text check (via is null or length(via) <= 12), -- ce qui avait proposé la carte (image, numéro, ia…)
  -- ce que la personne a fait : touchée dans une liste, gardée (ajoutée), ou passée à la suite sans corriger (le moins sûr)
  geste text not null check (geste in ('touchee', 'gardee', 'suite')),
  image text not null check (image like 'data:image/jpeg;base64,%' and length(image) <= 150000), -- la carte, 400 px de large
  bas text not null check (bas like 'data:image/jpeg;base64,%' and length(bas) <= 150000),       -- le bas : numéro et collection
  accord text not null check (length(accord) between 4 and 40),
  langue text check (length(langue) <= 10),
  ecarte boolean not null default false -- coché par l'équipe : mauvaise carte, photo inutilisable
);
create index if not exists scans_partages_date on public.scans_partages (created_at);
create index if not exists scans_partages_compte on public.scans_partages (user_id);
alter table public.scans_partages enable row level security;
revoke all on public.scans_partages from anon, authenticated;
grant insert (appareil, carte, source, via, geste, image, bas, accord, langue) on public.scans_partages to anon, authenticated;
drop policy if exists "partager un scan" on public.scans_partages;
create policy "partager un scan" on public.scans_partages for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- Par jour : 40 par visiteur, 200 en tout, 25 Mo. Et 1 500 lignes au plus (environ 170 Mo sur les 500 de la base gratuite) :
-- au-delà, l'envoi est refusé sans rien afficher ; exporter les images, vider la table, et ça repart.
insert into public.gf_reglages (nom, par_qui, en_tout, mo) values ('scans_partages', 40, 200, 25) on conflict (nom) do nothing;
drop trigger if exists gf_limite on public.scans_partages;
create trigger gf_limite before insert on public.scans_partages for each row execute function public.gf_limite();
create or replace function public.scans_partages_plein() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.scans_partages) >= 1500 then raise exception 'plein'; end if;
  return new;
end $$;
revoke all on function public.scans_partages_plein() from public, anon, authenticated;
drop trigger if exists plein on public.scans_partages;
create trigger plein before insert on public.scans_partages for each row execute function public.scans_partages_plein();
