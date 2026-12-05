-- CallIt! · Salles : validation des photos avant publication (05/12/2026, fil « Protéger les Graders des photos inappropriées »).
-- Règle : une publication avec photos (carte, analyse, classeur, salle) d'un membre qui n'a pas encore 5 publications validées par
-- l'équipe reste INVISIBLE des autres (cache = true, a_valider = true) jusqu'à la décision. Un membre « de confiance » publie
-- directement, sauf si son téléphone a trouvé la photo douteuse (suspect = true : photo qui ne ressemble pas à la carte, ou tri d'image).
-- Le contrôle du téléphone peut être contourné par quelqu'un de malveillant : il ne sert qu'à ajouter des cas à vérifier,
-- jamais à en retirer pour un compte pas encore de confiance.
-- À lancer dans le SQL Editor Supabase APRÈS salles.sql.

alter table public.sl_posts add column if not exists a_valider boolean not null default false;
alter table public.sl_posts add column if not exists verifie boolean not null default false;
alter table public.sl_posts add column if not exists suspect boolean not null default false;
alter table public.sl_salles add column if not exists a_valider boolean not null default false;
alter table public.sl_salles add column if not exists verifie boolean not null default false;

-- l'auteur voit l'étiquette « En vérification » sur sa propre publication
grant select (a_valider) on public.sl_posts to anon, authenticated;
grant insert (suspect) on public.sl_posts to authenticated;

create or replace function public.sl_confiance(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.sl_posts where user_id = u and verifie) >= 5
     and not exists (select 1 from public.sl_profils where user_id = u and suspendu);
$$;
revoke all on function public.sl_confiance(uuid) from public, anon;

create or replace function public.sl_avant_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare photos boolean;
begin
  photos := new.kind = 'salle' or case when jsonb_typeof(new.carte->'photos') = 'array' then jsonb_array_length(new.carte->'photos') else 0 end > 0;
  new.verifie := false; new.a_valider := false;
  if photos and (new.suspect or not public.sl_confiance(new.user_id)) then
    new.cache := true; new.a_valider := true;
  end if;
  return new;
end $$;
drop trigger if exists sl_avant_post on public.sl_posts;
create trigger sl_avant_post before insert on public.sl_posts for each row execute function public.sl_avant_post();

-- une salle : la vignette (capture) est une image envoyée par le téléphone
create or replace function public.sl_avant_salle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.vignette is distinct from old.vignette then
    new.verifie := false; new.a_valider := false;
    if new.vignette is not null and not public.sl_confiance(new.user_id) then new.cache := true; new.a_valider := true; end if;
  end if;
  return new;
end $$;
drop trigger if exists sl_avant_salle on public.sl_salles;
create trigger sl_avant_salle before insert or update on public.sl_salles for each row execute function public.sl_avant_salle();

-- file « À valider » pour l'équipe
create or replace function public.sl_a_valider() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  return coalesce((select jsonb_agg(x order by x->>'cree') from (
    select jsonb_build_object('cible', 'post', 'cible_id', p.id::text, 'cree', p.cree, 'suspect', p.suspect, 'auteur', p.user_id, 'pseudo', pr.pseudo,
      'contenu', jsonb_build_object('texte', p.texte, 'carte', p.carte, 'cache', true, 'auteur', p.user_id, 'pseudo', pr.pseudo,
        'vignette', (select s.vignette from public.sl_salles s where s.user_id = p.user_id and p.kind = 'salle'))) x
    from public.sl_posts p left join public.sl_profils pr on pr.user_id = p.user_id where p.a_valider order by p.cree limit 100) t), '[]'::jsonb);
end $$;
revoke all on function public.sl_a_valider() from public, anon;
grant execute on function public.sl_a_valider() to authenticated;

-- décision : 'garder' d'un post à valider le publie et compte pour la confiance
create or replace function public.sl_moderer(c text, cid text, action text) returns void
language plpgsql security definer set search_path = '' as $$
declare auteur uuid;
begin
  if not exists (select 1 from public.stats_admins where user_id = auth.uid()) then raise exception 'interdit'; end if;
  if c = 'post' then select user_id into auteur from public.sl_posts where id::text = cid;
  elsif c = 'commentaire' then select user_id into auteur from public.sl_commentaires where id::text = cid;
  elsif c = 'salle' then auteur := cid::uuid;
  elsif c = 'profil' then auteur := cid::uuid; end if;
  if action = 'garder' then
    if c = 'post' then
      update public.sl_posts set cache = false, a_valider = false, verifie = true where id::text = cid;
      update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id = auteur and exists (select 1 from public.sl_posts where id::text = cid and kind = 'salle');
    elsif c = 'commentaire' then update public.sl_commentaires set cache = false where id::text = cid;
    elsif c = 'salle' then update public.sl_salles set cache = false, a_valider = false, verifie = true where user_id::text = cid; end if;
  elsif action in ('retirer', 'suspendre') then
    if c = 'post' then delete from public.sl_posts where id::text = cid;
    elsif c = 'commentaire' then delete from public.sl_commentaires where id::text = cid;
    elsif c = 'salle' then delete from public.sl_salles where user_id::text = cid; delete from public.sl_posts where user_id::text = cid and kind = 'salle'; end if;
    if action = 'suspendre' and auteur is not null then update public.sl_profils set suspendu = true where user_id = auteur; end if;
  else raise exception 'action inconnue'; end if;
  update public.sl_signalements set traite = true where cible = c and cible_id = cid;
end $$;
revoke all on function public.sl_moderer(text, text, text) from public, anon;
grant execute on function public.sl_moderer(text, text, text) to authenticated;
