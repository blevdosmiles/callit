-- Image de profil du Social (04/12/2026) : un morceau de l'image officielle d'une carte, cadré dans le rond.
-- av_img = adresse https de l'image ; av_x, av_y = position en % ; av_z = zoom (1 à 5). À lancer une fois dans le SQL Editor.
alter table public.sl_profils
  add column if not exists av_img text check (av_img is null or (length(av_img) <= 400 and av_img ~ '^https://[a-z0-9.-]+\.[a-z]{2,}/[A-Za-z0-9/_.%~+-]+$')),
  add column if not exists av_x real not null default 50 check (av_x between 0 and 100),
  add column if not exists av_y real not null default 50 check (av_y between 0 and 100),
  add column if not exists av_z real not null default 2 check (av_z between 1 and 5);
grant select (av_img, av_x, av_y, av_z) on public.sl_profils to anon, authenticated;
grant update (av_img, av_x, av_y, av_z) on public.sl_profils to authenticated;
