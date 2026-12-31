-- 29/11/2026 : exemples pour entraîner le petit modèle de CallIt! (« trieur de marques »).
-- À coller une fois dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
--
-- Une ligne = un gros plan d'une zone de carte + ce qu'une personne a dit dessus
-- (« c'est un défaut : rayure » ou « ce n'en est pas un : cheveu »…).
-- Envoyé SEULEMENT si la personne a coché la case (accord RGPD, version du texte gardée dans consentement).
-- Personne ne relit depuis l'appli : seul le script d'export (clé de service, côté GitHub) lit la table.
-- La personne peut tout effacer : supprimer son compte efface ses lignes (on delete cascade),
-- et un envoi sans compte est rattaché à un numéro d'appareil anonyme (appareil), effaçable sur demande.

create table if not exists public.exemples_defauts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users on delete cascade,
  -- numéro au hasard tiré une fois par appareil (localStorage) : sert à compter « une voix par appareil »
  appareil text not null check (length(appareil) between 8 and 64),
  -- « defaut » ou « pas_defaut »
  verdict text not null check (verdict in ('defaut', 'pas_defaut')),
  -- étiquette, même liste que modele-defauts/etiquettes.json
  etiquette text not null check (etiquette in (
    'rayure', 'pli', 'tache', 'coin_blanchi', 'coin_arrondi', 'bord_blanchi', 'eclat', 'autre',
    'cheveu', 'poussiere', 'reflet', 'dessin', 'pochette', 'doigt')),
  autre text check (autre is null or length(autre) <= 60),
  -- « analyse » = zone repérée par l'Analyse complète ; « ajout » = zone que la personne a ajoutée (l'analyse l'avait ratée) ;
  -- « visiteur » = avis d'un visiteur sur le lien court
  source text not null default 'analyse' check (source in ('analyse', 'ajout', 'visiteur')),
  partie text check (partie is null or partie in ('coins', 'bords', 'surface')),
  face text check (face is null or face in ('recto', 'verso')),
  -- position du centre de la zone, en % de la carte redressée
  x real check (x is null or (x >= 0 and x <= 100)),
  y real check (y is null or (y >= 0 and y <= 100)),
  -- ce que l'analyse avait écrit (niveaux coins/bords/surface/plis), pour mesurer où elle se trompe (« analyse » est un mot réservé de PostgreSQL)
  lecture_ia jsonb check (lecture_ia is null or length(lecture_ia::text) <= 2000),
  carte text check (carte is null or length(carte) <= 80),
  -- identifiant de la photo (empreinte) : plusieurs personnes qui parlent de la même zone de la même photo = concordance
  photo text check (photo is null or length(photo) <= 80),
  -- le gros plan, JPEG carré de 320 px au plus (environ 20 à 40 Ko)
  image text not null check (image like 'data:image/jpeg;base64,%' and length(image) < 160000),
  -- mode de prise de vue : « normal » ou « lampe » (analyse poussée)
  lumiere text check (lumiere is null or lumiere in ('normal', 'lampe')),
  consentement text not null check (length(consentement) between 4 and 40),
  langue text check (length(langue) <= 10),
  -- coché par l'équipe après relecture dans Table Editor : sert de « vérité » pour mesurer le modèle
  verifie boolean not null default false,
  -- coché par l'équipe pour écarter une ligne (photo hors sujet, visage, texte…)
  ecarte boolean not null default false
);
create index if not exists exemples_defauts_photo on public.exemples_defauts (photo);
create index if not exists exemples_defauts_date on public.exemples_defauts (created_at);
alter table public.exemples_defauts enable row level security;
revoke all on public.exemples_defauts from anon, authenticated;
grant insert (appareil, verdict, etiquette, autre, source, partie, face, x, y, lecture_ia, carte, photo, image, lumiere, consentement, langue)
  on public.exemples_defauts to anon, authenticated;
drop policy if exists "envoyer un exemple" on public.exemples_defauts;
create policy "envoyer un exemple" on public.exemples_defauts for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- Bilan pour la page #/stats (réservé au propriétaire, comme les autres stats) :
-- par étiquette, combien de zones l'analyse a montrées et combien les gens ont corrigées.
create or replace function public.stats_exemples_defauts() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stats_admins where user_id = (select auth.uid())) then
    raise exception 'réservé';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from public.exemples_defauts where not ecarte),
    'verifies', (select count(*) from public.exemples_defauts where verifie and not ecarte),
    'appareils', (select count(distinct appareil) from public.exemples_defauts where not ecarte),
    'par_etiquette', coalesce((
      select jsonb_agg(jsonb_build_object('etiquette', etiquette, 'verdict', verdict, 'source', source, 'n', n) order by n desc)
      from (select etiquette, verdict, source, count(*) as n from public.exemples_defauts where not ecarte group by 1, 2, 3) t
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.stats_exemples_defauts() from public, anon;
grant execute on function public.stats_exemples_defauts() to authenticated;
