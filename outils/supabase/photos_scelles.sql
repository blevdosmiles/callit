-- CallIt! · Photos de boîtes partagées entre joueurs (29/11/2026, fil « Partager les photos d'ETB entre joueurs »).
-- À coller dans Supabase → SQL Editor → Run (une seule fois ; le fichier peut être relancé sans casse).
-- Règles validées par Jérémie le 29/11/2026 :
--   · aucune source d'images de boîtes n'autorise à les poser sur une boîte 3D : ce sont les joueurs qui prêtent leur photo ;
--   · on ne partage que si l'on coche « J'accepte que CallIt! montre ma photo aux autres » ;
--   · chaque photo est vérifiée avant d'être montrée (bonne boîte, ni visage ni reflet perso) par un compte de stats_admins ;
--   · ensuite, tous ceux qui ont ce produit dans « Mes scellés » la voient sur leur boîte dans la salle 3D ;
--   · on retire sa photo quand on veut ; tout disparaît avec le compte (on delete cascade).

create table if not exists public.photos_scelles (
  id bigint generated always as identity primary key,
  pid integer not null check (pid > 0),                     -- le produit (data/sealed.json, numéro Cardmarket)
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  photo text not null check (photo ~ '^[0-9a-f-]{36}/[a-z0-9-]{6,60}\.jpg$'),   -- <son id>/<nom>.jpg dans le stockage « scelles »
  statut text not null default 'attente' check (statut in ('attente', 'ok', 'refusee')),
  cree timestamptz not null default now(),
  decide timestamptz
);
-- une photo par produit et par joueur (en renvoyer une remplace l'ancienne : on efface puis on ajoute)
create unique index if not exists photos_scelles_un on public.photos_scelles (user_id, pid);
create index if not exists photos_scelles_pid on public.photos_scelles (pid) where statut = 'ok';
alter table public.photos_scelles enable row level security;

-- tout le monde voit les photos acceptées ; chacun voit aussi les siennes (en attente ou refusées)
drop policy if exists "photos scelles visibles" on public.photos_scelles;
create policy "photos scelles visibles" on public.photos_scelles for select to anon, authenticated
  using (statut = 'ok' or user_id = (select auth.uid()));
-- on n'ajoute que la sienne, toujours en attente, rangée dans son dossier
drop policy if exists "partager ma photo" on public.photos_scelles;
create policy "partager ma photo" on public.photos_scelles for insert to authenticated
  with check (user_id = (select auth.uid()) and statut = 'attente' and decide is null and split_part(photo, '/', 1) = (select auth.uid())::text);
drop policy if exists "retirer ma photo" on public.photos_scelles;
create policy "retirer ma photo" on public.photos_scelles for delete to authenticated using (user_id = (select auth.uid()));
-- pas de modification par l'appli : le statut ne change que par sc_decider (ci-dessous)

-- ---------- Vérification (comptes de stats_admins) ----------
create or replace function public.sc_a_verifier() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'pid', p.pid, 'photo', p.photo, 'cree', p.cree,
      'deja', (select count(*) from public.photos_scelles o where o.pid = p.pid and o.statut = 'ok')) order by p.cree)
    from public.photos_scelles p where p.statut = 'attente'), '[]'::jsonb);
end $$;
revoke all on function public.sc_a_verifier() from public, anon;
grant execute on function public.sc_a_verifier() to authenticated;

create or replace function public.sc_decider(pid_photo bigint, accepter boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  update public.photos_scelles set statut = case when accepter then 'ok' else 'refusee' end, decide = now() where id = pid_photo;
end $$;
revoke all on function public.sc_decider(bigint, boolean) from public, anon;
grant execute on function public.sc_decider(bigint, boolean) to authenticated;

-- ---------- Stockage « scelles » ----------
-- Lecture publique (les noms sont tirés au hasard), chacun n'écrit que dans son dossier <son id>/, JPEG de 400 Ko au plus.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scelles', 'scelles', true, 409600, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 409600, allowed_mime_types = array['image/jpeg'];
drop policy if exists "scelles mes photos" on storage.objects;
create policy "scelles mes photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'scelles' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "scelles mes photos suppr" on storage.objects;
create policy "scelles mes photos suppr" on storage.objects for delete to authenticated
  using (bucket_id = 'scelles' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- (effacer passe par une lecture de la ligne du fichier : chacun lit les siennes)
drop policy if exists "scelles mes photos lire" on storage.objects;
create policy "scelles mes photos lire" on storage.objects for select to authenticated
  using (bucket_id = 'scelles' and (storage.foldername(name))[1] = (select auth.uid())::text);
