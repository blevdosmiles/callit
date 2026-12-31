-- J'aime sur les commentaires du Social (29/11/2026). À lancer une fois dans le SQL Editor, après salles.sql.
create table if not exists public.sl_aime_com (
  com_id bigint not null references public.sl_commentaires on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (com_id, user_id)
);
alter table public.sl_aime_com enable row level security;
grant select on public.sl_aime_com to anon, authenticated;
grant insert, delete on public.sl_aime_com to authenticated;
-- (version en service, réservée aux membres : garde-fous-3.sql)
drop policy if exists "aime com visibles" on public.sl_aime_com;
create policy "aime com visibles" on public.sl_aime_com for select to anon, authenticated using (true);
drop policy if exists "aimer com" on public.sl_aime_com;
create policy "aimer com" on public.sl_aime_com for insert to authenticated with check (user_id = (select auth.uid()) and public.sl_peut()
  and exists (select 1 from public.sl_commentaires c where c.id = com_id)); -- seulement un commentaire que je peux voir
drop policy if exists "ne plus aimer com" on public.sl_aime_com;
create policy "ne plus aimer com" on public.sl_aime_com for delete to authenticated using (user_id = (select auth.uid()));
