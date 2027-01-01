/* CallIt! · Analyse complète : l'écran, les défauts, les critères et la note. */
'use strict';

/* Deux parcours (validés le 28/11/2026, maquette apercus/mesurer-ou-analyser) : « Mesurer le centrage » (#/centrage, gratuit, sans
   compte) et « Analyser la carte » (#/analyse : les photos se prennent au Scanner, la page de l'Analyse s'affiche une fois la carte
   lue). CTR.mode est posé à l'arrivée sur l'écran. */
/* Après la mesure (29/11/2026 : « À grader ? » et « Plutôt analyser » côte à côte n'étaient pas clairs) :
   1. le verso s'il manque (le centrage se note sur les deux faces) ; 2. « Et maintenant ? » avec deux choix expliqués ;
   3. les petites actions (partager, collection, contours) en liens discrets. */
/* « Soumettre aux Graders » (29/11/2026 : une case à cocher AVANT l'Analyse complète, pas un bouton de plus) :
   cochée, la publication dans Social (vote « À grader ? ») s'ouvre toute prête dès que l'analyse est finie (CallItSalles). */
const CTR_TRIB = '<svg class="ctr-trib-i" viewBox="2 3 126 74" aria-hidden="true"><g fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 46.5c0-7.5 4.6-11.5 10-11.5s10 4 10 11.5" fill="var(--card-bg)"/><circle cx="30" cy="28" r="5.6" fill="var(--card-bg)"/><path d="M37.5 41 42.5 23"/><rect x="36.5" y="7.5" width="15" height="15.5" rx="2.4" fill="var(--gain)" stroke="var(--gain)" transform="rotate(8 44 15.2)"/><path d="M40.6 15.6l2.6 2.6 4.6-5.4" stroke="#fff" stroke-width="1.9" transform="rotate(8 44 15.2)"/><path d="M90 46.5c0-7.5 4.6-11.5 10-11.5s10 4 10 11.5" fill="var(--card-bg)"/><circle cx="100" cy="28" r="5.6" fill="var(--card-bg)"/><path d="M92.5 41 87.5 24.5"/><rect x="78.5" y="9.5" width="15" height="15.5" rx="2.4" fill="var(--card-bg)" transform="rotate(-8 86 17.2)"/><path d="M83.6 14.8l4.8 4.8M88.4 14.8l-4.8 4.8" transform="rotate(-8 86 17.2)"/><path d="M51 46.5c0-9.4 5.8-14.6 14-14.6s14 5.2 14 14.6" fill="#1d1d22"/><path d="M58.2 33.4 65 43.2l6.8-9.8" fill="var(--card-bg)"/><path d="M63.4 38.6v5.6h3.2v-5.6" fill="#fff" stroke-width="1.1"/><path d="M56.4 39.5v6.4M73.6 39.5v6.4" stroke="#fff" stroke-width="1" opacity=".55"/><circle cx="65" cy="22.5" r="6.4" fill="var(--card-bg)"/><path d="M58.6 21.1c1.6-5.8 11.2-5.8 12.8 0"/><path d="M6 46.5h118" stroke-width="2"/><path d="M9 46.5v25c0 1.6 1.3 2.9 2.9 2.9h106.2c1.6 0 2.9-1.3 2.9-2.9v-25" fill="var(--soft)"/><path d="M16 52.5h26v17H16zM52 52.5h26v17H52zM88 52.5h26v17H88z" stroke-width="1.1" opacity=".55"/><text x="29" y="65.4" text-anchor="middle" fill="var(--gain)" stroke="none" font-family="Fraunces, Georgia, serif" font-weight="700" font-size="12" letter-spacing="-.4">10</text><text x="101" y="65.4" text-anchor="middle" fill="var(--ink)" stroke="none" font-family="Fraunces, Georgia, serif" font-weight="700" font-size="12">8</text><g stroke-width="1.2" transform="translate(13 2)"><path d="M52 53.6v11.2M48.2 65.2h7.6"/><path d="M45.6 55.2h12.8"/><circle cx="52" cy="53.4" r="1" fill="var(--ink)"/><path d="M45.6 55.2l-2.1 5.2M45.6 55.2l2.1 5.2M58.4 55.2l-2.1 5.2M58.4 55.2l2.1 5.2"/><path d="M43.2 60.4h4.8a2.4 2.2 0 0 1-4.8 0zM56 60.4h4.8a2.4 2.2 0 0 1-4.8 0z" fill="var(--gain)" stroke="var(--gain)"/></g></g></svg>';
// Le jury est coché d'avance pour un membre (07/12/2026) ; décoché une fois, il le reste. Sans compte, il est
// proposé décoché : c'est en le cochant qu'on ouvre « Rejoins les Graders ».
const juryCoche = () => S.soumettre === true || (S.soumettre !== false && !!(me || sessionGardee()));
function ctrCaseGraders() {
  if (!window.CallItSalles) return '';
  // Le petit tribunal des Graders (04/12/2026 : « s'en remettre aux Graders », un tribunal qui fait penser au vote)
  return `<label class="ctr-graders ctr-trib">${CTR_TRIB}<span><b>${F('Le jury des Graders')}</b><span class="small">${F('Les membres votent : à grader ou pas ?')}</span></span><input type="checkbox" class="ctr-sw" role="switch" data-act="ctrgraders"${juryCoche() ? ' checked' : ''}></label>`;
}
// Fin de l'analyse. La fenêtre de publication ne s'ouvre d'elle-même que si la personne l'a demandé : jury coché de sa main,
// ou bouton « analyse offerte » de la publication. Jury seulement coché d'avance (07/12/2026 : « c'est quoi cette page
// qui se met toute seule ? ») : un petit message avec « Publier », qui disparaît seul.
function ctrSoumettreApres() {
  if (!window.CallItSalles || CTR.soumis === CTR.img) return;
  const demande = S.soumettre === true || CTR.socialOffert;
  if (!demande && !juryCoche()) return;
  CTR.soumis = CTR.img; CTR.socialOffert = false;
  if (demande) setTimeout(() => CallItSalles.depuisAnalyse(), 700);
  else setTimeout(() => toastAction(F('Montrer cette analyse aux Graders ?'), F('Publier'), () => CallItSalles.depuisAnalyse(), 9000), 700);
}
// Comment le centrage est calculé (30/11/2026 : l'expliquer, et le cas des e-Card / cristal quand c'en est une)
function ctrComment() {
  const ec = CTR.type === 'ecard';
  return `<details class="ctr-seuils ctr-comment"${ec ? ' open' : ''}><summary>${F('Comment le centrage est calculé')}</summary><p class="small">${F('On mesure la bordure de chaque côté, entre le bord de la carte (trait blanc) et le cadre de l’illustration (trait vert). Puis on compare gauche et droite, haut et bas : 50/50, c’est parfaitement centré ; 60/40, un côté a une bordure plus large.')}</p>${ec ? `<p class="small"><b>${F('e-Card / cristal')}</b> · ${F('Sur ces cartes, le cadre est décalé exprès : on compare le haut à la droite et la gauche au bas, comme les sociétés de gradation.')}</p>` : ''}</details>`;
}
function ctrSuite2() {
  const other = CTR.side === 'recto' ? 'verso' : 'recto', o = CTR.faces[other], ro = o && o.L && CTR.okd.has(o.img) && ctrResult(o.L, other);
  const k = CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : '';
  const manque = !ro || ro.bad;
  const etape = manque ? `<div class="ctr-etape ctr-etape-l"><b>${F('Les deux faces comptent')}</b><button class="btn small primary" data-act="ctrside" data-v="${other}">${F(other === 'verso' ? 'Mesurer l’arrière' : 'Mesurer l’avant')}</button></div>` : '';
  const choix = `${agTuile()}<a class="ctr-choix" href="#/analyse${k}"><b>${F('Analyse complète')}</b><span class="small">${F('Coins, bords, surface')}</span><span class="ctr-choix-go" aria-hidden="true">›</span></a>`;
  return `${etape}<div class="ctr-suite ctr-suite-l"><div class="ctr-suite-t">${F('Et maintenant ?')}</div><div class="ctr-choix-g${manque ? ' apres' : ''}">${choix}</div>${ctrCaseGraders()}</div>
  <div class="row ctr-res-liens"><button class="btn small" data-act="ctrshare">${icon('share', 16)} ${F('Partager')}</button>${sauveBtn(' small')}${CTR.key && BYKEY.get(CTR.key) ? `<button class="btn small" data-act="ctradd">${F('Ajouter à ma collection')}</button>` : ''}<button class="linkbtn" data-act="ctredit">${F('Modifier les contours')}</button></div>`;
}
// Changer de face comme si on touchait Recto / Verso (redresse.js écoute ce même bouton pour la photo à caler)
// Sans bouton Recto / Verso à l'écran, on en pose un, caché, le temps du clic : avant, le changement de face était
// sauté et l'analyse repartait sur la mauvaise face (verso retouché, 29/11/2026).
function ctrFace(v) {
  if (v === CTR.side) return;
  // Toujours un bouton à soi (20/12/2026) : celui trouvé dans la page pouvait être celui du résultat d'une analyse, dont le
  // clic ne changeait pas de face (verso ajouté après l'analyse du recto : ses traits n'étaient jamais montrés)
  const b = document.createElement('button'); b.dataset.act = 'ctrside'; b.dataset.v = v; b.hidden = true; app.appendChild(b);
  b.click(); b.remove();
}
// Bords et surface par l'IA (test : visible seulement quand l'IA est activée sur l'appareil)
// Questions à l'IA sur la carte mesurée (abonnement plus tard ; aujourd'hui clé de test)
function ctrAsk() {
  if (!window.CallItIA || !CallItIA.ready() || !CTR.img) return '';
  const chat = CTR.chat && CTR.chat.img === CTR.img ? CTR.chat.msgs : [];
  return `<div class="stack small ctr-ask" style="gap:8px;border-top:1px solid var(--line);padding-top:10px"><b style="font-size:var(--t-m)">✦ ${F('Une question sur ta carte ?')}</b>
  ${chat.map(m => `<div class="ctr-q">${esc(m.q)}</div><div class="ctr-a">${m.a ? esc(m.a) : m.err ? esc(m.err) : F('Réponse en cours…')}</div>`).join('')}
  ${chat.length ? '' : `<div class="chips wrap">${['Tu vois des défauts ?', 'Elle peut avoir 10 ?', 'Ça vaut le coup de la grader ?'].map(q => `<button class="chip" data-act="ctrask" data-q="${esc(F(q))}">${F(q)}</button>`).join('')}</div>`}
  <form class="row" style="gap:6px" data-form="ctrask" autocomplete="off"><input class="fld" id="ctrq" placeholder="${F('Ex. le coin en bas à droite est abîmé ?')}" maxlength="300" style="flex:1"><button class="btn small primary" type="submit">${F('Demander')}</button></form></div>`;
}
function ctrAskSend(q) {
  q = (q || '').trim(); if (!q || !window.CallItIA) return;
  const img = CTR.img; if (!CTR.chat || CTR.chat.img !== img) CTR.chat = { img, msgs: [] };
  const m = { q }; CTR.chat.msgs.push(m); render();
  const sent = CTR.chat.msgs.filter(x => x.a || x === m);
  // L'autre face (si elle a sa photo) part aussi, et le contexte (mesures, résultat de l'Analyse complète) va dans la
  // consigne, pas dans la question : la réponse ne doit ni contredire la note affichée, ni croire que la personne l'a écrit.
  const other = CTR.side === 'recto' ? 'verso' : 'recto', of = CTR.faces[other] || {};
  CallItIA.question(img, sent, ctrAskContexte(), of.img && of.img !== img ? of.img : null).then(r => { if (r.err) m.err = r.err; else m.a = r.a; if (CTR.img === img) render(); });
}
// Ce que l'écran montre déjà : face affichée, centrage des deux faces, et le résultat de l'Analyse complète s'il existe
function ctrAskContexte() {
  const L = [`Face de la carte sur la première photo : ${CTR.side}.`];
  ['recto', 'verso'].forEach(k => { const r = agFace(k); if (r) L.push(`Centrage mesuré au ${k} : gauche/droite ${r.lr}/${100 - r.lr}, haut/bas ${r.tb}/${100 - r.tb}.`); });
  const fx = ctrIaFaces();
  if (fx.length) {
    const N = ctrNote();
    L.push(`Analyse complète déjà affichée : note maximale espérée PSA ${N.hi}${N.lo < N.hi ? `, plutôt ${N.lo} à ${N.hi}` : ''}${N.cond ? `, état ${N.cond}` : ''}.`);
    N.rows.forEach(r => { if (r[2]) L.push(`${r[1]} : ${r[2]}/10, ${r[3]}${r[4] ? ` (${r[4]})` : ''}.`); });
    fx.forEach(({ j, face }) => { const d = (j.defauts || []).filter(Boolean); if (d.length) L.push(`Points relevés au ${face} : ${d.join(' ; ')}.`); });
  } else L.push('L’Analyse complète (coins, bords, surface) n’a pas encore été faite.');
  return L.join('\n');
}
/* Analyse complète : les faces photographiées qui en ont besoin (recto + verso = une seule analyse, un seul quota). Une face est lue
   si elle n'a pas encore de réponse, si des photos en plus l'accompagnent, ou si ses bords (traits blancs) ont bougé depuis : la
   lecture se fait sur la carte recadrée par eux. Pendant l'attente, l'écran de la table lumineuse (attente-analyse.js).
   Une réponse déjà bonne reste à l'écran pendant qu'on la refait, et y reste si la nouvelle échoue (31/12/2026).
   o (facultatif, « Scanner une carte ») : o.gros = { recto: [photos], verso: [photos] }, les détails pris de près, lus avec
   leur face ; o.lum, pareil, les photos sous la lampe (2 au plus par face, recalées par lumiere.js) ; o.fin(job, réponse)
   après la lecture de chaque face.
   Photos ajoutées à une carte déjà analysée (1/1/2027, lumiere.js) : une photo déjà lue avec sa face porte « lu » ({ url, lu }). Sa lecture
   est gardée (CallItIA.bords, option avant), seules les nouvelles sont lues et payées, 10 crédits chacune comme avant l'analyse.
   o.oubli[face] : une photo déjà lue a été retirée, la face est relue sans sa première lecture. o.pret() : c'est payé, la lecture
   commence ; o.refus() : rien n'est parti ; o.fini(ratées) : tout est lu. Une face qui n'a que ses traits de changés attend une analyse
   complète. */
