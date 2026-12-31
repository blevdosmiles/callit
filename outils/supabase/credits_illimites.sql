-- CallIt! · Comptes sans limite d'analyses (31/12/2026).
-- À coller dans Supabase → SQL Editor → Run, APRÈS credits_lecture.sql, analyse_unique.sql et garde-fous-2.sql. Se relance sans
-- risque, et à relancer si l'un d'eux est relancé : il retouche les mêmes fonctions.
--
-- credits_reglages.illimites : la liste de ces comptes, vide au départ. Pour eux :
--   - rien n'est retiré du solde, et la limite du jour (credits_jour_max) ne s'applique pas ;
--   - leurs analyses ne comptent pas dans la limite du jour, qui reste entière pour les membres ;
--   - chaque dépense est toujours notée dans credits_journal, et l'interrupteur « actif » les coupe aussi.
-- Ajouter un compte :  update public.credits_reglages set illimites = illimites || '<identifiant>'::uuid where id = 1;
-- Retirer un compte :  update public.credits_reglages set illimites = array_remove(illimites, '<identifiant>'::uuid) where id = 1;
alter table public.credits_reglages add column if not exists illimites uuid[] not null default '{}';

-- Les fonctions en service sont retouchées sur place : si un passage attendu manque, tout s'arrête et rien n'est changé.
do $do$
declare x record; d text;
begin
  for x in select * from (values
    ('credits_droits(uuid)', $a$'reste', greatest(0, quota - utilise) + bonus,$a$,
      $b$'reste', case when uid = any (g.illimites) then 999999 else greatest(0, quota - utilise) + bonus end, 'illimite', uid = any (g.illimites),$b$),
    ('credits_retirer(uuid, integer, text)', $a$du_mois := least(nb, (d->>'mois_reste')::int);$a$,
      $b$if (d->>'illimite')::boolean then insert into public.credits_journal (user_id, usage, nb) values (uid, usage, nb); return true; end if; du_mois := least(nb, (d->>'mois_reste')::int);$b$),
    ('credits_analyse(text, integer, integer)', 'where jour = current_date;', 'where jour = current_date and user_id <> all (g.illimites);'),
    ('credits_analyse(text, integer, integer)', 'if jour_total + cout > g.credits_jour_max', 'if uid <> all (g.illimites) and jour_total + cout > g.credits_jour_max'),
    ('credits_analyse_social(text, integer, integer)', 'where jour = current_date;', 'where jour = current_date and user_id <> all (g.illimites);'),
    ('credits_analyse_social(text, integer, integer)', 'if jour_total + cout > g.credits_jour_max', 'if uid <> all (g.illimites) and jour_total + cout > g.credits_jour_max'),
    ('ia_lecture(text, integer)', 'where jour = current_date;', 'where jour = current_date and user_id <> all (g.illimites);'),
    ('ia_lecture(text, integer)', 'if jour_total + cout > g.credits_jour_max', 'if uid <> all (g.illimites) and jour_total + cout > g.credits_jour_max'),
    ('ia_consommer()', 'where jour = current_date;', 'where jour = current_date and user_id <> all (g.illimites);'),
    ('ia_consommer()', 'if jour_total + g.cout_live > g.credits_jour_max', 'if uid <> all (g.illimites) and jour_total + g.cout_live > g.credits_jour_max'),
    ('gf_etat()', 'where k.jour = current_date)', 'where k.jour = current_date and k.user_id <> all (g.illimites))')
  ) v (f, avant, apres) loop
    d := pg_get_functiondef(('public.' || x.f)::regprocedure);
    continue when position(x.apres in d) > 0;
    if position(x.avant in d) = 0 then raise exception 'passage introuvable dans %', x.f; end if;
    execute replace(d, x.avant, x.apres);
  end loop;
end $do$;
