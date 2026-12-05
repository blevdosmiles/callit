-- CallIt! · Salles : contrôle automatique des photos et des textes par Sightengine (05/12/2026).
-- Le Worker (cloudflare/moderation.js, toutes les 5 minutes) lit ce qui n'a pas encore été contrôlé (controle est null) avec la clé
-- serveur, interroge Sightengine, puis : rien de douteux = 'ok' (et une photo en attente est publiée), douteux = 'refuse'
-- (reste masqué, suspect = true, visible dans « À valider »). À lancer APRÈS salles-validation.sql.
alter table public.sl_posts add column if not exists controle text check (controle in ('ok', 'refuse'));
alter table public.sl_commentaires add column if not exists controle text check (controle in ('ok', 'refuse'));
alter table public.sl_salles add column if not exists controle text check (controle in ('ok', 'refuse'));
create index if not exists sl_posts_controle on public.sl_posts (cree) where controle is null;
create index if not exists sl_commentaires_controle on public.sl_commentaires (cree) where controle is null;
-- les colonnes ne sont ni lisibles ni modifiables depuis l'appli (aucun grant) : seule la clé serveur y touche
