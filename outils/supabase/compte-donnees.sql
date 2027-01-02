-- CallIt! : classeurs, ventes, enchères suivies et choix du membre, d'un appareil à l'autre (02/01/2027, app/synchro.js)
-- À coller dans Supabase → SQL Editor → Run. Peut être relancé sans risque. Ne touche à aucune table existante.
-- Une table à part de collection_items : les applis déjà installées ne la lisent pas.
create table if not exists public.compte_donnees (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, -- « Supprimer mon compte » efface tout
  id text not null check (id ~ '^[cdvep]:[A-Za-z0-9_.:-]{1,90}$'), -- c : classeur, d : sa couverture, v : vente, e : enchère, p : préférences
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 3 * 1048576),
  h text not null default '' check (length(h) <= 40),   -- empreinte du contenu
  m bigint not null default 0,                          -- date de la modification (ms)
  deleted boolean not null default false,
  maj timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.compte_donnees enable row level security;
revoke all on public.compte_donnees from public, anon, authenticated;
grant select, insert, update, delete on public.compte_donnees to authenticated;
drop policy if exists "mes lignes" on public.compte_donnees;
create policy "mes lignes" on public.compte_donnees for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 20 000 lignes et 25 Mo au plus par compte, contrôlés une fois par envoi
create or replace function public.gf_compte_donnees() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); n bigint; o bigint;
begin
  if u is null then return null; end if;
  select count(*), coalesce(sum(pg_column_size(data)), 0) into n, o from public.compte_donnees where user_id = u;
  if n > 20000 or o > 25 * 1048576 then raise exception 'compte trop grand' using errcode = 'P0001'; end if;
  return null;
end $$;
revoke all on function public.gf_compte_donnees() from public, anon, authenticated;
drop trigger if exists gf_compte_donnees on public.compte_donnees;
create trigger gf_compte_donnees after insert or update on public.compte_donnees
  for each statement execute function public.gf_compte_donnees();
