/* CallIt! · menus de choix et couleur perso aux couleurs de l'appli (12/12/2026).
   Les listes natives du téléphone (grande liste grise d'Android) et le sélecteur de couleur du système
   sont remplacés, partout dans l'appli, par une feuille CallIt! :
   - <select> : le menu fermé garde son aspect actuel ; au toucher, une feuille s'ouvre en bas (au milieu sur ordinateur)
     avec la liste des choix, le choix actuel coché en vert. Le choix change la valeur du <select> et envoie
     les événements « input » et « change » habituels : aucun écran n'a besoin d'être modifié.
   - <input type="color"> : feuille « Ma couleur » avec une palette de nuances et deux réglettes (teinte, clarté).
   Un <select> ou un champ couleur avec data-natif garde le menu du système. */
(() => {
  const T = s => (typeof tr === 'function' ? tr(s) : s);
  const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const vise = el => el && !el.disabled && !el.multiple && !(el.tagName === 'SELECT' && el.size > 1) && !el.hasAttribute('data-natif');
  const check = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // Titre de la feuille : aria-label du menu, sinon le texte de son étiquette (« tri : » → « Tri »)
  function titre(sel) {
    let t = sel.getAttribute('aria-label') || '';
    const lab = sel.closest('label');
    if (!t && lab) { const c = lab.cloneNode(true); c.querySelectorAll('select, button, .sr').forEach(x => x.remove()); t = c.textContent.trim(); }
    if (!t && sel.id) { const l = document.querySelector(`label[for="${CSS.escape(sel.id)}"]`); if (l) t = l.textContent.trim(); }
    t = t.replace(/\s*:\s*$/, '');
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : T('Choisir');
  }

  function feuille(cls, html) {
    const d = document.createElement('dialog');
    d.className = 'sheet ch-sheet ' + cls; d.tabIndex = -1;
    d.innerHTML = `<div class="sheet-in">${html}</div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', ev => { if (ev.target === d) d.close(); }); // toucher le fond ferme
    d.showModal(); d.focus({ preventScroll: true });
    return d;
  }
  const envoyer = el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };

  /* ---------- Menus de choix ---------- */
  let ouvert = 0;
  function ouvrirMenu(sel, clavier) {
    if (Date.now() - ouvert < 400 || document.querySelector('dialog.ch-menu')) return; ouvert = Date.now();
    const ligne = o => `<button type="button" class="ch-opt" role="option" data-i="${o.index}" aria-selected="${o.selected}"${o.disabled ? ' disabled' : ''}><span>${e(o.textContent.trim())}</span>${o.selected ? check : ''}</button>`;
    const liste = [...sel.children].map(n => n.tagName === 'OPTGROUP'
      ? `<div class="ch-groupe">${e(n.label)}</div>${[...n.children].map(ligne).join('')}`
      : n.tagName === 'OPTION' && !n.hidden ? ligne(n) : '').join('');
    const d = feuille('ch-menu', `<div class="ch-tete"><b>${e(titre(sel))}</b><button type="button" class="ch-fermer" aria-label="${e(T('Fermer'))}">✕</button></div><div class="ch-liste" role="listbox">${liste}</div>`);
    d.querySelector('.ch-fermer').onclick = () => d.close();
    d.querySelector('.ch-liste').addEventListener('click', ev => {
      const b = ev.target.closest('.ch-opt'); if (!b || b.disabled) return;
      const i = +b.dataset.i, avant = sel.selectedIndex;
      d.close(); sel.focus({ preventScroll: true });
      if (i !== avant) { sel.selectedIndex = i; envoyer(sel); }
    });
    const cur = d.querySelector('.ch-opt[aria-selected="true"]');
    if (cur) cur.scrollIntoView({ block: 'center' });
    (clavier && (cur || d.querySelector('.ch-opt:not(:disabled)')) || d).focus({ preventScroll: true }); // au doigt : pas de cadre de focus sur la ligne
  }

  /* ---------- Couleur perso ---------- */
  const hex2hsl = h => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [30, 100, 50];
    const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn;
    let hh = 0, s = 0;
    if (dd) { s = dd / (1 - Math.abs(2 * l - 1)); hh = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; hh = Math.round(hh * 60 + 360) % 360; }
    return [hh, Math.round(s * 100), Math.round(l * 100)];
  };
  const hsl2hex = (h, s, l) => {
    s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
    return '#' + f(0) + f(8) + f(4);
  };
  // Palette : 10 teintes × 4 clartés, puis une rangée de gris
  const TEINTES = [0, 18, 36, 52, 90, 140, 175, 205, 235, 285], CLARTES = [80, 62, 48, 32];
  const PALETTE = [...CLARTES.flatMap(l => TEINTES.map(h => hsl2hex(h, l > 70 ? 85 : 78, l))), ...[100, 86, 70, 55, 42, 30, 20, 12, 6, 0].map(l => hsl2hex(0, 0, l))];

  function ouvrirCouleur(inp) {
    if (Date.now() - ouvert < 400 || document.querySelector('dialog.ch-couleur')) return; ouvert = Date.now();
    let [h, s, l] = hex2hsl(inp.value); if (s < 15) s = 85;
    let val = (inp.value || '#ff8800').toLowerCase();
    const d = feuille('ch-couleur', `<div class="ch-tete"><b>${e(T('Ma couleur'))}</b><button type="button" class="ch-fermer" aria-label="${e(T('Fermer'))}">✕</button></div>
      <div class="ch-pal" role="group" aria-label="${e(T('Palette'))}">${PALETTE.map(c => `<button type="button" class="ch-pastille" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
      <label class="ch-reg"><span>${e(T('Teinte'))}</span><input type="range" min="0" max="359" data-r="h" aria-label="${e(T('Teinte'))}"></label>
      <label class="ch-reg"><span>${e(T('Clarté'))}</span><input type="range" min="8" max="92" data-r="l" aria-label="${e(T('Clarté'))}"></label>
      <div class="ch-pied"><span class="ch-apercu"></span><span class="ch-code"></span><button type="button" class="btn small primary" data-a="ok">${e(T('Choisir'))}</button></div>`);
    const rh = d.querySelector('[data-r="h"]'), rl = d.querySelector('[data-r="l"]');
    const maj = (fromReg) => {
      if (fromReg) val = hsl2hex(h, s, l);
      rh.value = h; rl.value = l;
      d.style.setProperty('--ch-v', val);
      d.style.setProperty('--ch-tl', `linear-gradient(90deg, ${hsl2hex(h, s, 8)}, ${hsl2hex(h, s, 50)}, ${hsl2hex(h, s, 92)})`);
      d.querySelector('.ch-code').textContent = val.toUpperCase();
      d.querySelectorAll('.ch-pastille').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === val)));
    };
    rh.addEventListener('input', () => { h = +rh.value; if (s < 15) s = 85; maj(true); });
    rl.addEventListener('input', () => { l = +rl.value; maj(true); });
    d.querySelector('.ch-pal').addEventListener('click', ev => {
      const b = ev.target.closest('.ch-pastille'); if (!b) return;
      val = b.dataset.c; const x = hex2hsl(val); l = x[2]; if (x[1] >= 15) { h = x[0]; s = x[1]; } maj(false);
    });
    d.querySelector('.ch-fermer').onclick = () => d.close();
    d.querySelector('[data-a="ok"]').onclick = () => { d.close(); if (val !== (inp.value || '').toLowerCase()) { inp.value = val; envoyer(inp); } };
    maj(false);
  }

  /* ---------- Interception des menus du système ---------- */
  const cible = ev => {
    const t = ev.target;
    if (t && t.tagName === 'SELECT' && vise(t)) return t;
    if (t && t.tagName === 'INPUT' && t.type === 'color' && vise(t)) return t;
    return null;
  };
  const ouvrir = (el, clavier) => (el.tagName === 'SELECT' ? ouvrirMenu(el, clavier) : ouvrirCouleur(el));
  let dep = null;
  document.addEventListener('touchstart', ev => { const el = cible(ev); dep = el ? { el, x: ev.touches[0].clientX, y: ev.touches[0].clientY } : null; }, { capture: true, passive: true });
  document.addEventListener('touchend', ev => {
    const el = cible(ev); if (!el || !dep || dep.el !== el) return;
    const t = ev.changedTouches[0]; if (Math.hypot(t.clientX - dep.x, t.clientY - dep.y) > 10) return; // la page défile : rien
    ev.preventDefault(); dep = null; ouvrir(el);
  }, { capture: true, passive: false });
  document.addEventListener('mousedown', ev => { const el = cible(ev); if (!el || el.tagName !== 'SELECT') return; ev.preventDefault(); ouvrir(el); }, true);
  document.addEventListener('click', ev => {
    // champ couleur (souvent caché dans une étiquette ronde) : le clic ouvre normalement le sélecteur du système
    const el = cible(ev); if (!el || el.tagName !== 'INPUT') return; ev.preventDefault(); ouvrir(el);
  }, true);
  document.addEventListener('keydown', ev => {
    const el = cible(ev); if (!el) return;
    if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'F4' || (ev.altKey && /^Arrow(Down|Up)$/.test(ev.key))) { ev.preventDefault(); ouvrir(el, true); }
  }, true);
})();
