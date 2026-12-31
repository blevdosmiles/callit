/* CallIt! · Fenêtres et messages : question, petit message en bas, et sortie en douceur des fenêtres. */
'use strict';

function prompt0(label, value, onOk) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><label class="field">${esc(label)}<input name="v" maxlength="40" value="${esc(value)}" required></label><div class="btns"><button class="btn" value="cancel" formnovalidate>Annuler</button><button class="btn primary" value="ok">OK</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  d.addEventListener('close', () => { const v = f.v.value.trim(); if (d.returnValue === 'ok' && v) onOk(v); d.remove(); });
  d.showModal(); f.v.focus();
}
function ask(question, okLabel, onOk, detail) { // detail : une phrase sous la question
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(question)}</b>${detail ? `<div class="small">${esc(detail)}</div>` : ''}<div class="btns"><button class="btn" value="cancel">Annuler</button><button class="btn primary ink" value="ok">${esc(okLabel)}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; d.remove(); if (ok) onOk(); });
  d.showModal();
}
let toastT;
/* 21/12/2026 (Jérémie : « une petite animation pour dire que le lien est copié ») : le bouton lui-même devient vert, une coche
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
    return f0.apply(this, arguments);
  };
  P.showModal = rouvre(modal0); P.show = rouvre(show0);
  // La page change (geste retour du téléphone, lien) : une fenêtre ouverte sur la page d'avant part avec elle. « Partager » restait
  // ouverte par-dessus l'accueil (24/12/2026). Ouverte à l'instant, elle appartient à la nouvelle page : on n'y touche pas.
  const page = u => ((String(u).split('#')[1] || '').split('?')[0]).replace(/\/$/, '');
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
  /* Bouton ou geste Retour d'Android, dans l'appli (24/12/2026, accord de Jérémie) : il ferme ce qui est ouvert par-dessus la page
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
