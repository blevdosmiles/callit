/* CallIt! · Page de statistiques, réservée au propriétaire. */
'use strict';

/* ---------- Statistiques (réservées au propriétaire) ----------
   Le serveur vérifie lui-même que le compte connecté a le droit (fonction stats_globales, voir outils/supabase/schema.sql).
   Seuls des totaux anonymes arrivent ici : jamais d'e-mail ni « qui possède quoi ». */
let statsAdmin = false, STATS = null, STATS_ACT = null, statsLoading = false, statsErr = '';
async function checkStatsAdmin() {
  try { const { data, error } = await sb.rpc('stats_suis_je_admin'); statsAdmin = !error && data === true; } catch (e) { statsAdmin = false; }
  if (statsAdmin && /^#\/(reglages|stats)/.test(location.hash)) render();
}
async function loadStats() {
  if (statsLoading) return; statsLoading = true; statsErr = '';
  try {
    const [g, a] = await Promise.all([sb.rpc('stats_globales'), sb.rpc('stats_activite').then(r => r, e => ({ error: e })) /* l'objet de supabase n'a pas de .catch : seulement .then */]);
    if (g.error) throw g.error; STATS = g.data;
    // Activité des autres comptes (outils/supabase/stats_activite.sql) : absente tant que le SQL n'est pas lancé
    STATS_ACT = a && !a.error ? a.data : null;
  }
  catch (e) { statsErr = e && e.code === '42501' ? 'refus' : 'reseau'; }
  statsLoading = false; render();
}
function viewStats() {
  const head = `<div class="top">${backBtn()}<h1 class="title">Statistiques</h1></div>`;
  const msg = t => head + `<div class="pad" style="margin-top:8px"><div class="note">${t}</div></div>`;
  if (!acctReady()) return msg('Les comptes ne sont pas encore ouverts.');
  if (!sb) { supa().then(render); return msg('Chargement…'); }
  if (!me) return head + `<div class="pad" style="margin-top:8px"><div class="note">Connecte-toi avec ton adresse e-mail pour voir les chiffres.</div></div>` + accountPanel();
  if (statsErr === 'refus') return msg('Cette page est réservée.');
  if (statsErr) return msg('Chiffres indisponibles pour le moment. <a href="#" data-act="statsreload">Réessayer</a>');
  if (!STATS) { loadStats(); return msg('Chargement des chiffres…'); }
  const X = STATS, n = v => Number(v || 0).toLocaleString(LOCALE);
  const tile = (v, l, sub) => `<div class="panel statt"><div class="num">${n(v)}</div><div class="sub">${l}</div>${sub ? `<div class="small">${sub}</div>` : ''}</div>`;
  const pctOf = (a, b) => b ? Math.round(100 * a / b) + ' % des comptes' : '';
  const cardLine = (r, i) => {
    const c = BYKEY.get(r.key), g = /^(mtg|ygo|op|lor|fab|rb|gun|dg):/.exec(r.key || ''), lab = c ? cardName(c) : (r.key || '');
    const sub = c ? esc(setName(c.set)) + ' · ' + esc(numCode(c)) : g ? esc(GAMES[g[1]].name) : '';
    const inner = `<span class="statrank">${i + 1}</span>${c ? `<span class="thumb">${cimg(c)}</span>` : ''}<span class="mid"><b>${esc(lab)}</b><span>${sub}</span></span><span class="px"><b class="num">${n(r.n)}</b><span class="small">${r.n > 1 ? 'personnes' : 'personne'}</span></span>`;
    return c ? `<a class="line" href="#/carte/${encodeURIComponent(r.key)}">${inner}</a>` : `<div class="line">${inner}</div>`;
  };
  const weeks = X.semaines || [];
  const bars = (k, label) => {
    const max = Math.max(1, ...weeks.map(w => w[k] || 0)), tot = weeks.reduce((a, w) => a + (w[k] || 0), 0);
    const last = weeks.length ? weeks[weeks.length - 1][k] || 0 : 0;
    return `<div class="panel stack" style="gap:8px"><div><b>${label}</b><div class="small">${F('{0} en 12 semaines, dont {1} cette semaine', n(tot), n(last))}</div></div>
      <div class="statbars" role="img" aria-label="${esc(label)} par semaine">${weeks.map(w => { const v = w[k] || 0; return `<span class="statbar" title="Semaine du ${esc(fmtDate(w.s))} : ${n(v)}"><i style="height:${v ? Math.max(4, Math.round(100 * v / max)) : 0}%"></i></span>`; }).join('')}</div>
      <div class="between small"><span>${weeks.length ? fdate(weeks[0].s) : ''}</span><span>cette semaine</span></div></div>`;
  };
  const top = X.top_envies || [], topc = X.top_collection || [];
  return head + `<div class="pad stack" style="gap:6px;margin-top:4px"><div class="small">Chiffres globaux et anonymes, mis à jour à l’ouverture de la page (${esc(new Date(X.maj).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }))}). <a href="#" data-act="statsreload">Actualiser</a></div></div>
  ${statsActivite(n, tile)}
  <div class="sect"><h2 class="h2">Comptes</h2></div>
  <div class="pad statgrid">${tile(X.utilisateurs, 'comptes créés')}${tile(X.actifs_30j, 'connectés ces 30 jours', pctOf(X.actifs_30j, X.utilisateurs))}</div>
  <div class="sect"><h2 class="h2">Envies</h2></div>
  <div class="pad statgrid">${tile(X.envies, 'cartes en envie')}${tile(X.avec_envies, 'comptes avec des envies', pctOf(X.avec_envies, X.utilisateurs))}${tile(X.dossiers, 'dossiers d’envies')}</div>
  <div class="sect"><h2 class="h2">Collections et decks</h2></div>
  <div class="pad statgrid">${tile(X.cartes_total, 'cartes en collection', n(X.cartes_lignes) + ' lignes')}${tile(X.avec_collection, 'collections', pctOf(X.avec_collection, X.utilisateurs))}${tile(X.scelles, 'produits scellés')}${tile(X.decks, 'decks', n(X.avec_decks) + ' comptes')}</div>
  <div class="sect"><h2 class="h2">Dans le temps</h2></div>
  <div class="pad stack" style="gap:10px">${bars('inscrits', 'Nouveaux comptes')}${bars('envies', 'Cartes ajoutées aux envies')}${bars('decks', 'Decks créés')}</div>
  <div class="sect"><h2 class="h2">Cartes les plus demandées</h2><div class="small" style="margin-top:4px">Nombre de comptes qui ont la carte dans leurs envies.</div></div>
  ${top.length ? `<div class="list">${top.map(cardLine).join('')}</div>` : '<div class="pad small">Aucune envie pour le moment.</div>'}
  <div class="sect"><h2 class="h2">Cartes les plus collectionnées</h2></div>
  ${topc.length ? `<div class="list">${topc.map(cardLine).join('')}</div>` : '<div class="pad small">Aucune carte pour le moment.</div>'}`;
}
// Ce que font les autres (ton compte et ceux de stats_admins retirés) : analyses, lectures de carte, nouveaux comptes.
// Les étapes du parcours et les partages anonymes sont dans GoatCounter (événements parcours/… et partage/…).
function statsActivite(n, tile) {
  const A = STATS_ACT;
  if (!A) return `<div class="sect"><h2 class="h2">Activité des visiteurs</h2></div><div class="pad small">Pas encore installée : lance outils/supabase/stats_activite.sql dans Supabase.</div>`;
  const depuis = A.depuis ? new Date(A.depuis).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="sect"><h2 class="h2">Activité des visiteurs</h2><div class="small" style="margin-top:4px">Sans ton compte. ${depuis ? 'Analyses comptées depuis le ' + esc(depuis) + '.' : 'Aucune analyse comptée pour l’instant.'}</div></div>
  <div class="pad statgrid">${tile(A.analyses_jour, 'analyses complètes aujourd’hui', n(A.analyseurs_jour) + (A.analyseurs_jour > 1 ? ' comptes' : ' compte'))}${tile(A.analyses_total, 'analyses complètes en tout', n(A.analyseurs_total) + (A.analyseurs_total > 1 ? ' comptes' : ' compte'))}${tile(A.lectures_jour, 'lectures de carte aujourd’hui', n(A.lectures_total) + ' en tout')}${tile(A.comptes_jour, 'nouveaux comptes aujourd’hui', n(A.comptes_total) + ' en tout')}</div>
  <div class="pad small">Étapes du scan et partages (sans compte aussi) : <a href="https://callit.goatcounter.com" target="_blank" rel="noopener">GoatCounter</a>, lignes « parcours/… » et « partage/… ».</div>`;
}
