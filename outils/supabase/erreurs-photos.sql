-- CallIt! · « J'ai cette erreur : envoyer ma photo » (06/12/2026, fil « Plus de caractère dans le fil et Découvrir »)
-- Un membre qui a une carte avec une erreur d'impression envoie sa photo depuis la fiche erreur de Découvrir.
-- La photo reste invisible des autres tant que l'équipe ne l'a pas publiée (#/salles/moderation), puis elle est montrée
-- avec son pseudo, avant les photos du forum. À lancer une fois dans Supabase › SQL Editor.

-- Stockage « erreurs » : lecture publique, chacun n'écrit que dans son dossier <son id>/, JPEG de 600 Ko au plus
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('erreurs', 'erreurs', true, 614400, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 614400, allowed_mime_types = array['image/jpeg'];
drop policy if exists "erreurs mes photos" on storage.objects;
create policy "erreurs mes photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'erreurs' and (storage.foldername(name))[1] = (select auth.uid())::text and public.sl_peut());
-- Supabase demande aussi le droit de lire ses fichiers pour pouvoir les supprimer (photo retirée si l'envoi échoue)
drop policy if exists "erreurs mes photos lire" on storage.objects;
create policy "erreurs mes photos lire" on storage.objects for select to authenticated
  using (bucket_id = 'erreurs' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "erreurs mes photos suppr" on storage.objects;
create policy "erreurs mes photos suppr" on storage.objects for delete to authenticated
  using (bucket_id = 'erreurs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.erreurs_photos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  jeu text not null default 'pkm' check (jeu ~ '^[a-z]{2,4}$'),
  erreur int not null check (erreur between 0 and 9999),          -- index dans data/erreurs.json (champ e)
  chemin text not null check (chemin ~ '^[0-9a-f-]{36}/e[0-9]{1,4}-[a-z0-9]{6,24}\.jpg$'),
  statut text not null default 'attente' check (statut in ('attente', 'ok')),
  cree timestamptz not null default now()
);
create index if not exists erreurs_photos_jeu on public.erreurs_photos (jeu, statut);
alter table public.erreurs_photos enable row level security;

-- Combien de photos j'ai envoyées en 24 h (10 au plus)
create or replace function public.ep_envoyees() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.erreurs_photos where user_id = auth.uid() and cree > now() - interval '1 day';
$$;
revoke all on function public.ep_envoyees() from public, anon;
grant execute on function public.ep_envoyees() to authenticated;

drop policy if exists "ep lire" on public.erreurs_photos;
create policy "ep lire" on public.erreurs_photos for select using (statut = 'ok' or user_id = (select auth.uid()));
drop policy if exists "ep envoyer" on public.erreurs_photos;
create policy "ep envoyer" on public.erreurs_photos for insert to authenticated
  with check (user_id = (select auth.uid()) and statut = 'attente' and split_part(chemin, '/', 1) = (select auth.uid())::text
              and public.sl_peut() and public.ep_envoyees() < 10);
drop policy if exists "ep suppr" on public.erreurs_photos;
create policy "ep suppr" on public.erreurs_photos for delete to authenticated using (user_id = (select auth.uid()));

-- Photos publiées d'un jeu, avec le pseudo (lu par Découvrir, une fois par visite)
create or replace function public.ep_photos(j text) returns table (erreur int, chemin text, pseudo text)
language sql stable security definer set search_path = '' as $$
  select e.erreur, e.chemin, p.pseudo from public.erreurs_photos e left join public.sl_profils p on p.user_id = e.user_id
  where e.jeu = j and e.statut = 'ok' and not coalesce(p.suspendu, false) order by e.cree desc limit 1000;
$$;
grant execute on function public.ep_photos(text) to anon, authenticated;

-- Équipe : photos en attente, puis publier ou retirer
create or replace function public.ep_a_valider() returns table (id bigint, jeu text, erreur int, chemin text, pseudo text, cree timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  return query select e.id, e.jeu, e.erreur, e.chemin, p.pseudo, e.cree from public.erreurs_photos e
    left join public.sl_profils p on p.user_id = e.user_id where e.statut = 'attente' order by e.cree limit 200;
end $$;
revoke all on function public.ep_a_valider() from public, anon;
grant execute on function public.ep_a_valider() to authenticated;

create or replace function public.ep_moderer(pid bigint, action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  if action = 'publier' then update public.erreurs_photos set statut = 'ok' where id = pid;
  elsif action = 'retirer' then delete from public.erreurs_photos where id = pid; -- le fichier reste dans le stockage (invisible : plus rien n'y renvoie)
  else raise exception 'action inconnue'; end if;
end $$;
revoke all on function public.ep_moderer(bigint, text) from public, anon;
grant execute on function public.ep_moderer(bigint, text) to authenticated;