async function ctrIaRun(o) {
  const gros = f => (o && o.gros && o.gros[f]) || [], lum = f => (o && o.lum && o.lum[f]) || [], neuves = f => [...gros(f), ...lum(f)].filter(x => !(x && x.lu));
  const plus = f => { const x = {}; if (gros(f).length) x.gros = gros(f); if (lum(f).length) x.lum = lum(f); return Object.keys(x).length ? x : undefined; };
  const oubli = j => !!(o && o.oubli && o.oubli[j.f]), non = () => { if (o && o.refus) o.refus(); };
  if (!window.CallItIA || !CTR.img) { non(); return; }
  const side = CTR.side, other = side === 'recto' ? 'verso' : 'recto', of = CTR.faces[other] || {}, A = window.CallItAttente;
  const faces = [{ f: side, img: CTR.img, L: CTR.L }]; if (of.img && of.img !== CTR.img) faces.push({ f: other, img: of.img, L: of.L });
  faces.forEach(j => { j.avant = ctrLue(j.f) ? ctrLecture(j.img) : null; });
  const jobs = faces.filter(j => neuves(j.f).length || !j.avant || oubli(j) || (j.avant.L && !CallItIA.memesBords(j.avant.L, j.L)));
  const put = (img, v) => { if (CTR.img === img) CTR.ia = v; else for (const k of ['recto', 'verso']) if (CTR.faces[k] && CTR.faces[k].img === img) CTR.faces[k].ia = v; };
  let souci = ''; // la lecture d'une face a échoué : pourquoi
  const garde = (j, r) => {
    if (!(r && r.j && !r.err && r.j.visible !== false)) {
      r = { err: souci = (r && r.err) || F('La photo ne montre pas assez bien la carte : reprends-la de près, nette et bien éclairée.') };
      if (j.avant) return r;
    }
    const vus = () => (ctrIaFaces(true).find(x => x.img === j.img) || {}).j, av = j.avant && vus(); // les défauts montrés jusque-là
    (CTR.iaAll = CTR.iaAll || {})[j.img] = { img: j.img, L: j.L && j.L.slice(), ...r, ...(lum(j.f).length ? { lampe: 1 } : {}) }; put(j.img, { img: j.img, ...r });
    if (av && window.CallItDefauts) CallItDefauts.suivre(j.img, av, vus()); // les corrections de la personne suivent leur défaut
    return r;
  };
  // « Ma carte » écrit l'erreur elle-même, tant qu'elle n'a rien d'autre à montrer
  const dire = () => { if (souci && (ctrIaFaces().length || parseHash().parts[0] !== 'ma-carte')) toast(souci); };
  // Relance après un échec : l'ancienne erreur s'efface, sinon « Ma carte » croyait l'analyse déjà finie et n'ouvrait plus
  // la page de l'Analyse complète à la fin (28/12/2026)
  jobs.forEach(j => { if (!j.avant && (CTR.iaAll || {})[j.img]) { delete CTR.iaAll[j.img]; put(j.img, null); } });
  const attend = jobs.find(j => j.f === side && !j.avant); if (attend) { put(attend.img, { img: attend.img, wait: true }); render(); }
  // Même photo et mêmes bords qu'une analyse déjà faite sur cet appareil : sa réponse revient telle quelle, sans
  // relancer l'IA ni compter une analyse (CallItIA.dejaLu, live.js). Avant, la même photo du Poussifeu donnait 8 au mieux,
  // puis 9 au mieux (28/11/2026). Pour aller plus loin, on ajoute des photos (analyse poussée) ou on change de photo.
  const deja = await Promise.all(jobs.map(j => CallItIA.dejaLu && !plus(j.f) ? CallItIA.dejaLu(j.img, j.f, j.L, finitionIA(CTR.key && BYKEY.get(CTR.key), j.f)) : null));
  jobs.forEach((j, i) => { if (deja[i]) garde(j, deja[i]); });
  let todo = jobs.filter((j, i) => !deja[i]);
  if (!todo.length) { render(); ctrGarde(); toast(F('Photo déjà analysée : même résultat qu’avant')); non(); ctrSoumettreApres(); return; }
  const photos = new Set(todo.flatMap(j => neuves(j.f).map(x => x && typeof x === 'object' ? x.url : x))).size; // un détail envoyé avec les deux faces ne compte qu'une fois
  const details = photos > 0 && todo.every(j => j.avant); // seulement des photos en plus, sur des faces déjà lues
  if (details) todo = todo.filter(j => neuves(j.f).length || oubli(j));
  if (A) A.ouvrir({ devant: details ? todo[0].f : side, faces: Object.fromEntries(faces.map(j => [j.f, { img: j.img, L: j.L }])) });
  // Une face déjà analysée (ou retrouvée telle quelle) : sa réponse compte tout de suite pour l'écran d'attente
  if (A) faces.filter(j => !todo.includes(j)).forEach(j => A.fin(j.img, ctrLecture(j.img)));
  // Crédits (credits.js, 29/11/2026) : l'analyse est payée d'avance (Rapide 10, Précise 80, +10 par photo en plus), une seule
  // fois pour recto + verso ; le ticket reçu accompagne ses appels au relais. Avec la clé de l'appareil, rien n'est compté.
  // Analyse offerte pour une publication dès que le jury est coché, même coché d'avance (07/12/2026 : « on peut offrir au début, ça
  // permet de faire du contenu »). Le serveur garde la limite de 3 par jour et par membre.
  if (CallItIA.verifie) await CallItIA.verifie(); // clé de l'appareil refusée : l'analyse passe par le compte
  const quota = window.CallItCredits ? CallItCredits.analyse(details ? CallItCredits.details(photos) : { mode: CallItIA.mode ? CallItIA.mode() : 'rapide', photos, faces: todo.length, social: !!(o && o.social) || juryCoche() }).catch(() => ({ ok: false, raison: 'reseau' })) : Promise.resolve({ ok: true });
  quota.then(async q => {
    if (A && A.parti) await A.parti(); // les photos se préparent une fois la carte posée (23/12/2026)
    // Panne connue du service : rien n'a été payé, et le message reste sous « Coins, bords et surface » comme pour une lecture ratée
    if (q && q.ok === false && q.raison === 'panne') { todo.forEach(j => garde(j, { err: CallItCredits.refus(q) })); if (A) A.fermer(); non(); render(); dire(); return; }
    if (q && q.ok === false) {
      CTR.socialOffert = false; if (todo.includes(attend)) put(attend.img, null); if (A) A.fermer(); non(); render();
      if (q.raison === 'connexion') demandeCompte({ pour: F('Pour lancer l’analyse complète.'), retour: '#/centrage', apres: () => ctrIaRun(o) }); else toast(CallItCredits.refus(q));
      return;
    }
    // Analyse échouée (compte, panne, réseau) : on ne propose pas de la publier, et la proposition reste entière pour le prochain
    // essai. Avant, « Montrer cette analyse aux Graders ? » sortait sous le message d'erreur, puis plus jamais (29/12/2026)
    let restent = todo.length, lues = 0; if (o && o.pret) o.pret();
    const avant = j => j.avant && plus(j.f) && !oubli(j) ? { avant: j.avant.j } : null;
    todo.forEach(j => CallItIA.bords(j.img, j.f, j.L, Object.assign({ carte: finitionIA(CTR.key && BYKEY.get(CTR.key), j.f), ref: refIA(CTR.key && BYKEY.get(CTR.key), j.f) }, plus(j.f), avant(j))).then(r0 => { const r = garde(j, r0); if (!r.err) lues++; if (o && o.fin) o.fin(j, r); if (A) A.fin(j.img, r); if (A && A.apres) A.apres(render); else render(); })
      .finally(() => {
        if (--restent) return;
        if (CallItIA.ticket) CallItIA.ticket(null); if (lues) ctrGarde();
        if (o && o.fini) { o.fini(todo.length - lues); return; } // photos en plus : la carte a déjà passé la suite, et lumiere.js dit ce qui a raté
        if (lues) { if (window.CallItDepart) CallItDepart.marque('mesure'); ctrSoumettreApres(); } dire(); if (window.CallItEtape) CallItEtape(lues ? 'parcours/5-analyse-finie' : 'parcours/5-analyse-echec');
      }));
  });
}
/* La page de l'Analyse (validée le 28/11/2026, maquette apercus/resultat-court) : Recto/Verso, le bloc Analyse complète tel quel,
   puis tout le reste replié sur 3 lignes. */
// Garde ouvertes les lignes repliées que la personne a ouvertes (la page est redessinée à chaque changement). Notées dès le toucher :
// « toggle » arrive un instant après, et une page redessinée entre les deux refermait la ligne (31/12/2026)
const ctrPliNote = (d, ouvert) => { CTR.plis = CTR.plis || new Set(); CTR.plis[ouvert ? 'add' : 'delete'](d.dataset.pli); };
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.ctr-pli')) ctrPliNote(d, d.open); }, true);
document.addEventListener('click', e => { const s = e.target.closest && e.target.closest('details.ctr-pli > summary'); if (s) ctrPliNote(s.parentNode, !s.parentNode.open); }, true);
/* Ouverture douce des lignes repliées (16/12/2026 : « l'ouverture est brusque » sur « Où faire grader ») :
   la hauteur s'ouvre ou se referme en continu, le contenu glisse un peu en apparaissant. Tout en Web Animations, pour que
   ça marche aussi là où ::details-content n'existe pas (exclu dans ecrans-relief.css pour .ctr-pli). */
