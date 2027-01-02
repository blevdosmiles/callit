/* CallIt! · Fenêtres et messages : question, petit message en bas, et sortie en douceur des fenêtres. */
'use strict';

function prompt0(label, value, onOk) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><label class="field">${esc(label)}<input name="v" maxlength="40" value="${esc(value)}" required></label><div class="btns"><button class="btn" value="cancel" formnovalidate>Annuler</button><button class="btn primary" value="ok">OK</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  d.addEventListener('close', () => { const v = f.v.value.trim(); if (d.returnValue === 'ok' && v) onOk(v); d.remove(); });
  d.showModal(); f.v.focus();
}
function ask(question, okLabel, onOk, detail, non) { // detail : une phrase sous la question ; non : le bouton qui ne change rien, « Annuler » sinon
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(question)}</b>${detail ? `<div class="small">${esc(detail)}</div>` : ''}<div class="btns"><button class="btn" value="cancel">${esc(non || tr('Annuler'))}</button><button class="btn primary ink" value="ok">${esc(okLabel)}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; d.remove(); if (ok) onOk(); });
  d.showModal();
}
/* Menu « … » : le nom de ce qu'on a touché, puis une ligne par action (les lignes des Réglages, 01/01/2027). La croix ou le fond ferme.
   lignes : [valeur, picto, texte, rouge ?], les vides sont ignorées ; fait(valeur) après la fermeture. */
const PICTOS_ACTIONS = {
  share: ICONS.share, loupe: ICONS.search, classeur: ICONS.coll, salle: ICONS.home, bin: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
  carte: '<rect x="5.5" y="2.5" width="13" height="19" rx="2"/><rect x="8.5" y="5.5" width="7" height="6.5" rx=".8"/><path d="M8.5 15.5h7M8.5 18h4"/>',
  crayon: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13.5 7.5l3 3"/>', drapeau: '<path d="M6 21V4c4-2.5 7 2 12 0v9c-5 2-8-2.5-12 0"/>',
  etoile: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>', cadeau: ICONS.cadeau,
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14.5h3v3M20.5 14v3M14 20.5h3M20.5 20.5h.01"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.1-.5-1.4.3-2.7 1.9-2.7H18a3 3 0 0 0 3-3.2C21 7 17 3 12 3z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.8h.01" stroke-width="2.6"/>',
  bloquer: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>', sortir: '<path d="M14 4H6v16h8M10.5 12H20M16.5 8l4 4-4 4"/>'
};
function feuilleActions(titre, lignes, fait) {
  const d = document.createElement('dialog'); d.className = 'sheet fa-sheet'; d.tabIndex = -1;
  d.innerHTML = `<form class="sheet-in" method="dialog"><div class="row"><b class="grow fa-t" data-noi18n>${esc(titre)}</b><button class="iconbtn" value="cancel" aria-label="${esc(tr('Fermer'))}">✕</button></div>
    <div class="rg-panel">${lignes.filter(Boolean).map(([v, ic, t, rouge]) => `<button class="rg-row" value="${v}">${rgIc(rouge ? 'var(--loss)' : 'var(--gain)', PICTOS_ACTIONS[ic])}<b class="rg-t${rouge ? ' rg-red' : ''}">${esc(t)}</b></button>`).join('')}</div></form>`;
  document.body.appendChild(d);
  d.addEventListener('click', e => { if (e.target === d) d.close('cancel'); });
  d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v && v !== 'cancel') fait(v); });
  d.showModal(); d.focus({ preventScroll: true });
}
let toastT;
/* 21/12/2026 (« une petite animation pour dire que le lien est copié ») : le bouton lui-même devient vert, une coche
   s'y dessine avec « Copié », puis il reprend son texte 2 s après. Sa largeur est gardée pour que rien ne bouge autour. */
