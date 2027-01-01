-- Ménage de la nuit (31/12/2026) : efface ce que la page de confidentialité (outils/confidentialite/) promet d'effacer au bout
-- d'un temps. À coller une fois dans Supabase → SQL Editor → Run. On peut le relancer sans risque ; il ne reprend aucune fonction
-- des autres fichiers : garde-fous-3.sql n'a pas à repasser après lui.
--
-- Appelé une fois par jour par le serveur du site (cloudflare/menage.js), et par personne d'autre :
--   messages « Nous écrire », scans et avis envoyés, gros plans, cartes partagées (scans_partages.sql, à lancer avant) : un an au plus (360 jours : quelques passages peuvent manquer) ;
--   lives annoncés : 30 jours après leur début, avec leurs rappels et leurs signalements ;
--   adresses des testeurs : 30 jours après la sortie publique de l'appli sur leur téléphone. p_android et p_ios : la date de cette
--   sortie, vide tant qu'elle n'a pas eu lieu. La même adresse ouvre les crédits des testeurs (ia_testeurs, la liste du test
--   Android) : elle part avec, sauf si elle teste encore l'appli iPhone.
-- Rend le nombre de lignes parties, par genre. Voir ce qui partirait sans rien effacer :
--   begin; select public.menage_donnees(); rollback;

create or replace function public.menage_donnees(p_android date default null, p_ios date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare an timestamptz := now() - interval '360 days'; android boolean := coalesce(current_date >= p_android + 30, false); ios boolean := coalesce(current_date >= p_ios + 30, false);
  messages integer; scans integer; plans integer; passes integer; inscrits text[]; offerts integer; partages integer;
begin
  delete from public.aide_messages where cree < an; get diagnostics messages = row_count;
  delete from public.aide_fils f where f.cree < an and not exists (select 1 from public.aide_messages m where m.fil = f.id);
  delete from public.retours where created_at < an; get diagnostics scans = row_count;
  delete from public.exemples_defauts where created_at < an; get diagnostics plans = row_count;
  delete from public.scans_partages where created_at < an; get diagnostics partages = row_count;
  delete from public.lives where debut < now() - interval '30 days'; get diagnostics passes = row_count;
  with partis as (delete from public.testeurs where (plateforme = 'android' and android) or (plateforme = 'ios' and ios) returning lower(email) as e)
    select coalesce(array_agg(e), '{}') into inscrits from partis;
  delete from public.ia_testeurs i where (android or lower(i.email) = any (inscrits))
    and not exists (select 1 from public.testeurs t where lower(t.email) = lower(i.email));
  get diagnostics offerts = row_count;
  return jsonb_build_object('messages', messages, 'retours', scans, 'gros_plans', plans, 'scans_partages', partages, 'lives', passes, 'testeurs', cardinality(inscrits), 'ia_testeurs', offerts);
end $$;
revoke all on function public.menage_donnees(date, date) from public, anon, authenticated;
grant execute on function public.menage_donnees(date, date) to service_role;
