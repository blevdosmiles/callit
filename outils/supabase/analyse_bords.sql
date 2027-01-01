-- CallIt! · Une lecture de plus par face pour l'Analyse : les bords, lus à part (1/1/2027).
-- À coller dans Supabase → SQL Editor → Run, AVANT de mettre en ligne la question des bords (live.js, bords30Lire). Se relance sans
-- risque, et à relancer après analyse_unique.sql ou garde-fous-2.sql : il retouche les mêmes fonctions.
--
-- Une analyse payée donne un « ticket » à l'appli, avec un nombre de lectures : 2 par face et 1 par photo en plus jusqu'ici, 3 par face
-- maintenant (la face, ses bords, et la surface agrandie d'une annonce ou un détail partagé). Sans ce fichier, une analyse simple
-- passe encore (2 par face, tout juste), une annonce eBay non : « Analyse interrompue ».
-- Ne change ni le prix en crédits d'une analyse, ni la limite du jour. Le relais ne change pas.
-- Revenir en arrière : relancer analyse_unique.sql, garde-fous-2.sql puis credits_illimites.sql.

-- Les fonctions en service sont retouchées sur place : si le passage attendu manque, tout s'arrête et rien n'est changé.
do $do$
declare f text; d text;
begin
  foreach f in array array['credits_analyse(text, integer, integer)', 'credits_analyse_social(text, integer, integer)'] loop
    d := pg_get_functiondef(('public.' || f)::regprocedure);
    continue when position('faces * 3 + photos' in d) > 0;
    if position('faces * 2 + photos' in d) = 0 then raise exception 'passage introuvable dans %', f; end if;
    execute replace(d, 'faces * 2 + photos', 'faces * 3 + photos');
  end loop;
end $do$;