function copieFaite(b) {
  if (!b || b.dataset.copie) return; const avant = b.innerHTML; b.dataset.copie = '1'; b.style.width = b.offsetWidth + 'px'; b.style.height = b.offsetHeight + 'px'; // même taille pendant « Copié » (22/12/2026 : il grandissait)
  b.innerHTML = `<svg class="copie-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>${esc(tr('Copié'))}</span>`;
  b.classList.add('copie-faite'); b.setAttribute('aria-live', 'polite');
  setTimeout(() => { if (!b.isConnected) return; b.classList.remove('copie-faite'); b.innerHTML = avant; delete b.dataset.copie; b.style.width = b.style.height = ''; }, 2000);
}
function toast(msg) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.classList.remove('sortie'); t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => toastSortie(t), toastDuree(msg)); }
// Un message long reste le temps d'être lu : avant, les trois lignes de « Il te faut 10 crédits… » partaient en 2 s (29/12/2026)
function toastDuree(msg) { return Math.min(8000, 2200 + Math.max(0, String(msg || '').length - 45) * 40); }
// Le petit message s'efface en fondu au lieu de disparaître d'un coup (12/12/2026)
function toastSortie(t) { if (calmMotion() || !t.isConnected) return t.remove(); t.classList.add('sortie'); toastT = setTimeout(() => t.remove(), 160); }
/* Un bloc s'ouvre, part ou change de taille dans la page (01/01/2027) : ce qui suit glisse à sa nouvelle place au lieu de sauter, et ce qui
   vient d'apparaître se montre en 0,2 s. fn change l'écran ; sel : les blocs à suivre, frères les uns des autres. */
function enDouceur(sel, fn) {
  if (calmMotion()) return fn();
  const avant = new Map([...document.querySelectorAll(sel)].map(e => [e, e.getBoundingClientRect()])), r = fn();
  for (const e of document.querySelectorAll(sel)) {
    const b = e.getBoundingClientRect(), a = avant.get(e), vu = b.bottom > 0 && b.top < innerHeight; if (!b.height) continue;
    if (!a || !a.height) { if (vu) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }); continue; }
    const y = a.top - b.top; if (Math.abs(y) > 2 && (vu || (a.bottom > 0 && a.top < innerHeight))) e.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3, .8, .3, 1)' });
  }
  return r;
}
/* Fenêtres (<dialog>) refermées en douceur (12/12/2026, « pas de changement brut ») : l'ouverture est animée en CSS
   (styles.css), la fermeture ici, pour toutes les fenêtres de l'appli sans toucher à chaque écran. close(), un bouton
   de formulaire « dialog » et la touche Échap jouent un court fondu (160 ms) puis ferment vraiment : l'événement
   « close » (et la valeur choisie) arrive comme avant, juste après. Moins d'animations demandées : fermeture immédiate. */
