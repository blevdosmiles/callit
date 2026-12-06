-- CallIt! · Quiz sur les cartes (06/12/2026, quiz.js) : classement du « Défi du jour ».
-- À coller dans Supabase → SQL Editor → Run (une seule fois ; le fichier peut être relancé sans casse).
-- Règles :
--   · un score par compte, par jeu et par jour (jour UTC, celui du défi) ; impossible de le changer ensuite ;
--   · le score ne peut pas dépasser le maximum du défi (10 questions, 100 points chacune, le numéro compte double : 1 100) ;
--   · on n'apparaît au classement qu'avec un pseudo du Social (sl_profils), jamais avec son e-mail ;
--   · tout disparaît avec le compte (on delete cascade).
-- Le classement du quiz est à part du rang de grader (décision de Jérémie du 06/12/2026).

create table if not exists public.quiz_scores (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  jeu text not null check (jeu ~ '^[a-z]{2,6}$'),
  jour date not null,
  score int not null check (score between 0 and 1100),
  bonnes int not null check (bonnes between 0 and 10),
  temps_ms int not null check (temps_ms between 0 and 600000),
  cree timestamptz not null default now(),
  primary key (user_id, jeu, jour)
);
alter table public.quiz_scores enable row level security;
revoke all on public.quiz_scores from anon, authenticated;
grant insert (jeu, jour, score, bonnes, temps_ms) on public.quiz_scores to authenticated;
grant select on public.quiz_scores to authenticated;
drop policy if exists "mon score" on public.quiz_scores;
create policy "mon score" on public.quiz_scores for insert to authenticated
  with check (user_id = (select auth.uid()) and jour between current_date - 1 and current_date + 1);
drop policy if exists "mes scores" on public.quiz_scores;
create policy "mes scores" on public.quiz_scores for select to authenticated using (user_id = (select auth.uid()));

-- Classement d'un jour pour un jeu : les 20 premiers (avec pseudo) + ma place si je suis plus bas.
-- À égalité de points, le plus rapide passe devant.
create or replace function public.quiz_classement(p_jeu text, p_jour date)
returns table (rang int, pseudo text, score int, moi boolean)
language sql stable security definer set search_path = '' as $$
  with t as (
    select q.user_id, p.pseudo, q.score,
           (rank() over (order by q.score desc, q.temps_ms asc))::int as rang
    from public.quiz_scores q
    join public.sl_profils p on p.user_id = q.user_id and not p.suspendu
    where q.jeu = p_jeu and q.jour = p_jour
  )
  select t.rang, t.pseudo, t.score, (t.user_id = auth.uid()) as moi
  from t
  where t.rang <= 20 or t.user_id = auth.uid()
  order by t.rang;
$$;
revoke all on function public.quiz_classement(text, date) from public;
grant execute on function public.quiz_classement(text, date) to anon, authenticated;
