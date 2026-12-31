/* CallIt! · menus de choix et couleur perso aux couleurs de l'appli (12/12/2026).
   Les listes natives du téléphone (grande liste grise d'Android) et le sélecteur de couleur du système
   sont remplacés, partout dans l'appli, par une feuille CallIt! :
   - <select> : le menu fermé garde son aspect actuel ; au toucher, une feuille s'ouvre en bas (au milieu sur ordinateur)
     avec la liste des choix, le choix actuel coché en vert. Le choix change la valeur du <select> et envoie
     les événements « input » et « change » habituels : aucun écran n'a besoin d'être modifié.
   - <input type="color"> : feuille « Ma couleur » : un spectre à parcourir au doigt (teinte de gauche à droite, du clair
     au foncé de haut en bas), une bande de gris, et « Mes couleurs » (les 10 dernières choisies, gardées sur l'appareil).
   Un <select> ou un champ couleur avec data-natif garde le menu du système.
   États et langues (29/12/2026) : un <select> dont tous les choix sont des états (MT, NM…) ou des langues (fr, en…) est reconnu
   tout seul. Le menu fermé montre la pastille de couleur ou le drapeau du choix, la feuille aussi : aucun écran à modifier. */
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

  /* ---------- États et langues : pastille de couleur ou drapeau ---------- */
  const etats = () => (typeof COND_COL !== 'undefined' ? COND_COL : {}), drapeaux = () => (typeof LANG_FLAG !== 'undefined' ? LANG_FLAG : {});
  const sorte = sel => {
    const v = [...sel.options].map(o => o.value).filter(Boolean);
    return v.length < 2 ? '' : v.every(x => etats()[x]) ? 'etat' : v.every(x => drapeaux()[x]) ? 'langue' : '';
  };
  const image = (s, v) => (s === 'etat' && etats()[v] ? `<i class="cnd-d" style="--c:${etats()[v]}" aria-hidden="true"></i>` : s === 'langue' && drapeaux()[v] ? drapeaux()[v] : '');
  const fond = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, FONDS = {};
  const fondDe = (s, v) => FONDS[s + v] || (FONDS[s + v] = s === 'etat'
    ? fond(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="${etats()[v]}"/></svg>`)
    : fond(drapeaux()[v].replace(/^<svg[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><clipPath id="a"><rect width="30" height="20" rx="3"/></clipPath><g clip-path="url(#a)">').replace(/<\/svg>$/, '</g><rect x=".5" y=".5" width="29" height="19" rx="2.5" fill="none" stroke="#000" stroke-opacity=".22"/></svg>')));
  function habille(sel) {
    if (sel.multiple || sel.size > 1) { sel.dataset.pic = ''; return; }
    const s = sel.dataset.pic = sorte(sel), v = sel.value, ok = !!image(s, v);
    if (ok) sel.style.setProperty('--ch-pic', fondDe(s, v)); else sel.style.removeProperty('--ch-pic');
    sel.classList.toggle('ch-pic', ok);
  }
  const habilleSous = n => { if (n.nodeType !== 1) return; if (n.tagName === 'SELECT') habille(n); else if (n.tagName === 'OPTION' || n.tagName === 'OPTGROUP') { const s = n.closest('select'); if (s) habille(s); } else if (n.firstElementChild) n.querySelectorAll('select').forEach(habille); };
  new MutationObserver(l => { for (const r of l) r.addedNodes.forEach(habilleSous); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('change', ev => { const t = ev.target; if (t && t.tagName === 'SELECT' && t.dataset.pic) habille(t); }, true);
  document.querySelectorAll('select').forEach(habille);

  /* ---------- Menus de choix ---------- */
  let ouvert = 0;
  function ouvrirMenu(sel, clavier) {
    if (Date.now() - ouvert < 400 || document.querySelector('dialog.ch-menu')) return; ouvert = Date.now();
    const pic = sel.dataset.pic || '';
    const ligne = o => `<button type="button" class="ch-opt" role="option" data-i="${o.index}" aria-selected="${o.selected}"${o.disabled ? ' disabled' : ''}><span>${image(pic, o.value)}${e(o.textContent.trim())}</span>${o.selected ? check : ''}</button>`;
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
  // Couleurs gardées : les 10 dernières choisies, sur l'appareil
  const CLE = 'callit-couleurs-gardees';
  const gardees = () => { try { const l = JSON.parse(localStorage.getItem(CLE) || '[]'); return Array.isArray(l) ? l.filter(c => /^#[0-9a-f]{6}$/.test(c)).slice(0, 10) : []; } catch (x) { return []; } };
  const garder = c => { try { localStorage.setItem(CLE, JSON.stringify([c, ...gardees().filter(x => x !== c)].slice(0, 10))); } catch (x) { /* stockage indisponible */ } };

  // Spectre : de gauche à droite la teinte, de haut en bas du blanc au noir (couleur pure au milieu) ; à droite, les gris
  function ouvrirCouleur(inp) {
    if (Date.now() - ouvert < 400 || document.querySelector('dialog.ch-couleur')) return; ouvert = Date.now();
    let val = (/^#[0-9a-f]{6}$/i.test(inp.value) ? inp.value : '#ff8800').toLowerCase();
    let [h, s, l] = hex2hsl(val), gris = s < 15;
    const mes = gardees();
    const d = feuille('ch-couleur', `<div class="ch-tete"><b>${e(T('Ma couleur'))}</b><button type="button" class="ch-fermer" aria-label="${e(T('Fermer'))}">✕</button></div>
      <div class="ch-zone"><div class="ch-spectre" role="slider" tabindex="0" aria-label="${e(T('Couleur'))}"><span class="ch-curseur"></span></div><div class="ch-gris" role="slider" tabindex="0" aria-label="${e(typeof F === 'function' ? F('Gris') : 'Gris')}"><span class="ch-curseur"></span></div></div>
      ${mes.length ? `<div class="ch-mes"><span>${e(T('Mes couleurs'))}</span><div>${mes.map(c => `<button type="button" class="ch-pastille" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div></div>` : ''}
      <div class="ch-pied"><span class="ch-apercu"></span><span class="ch-code"></span><button type="button" class="btn small primary" data-a="ok">${e(T('Choisir'))}</button></div>`);
    const sp = d.querySelector('.ch-spectre'), gr = d.querySelector('.ch-gris');
    const maj = () => {
      const c1 = sp.querySelector('.ch-curseur'), c2 = gr.querySelector('.ch-curseur');
      c1.hidden = gris; c2.hidden = !gris;
      if (!gris) { c1.style.left = (h / 360 * 100) + '%'; c1.style.top = (100 - l) + '%'; } else c2.style.top = (100 - l) + '%';
      d.style.setProperty('--ch-v', val);
      d.querySelector('.ch-code').textContent = val.toUpperCase();
      d.querySelectorAll('.ch-pastille').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === val)));
    };
    const suivre = (el, surGris) => {
      const poser = ev => {
        const r = el.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
        gris = surGris; l = Math.round(100 - y * 100);
        if (!surGris) { h = Math.min(359, Math.round(x * 360)); s = 100; }
        val = gris ? hsl2hex(0, 0, l) : hsl2hex(h, 100, l); maj();
      };
      el.addEventListener('pointerdown', ev => { ev.preventDefault(); el.setPointerCapture(ev.pointerId); poser(ev); const m = ev2 => poser(ev2), f = () => { el.removeEventListener('pointermove', m); el.removeEventListener('pointerup', f); el.removeEventListener('pointercancel', f); }; el.addEventListener('pointermove', m); el.addEventListener('pointerup', f); el.addEventListener('pointercancel', f); });
      el.addEventListener('keydown', ev => { // flèches : déplacer le curseur
        const k = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[ev.key]; if (!k) return; ev.preventDefault();
        gris = surGris; if (!surGris) h = (h + k[0] + 360) % 360; l = Math.min(100, Math.max(0, l + k[1]));
        val = gris ? hsl2hex(0, 0, l) : hsl2hex(h, 100, l); maj();
      });
    };
    suivre(sp, false); suivre(gr, true);
    const m = d.querySelector('.ch-mes');
    if (m) m.addEventListener('click', ev => { const b = ev.target.closest('.ch-pastille'); if (!b) return; val = b.dataset.c; const x = hex2hsl(val); gris = x[1] < 15; h = x[0]; l = x[2]; maj(); });
    d.querySelector('.ch-fermer').onclick = () => d.close();
    d.querySelector('[data-a="ok"]').onclick = () => { d.close(); garder(val); if (val !== (inp.value || '').toLowerCase()) { inp.value = val; envoyer(inp); } };
    maj();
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