document.addEventListener('click', e => {
  const sm = e.target.closest && e.target.closest('details.ctr-pli > summary'); if (!sm) return;
  const d = sm.parentElement, inn = d.querySelector('.ctr-pli-in');
  if (!inn || !inn.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  e.preventDefault(); if (d._anim) return;
  const ouvre = !d.open, EZ = 'cubic-bezier(.22,.8,.24,1)';
  if (ouvre) d.open = true;
  const h = inn.offsetHeight, pb = getComputedStyle(inn).paddingBottom; inn.style.overflow = 'hidden';
  const k = ouvre ? [{ height: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(-8px)' }, { height: h + 'px', paddingBottom: pb, opacity: 1, transform: 'none' }]
    : [{ height: h + 'px', paddingBottom: pb, opacity: 1, transform: 'none' }, { height: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(-8px)' }];
  d.classList.toggle('pli-ferme', !ouvre);
  d._anim = inn.animate(k, { duration: ouvre ? 380 : 280, easing: EZ });
  d._anim.onfinish = d._anim.oncancel = () => { d._anim = null; inn.style.overflow = ''; if (!ouvre) { d.open = false; d.classList.remove('pli-ferme'); } };
});
// La face affichée est lue : sa page s'ouvre, même sans compte ou sans crédits. Depuis « Mesurer le centrage », ses traits sont d'abord à valider
const ctrCourt = (res, okd) => ctrLue(CTR.side) && (CTR.mode === 'analyser' || !!(okd && res && !res.bad));
function ctrPli(k, titre, hint, corps) {
  const open = CTR.plis && CTR.plis.has(k);
  return `<details class="ctr-pli" data-pli="${k}"${open ? ' open' : ''}><summary><span>${titre}</span><span class="ctr-pli-hint">${hint || ''}<b aria-hidden="true">›</b></span></summary><div class="ctr-pli-in stack">${corps}</div></details>`;
}
// Seuils officiels pour un 10, en tableau : repliés sur téléphone, ouverts à côté de l'image sur ordinateur
function ctrSeuils() {
  const r = v => `${v}/${100 - v}`, sport = typeof CTR.key === 'string' && CTR.key.startsWith('sport:');
  const T = [['PSA', ...PSA_CTR[0].slice(1)], ['CGC', 55, 75], ['BGS', ...BGS_CTR[0].slice(1)], ['TAG', TAG_CTR[0][1], TAG_CTR[0][sport ? 3 : 2]], ['PCA', ...PCA_CTR]];
  return `<details class="ctr-seuils-l"${matchMedia('(min-width: 700px)').matches ? ' open' : ''}><summary class="ctr-act"><span class="ctr-act-t"><b>${F('Seuils officiels pour un 10')}</b></span><span class="ctr-act-f" aria-hidden="true">›</span></summary><table><thead><tr><td></td><th>${F('Avant')}</th><th>${F('Arrière')}</th></tr></thead><tbody>${T.map(([n, a, b]) => `<tr><th data-noi18n>${n}</th><td>${r(a)}</td><td>${r(b)}</td></tr>`).join('')}</tbody></table></details>`;
}
function viewCentrageCourt(c, sc, res) {
  // Une face pas lue (sans photo, ou lecture ratée) se complète au Scanner (ctrajoute)
  const face = (k, l) => `<button data-act="${ctrLue(k) ? 'ctrside' : 'ctrajoute'}" data-v="${k}" aria-pressed="${CTR.side === k}">${F(l)}${(k === CTR.side ? CTR.L : (CTR.faces[k] || {}).L) ? ' ✓' : ''}</button>`;
  // Le centrage (validé sur maquette le 31/12/2026) : la même image de résultat que « Ton centrage » (Scanner) et « Mesurer le
  // centrage », puis de quoi l'ajuster sur l'écran des traits (centrage-verifier.js)
  const ligne = (attrs, t) => `<button type="button" class="ctr-act" ${attrs}><span class="ctr-act-t"><b>${t}</b></span><span class="ctr-act-f" aria-hidden="true">›</span></button>`;
  const mes = `<div class="vc-deux">${ctrImageResultat(true)}<div class="stack">${ctrRef()}<div class="ctr-act-l">${ligne('data-vc="ajuster"', F('Ajuster le centrage'))}${CTR.key && BYKEY.get(CTR.key) ? ligne('data-act="ctradd"', F('Ajouter à ma collection')) : ''}${ctrSeuils()}</div></div></div>`;
  const question = ctrAsk();
  const autre = `${ctrType(true)}<div class="row" style="gap:8px;flex-wrap:wrap"><label class="btn small primary">${icon('camera', 16)} ${F('Prendre une photo')}<input type="file" accept="image/*" capture="environment" class="sr" data-scautre></label><label class="btn small">${F('Choisir dans la galerie')}<input type="file" accept="image/*" class="sr" data-scautre></label></div>`;
  return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Analyser la carte')}</h1><button class="iconbtn" data-act="ctrshare" aria-label="${esc(tr('Partager'))}">${icon('share')}</button></div>
  <div class="pad stack" style="gap:12px">
    ${c ? `<div class="small">${esc(cardName(c))} · ${esc(setName(c.set))} · ${esc(numCode(c))}</div>` : sc ? `<div class="small">${esc([sc.name, sc.sub].filter(Boolean).join(' · '))}</div>` : ''}
    <div class="face" role="group" aria-label="${F('Face de la carte')}" style="align-self:flex-start">${face('recto', 'Avant')}${face('verso', 'Arrière')}</div>
    ${ctrIa()}
    <div class="stack" style="gap:8px">
      ${ctrPli('centrage', F('Centrage'), res && !res.bad ? `${res.lr}/${100 - res.lr} · ${res.tb}/${100 - res.tb}` : '', mes)}
      ${question ? ctrPli('question', F('Poser une question sur ta carte'), '', question) : ''}
      ${ctrPli('autre', F('Autre photo'), '', autre)}
    </div>
  </div>${tabs('')}`;
}
// Le bloc « Analyse CallIt! » d'une carte lue
function ctrIa() {
  const { j } = ctrLecture(CTR.img), S2 = x => typeof x === 'string' ? x.trim() : '';
  // Défauts des deux faces lues (avant le 28/11/2026 : seulement la face affichée, et le pli du recto manquait vu du verso)
  const fx = ctrIaFaces(), def = fx.map(({ j: jf, face }) => { const l = Array.isArray(jf.defauts) ? jf.defauts.map(S2).filter(Boolean) : [];
    return !l.length ? '' : fx.length > 1 ? F(face === 'recto' ? 'Avant : {0}' : 'Arrière : {0}', l.join(', ')) : l.join(', '); }).filter(Boolean);
  const N = ctrNote(), tag = t => `<span class="ctr-tag ${t}">${F({ m: 'mesuré', e: 'estimé', v: 'à vérifier', c: 'corrigé par toi' }[t])}</span>`;
  /* Présentation validée le 28/11/2026 (maquette apercus/analyse-reorganisee) : la note et l'état en haut à côté de
     la carte, un critère par ligne (le détail en touchant la ligne), les explications repliées dans « Comment c'est calculé ».
     L'image partagée et la page du lien court gardent la présentation v25. */
  const PI = ctrPsaInfo(N, fx);
  /* Les lignes, leurs mots et leurs couleurs sont celles de « Vérifier une annonce » (AE.cases, annonce-etat.js) : un seul compte rendu
     partout (29/12/2026). La phrase courte et les défauts entourés sont dans le détail de la ligne. */
  const AE = CallItAnnonceEtat, dn = ctrCentre10(agFace('recto'), agFace('verso')), partout = fx.some(x => x.j.raye_partout);
  const ctr = dn && AE.centre([['recto', agFace('recto')], ['verso', agFace('verso')]].filter(([, r]) => r).map(([face, r]) => ({ face, lr: r.lr, tb: r.tb, ec: r.ecard })));
  const rows = AE.cases(N.rows.map(([k, lab, sc, word, txt, t]) => { const zk = k === 'ctr' ? [] : AE.zones(ctrFacesZ(fx), k), rien = k !== 'ctr' && sc >= 9 && !zk.length && !(k === 'surface' && partout);
    const mot = sc == null ? F(word) : k === 'ctr' ? ctr.mot : rien ? F('Rien de visible') : AE.mot(k, sc, zk, partout);
    const dit = PI.lignes[k] ? esc(PI.lignes[k].charAt(0).toUpperCase() + PI.lignes[k].slice(1)) : '', parDef = zk.some(z => z.q); // chaque défaut a sa phrase : la phrase de la ligne ne se répète pas
    return { k, lab: F(lab), mot, cls: sc == null ? 'pv' : AE.teinte(sc), n: sc, det: k === 'ctr' ? ctr.det : `${tag(t)}<span>${parDef || !txt ? dit : esc(txt)}</span>${ctrZooms(zk, (z, i) => `data-act="ctrzv" data-k="${k}" data-i="${i}"`)}` }; }));
  // La note CallIt!, tirée des 4 notes par la même règle que pour une annonce ; la note PSA possible reste à côté
  const n4 = Object.fromEntries(N.rows.map(x => [x[0] === 'ctr' ? 'centrage' : x[0], x[2]])), nC0 = fx.length ? AE.finale(n4) : null, nC = nC0 == null ? null : Math.min(nC0, N.une ? CTR_UNE_FACE : 10);
  const cc = N.cond, ce = N.etat, ccl = cc ? (['MT', 'NM'].includes(ce.k2) ? 'gain' : ['EX', 'GD'].includes(ce.k2) ? 'mid' : 'loss') : '';
  const same = N.hi >= 10 && !N.bl ? F('Même note chez toutes les sociétés, sauf Beckett (BGS) où un 10 PSA correspond à un 9,5.') : F('Même note chez toutes les sociétés : PSA, BGS, CGC, TAG, PCA, CCC, Collect Aura et GRAAD.');
  const sub = `${N.bl ? F('Black Label possible chez Beckett (BGS)') + ', ' : ''}${N.lo < N.hi ? F('plutôt {0} à {1}', N.lo, N.hi) : F(N.by === 'face' ? 'une seule face vue' : N.by === 'etat' || N.by === 'ctr' ? 'au mieux' : 'centrage seul : coins, bords et surface pas lus')}${ctrIaFaces().some(x => x && x.j && x.j.mk === true) ? ' · MK' : ''}`; // la raison est dans l'avis CallIt! (14/12/2026) ; MK = écriture ou encre (20/12/2026)
  return `<div class="ctr-full"><b style="font-size:var(--t-m)">${F('Analyse {0}', logo(17))}</b>
  <div class="ctr-hero"><div class="ctr-hero-bg" aria-hidden="true"></div><span class="ctr-hero-c"><button type="button" class="ctr-hero-img" data-act="ctrcarte" aria-label="${F('Agrandir')}"><img src="${esc(ctrSrc(CTR.img))}" alt=""></button></span><div><div class="small" title="${F('Note maximale espérée')}">${nC == null ? 'PSA' : F('Note {0}', logo(14))}</div><div class="ctr-big"><b>${nC == null ? N.hi : nC.toLocaleString(LOCALE)}</b><span class="small">${nC == null ? sub : AE.psaTxt(N) + (N.by === 'face' ? ' · ' + F('une seule face vue') : '') + (fx.some(x => x.j.mk === true) ? ' · MK' : '')}</span></div>${cc ? `<span class="ctr-etat ${ccl}">${F('État')} <b>${etatsH(ce)}</b> ${ce.k === ce.k2 && UI !== 'en' ? F(CTR_COND_FR[ce.k]) : ctrEtatNom(ce, UI === 'en' ? 'en' : UI === 'fr' ? 'fr' : 'x', F)}</span>` : ''}${ctrCorrHero(N)}</div></div>
  ${ctr3d()}
  <div class="ae">${rows}</div>
  ${ctrGrader(N, fx)}
  ${ctrActions(ce && ce.k2)}
  <button class="linkbtn ctr-avis" data-act="ctravis">${F('Donner mon avis')}</button>
  <details class="ctr-calc"><summary><span>${F('Comment c’est calculé')}</span><span class="ctr-chev" aria-hidden="true">›</span></summary><div class="stack" style="gap:8px">
  <div class="small">${F('Centrage mesuré sur tes contours. Coins, bords et surface estimés sur photo, fiabilité : {0}. La surface se voit mal en photo. Les quatre notes sur 10 suivent la grille de Beckett. Les sociétés ne sont pas toutes aussi sévères : la note réelle peut varier d’un point.', esc(F(S2(j.fiabilite) || 'faible')))}</div>
  ${(() => { const f = Object.values(CTR.iaAll || {}).some(r => r && r.carte) && finitionCarte(BYKEY.get(CTR.key)); /* seulement si l'analyse a vraiment reçu la finition */ return f ? `<div class="small">${F(f.cristal ? 'Carte reconnue : {0}, carte « Cristal ». L’analyse sait que son holo cristal (cadre compris) n’est pas un défaut.' : f.texture ? 'Carte reconnue : {0}. L’analyse sait que sa surface texturée n’est pas un défaut.' : f.holo ? 'Carte reconnue : {0}. L’analyse sait que son holo n’est pas un défaut.' : 'Carte reconnue : {0}. L’analyse sait que ses bordures gauche et bas sont plus larges par design.', esc(f.nom + ' · ' + f.set))}</div>` : ''; })()}
  ${N.etat ? `<div class="small">${F('État : la grille Cardmarket, jamais meilleur que les coins, les bords et la surface. Deux états ({0}) : la carte est entre les deux. L’{1} de Cardmarket correspond à peu près au « LP » des groupes américains.', etatsH({ k: 'NM', k2: 'EX' }), etatH('EX'))}</div>` : ''}
  ${def.length ? `<div class="small"><b>${F('Défauts')}</b> ${esc(def.join(' · '))}</div>` : ''}
  <div class="small">${same}</div><details class="ctr-grids"><summary>${F('Leurs grilles en bref')}</summary><div class="ctr-grid">${CTR_GRIDS.map(([n, t, u]) => `<b>${n}</b><span>${F(t)} <a href="${u}" target="_blank" rel="noopener">${F('Grille officielle')}</a></span>`).join('')}</div><div class="small" style="color:var(--muted)">${F('Les notes au-dessus du 10 Gem Mint (Pristine, Black Label, 10+) dépendent de détails invisibles sur une photo : CallIt! ne les promet pas.')}</div></details></div></details></div>`;
}
/* Avis CallIt! (« Avis du grader » au départ ; 13/12/2026 : « en plus de la note, une réponse en tant que grader : la surface ne semble pas très
   propre, on dirait un poil ou une rayure, à confirmer avec d'autres angles et photos, et la personne peut choisir d'en
   rajouter »). Écrit à partir de la lecture déjà faite, sans nouvelle demande à l'IA : même lecture = même avis. Le bouton
   mène à l'Analyse poussée (lampe sur le côté, gros plans) seulement s'il reste quelque chose à confirmer. */
// Ce que veut dire chaque niveau de défaut (live.js, PSA_PLAF), en mots de la grille PSA
const CTR_PSA_QUOI = {
  plis: { leger: 'un pli léger', net: 'un pli', plusieurs: 'plusieurs plis' },
  coins_niveau: { tres_leger: 'un très léger blanchi sur un ou deux coins', leger: 'des coins légèrement effilochés', effiloches: 'des coins effilochés', debut_arrondi: 'des coins qui commencent à s’arrondir', leg_arrondis: 'des coins légèrement arrondis', arrondis: 'des coins arrondis', tres_abimes: 'des coins très abîmés' },
  bords_niveau: { points: 'quelques points blancs sur les bords', points_nets: 'des points blancs nets sur les bords', encoches: 'de petites encoches sur les bords', eclats: 'des éclats sur les bords', usure_nette: 'des bords nettement usés' },
  surface_niveau: { usure_legere: 'une légère usure de surface', une_rayure: 'une rayure fine', rayures: 'plusieurs rayures légères', eraflures: 'des éraflures' },
  degats: { bosse: 'une bosse', bosses: 'plusieurs bosses', ecriture: 'de l’écriture ou de l’encre', dechirure: 'une petite déchirure', trou: 'un trou', eau: 'un dégât d’eau', dechirure_grande: 'une grande déchirure', manque: 'un morceau ou une couche de papier en moins' },
};
// Mots courts sous chaque critère de la liste (14/12/2026, « plus homogène », sans « PSA x au plus » à chaque ligne)
const CTR_PSA_COURT = {
  plis: { leger: 'Un pli léger', net: 'Un pli', plusieurs: 'Plusieurs plis' },
  coins_niveau: { tres_leger: 'Très léger blanchi sur 1 ou 2 coins', leger: 'Légèrement effilochés', effiloches: 'Effilochés', debut_arrondi: 'Début d’arrondi', leg_arrondis: 'Légèrement arrondis', arrondis: 'Arrondis', tres_abimes: 'Très abîmés' },
  bords_niveau: { points: 'Quelques points blancs', points_nets: 'Points blancs nets', encoches: 'Petites encoches', eclats: 'Éclats', usure_nette: 'Nettement usés' },
  surface_niveau: { usure_legere: 'Légère usure', une_rayure: 'Une rayure fine', rayures: 'Plusieurs rayures légères', eraflures: 'Éraflures' },
  degats: { bosse: 'Une bosse', bosses: 'Plusieurs bosses', ecriture: 'Écriture ou encre', dechirure: 'Petite déchirure', trou: 'Un trou', eau: 'Dégât d’eau', dechirure_grande: 'Grande déchirure', manque: 'Morceau ou couche de papier en moins' },
};
const CTR_OU = [['en haut à gauche', 'en haut', 'en haut à droite'], ['à gauche', 'au centre', 'à droite'], ['en bas à gauche', 'en bas', 'en bas à droite']];
/* Ce que la grille PSA dit de chaque critère (14/12/2026 : « justifier la note : avec cette rayure, selon les critères
   PSA, la carte ne peut pas dépasser… », puis « tout dans un seul bloc ») : une petite ligne sous chaque critère de la liste,
   et le critère qui fixe la note pour l'avis CallIt!. Limites : PSA_PLAF de live.js (CallItPSA). */
/* Photo trop petite pour juger une face (22/12/2026, Gengar Fossile : « j'ai encore les défauts que sur le verso »,
   recto de 332 × 590 px, carte large de 270 px soit 0,23 mm par pixel : aucun point blanc ni rayure fine ne s'y voit, et
   l'analyse rendait « 0 défaut au recto » sans rien dire). Sous 350 px de large pour la carte, on le dit. */
function ctrPetite(f) {
  const c = window.CallItRedresse && CallItRedresse.contour && CallItRedresse.contour(f); if (!c || !Array.isArray(c.q) || c.q.length < 4) return false;
  const d = (a, b) => Math.hypot((a[0] - b[0]) * c.w, (a[1] - b[1]) * c.h); return Math.min(d(c.q[0], c.q[1]), d(c.q[1], c.q[2])) < 350;
}
function ctrPsaInfo(N, fx) {
  const S2 = x => typeof x === 'string' ? x.trim() : '', ou = (x, y) => F(CTR_OU[y < 33 ? 0 : y > 66 ? 2 : 1][x < 33 ? 0 : x > 66 ? 2 : 1]);
  const PL = (window.CallItPSA || {}).PLAF || {};
  // Le plafond exact de l'analyse, tant que le niveau n'a pas été corrigé (psaCap, live.js) : sinon la ligne disait « PSA 3 au plus » sous une note de 4
  const vote = (j, k, cap) => { const v = j.plaf_vote; return v && v.caps && v.lab && v.caps[k] != null && v.lab[k] === S2(j[k]) ? +v.caps[k] : cap; };
  const pire = k => { let r = null; fx.forEach(({ j, face }) => { const lev = S2(j[k]), cap = (PL[k] || {})[lev] && vote(j, k, PL[k][lev]); if (cap && (!r || cap < r.cap)) r = { k, lev, cap, face }; }); return r; };
  /* 21/12/2026 (« 7 à 8 avec 7 défauts ?! », 3 coins relevés mais « sur 1 ou 2 coins » écrit) : de minuscules points
     blancs (0,3 mm au plus) sur 3 ou 4 coins donnent aussi 8 (zonesGroupe de live.js) ; le texte dit alors combien de coins. */
  const nbCoins = r => { if (r.k !== 'coins_niveau' || !['tres_leger', 'leger'].includes(r.lev)) return 0; const f = fx.find(x => x.face === r.face), z = f && f.j.zones_lues && f.j.zones_lues.coins;
    const v = z && typeof z === 'object' ? Object.values(z).map(S2).filter(x => x && x !== 'net' && x !== 'cache') : [];
    return v.length && v.every(x => x === 'pointe' || (r.lev === 'tres_leger' && x === 'blanchi')) ? v.length : 0; };
  const unSeul = r => r.k === 'bords_niveau' && r.cap === 9 && fx.some(({ j, face }) => face === r.face && (Array.isArray(j.zones) ? j.zones : []).some(z => z && z.un)); // un seul point blanc au dos (CallItPSA.unPointDos)
  const nom = r => unSeul(r) ? F('un petit point blanc sur un bord') : nbCoins(r) >= 3 ? F('de minuscules points blancs sur {0} coins', nbCoins(r)) : F((CTR_PSA_QUOI[r.k] || {})[r.lev] || '');
  const ctrR = agFace('recto'), ctrV = agFace('verso'), cs = [[ctrR, 'recto'], [ctrV, 'verso']].filter(x => x[0]).sort((a, b) => a[0].psa - b[0].psa)[0];
  const ecart = r => { const d = Math.max(Math.abs(r.lr - 50), Math.abs(r.tb - 50)); return `${50 + d}/${50 - d}`; };
  const lignes = {}, court = r => (unSeul(r) ? F('Un point blanc') : nbCoins(r) >= 3 ? F('Minuscules points blancs sur {0} coins', nbCoins(r)) : F((CTR_PSA_COURT[r.k] || {})[r.lev] || '')) + (r.face === 'verso' ? ' ' + F('(arrière)') : '');
  if (cs) lignes.ctr = cs[0].psa >= 10 ? F('Bien centré ({0})', ecart(cs[0])) : ecart(cs[0]) + (cs[1] === 'verso' ? ' ' + F('(arrière)') : '');
  const co = pire('coins_niveau'), bo = pire('bords_niveau');
  /* « Aucun défaut relevé » seulement si la note du critère est 5/5 sur chaque face ; sinon le constat court de la face la moins
     bonne (14/12/2026 : surface « Aucun défaut relevé » mais 3–4/5 sur une vraie analyse) */
  const lu = k => { const f = fx.filter(({ j }) => +((j.notes || {})[k]) >= 1).sort((a, b) => a.j.notes[k] - b.j.notes[k])[0]; if (!f) return '';
    if (+f.j.notes[k] >= 5) return F('Aucun défaut relevé');
    const cl = ((f.j.courts || {})[UI] || (f.j.courts || {}).fr || {})[k], t = S2(cl) || S2(f.j[k]);
    return t ? t.replace(/\.$/, '') + (f.face === 'verso' ? ' ' + F('(arrière)') : '') : F('Petite usure'); };
  lignes.coins = co ? court(co) : lu('coins');
  lignes.bords = bo ? court(bo) : lu('bords');
  const su = [pire('degats'), pire('plis'), pire('surface_niveau')].filter(Boolean).sort((a, b) => a.cap - b.cap);
  const tD = (window.CallItPSA || {}).tacheDouteuse || (() => false);
  const ta = fx.map(({ j, face }) => ({ j, t: S2(j.taches), face, d: tD(j) })).find(x => (x.t === 'legere' && !x.d) || x.t === 'nette');
  const tCap = ta ? vote(ta.j, 'taches', ta.face === 'verso' ? (ta.t === 'nette' ? 4 : 7) : 3) : 10;
  const sl = su.map(court); if (fx.some(({ j }) => j.mk === true)) sl.push(F(CTR_PSA_COURT.degats.ecriture)); if (ta) sl.push(F('Une tache') + (ta.face === 'verso' ? ' ' + F('(arrière)') : ''));
  // « Légère usure, une tache » : minuscule après la virgule (14/12/2026, « Légère usure, Une tache »)
  lignes.surface = sl.length ? sl.map((x, i) => i ? x.charAt(0).toLocaleLowerCase() + x.slice(1) : x).join(', ') : lu('surface');
  const lim = [cs && cs[0].psa < 10 ? { cap: cs[0].psa, n: 'le centrage', q: ecart(cs[0]), k: 'ctr' } : null, co && { cap: co.cap, n: 'les coins', q: nom(co), k: 'coins' }, bo && { cap: bo.cap, n: 'les bords', q: nom(bo), k: 'bords' },
    su[0] && { cap: su[0].cap, n: 'la surface', q: nom(su[0]), k: 'surface' }, ta && { cap: tCap, n: 'la surface', q: F('une tache'), k: 'surface' }].filter(x => x && x.cap < 10).sort((a, b) => a.cap - b.cap)[0];
  // Seul le centrage limite la note : la note au-dessus et le centrage qu'elle demande (28/12/2026, idée du rapport TAG)
  let mieux = null;
  if (lim && lim.k === 'ctr' && N.by === 'ctr') { const i = cs[1] === 'verso' ? 2 : 1, w = cs[0].worst, sup = PSA_CTR.filter(x => x[0] > cs[0].psa && x[i] < w).pop(), seuil = sup && sup[i];
    if (seuil) mieux = { n: Math.max(...PSA_CTR.filter(x => x[i] === seuil).map(x => x[0])), r: `${seuil}/${100 - seuil}`, face: cs[1] }; }
  const poil = fx.flatMap(({ j }) => Array.isArray(j.traits_poil) ? j.traits_poil : [])[0];
  return { lignes, lim, mieux, poil: poil ? ou(+poil.x, +poil.y) : null };
}
/* Avis CallIt! : court (14/12/2026, « trop de texte ») : pourquoi cette note, ce qui reste à confirmer, puis prix et verdict.
   Le détail par critère est dans la liste juste en dessous. */
function ctrGrader(N, fx) {
  const S2 = x => typeof x === 'string' ? x.trim() : '', PI = ctrPsaInfo(N, fx), ph = []; // le titre n'est plus à côté du chiffre (14/12/2026 : « trop gros sur deux lignes »)
  if (PI.lim) ph.push(F('Note maximale espérée PSA {0} : comme chez PSA, la note suit le pire défaut, ici {1} ({2}).', N.hi, F(PI.lim.n), PI.lim.q));
  else ph.push(F('Note maximale espérée : PSA {0}.', N.hi));
  if (PI.mieux) ph.push(F(PI.mieux.face === 'verso' ? 'Pour un {0}, il faudrait {1} à l’arrière.' : 'Pour un {0}, il faudrait {1} à l’avant.', PI.mieux.n, PI.mieux.r));
  if (fx.some(({ j }) => j && j.mk === true)) ph.push(F('Écriture ou encre : 2 notes de moins, PSA ajoute la mention MK.'));
  if (N.by === 'face') ph.push(F('Une seule face vue : ajoute l’autre face pour une note complète.'));
  let doute = false;
  if (PI.poil) { doute = true; ph.push(F('On dirait un poil ou une rayure {0} : à confirmer avec d’autres angles.', PI.poil)); }
  const dv = [...new Set(fx.flatMap(({ j }) => (Array.isArray(j.defauts) ? j.defauts : []).map(S2).filter(d => d && /vérifier|confirmer|check|verific|prüfen/i.test(d) && !/poil|hair|pelo|haar/i.test(d))))];
  if (dv.length) { doute = true; ph.push(F('À confirmer : {0}.', dv[0])); }
  const ca = [...new Set(fx.flatMap(({ j }) => (Array.isArray(j.caches) ? j.caches : []).map(S2).filter(Boolean)))];
  if (ca.length) { doute = true; ph.push(F('Une partie est cachée ({0}) : refais la photo sans rien devant.', ca[0])); }
  if (N.rows.some(r => r[0] !== 'ctr' && !r[2])) doute = true;
  ctrGrader.doute = doute; // « Ajouter des photos » est dans la liste des actions, sous le bouton Partager (ctrActions)
  return `<div class="ctr-grader"><p><b>${F('Avis CallIt! :')}</b> ${esc(ph.join(' '))}</p>${ctrPrixGrader(N)}</div>`;
}
/* Prix brut contre prix gradé, puis verdict (13/12/2026 : « en RAW vaut actuellement X sur une moyenne de 5 offres,
   contre les prix sur les notes espérées, et rendre un verdict »). Source : la recherche eBay de la fiche (/api/ebay/annonces,
   gardée 6 h). Brut = moyenne des 5 annonces non gradées les moins chères (sans les copies à moins du quart du prix du milieu) ;
   gradé = prix moyen demandé par note PSA. Ce sont des prix DEMANDÉS, pas des ventes : c'est écrit. */
const CTR_PRIX = new Map();
function ctrPrixGrader(N) {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c) return '';
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, v = PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', k = c.key + '|' + m + '|' + v + (ctrRev(c) ? 'r' : '');
  let d = CTR_PRIX.get(k);
  if (d === undefined) {
    CTR_PRIX.set(k, null);
    fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: ebayApiQuery(c, ctrRev(c)), m, sport: SPORT_ON ? '1' : '0', v }))
      .then(r => r.ok ? r.json() : false).catch(() => false).then(x => { CTR_PRIX.set(k, x || false); if (document.querySelector('.ctr-grader')) render(); });
    d = null;
  }
  if (d === null) return `<p class="small ctr-grader-prix">${F('Je compare avec les prix sur eBay…')}</p>`;
  const cur = d && d.devise, e = x => x != null && cur ? enEur(+x, cur) : null;
  /* Prix bruts (15/12/2026, vraies analyses du 14/12 : Gengar 1 874 € sur 2 annonces, Mackogneur 1re édition à 14 €) :
     l'édition de la carte analysée compte (titre « 1st edition »…), les annonces à plus de 3 fois ou moins du tiers de la
     cote CallIt! sont écartées, et sous 3 annonces on garde la cote. */
  const ed1 = !!(CTR.first && (c.f & 2)), PREM = /\b(1st|first)[\s-]*ed|\b1[.°ªº]*\s*(re|ère|ere|a|e)?\s*[ée]d|[ée]dition[\s-]*1\b|\b1\.?\s*auflage|prima\s*edizione|primera\s*edici/i;
  const rev = ctrRev(c), cote0 = CallItVentes.sansCote(c, CTR.first) ? null : rev ? quoteHolo(c).v : price(c), cote = cote0 != null ? cote0 * (ed1 ? CTR_FIRST_K : 1) : null;
  const liste = d && Array.isArray(d.liste) ? d.liste.filter(i => PREM.test(i.titre || '') === ed1 && (!enReverse(c) || REV_TITRE.test(i.titre || '') === rev)).map(i => e(i.prix)).filter(x => x != null && (cote == null || (x <= 3 * cote && x >= cote / 3))) : [];
  // Une seule valeur dans toute l'Analyse (31/12/2026) : l'estimation dans l'état trouvé, la même que sur l'image partagée. La moyenne des annonces mélange
  // tous les états, elle ne reste que sans état lu.
  const q0 = N.etat && ctrCote(c), enEtat = q0 ? [...new Set([N.etat.k2, N.etat.k].map(k => prixAff(fromUserToEur(q0.u * (OWN_COND_K[k] || 1)))))] : null;
  const parAnn = !enEtat && liste.length >= 3, brut = enEtat ? fromUserToEur(enEtat.reduce((a, b) => a + b, 0) / enEtat.length) : parAnn ? liste.reduce((a, b) => a + b, 0) / liste.length : cote;
  if (brut == null) return '';
  // Prix gradés : ceux de la 1re édition pour une 1re édition (psa1) ; la médiane par société seulement sur 2 annonces ou plus
  const dg = agEbay(c), P = dg && dg.devise ? agListe(dg, ed1, c) : {}, eg = x => enEur(+x, dg.devise);
  const gr = g => { const v = P[g] ? eg(P[g].moy) : null; return v != null ? { p: v, n: P[g].n } : null; };
  // Frais de PSA (on compare des prix PSA) : PSA facture selon la valeur déclarée, c.-à-d. le prix de la carte une fois notée
  // (palier de GRADE_CO, 13/12/2026 : avant, la société la moins chère et la valeur brute, ~22 €, « trop peu »)
  const psaCo = GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], fraisDe = v => psaCo ? gradeTier(psaCo, v) : null; // sans l'envoi : groupé, il se partage entre les cartes (29/12/2026)
  const lo = Math.max(1, Math.round(N.lo)), hi = Math.max(lo, Math.round(N.hi));
  const notes = [...new Set([lo, hi])].map(g => ({ g, o: gr(g) }));
  // Une note plus basse plus chère que la note du dessus (Dracolosse : PSA 7 à 2 853 € contre PSA 8 à 801 €) : ce ne sont pas les mêmes cartes
  if (notes.length === 2 && notes[0].o && notes[1].o && notes[0].o.p > notes[1].o.p) notes[0].o = null;
  const vus = notes.filter(x => x.o);
  const fr = vus.length ? fraisDe(vus[vus.length - 1].o.p) : fraisDe(brut);
  const frB = vus.length > 1 ? fraisDe(vus[0].o.p) : null; // PSA facture selon la valeur : les deux tarifs s'ils diffèrent
  // Une ligne par chiffre, en toutes lettres (29/12/2026 : « En brut », « Frais PSA » puis « Cote sans note » « ça ne se comprend pas très bien »)
  const cases = [[F('Ta carte vaut aujourd’hui'), enEtat ? '≈ ' + enEtat.map(ownMoney).join(' – ') : eur(brut)], ...(fr != null ? [[F('La faire noter chez PSA coûte'), (frB != null && frB < fr ? eur(frB) + ' – ' : '') + eur(fr)]] : []), ...vus.map(x => [F('Notée PSA {0}, elle se vend', x.g), eur(x.o.p)])];
  const gain = x => { const f = x && x.o ? fraisDe(x.o.p) : null; return f != null ? x.o.p - f - brut : null; }, gLo = gain(notes[0]), gHi = gain(notes[notes.length - 1]);
  /* Pas d'annonce gradée à cette note (28/12/2026 : « Verdict, pas de verdict ») : le prix à partir duquel la gradation
     vaut le coup. « Plutôt non » dans les mêmes cas que « À grader ? » (carte moins chère que les frais, récente à PSA 8 au mieux, ou PSA 7
     au mieux sauf si elle vaut 4 fois les frais) ;
     sinon la phrase seule, sans le mot Verdict. */
  const frS = fr != null ? fraisDe(brut + fr) : null, pMin = gradePrixMin(brut), seuil = pMin != null ? eur(pMin) : null;
  const vaut = (x, g) => g != null && gradeVaut(g, x.o.p - g), okLo = vaut(notes[0], gLo), okHi = vaut(notes[notes.length - 1], gHi); // prix − gain = carte + gradation
  let verdict, sansV = false, non = false;
  if (gHi == null && ((frS != null && brut < frS) || (agRecente(c) && hi <= 8) || (hi <= 7 && !(frS != null && brut >= 4 * frS)))) { non = true; verdict = seuil ? F('plutôt non pour la revente, il faudrait la vendre plus de {0} en PSA {1}.', seuil, hi) : F('plutôt non, PSA {0} au mieux.', hi); }
  else if (gHi == null) { sansV = true; verdict = seuil ? F('À faire grader si tu peux la vendre plus de {0} en PSA {1}.', seuil, hi) : ''; }
  else if (okLo) verdict = F('ça vaut le coup, même en PSA {0} elle vaudrait environ {1} de plus que sans note.', lo, eur(gLo));
  else if (okHi) verdict = lo < hi ? (gLo == null ? F('à tenter seulement pour un PSA {0} (environ {1} de plus).', hi, eur(gHi)) : gLo > 0 ? F('à tenter seulement pour un PSA {0} (environ {1} de plus), en PSA {2} le gain est trop petit.', hi, eur(gHi), lo) : F('à tenter seulement pour un PSA {0} (environ {1} de plus), en PSA {2} tu y perds.', hi, eur(gHi), lo)) : F('ça vaut le coup, environ {0} de plus que sans note.', eur(gHi));
  else if (gHi > 0) { non = true; verdict = F('ça ne vaut pas le coup, tu gagnerais seulement environ {0} en PSA {1}.', eur(gHi), hi); }
  else { non = true; verdict = F('garde-la ou vends-la sans note, la gradation coûterait plus qu’elle ne rapporte.'); }
  const pourSoi = non ? gradePourSoi(brut) : '';
  return `<div class="ctr-prix3">${enReverse(c) ? `<div><span>${F('Version')}</span>${ctrEd1(c)}</div>` : ''}${cases.map(([l, v]) => `<div><span>${esc(l)}</span><b class="num">${esc(v)}</b></div>`).join('')}</div>${verdict ? `<p class="ctr-grader-prix"><b>${sansV ? esc(verdict) : `${F('Verdict')}${DEUXP}${esc(verdict.charAt(0).toLocaleLowerCase() + verdict.slice(1))}`}</b></p>` : ''}${pourSoi ? `<p class="ctr-grader-prix">${esc(pourSoi)}</p>` : ''}<p class="small ctr-grader-src">${enEtat ? F(vus.length ? 'Estimée en état {0}. Notée : prix demandés sur eBay.' : 'Estimée en état {0}.', etatsH(N.etat)) : parAnn ? F('Moyenne de {0} annonces eBay, pas des ventes.', liste.length) : vus.length ? F('Sans note : cote CallIt!. Avec note : prix demandés sur eBay, pas des ventes.') : F('Cote CallIt!, pas assez d’annonces eBay.')}</p>`;
}
/* Défauts validés ou retirés par le propriétaire (defauts.js). Sur son propre écran (29/11/2026) : plus de
   « Corrigée par toi » (il n'a pas de raison de se mentir), mais ses corrections restent visibles, avec la note de l'appli
   d'avant ses corrections. L'image partagée et le lien court gardent « Corrigée par le propriétaire ».
   Le bouton ouvre l'écran « Vérifier les défauts » : un défaut à la fois, sur la grande carte et sa nébuleuse. */
function ctrCorrHero(N) {
  if (!window.CallItDefauts) return '';
  // les défauts de l'analyse + ceux ajoutés par la personne (30/11/2026 : « 4 » à côté de « 3 ajoutés » prêtait à confusion)
  const nb = ctrIaFaces(true).reduce((a, x) => a + (Array.isArray(x.j.zones) ? x.j.zones.length : 0), 0) + ((N.corr || {}).ajoutes || 0), C = N.corr;
  let app = '';
  if (C && C.n) {
    const bouts = [C.retires && F(C.retires > 1 ? '{0} retirés' : '{0} retiré', C.retires), C.confirmes && F(C.confirmes > 1 ? '{0} confirmés' : '{0} confirmé', C.confirmes), C.ajoutes && F(C.ajoutes > 1 ? '{0} ajoutés' : '{0} ajouté', C.ajoutes), C.deplaces && F(C.deplaces > 1 ? '{0} déplacés' : '{0} déplacé', C.deplaces)].filter(Boolean);
    const avant = C.hi !== N.hi || C.lo !== N.lo ? ` · ${F('Avant tes corrections : {0}', C.lo < C.hi ? `${C.lo}-${C.hi}` : C.hi)}` : '';
    app = `<div class="ctr-corr-l small">${F('Tes corrections : {0}', bouts.join(', '))}${avant}</div>`;
  }
  // 22/12/2026 : photo trop petite pour une face analysée, dit en une ligne (ctrPetite)
  const pt = ctrIaFaces(true).map(x => x.face).filter(ctrPetite);
  if (pt.length) app += `<div class="ctr-corr-l small">${F(pt.length > 1 ? 'Photos trop petites pour voir les petits défauts' : pt[0] === 'verso' ? 'Photo de l’arrière trop petite pour voir les petits défauts' : 'Photo de l’avant trop petite pour voir les petits défauts')}</div>`;
  return `${app}<button type="button" class="btn ctr-dv-open" data-act="ctrdefauts">${nb ? `${F('Vérifier les défauts')} <span class="ctr-dv-nb">${nb}</span>` : F('Ajouter un défaut')}</button>`;
}
/* Grande carte de l'analyse, sur ordinateur seulement (idée du 28/11/2026) : la carte de l'écran d'attente, sur sa
   nébuleuse, à faire tourner à la souris (attente-analyse.js, CallItAttente.vitrine). Sur téléphone, la petite carte reste (CSS).
   L'emplacement est vide dans le HTML : la vitrine y est posée après chaque rendu, sans être refaite. */
const ctrFacesVues = () => { const o = {}; for (const k of ['recto', 'verso']) { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (f.img) o[k] = { img: f.img, L: f.L }; } return o; };
function ctr3d() {
  if (!window.CallItAttente || !CallItAttente.vitrine || !CTR.img) return '';
  const t = F('Clique ou fais glisser pour la retourner, reste appuyé pour zoomer et inspecter'); // loupe : loupe-carte.js (13/12/2026)
  return `<div class="ctr-3dw"><div class="ctr-vit" aria-label="${esc(t)}"></div><div class="small">${t}</div></div>`;
}
/* Sur téléphone, la note et la petite carte sont posées sur la nébuleuse de l'Analyse, aux couleurs de la carte (14/12/2026,
   « on met pas l'image dans la nébuleuse ? », la page semblait « fade et sans relief »). Rien ne bouge de place. */
new MutationObserver(() => {
  const bg = document.querySelector('.ctr-hero-bg:empty'); if (!bg || !window.CallItAttente || !CallItAttente.nebuleuse || matchMedia('(min-width: 900px)').matches) return;
  bg.appendChild(document.createElement('i')); // plus « vide » : une seule nébuleuse par rendu
  CallItAttente.nebuleuse(bg.parentNode, bg, CTR.img ? ctrSrc(CTR.img) : null, () => bg.isConnected);
}).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
new MutationObserver(() => {
  const h = document.querySelector('.ctr-vit:empty'); if (!h || !window.CallItAttente || !matchMedia('(min-width: 900px)').matches) return;
  CallItAttente.vitrine(h, { faces: ctrFacesVues(), devant: 'recto' });
}).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
/* Offres Cardmarket de la carte analysée (28/11/2026) : même lien que l'onglet Prix de la fiche (cmProductUrl), filtré sur
   l'état trouvé par l'analyse (minimum) et sur la langue de la carte. CallIt! ne lit pas les offres, et ce n'est pas un lien
   partenaire : s'il le devient, l'écrire à côté. Langue : celle choisie pour le partage, sinon celle de l'exemplaire de la
   collection, sinon celle des noms de cartes (langue de l'appli), sinon la première des langues affichées. */
/* Les actions sous l'analyse (17/12/2026 : « les 4 boutons posés comme ça je trouve ça moche ») : un seul bouton,
   Partager, puis une liste à fines séparations (À grader ?, offres Cardmarket, Ajouter des photos, avis des visiteurs),
   chaque ligne avec sa précision à côté, au lieu de quatre boutons de tailles et de places différentes. */
function ctrActions(cond) {
  const L = [], ligne = (attrs, t, d, fin) => `<${attrs[0]} class="ctr-act" ${attrs[1]}><span class="ctr-act-t"><b>${t}</b>${d ? `<span class="small">${d}</span>` : ''}</span><span class="ctr-act-f" aria-hidden="true">${fin || '›'}</span></${attrs[0]}>`;
  L.push(ligne(['a', 'href="#/a-grader"'], F('À grader ?'), ''));
  // Une seule face analysée : proposer l'autre tout de suite (20/12/2026 : « il m'a pas proposé de mettre le verso »)
  { const fa = ctrIaFaces().map(x => x.face); if (fa.length === 1) L.unshift(ligne(['a', 'href="#/scanner"'], F(fa[0] === 'recto' ? 'Ajouter l’arrière' : 'Ajouter l’avant'), F('Pour une note complète'))); }
  const cm = ctrCmInfo(cond); if (cm) L.push(ligne(['a', `href="${cm.url}" target="_blank" rel="noopener"`], F('Offres Cardmarket'), `${cm.info} · ${F('lien externe, sans commission')}`, '↗'));
  if (ctrGrader.doute) L.push(ligne(['a', 'href="#/scanner"'], F('Ajouter des photos'), F('Lampe ou gros plans, pour confirmer')));
  { const c = CTR.key && BYKEY.get(CTR.key), sig = ctrAuthSignal(), t = authCourt(c).map(x => F(x[0]));
    L.push(ligne(['button', 'type="button" data-act="ctrauth"'], F('Vérifier l’authenticité') + (sig ? ` <span class="au-pill">${F('À vérifier')}</span>` : ''), sig ? F(sig.t) : F('{0}, {1} et {2}', t[0], t[1].charAt(0).toLowerCase() + t[1].slice(1), t[2].charAt(0).toLowerCase() + t[2].slice(1)))); }
  const av = ctrAvisBtn(); if (av) L.push(av.replace('class="btn"', 'class="ctr-act"').replace(/>(.*)<\/button>$/, (m, t) => `><span class="ctr-act-t"><b>${t}</b></span><span class="ctr-act-f" aria-hidden="true">›</span></button>`));
  return `<div class="ctr-actions"><div class="ctr-act-b"><button class="btn primary" data-act="ctrshare">${icon('share', 16)} ${F('Partager mon analyse')}</button>${sauveBtn()}</div>${L.length ? `<div class="ctr-act-l">${L.join('')}</div>` : ''}</div>`;
}
function ctrCmInfo(cond) {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || !c.cm || COND_RANK[cond] == null) return null;
  const own = collection.find(it => it.key === c.key), cands = [CTR.lang, own && own.lang, S.nameLang, ...(visibleLangs(c).length ? visibleLangs(c) : c.langs)];
  const l = cands.find(x => x && (c.langs.includes(x) || (x === CTR.lang && CTR.key === c.key)) && CM_LANG[x]);
  return { url: cmProductUrl(c, l ? [l] : [], cond, ctrRev(c)), info: filtreH(l, cond, F('Toutes les langues')) };
}
function ctrCmLien(cond) {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || !c.cm || COND_RANK[cond] == null) return '';
  const own = collection.find(it => it.key === c.key), cands = [CTR.lang, own && own.lang, S.nameLang, ...(visibleLangs(c).length ? visibleLangs(c) : c.langs)];
  const l = cands.find(x => x && (c.langs.includes(x) || (x === CTR.lang && CTR.key === c.key)) && CM_LANG[x]);
  return `<div class="row ctr-cm"><a class="btn" href="${cmProductUrl(c, l ? [l] : [], cond, ctrRev(c))}" target="_blank" rel="noopener" style="flex:none">${F('Offres Cardmarket')}</a><span class="small"><b>${filtreH(l, cond, F('Toutes les langues'))}</b><br>${F('lien externe, sans commission')}</span></div>`;
}
/* Photo de la carte en adresse courte (blob:) pour l'affichage. La carte redressée garde jusqu'à 1 600 px de large, soit 1 à
   2 Mo de texte en data: : la recopier dans la page à chaque rendu (photo, vignettes, loupe) rendait l'écran 3 fois plus lent.
   Les 8 dernières photos seulement. */
const CTR_SRC = new Map();
function ctrSrc(u) {
  if (typeof u !== 'string' || !u.startsWith('data:')) return u || '';
  let o = CTR_SRC.get(u); if (o) return o;
  const i = u.indexOf(','), head = u.slice(5, i); if (i < 0 || !/;base64$/.test(head)) return u;
  try {
    const bin = atob(u.slice(i + 1)), a = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    o = URL.createObjectURL(new Blob([a], { type: head.split(';')[0] || 'image/jpeg' }));
  } catch (e) { return u; }
  if (CTR_SRC.size >= 8) { const [k0, v0] = CTR_SRC.entries().next().value; CTR_SRC.delete(k0); URL.revokeObjectURL(v0); }
  CTR_SRC.set(u, o); return o;
}
/* Vignette zoomée d'une zone de la photo (carte redressée, rapport 63/88) : même cadrage que l'image partagée.
   La toucher l'ouvre en grand (ctrZoomView) ; z.i : sa place dans ctrNote().zooms. */
/* 15/12/2026 (« entourer à chaque fois le défaut en le mettant bien centré sur le cercle, avec des codes couleurs
   selon le type ») : la vignette n'est plus recalée dans la photo, le défaut reste donc au centre même sur un bord, et un
   cercle de la couleur de son type l'entoure. Un morceau de bord usé sur sa longueur (z.large) a un ovale allongé en pointillés. */
const ctrZoomBox = z => { const hw = z.t / 100, hh = Math.min(0.5, hw * 63 / 88); return { hw, hh, cx: z.x / 100, cy: z.y / 100 }; };
const CTR_TYPES_DEF = { degat: 'Gros dégât', usure: 'Usure blanche', pli: 'Pli', ray: 'Rayure', tache: 'Tache', doute: 'À vérifier' };
const ctrTypeDef = z => CTR_TYPES_DEF[z.type] ? z.type : '';
// Fond d'une vignette carrée de c px, centrée sur le défaut
const ctrZoomBg = (z, c) => { const { hw, hh, cx, cy } = ctrZoomBox(z), w = c / (2 * hw), h = c / (2 * hh); return `background-image:url('${esc(ctrSrc(z.img))}');background-size:${w.toFixed(1)}px ${h.toFixed(1)}px;background-position:${(c / 2 - cx * w).toFixed(1)}px ${(c / 2 - cy * h).toFixed(1)}px`; };
// Usure qui court le long d'un bord (z.large) : ovale allongé en pointillés, dans le sens du bord le plus proche (20/12/2026)
const ctrLong = z => Math.min(z.x, 100 - z.x) <= Math.min(z.y, 100 - z.y) ? 'v' : 'h';
const ctrRond = z => !ctrTypeDef(z) ? '' : z.large ? `<i class="ctr-rond lg ${ctrLong(z)} t-${z.type}${z.face === 'verso' ? ' dos' : ''}"></i>` : `<i class="ctr-rond t-${z.type}${z.cas ? ' g' : ''}${z.face === 'verso' ? ' dos' : ''}"></i>`;
/* Un défaut vu des deux côtés (01/01/2027 : « c'est bizarre, c'est écrit 2, 2, 3, 3 ») : une seule ligne par numéro, avec la photo de
   l'avant et celle de l'arrière côte à côte. L'image partagée, la page du lien et « Vérifier les défauts » regroupent pareil. */
const ctrParNum = l => { const M = new Map(); l.forEach((z, i) => { const c = z.n || 'i' + i; M.has(c) ? M.get(c).push(z) : M.set(c, [z]); }); return [...M.values()]; };
function ctrZooms(zs, att) { // att : l'attribut du bouton pour une annonce (annonce-etat.js)
  if (!zs.length) return '';
  const G = ctrParNum(zs), dit = z => z.ou ? z.dit || (ctrTypeDef(z) ? F(CTR_TYPES_DEF[z.type]) : '') : z.q;
  const photo = z => { const i = zs.indexOf(z); return `<button type="button" class="ctr-zoom" ${att ? att(z, i) : `data-act="ctrzv" data-i="${z.i}"`} aria-label="${F('Agrandir')}" style="${ctrZoomBg(z, 52)}">${ctrRond(z)}</button>`; };
  const ligne = (z, t) => { const ty = ctrTypeDef(z); return `<span${ty ? ` class="ctr-dq t-${ty}"` : ''}>${esc(t)}</span>`; };
  return `<div class="ctr-defs${G.some(g => g.length > 1) ? ' deux' : ''}">${G.map(g => { const z = g[0], ty = ctrTypeDef(z), num = z.n ? `<i class="ctr-n">${z.n}</i>` : '';
    if (g.length > 1) return `<div class="ctr-def"><span class="ctr-2">${g.map(photo).join('')}</span><span><b>${num}${esc(z.lieu || (ty ? F(CTR_TYPES_DEF[ty]) : ''))}</b>${g.map(x => ligne(x, `${F(x.face === 'verso' ? 'Arrière' : 'Avant')}${UI === 'fr' ? ' : ' : ': '}${dit(x).replace(/^./, c => c.toLowerCase())}`)).join('')}</span></div>`;
    return `<div class="ctr-def${ty ? ' t-' + ty : ''}">${photo(z)}<span><b>${num}${esc(z.ou || (ty ? F(CTR_TYPES_DEF[ty]) : ''))}</b><span${ty ? ' class="ctr-dq"' : ''}>${esc(dit(z))}</span></span></div>`; }).join('')}</div>`;
}
// zs : les défauts d'une annonce eBay (annonce-etat.js) ; sinon ceux de l'analyse affichée
// Dans le gros plan, ‹ et › (ou un glissement) passent au défaut suivant de la même case (29/12/2026). d : la fenêtre déjà ouverte
function ctrZoomView(i, zs, d) {
  if (!zs && !d && window.CallItLumiere && CallItLumiere.zoom(i)) return; // vu sous la lampe : les deux photos côte à côte
  ctrZoomPlat(i, zs, d);
}
function ctrZoomPlat(i, zs, d) {
  const N = zs ? null : ctrNote(), tous = zs || N.zooms, z = tous[i]; if (!z) return;
  const row = zs ? [z.k, { coins: 'Coins', bords: 'Bords', surface: 'Surface' }[z.k], null, 'À vérifier', ''] : N.rows.find(r => r[0] === z.k), im = new Image();
  im.onload = () => {
    const W = im.naturalWidth, H = im.naturalHeight, { hw, hh, cx, cy } = ctrZoomBox(z);
    const sw = 2 * hw * W, sh = 2 * hh * H, k = Math.min(4, 1400 / Math.max(sw, sh)), cv = document.createElement('canvas');
    cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#101014'; g.fillRect(0, 0, cv.width, cv.height);
    // la zone peut dépasser la photo (défaut sur un bord) : on ne dessine que la partie qui existe
    const x0 = (cx - hw) * W, y0 = (cy - hh) * H, ax = Math.max(0, x0), ay = Math.max(0, y0), bx = Math.min(W, x0 + sw), by = Math.min(H, y0 + sh);
    if (bx > ax && by > ay) g.drawImage(im, ax, ay, bx - ax, by - ay, (ax - x0) * k, (ay - y0) * k, (bx - ax) * k, (by - ay) * k);
    if (ctrTypeDef(z) && z.large) { const col = getComputedStyle(document.documentElement).getPropertyValue((z.face === 'verso' ? '--dos-' : '--def-') + z.type).trim() || '#fff', lw = Math.max(2, cv.width / 230), v = ctrLong(z) === 'v';
      const w = cv.width * (v ? 0.4 : 0.86), h = cv.height * (v ? 0.86 : 0.4), x = (cv.width - w) / 2, y = (cv.height - h) / 2, r = Math.min(w, h) / 2;
      const trace = () => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      trace(); g.setLineDash([lw * 3, lw * 2]); g.lineWidth = lw * 1.5; g.strokeStyle = col; g.stroke(); g.setLineDash([]); }
    else if (ctrTypeDef(z)) { const col = getComputedStyle(document.documentElement).getPropertyValue((z.face === 'verso' ? '--dos-' : '--def-') + z.type).trim() || '#fff', r = cv.width * (z.cas ? 0.4 : 0.25), lw = Math.max(2, cv.width / 230);
      g.beginPath(); g.arc(cv.width / 2, cv.height / 2, r, 0, 7); g.lineWidth = lw * 1.5; g.strokeStyle = col; g.setLineDash([lw * 3, lw * 2]); g.stroke(); g.setLineDash([]); }
    const neuf = !d; if (neuf) { d = document.createElement('dialog'); d.className = 'ph-view ctr-zv'; } else if (!d.isConnected) return;
    const pas = tous.length > 1, fl = (s, t) => pas ? `<button type="button" class="ctr-zv-pas" data-pas="${s}" aria-label="${F(t)}">${s < 0 ? '‹' : '›'}</button>` : '';
    d.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${F('Fermer')}"></button>${row ? `<div class="ctr-zv-cap${pas ? ' pas' : ''}">${fl(-1, 'Précédent')}<div>${z.ou ? `<b>${z.n ? `<i class="ctr-n">${z.n}</i>` : ''}${esc(z.ou)}</b>` : `<b>${F(row[1])} · ${ctrTypeDef(z) ? F(CTR_TYPES_DEF[z.type]) : F(row[3])}</b>`}${z.dit || z.q || row[4] ? `<span>${esc(z.dit || z.q || row[4])}</span>` : ''}</div>${fl(1, 'Suivant')}</div>` : ''}</form>`;
    const va = s => ctrZoomPlat((i + s + tous.length) % tous.length, zs, d);
    d.querySelectorAll('[data-pas]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); va(+b.dataset.pas); }));
    d.onkeydown = e => { if (pas && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); va(e.key === 'ArrowLeft' ? -1 : 1); } };
    d.ontouchstart = e => { d._x = e.touches.length === 1 ? e.touches[0].clientX : null; };
    d.ontouchend = e => { const dx = d._x == null ? 0 : e.changedTouches[0].clientX - d._x; if (pas && Math.abs(dx) > 48) { e.preventDefault(); va(dx > 0 ? -1 : 1); } };
    d.querySelector('.ph-view-in').appendChild(cv);
    if (!neuf) return;
    document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', () => d.close()); d.showModal();
  };
  im.src = z.img;
}
const CTR_PICTO = (() => { const sv = b => `<svg class="ctr-pic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
  return { ctr: sv('<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="8" y="6" width="8" height="12" rx="1" stroke-dasharray="2 2"/>'), coins: sv('<path d="M4 12V7a3 3 0 0 1 3-3h5M20 12v5a3 3 0 0 1-3 3h-5"/>'),
    bords: sv('<rect x="5" y="2.5" width="14" height="19" rx="2" opacity=".35"/><path d="M5 6v12" stroke-width="3"/>'), surface: sv('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>') }; })();
/* Note estimée de l'analyse complète (écran) : centrage MESURÉ sur les contours validés, coins/bords/surface ESTIMÉS par l'IA
   sur la photo (la face la plus abîmée l'emporte), puis l'équivalent par société. Même règle que l'image partagée. */
const CTR_UNE_FACE = 8; // plafond PSA quand une seule face a été vue
/* Ce qui bloque la note quand l'état la limite : le défaut au plafond PSA le plus bas (pli, tache…), sinon le critère le plus bas.
   Sans ça, « PSA 3 » à côté de 3 critères en vert ne s'explique pas. */
const CTR_LIM = { degats: 'limitée par un gros dégât', plis: 'limitée par le pli', taches: 'limitée par une tache', coins_niveau: 'limitée par les coins', bords_niveau: 'limitée par les bords', surface_niveau: 'limitée par la surface', nombre: 'limitée par le nombre de défauts' };
// À note égale, la face où l'IA a vu un défaut (points blancs du dos, coin effiloché…) donne le texte : sinon « coins propres » du recto cache le dos
const ctrDefaut = (j, k) => { const v = String((j || {})[k + '_niveau'] || ''); return !!v && !/^parfait/.test(v); };
/* Pour départager deux faces à note égale : un défaut nommé (niveau autre que « parfait ») compte, puis un défaut pointé sur la
   photo (« zones »). Gengar du 28/11/2026 : les deux faces en « très léger », le recto disait « propres » et seul le verso
   montrait un coin blanchi ; c'est le verso qui doit donner le texte de la ligne Coins. */
// Critère à 4 sans aucun défaut vu (rien de pointé, constat « propres ») : le 4 vient d'une photo pas assez nette pour
// promettre un 5 (Poussifeu du 28/11 : « Bords 4/5 · Propres, aucun éclat visible »). Rien vu : 10 sur 10, « à vérifier sous d'autres angles ».
const ctrPropre4 = (j, s, k) => { if (s !== 4 || !j || (Array.isArray(j.zones) && j.zones.some(z => z && z.critere === k))) return false;
  const t = String(((j.courts || {}).fr || {})[k] || j[k] || '').toLowerCase();
  return /propre|aucun|rien/.test(t) && !/vérifier|blanchi|éclat|usure|usé|point|rayure|rayé|marque|légère|léger|encoche|pli|tache|abîm|arrondi|effiloch|frott|trace/.test(t.replace(/aucun[e]? éclat/g, '')); };
const ctrPoids = (j, k) => (ctrDefaut(j, k) ? 2 : 0) + (Array.isArray((j || {}).zones) && j.zones.some(z => z && z.critere === k) ? 1 : 0);
/* Gros plans des défauts repérés par l'IA (« zones »), les mêmes à l'écran et sur l'image partagée : 2 au plus par critère
   (Coins, Bords, Surface), d'abord ceux de la face qui donne le texte de la ligne, puis dans l'ordre de l'IA, recto d'abord.
   Avant (28/11/2026) : les 6 premiers, recto d'abord ; sur le Gengar, le seul coin repéré (le 7e) ne se voyait nulle part.
   fs : [{ face, j, n }], n étant rendu avec chaque gros plan ; txtFace : la face qui donne le texte de chaque ligne. */
function ctrZonesChoix(fs, txtFace) { // 4 gros plans par ligne au plus (15/12/2026)
  const all = [];
  fs.forEach(({ face, j, n }) => (j && j.visible !== false && Array.isArray(j.zones) ? j.zones : []).forEach(z => {
    const x = +(z || {}).x, y = +(z || {}).y;
    if (z && ['coins', 'bords', 'surface'].includes(z.critere) && x >= 0 && x <= 100 && y >= 0 && y <= 100) all.push({ k: z.critere, face, n, x, y, taille: z.taille, type: z.type, large: !!z.large, cas: !!z.cas, quoi: z.quoi, o: all.length });
  }));
  // Seulement les défauts de la face qui donne le texte de la ligne : sinon la vignette montre autre chose que le texte
  // (Poussifeu du 28/11 : « rayure dans le ciel » au recto, vignette sur un coin du verso).
  return ['coins', 'bords', 'surface'].flatMap(k => all.filter(z => z.k === k && (!txtFace[k] || z.face === txtFace[k])).slice(0, 4)).sort((a, b) => a.o - b.o);
}
/* Défauts repérés en plus de ceux qui ont leur gros plan dans la ligne (30/11/2026, Tyranocif 8n4zd : carte très abîmée,
   coins et bords du recto repérés mais jamais écrits, la ligne ne reprenant que le texte du verso). La ligne dit alors
   « + N autres défauts » ; la liste complète, une phrase par défaut, est dans « Vérifier les défauts ». */
function ctrAutres(fs, k, vus) {
  let n = 0; fs.forEach(({ j }) => (j && j.visible !== false && Array.isArray(j.zones) ? j.zones : []).forEach(z => { if (z && z.critere === k && isFinite(+z.x) && isFinite(+z.y)) n++; }));
  return Math.max(0, n - vus);
}
function ctrLimite(js) {
  let p = null; js.forEach(j => { const c = j && j.plafond; if (c && CTR_LIM[c.k] && c.cap < 10 && (!p || c.cap < p.cap)) p = c; });
  if (p) return CTR_LIM[p.k];
  let w = null; js.forEach(j => ['coins', 'bords', 'surface'].forEach(k => { const s = Math.round(+((j && j.notes) || {})[k]); if (s >= 1 && s <= 5 && (!w || s < w.s)) w = { s, k }; }));
  return w ? CTR_LIM[w.k + '_niveau'] : 'limitée par l’état';
}
// La photo d'une face, la dernière réponse reçue pour une photo, et : cette face a-t-elle une réponse qu'on peut montrer ?
const ctrImg = face => face === CTR.side ? CTR.img : (CTR.faces[face] || {}).img;
const ctrLecture = img => (img && ((CTR.iaAll || {})[img] || (CTR.ia && CTR.ia.img === img ? CTR.ia : null))) || null;
const ctrLue = face => { const r = ctrLecture(ctrImg(face)); return !!(r && r.j && !r.err && r.j.visible !== false); };
/* Réponses de l'analyse complète, recto puis verso : { j, face, img }. Une face lue compte même si ses contours ne sont pas
   validés (l'analyse lit aussi l'autre face quand elle a sa photo). L'écran, l'image partagée et le lien court partent de
   cette même liste : sinon l'image disait « une seule face vue, PSA 8 » et le lien « PSA 9 au mieux » (Gengar, 28/11/2026). */
/* raw : la réponse de l'analyse telle quelle. Sinon, avec les corrections du propriétaire (defauts.js, 29/11/2026) :
   l'écran, l'image partagée et le lien court montrent alors la note corrigée ET la note de l'appli (ctrNote().corr). */
function ctrIaFaces(raw) {
  const cor = !raw && window.CallItDefauts, l = ['recto', 'verso'].filter(ctrLue).map(face => { const img = ctrImg(face), r = ctrLecture(img); return { j: r.j, face, img, L: r.L || (face === CTR.side ? CTR : CTR.faces[face]).L }; });
  // Un pli et un trait au même endroit de l'autre côté sont le même pli (31/12/2026, CallItIA.deuxFaces) : comparé ici, donc pareil sur tous les écrans
  return (window.CallItIA && CallItIA.deuxFaces ? CallItIA.deuxFaces(l) : l).map(x => ({ j: cor ? CallItDefauts.corrige(x.j, x.img, x.face) : x.j, face: x.face, img: x.img }));
}
// Les faces lues, au format des défauts d'une annonce (AE.zones, annonce-etat.js)
const ctrFacesZ = fx => ({ scan: true, faces: fx.map(x => ({ face: x.face, f: { url: x.img }, j: x.j })) });
function ctrNote(raw) {
  const rr = agFace('recto'), rv = agFace('verso'), G = ctrGrades(rr, rv);
  const fx = ctrIaFaces(raw), ias = fx.map(x => x.j);
  const crit = k => { let best = null; fx.forEach(({ j, face }) => { const s = Math.round(+(j.notes || {})[k]), d = ctrPoids(j, k), cor = !!(j.corr && j.corr[k]); if (s >= 1 && s <= 5 && (!best || s < best.s || s === best.s && d > best.d)) best = { s, d, face, cor, propre: !cor && ctrPropre4(j, s, k), txt: String(((j.courts || {})[UI] || {})[k] || j[k] || '').trim() }; }); return best; };
  const rows = [];
  const n10 = ctrSur10(fx), dn = ctrCentre10(rr, rv);
  if (dn) rows.push(['ctr', 'Centrage', dn.n, ctrMot('ctr', dn.n), dn.n === 10 ? F('Centré à l’avant et à l’arrière') : F(dn.dir === 'lr' ? 'Décalé en largeur à l’{0} ({1})' : 'Décalé en hauteur à l’{0} ({1})', F(dn.face === 'recto' ? 'avant' : 'arrière'), dn.txt), 'm']);
  ['coins', 'bords', 'surface'].forEach(k => { const r = crit(k), lab = { coins: 'Coins', bords: 'Bords', surface: 'Surface' }[k];
    rows.push(r ? [k, lab, n10[k], F(ctrMot(k, n10[k])), (r.s === 5 || r.propre) && !r.cor ? F('Rien de détecté, à vérifier sous d’autres angles') : r.txt, r.cor ? 'c' : 'e'] : [k, lab, null, 'À vérifier', '', 'v']); });
  // Écriture ou encre sur une face (mention MK) : 2 notes de moins pour la carte entière, donc aussi sur l'autre face (20/12/2026)
  const mkC = ias.some(j => j.mk === true);
  const psas = ias.map(j => Array.isArray(j.psa) && mkC && j.mk !== true ? j.psa.map(v => Math.max(1, +v - 2)) : j.psa).filter(p => Array.isArray(p) && p.length === 2 && p.every(v => v >= 1 && v <= 10));
  const bl = G.bl === 'oui' && G.psa >= 10 && ias.length > 0 && ['coins', 'bords', 'surface'].every(k => (crit(k) || {}).s === 5);
  let lo = G.psa, hi = G.psa, by = 'seul';
  if (psas.length) { hi = Math.min(G.psa, ...psas.map(p => Math.max(+p[0], +p[1]))); lo = Math.min(hi, ...psas.map(p => Math.min(+p[0], +p[1]))); by = Math.min(...psas.map(p => Math.max(+p[0], +p[1]))) <= G.psa ? 'etat' : 'ctr'; }
  // Une seule face montrée : PSA 8 au plus (l'autre face peut cacher un pli, une tache ou un coin abîmé)
  const une = !(rr && rv) && ias.length < 2; if (une && hi > CTR_UNE_FACE) { hi = CTR_UNE_FACE; lo = Math.min(lo, hi); by = 'face'; }
  // Zooms sur les défauts repérés par l'IA (« zones »), choisis comme sur l'image partagée (ctrZonesChoix)
  const txtFace = Object.fromEntries(['coins', 'bords', 'surface'].map(k => [k, (crit(k) || {}).face]));
  const zooms = ctrZonesChoix(fx.map((x, n) => ({ face: x.face, j: x.j, n })), txtFace).map(z => ({ k: z.k, img: fx[z.n].img, x: z.x, y: z.y, t: Math.max(5, Math.min(20, +z.taille || 6)), type: z.type, large: z.large, cas: z.cas, face: z.face, q: z.quoi && typeof z.quoi === 'object' ? String(z.quoi[UI] || z.quoi.fr || '').replace(/^./, c => c.toUpperCase()) : '' }));
  // Un endroit abîmé vu des deux côtés n'est compté qu'une fois, comme à la fin de l'analyse (CallItDefauts.comptes)
  const doubles = k => { try { return CallItDefauts.comptes(ctrIaFaces(true), k).doubles; } catch (er) { return 0; } };
  rows.forEach(r => { if (r[2] == null) return; const n = ctrAutres(fx, r[0], zooms.filter(z => z.k === r[0]).length + doubles(r[0])); if (n) r[4] = `${r[4]} · ${F(n > 1 ? '+{0} autres' : '+1 autre', n)}`; });
  const etat = ctrEtat(ias), cond = etat ? etat.code : undefined;
  // Corrigée par le propriétaire : la note de l'appli (sans les corrections) reste donnée à côté, partout
  let corr = null;
  if (!raw && ias.some(j => j.corr)) { const A = ctrNote(true), R = window.CallItDefauts ? CallItDefauts.resume(fx.map(x => x.img)) : {}; corr = { hi: A.hi, lo: A.lo, cond: A.cond, ...R };
    // Confirmer n'est pas corriger (revue du 23/12/2026 : « Tout confirmer » suffisait à écrire « Corrigée par le propriétaire »
    // sur l'image et le lien, pour une note inchangée) : vraie correction = un défaut retiré, ajouté, déplacé, ou une note qui bouge
    corr.reel = !!(R.retires || R.ajoutes || R.deplaces || A.hi !== hi || A.lo !== lo); }
  return { rows, lo, hi, by, bl: bl && !une, une, cond, etat, zooms, lim: ctrLimite(ias), corr };
}
// Photo du centrage avec ses traits (bleus : bords de la carte, verts : cadre de l'illustration), traits masquables
function ctrVue(img, L, traits) {
  const v = x => [`<line x1="${x}" y1="0" x2="${x}" y2="100"`], h = y => [`<line x1="0" y1="${y}" x2="100" y2="${y}"`];
  const ln = (a, col) => a.map(t => `${t} stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('');
  const svg = traits ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ln([...v(L[0]), ...v(L[3]), ...h(L[4]), ...h(L[7])], '#3b82f6')}${ln([...v(L[1]), ...v(L[2]), ...h(L[5]), ...h(L[6])], '#22c55e')}</svg>` : '';
  return `<div class="ctr-vue"><img src="${img}" alt="">${svg}</div>`;
}
async function ctrVueRemplir(box, it) {
  let rec = null; try { rec = await ctrDbGet(it.id); } catch (e) {}
  if (!rec || !box.isConnected) return;
  const on = !(it.ctr && it.ctr.traits === false);
  box.innerHTML = `<div class="ctr-vues">${['recto', 'verso'].filter(k => rec[k]).map(k => `<figure>${ctrVue(rec[k].img, rec[k].L, on)}<figcaption class="small">${esc(F(k === 'recto' ? 'Avant' : 'Arrière'))}</figcaption></figure>`).join('')}</div>
  <div class="row ctr-vue-act"><label class="small"><input type="checkbox" data-ctrtraits="${esc(it.id)}" ${on ? 'checked' : ''}> ${esc(F('Afficher les traits'))}</label>${rec.ia ? `<button type="button" class="btn small" data-ctrouvrir="${esc(it.id)}" data-voir="1">${esc(F('Voir l’analyse'))}</button>` : ''}<button type="button" class="btn small" data-ctrouvrir="${esc(it.id)}">${esc(F('Modifier le centrage'))}</button></div>`;
}
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !el.dataset.ctrtraits) return;
  const it = collection.find(x => x.id === el.dataset.ctrtraits); if (!it || !it.ctr) return;
  it.ctr.traits = el.checked; saveCol();
  const box = el.closest('.ctr-garde-vue'); if (box) ctrVueRemplir(box, it);
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ctrouvrir]'); if (!b) return;
  e.preventDefault(); const d = b.closest('dialog'); if (d) d.close('cancel'); ctrOuvrir(b.dataset.ctrouvrir, !!b.dataset.voir);
});
// Le centrage gardé sur un exemplaire, en une ligne (fiche de l'exemplaire, « Dans ma collection »)
function ctrLigne(it) {
  const m = it && it.ctr; if (!m || (!m.r && !m.v)) return '';
  const p = a => a ? `${a[0]}/${100 - a[0]} · ${a[1]}/${100 - a[1]}` : '';
  return [m.r ? F('avant {0}', p(m.r)) : '', m.v ? F('arrière {0}', p(m.v)) : '', m.psa ? F('PSA {0} au mieux', m.psa) : ''].filter(Boolean).join(' · ');
}

/* Ton exemplaire (sur l'écran du centrage) : 1re édition et langue, pour l'image de partage et la cote.
   1re édition : Cardmarket ne sépare pas son prix, même repère prudent que le Mode Live (×2,5), toujours dit « estimation ».
   Langue : même règle que la collection (ownLangK). */
const CTR_FIRST_K = 2.5;
// Version reverse choisie pour la carte à l'écran. CTR.rev garde la clé de la carte : le choix ne passe jamais à une autre (02/01/2027)
const ctrRev = c => !!c && CTR.rev === c.key && enReverse(c);
const REV_TITRE = /\breverse|\brev\.?\s*holo|\br\/?h\b|\bmirror/i; // le mot que les vendeurs mettent (même règle : cloudflare/ebay.js)
// Tampon « Edition 1 » dessiné d'après les cartes (26/12/2026) : jamais traduit (le « D » devenait « R » en allemand) ; 1 évidé dans un rond, EDITION en arc autour ; sombre ou clair selon le thème (Mode Live et Scanner)
const ED1_LOGO = `<svg data-noi18n class="lv-ed1 lv-tampon" viewBox="0 0 44 33" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M11.25 21.5a10.75 10.75 0 1 0 21.5 0a10.75 10.75 0 1 0-21.5 0zM24 13.9h-1.4l-4 2.3.6 1.2 1.5-.5v10.2l-2.4.5v1.5h8v-1.5l-2.3-.5z"/><g font-size="10" font-weight="800" font-family="Arial,Helvetica,sans-serif" stroke="currentColor" stroke-width=".9" stroke-linejoin="round"><text transform="translate(22 21.5) rotate(-81) translate(0 -13) scale(.86 1)" text-anchor="middle">E</text><text transform="translate(22 21.5) rotate(-54) translate(0 -13) scale(.86 1)" text-anchor="middle">D</text><text transform="translate(22 21.5) rotate(-26) translate(0 -13) scale(.86 1)" text-anchor="middle">I</text><text transform="translate(22 21.5) rotate(0) translate(0 -13) scale(.86 1)" text-anchor="middle">T</text><text transform="translate(22 21.5) rotate(26) translate(0 -13) scale(.86 1)" text-anchor="middle">I</text><text transform="translate(22 21.5) rotate(54) translate(0 -13) scale(.86 1)" text-anchor="middle">O</text><text transform="translate(22 21.5) rotate(81) translate(0 -13) scale(.86 1)" text-anchor="middle">N</text></g></svg>`;
// 1re édition au Scanner (26/12/2026 : « Illimitée / 1re édition » ne se comprenait pas) : le logo du tampon, puis Non / Oui
function ctrEd1(c) {
  const b = (v, on, t, k = 'first') => `<button class="chip${on ? ' on' : ''}" data-act="ctrex" data-k="${k}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  // Normale / Reverse (02/01/2027) : les mêmes mots que sur la fiche ; aucune carte n'a les deux choix dans les sets anglais
  const rev = c && enReverse(c) ? `<span class="ex-on" role="group" aria-label="${esc(tr('Version'))}">${b('0', !ctrRev(c), F('Normale'), 'rev')}${b('1', ctrRev(c), F('Reverse'), 'rev')}</span>` : '';
  if (!c || !PKM || !(c.f & 2) || rev) return rev;
  return `<span class="ex-ed1">${ED1_LOGO}<span>${F('1re édition')}</span></span><span class="ex-on" role="group" aria-label="${esc(tr('1re édition'))}">${b('0', !CTR.first, F('Non'))}${b('1', !!CTR.first, F('Oui'))}</span>`;
}
/* Haut de « Mesurer le centrage » et « Analyser la carte » (28/12/2026 : « on devrait pas afficher l'image aussi ? ») : la carte
   dans la langue de l'exemplaire, son nom à droite, puis l'édition et les langues */
// 1re édition du Set de Base : à la place de la cote, ses ventes réussies
const ctrVentes = c => CallItVentes.sansCote(c, CTR.first) ? `<span class="ctr-tete-c">${CallItVentes.texte(c, { lang: CTR.lang, ed1: true })}</span>` : '';
function ctrTete(c) {
  // Pas d'image officielle dans cette langue : sa photo, coupée au bord de la carte, plutôt qu'une carte d'une autre langue
  const l = CTR.lang, of = !l || !PKM || imgOrder(c, l)[0] === l, f = CTR.side === 'recto' ? CTR : CTR.faces.recto, L = f && f.img && f.L, w = L ? L[3] - L[0] : 0, h = L ? L[7] - L[4] : 0;
  const im = of || !(w > 20 && h > 20) ? cimg(c, { eager: true, lang: l && c.langs.includes(l) ? l : '' })
    : `<span class="ctr-tete-ph"><img src="${ctrSrc(f.img)}" alt="${esc(cardName(c))}" style="width:${1e4 / w}%;height:${1e4 / h}%;left:${-100 * L[0] / w}%;top:${-100 * L[4] / h}%"></span>`;
  const q = ctrCote(c);
  return `<div class="ctr-tete"><span class="mc-art">${im}</span><div class="ctr-tete-n"><b>${esc(cardName(c))}</b><span class="small"><span>${esc(setName(c.set))} · ${esc(numCode(c))}</span>${CTR.recCle ? `<button type="button" class="linkbtn" data-act="ctrquinon">${F('Ce n’est pas elle ?')}</button>` : ''}</span>${q ? `<span class="ctr-tete-c">${F(q.estim ? 'Cote estimée' : 'Cote')} <b>${ownMoney(q.u)}</b> <span class="small">(${ownMoney(q.lo)} – ${ownMoney(q.hi)})</span></span>` : ctrVentes(c)}</div>${ctrEx(c)}</div>`;
}
// Le même partout (Scanner, Mesurer, Analyser) : logo du tampon Non / Oui, puis les drapeaux (28/12/2026 ; avant, seulement au Scanner)
function ctrEx(c) {
  if (!c || !PKM) return '';
  const ed = ctrEd1(c);
  const lus = CTR.langVue && CTR.langVue.key === c.key && !c.langs.includes(CTR.langVue.l) ? [...c.langs, CTR.langVue.l] : c.langs; // langue lue sur la carte, absente de la base
  const lg = lus.length > 1 ? lus.map(l => { const n = esc((LANG[l] || {}).name ? tr(LANG[l].name) : l.toUpperCase()), dr = langFlag(l); // drapeaux seuls, comme la fenêtre Partager (22/12/2026)
    return `<button class="chip${dr ? ' ex-lg' : CTR.lang === l ? ' on' : ''}" data-act="ctrex" data-k="lang" data-v="${l}" aria-pressed="${CTR.lang === l}" aria-label="${n}" title="${n}">${dr || esc((LANG[l] || {}).short || l.toUpperCase())}</button>`; }).join('') : '';
  if (!ed && !lg) return '';
  const vu = ed && CTR.first && CTR.ed1Vu === c.key ? `<div class="small">${F('Tampon « Edition 1 » repéré sur ta photo, à gauche sous l’illustration : vérifie qu’il est bien là.')}</div>` : '';
  return `<div class="stack ex-bloc">${ed ? `<div class="chips wrap ex-ed">${ed}</div>${vu}` : ''}${lg ? `<div class="chips wrap ex-lgs" role="group" aria-label="${esc(tr('Langue'))}">${lg}</div>` : ''}</div>`;
}
// Cote CallIt! de l'exemplaire non gradé (devise de l'utilisateur, arrondie comme une cote) : { u, estim } ou null
function ctrCote(c) {
  const q = c && PKM && !CallItVentes.sansCote(c, CTR.first) ? (ctrRev(c) ? quoteHolo(c) : quote(c)) : null; if (!q) return null; // 1re édition du Set de Base : ses ventes, pas un calcul
  const lk = ownLangK(c, CTR.lang), fk = CTR.first && (c.f & 2) ? CTR_FIRST_K : 1;
  const k = lk * fk; // fourchette : la vente suivante y tombe 3 fois sur 4 (coteDe)
  return { u: prixAff(q.v * k), lo: roundP(toUser(q.lo * k)), hi: roundP(toUser(q.hi * k)), estim: lk !== 1 || fk !== 1 || q.conf === 0 };
}
/* Image de partage = modèle « verdict » validé le 27/11 (v24/v25, apercus/verdict-design/) :
   logo en haut à gauche, carte au centre, lien de l'analyse en haut à droite ; recto et verso en vedette avec les traits ;
   seuils ; 4 critères notés sur 10 (Centrage mesuré ici, Coins, Bords, Surface par la lecture IA si elle a été faite) ;
   bandeau État + Note estimée ; mention « Pré-analyse approximative générée par IA ». */
const CTR_COND_NAME = { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' };
/* État affiché (29/11/2026) : avant, c'était l'état choisi par l'IA, souvent « NM » alors qu'elle notait elle-même un léger
   blanchiment des coins du dos (Noctali Neo Discovery : NM pour nous, LP pour tout le groupe Facebook). L'état ne peut plus
   être meilleur que ce que disent les notes des coins, des bords et de la surface (le pire des deux faces), d'après la grille
   Cardmarket : 5 partout = l'avis de l'IA (MT ou NM) ; des défauts très légers (4) = NM, ou « NM/EX » s'ils sont 3 ou plus ;
   une usure visible (3) = EX, « EX/GD » si elle touche 2 critères ou plus ; abîmé (2) = « GD/LP », LP si plusieurs ; 1 = PL.
   Quand c'est limite, on montre les deux états (k = le meilleur, k2 = le moins bon ; les liens Cardmarket prennent k2).
   Repère : l'EX de Cardmarket correspond en gros au « LP » (Lightly Played) des groupes américains (TCGplayer). */
function ctrEtat(js) {
  const order = Object.keys(CTR_COND_NAME), pire = (...l) => l.filter(Boolean).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
  const ia = pire(...js.map(j => j && j.etat).filter(e => CTR_COND_NAME[e]));
  const sc = []; js.forEach(j => ['coins', 'bords', 'surface'].forEach(k => { const v = Math.round(+((j && j.notes) || {})[k]); if (v >= 1 && v <= 5) sc.push(v); }));
  if (!ia && !sc.length) return null;
  const min = sc.length ? Math.min(...sc) : 5, n = v => sc.filter(x => x === v).length;
  const regle = min >= 5 ? null : min === 4 ? (n(4) >= 3 ? ['NM', 'EX'] : ['NM']) : min === 3 ? (n(3) >= 2 ? ['EX', 'GD'] : ['EX']) : min === 2 ? (n(2) >= 2 ? ['LP'] : ['GD', 'LP']) : ['PL'];
  let k = regle ? regle[0] : ia || 'NM', k2 = regle ? regle[regle.length - 1] : k;
  if (ia && order.indexOf(ia) > order.indexOf(k)) { k = ia; if (order.indexOf(ia) >= order.indexOf(k2)) k2 = ia; }
  if (min >= 5 && ia) k = k2 = ia;
  return { k, k2, code: k === k2 ? k : `${k}/${k2}` };
}
// Nom de l'état dans la langue de l'écran ou de l'image (T : traduction de l'image partagée, F : celle de l'écran)
const ctrEtatNom = (e, lang, T) => e.k === e.k2 ? (lang === 'fr' ? `${CTR_COND_FR[e.k]} (${CTR_COND_NAME[e.k]})` : lang === 'en' ? CTR_COND_NAME[e.k] : `${T(CTR_COND_FR[e.k])} (${CTR_COND_NAME[e.k]})`)
  : (lang === 'en' ? `${CTR_COND_NAME[e.k]} / ${CTR_COND_NAME[e.k2]}` : `${T(CTR_COND_FR[e.k])} / ${T(CTR_COND_FR[e.k2])}`);
const CTR_COND_FR = { MT: 'Neuve', NM: 'Proche du neuf', EX: 'Excellente', GD: 'Bonne', LP: 'Légèrement jouée', PL: 'Jouée', PO: 'Abîmée' };
/* Les quatre notes sur 10, grille Beckett, comme « Vérifier une annonce » (27/12/2026 : « c'est pas mieux qu'on ait le même
   système de notation sur le scan aussi ? »). Avant : des notes sur 5, avec une fourchette pour la surface. */
// Centrage : la face qui donne la note la plus basse ; rien si aucune face n'est mesurée
function ctrCentre10(rr, rv) {
  return [['recto', rr], ['verso', rv]].filter(([, r]) => r).map(([face, r]) => {
    const a = Math.max(r.lr, 100 - r.lr), b = Math.max(r.tb, 100 - r.tb), w = Math.max(a, b), dir = a >= b ? 'lr' : 'tb';
    return { face, dir, txt: `${r[dir]}/${100 - r[dir]}`, n: CallItAnnonceEtat.entier(face === 'recto' ? bgsCentrage(w, null) : bgsCentrage(null, w)) };
  }).sort((x, y) => x.n - y.n)[0];
}
// Coins, bords, surface : la moins bonne des faces lues. Ancienne analyse au texte abîmé mais au niveau « parfait » : 9 au plus
function ctrSur10(fx) {
  const l = fx.map(({ j, face }) => { const s = CallItAnnonceEtat.sousFace(j, face);
    ['coins', 'bords', 'surface'].forEach(k => { const v = Math.round(+(j.notes || {})[k]); if (s[k] === 10 && v >= 1 && v < 5 && !ctrPropre4(j, v, k)) s[k] = { 4: 9, 3: 7, 2: 5, 1: 3 }[v]; }); return s; });
  return Object.fromEntries(['coins', 'bords', 'surface'].map(k => [k, l.length ? Math.min(...l.map(s => s[k])) : null]));
}
// De la note sur 10 au mot et à la couleur : 5 crans, 0 sans note
const ctrCran = (k, n) => !n ? 0 : n === 10 ? 5 : k === 'ctr' ? (n >= 9 ? 4 : n >= 7 ? 3 : n >= 5 ? 2 : 1) : n >= 7 ? 4 : n >= 5 ? 3 : n >= 3 ? 2 : 1;
const CTR_SCORE_WORD = ['', 'Décentré', 'Moyen', 'Bon', 'Très bon', 'Parfait'];
const CTR_CRIT_WORD = ['', 'Très abîmés', 'Abîmés', 'Usés', 'Bons', 'Parfaits'];
const ctrMot = (k, n) => (k === 'ctr' ? CTR_SCORE_WORD : k === 'surface' ? ['', 'Très marquée', 'Marquée', 'Rayée', 'Belle', 'Parfaite'] : CTR_CRIT_WORD)[ctrCran(k, n)];