(function dlgSortie() {
  const P = window.HTMLDialogElement && HTMLDialogElement.prototype; if (!P || P.ciDoux) return; P.ciDoux = true;
  const close0 = P.close, modal0 = P.showModal, show0 = P.show;
  const anime = d => d.open && d.isConnected && !calmMotion() && typeof d.getAnimations === 'function';
  P.close = function () {
    if (this.ciT) return; // déjà en train de se fermer
    if (!anime(this)) return close0.apply(this, arguments);
    const args = arguments; this.classList.add('dlg-sortie');
    this.ciT = setTimeout(() => { this.ciT = 0; this.classList.remove('dlg-sortie'); if (this.open) close0.apply(this, args); }, 170);
  };
  const ouvertA = new WeakMap(); // fenêtre → moment de son ouverture
  const rouvre = (f0) => function () { // rouverte pendant le fondu : on annule la fermeture
    if (this.ciT) { clearTimeout(this.ciT); this.ciT = 0; this.classList.remove('dlg-sortie'); if (this.open) return; }
    ouvertA.set(this, performance.now());
    const r = f0.apply(this, arguments); if (ro && this.matches('.sheet')) ro.observe(this);
    return r;
  };
  P.showModal = rouvre(modal0); P.show = rouvre(show0);
  /* Une fenêtre dont le contenu change (un champ en plus, une liste plus courte) grandit ou rétrécit sans saut (01/01/2027) :
     elle repart de son ancienne taille et glisse jusqu'à la nouvelle. Rien pendant l'ouverture, ni quand l'écran change de taille. */
  const TAILLE = new WeakMap(); let ecranH = innerHeight;
  const ro = window.ResizeObserver && new ResizeObserver(l => {
    const tourne = ecranH !== innerHeight; ecranH = innerHeight;
    for (const { target: d } of l) {
      if (!d.open) { TAILLE.delete(d); continue; }
      const h = d.offsetHeight, h0 = TAILLE.get(d); TAILLE.set(d, h);
      if (!h0 || tourne || Math.abs(h - h0) < 16 || d.ciT || calmMotion() || performance.now() - (ouvertA.get(d) || 0) < 260) continue;
      const basse = innerHeight - d.getBoundingClientRect().bottom < 2, e = h - h0;
      const t = basse ? e : e / 2, bord = basse && e < 0 ? `0 ${-e}px 0 0 ${getComputedStyle(d).backgroundColor}` : null; // plus courte : son fond continue dessous le temps de descendre
      d.animate([{ transform: `translateY(${t}px)`, ...(bord && { boxShadow: bord }) }, { transform: 'none', ...(bord && { boxShadow: bord }) }], { duration: 240, easing: 'cubic-bezier(.2, .8, .25, 1)' });
    }
  });
  // La page change (geste retour du téléphone, lien) : une fenêtre ouverte sur la page d'avant part avec elle. « Partager » restait
  // ouverte par-dessus l'accueil (24/12/2026). Ouverte à l'instant, elle appartient à la nouvelle page : on n'y touche pas.
  const page = u => ((ADR.fr(u).split('#')[1] || '').split('?')[0]).replace(/\/$/, '');
  addEventListener('hashchange', e => {
    if (page(e.oldURL) === page(e.newURL)) return;
    document.querySelectorAll('dialog[open]').forEach(d => { if (!d.ciT && performance.now() - (ouvertA.get(d) || 0) > 120) close0.call(d); });
  });
  // Bouton d'un formulaire method="dialog" : même valeur rendue que la fermeture du navigateur
  addEventListener('submit', e => {
    const f = e.target, sb = e.submitter; if (e.defaultPrevented || !f || !f.closest) return;
    const m = ((sb && sb.getAttribute('formmethod')) || f.getAttribute('method') || '').toLowerCase(); if (m !== 'dialog') return;
    const d = f.closest('dialog'); if (!d || !anime(d)) return;
    e.preventDefault(); if (sb && sb.hasAttribute('value')) d.close(sb.value); else d.close();
  });
  // Échap / retour : après les écouteurs de la fenêtre elle-même (certaines empêchent de fermer pendant un envoi)
  addEventListener('cancel', e => {
    const d = e.target; if (!(d instanceof HTMLDialogElement)) return;
    d.addEventListener('cancel', ev => { if (!ev.defaultPrevented && anime(d)) { ev.preventDefault(); d.close(); } }, { once: true });
  }, true);
  /* Bouton ou geste Retour d'Android, dans l'appli (accord du 24/12/2026) : il ferme ce qui est ouvert par-dessus la page
     (fenêtre, menu, carte agrandie, atelier, attente de l'analyse), et la page ne bouge pas ; le suivant recule d'une page. Sans cet
     écouteur, l'appli reculait à chaque fois et la fenêtre partait avec la page. Rien ne change sur le site, où le navigateur décide. */
  const fermeDessus = () => {
    const d = [...document.querySelectorAll('dialog[open]')].filter(x => !x.ciT).sort((x, y) => (ouvertA.get(y) || 0) - (ouvertA.get(x) || 0))[0];
    if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return true; }
    if (document.querySelector('.px-atelier, .scz, .aa, .dw-wrap.open')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    const b = document.querySelector('.arr-hits.arr-on [data-arr-hit="0"]'); if (b) { b.click(); return true; }
    return false;
  };
  const App = NATIF && Capacitor.Plugins && Capacitor.Plugins.App;
  if (App && App.addListener) App.addListener('backButton', e => {
    let ferme = false; try { ferme = fermeDessus(); } catch (x) { console.error(x); }
    if (!ferme && e && e.canGoBack) history.back();
  });
})();
