/* Onglet « Analyse publique » de la page du lien court (callitcards.com/zu42g), 29/11/2026.
   Les visiteurs pointent des défauts sur les photos, votent « Je le vois » / « Je ne le vois pas », donnent leur note,
   ajustent le centrage et peuvent dire un doute sur l'authenticité (vu par le propriétaire seul).
   Rien ne touche l'analyse de l'appli : ces avis s'affichent à part. Serveur : cloudflare/avis.js.
   Un avis par appareil : un nombre tiré au hasard est gardé sur l'appareil (callit.appareil), rien de personnel. */
(function () {
  'use strict';
  const cfgEl = document.getElementById('avis-cfg'); if (!cfgEl) return;
  const C = JSON.parse(cfgEl.textContent), T = C.T, root = document.getElementById('t-pub');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (s, ...v) => s.replace(/\{(\d)\}/g, (m, i) => v[+i]);
  const nb = x => C.lang === 'en' ? String(x) : String(x).replace('.', ',');
  const PART = { rayure: 'surface', pli: 'surface', tache: 'surface', coin_blanchi: 'coins', coin_arrondi: 'coins', bord_blanchi: 'bords', eclat: 'bords', autre: '' };
  const TYPES = Object.keys(PART);
  let app = ''; try { app = localStorage.getItem('callit.appareil') || ''; if (!/^[a-z0-9]{16,40}$/.test(app)) { app = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); localStorage.setItem('callit.appareil', app); } } catch (e) { app = ''; }
  const faces = ['recto', 'verso'].filter(k => C.faces[k]);
  let R = C.init || { personnes: 0, defauts: [], centrage: {} }, moi = { d: [], v: {}, n: null, c: {}, dt: false }, monId = '', face = faces[0] || 'recto', mode = '', feuille = null, ctrEd = null;
  const api = (p, o) => fetch('/api/analyse/' + C.code + '/' + p, o).then(r => r.ok ? r.json() : Promise.reject(r.status));
  const toast = t => { const d = document.createElement('div'); d.className = 'av-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };

  async function charger() {
    try { const r = await api('avis' + (app ? '?app=' + app : '')); if (r.cache) { R = { cache: true }; } else { R = r; if (r.moi) { monId = r.moi.id; moi = { d: place(r.moi.d || []), v: r.moi.v || {}, n: r.moi.n == null ? null : r.moi.n, c: r.moi.c || {}, dt: !!r.moi.dt }; } } } catch (e) { /* on garde ce que la page a reçu */ }
    dessine();
  }
  // Les défauts gardent leur place (leur numéro sert aux votes des autres) : un défaut retiré laisse un trou
  function place(l) { const a = []; l.forEach(x => { a[x.i] = { f: x.f, x: x.x, y: x.y, t: x.t, a: x.a }; }); for (let i = 0; i < a.length; i++) if (!a[i]) a[i] = null; return a; }
  async function envoyer(msg) {
    if (!app) { toast(T.erreur); return false; }
    try { const r = await api('avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app, ...moi }) }); monId = r.id || monId; if (msg) toast(msg); await charger(); return true; }
    catch (e) { toast(T.erreur); return false; }
  }
  const nom = d => d.t === 'autre' && d.a ? d.a : T.types[d.t] || d.t;
  const sous = d => [T.partie[PART[d.t]] || '', d.f === 'verso' ? (C.T.verso || '') : ''].filter(Boolean).join(' · ');

  function dessine() {
    if (R.cache) { root.innerHTML = `<div class="box small">${esc(T.cache)}</div>`; return; }
    const D = R.defauts || [], ici = D.map((d, i) => ({ d, n: i + 1 })).filter(o => o.d.f === face);
    const ret = D.filter(d => d.retenu).length, cf = (R.centrage || {})[face];
    const mk = o => `<button type="button" class="av-mk${o.d.retenu ? '' : ' k'}" data-av="voir" data-id="${o.d.id}" style="left:${o.d.x}%;top:${o.d.y}%">${o.n}</button>`;
    const seg = faces.length > 1 ? `<div class="av-seg">${faces.map(k => `<button type="button" data-av="face" data-v="${k}" class="${k === face ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : '';
    const row = (d, n) => {
      const mv = d.id.startsWith(monId) && monId ? 0 : moi.v[d.id] || 0, mien = monId && d.id.startsWith(monId);
      return `<div class="av-it${d.retenu ? '' : ' off'}" id="av-${d.id}"><span class="av-n${d.retenu ? '' : ' k'}">${n}</span><div class="av-tx"><b>${esc(nom(d))}</b><small>${esc(d.retenu ? sous(d) : T.pasRetenu)}</small></div>
      ${mien ? `<button type="button" class="av-vt" data-av="retirer" data-id="${d.id}">${esc(T.retirer)}</button>` : `<button type="button" class="av-vt${mv > 0 ? ' on' : ''}" data-av="oui" data-id="${d.id}" aria-label="${esc(T.voit)}">✓ ${d.oui}</button><button type="button" class="av-vt${mv < 0 ? ' no' : ''}" data-av="non" data-id="${d.id}" aria-label="${esc(T.voitPas)}">✕ ${d.non}</button>`}</div>`;
    };
    root.innerHTML = `<div class="av-top">
      <div class="av-col"><div class="av-card${mode === 'ajout' ? ' ajout' : ''}" data-av="carte"><img src="${esc(C.faces[face] || '')}" alt="" draggable="false">${ici.map(mk).join('')}</div>${seg}</div>
      <div class="box av-sum">${R.personnes ? `<div class="small">${esc(R.personnes > 1 ? fmt(T.avisDe, R.personnes) : T.avisDe1)}</div>
        ${R.note != null ? `<div class="av-big"><b>${nb(R.note)}</b> <span class="small">${esc(T.auMieux)}</span></div>` : ''}
        <div class="small">${esc(ret === 1 ? T.retenu1 : fmt(T.retenus, ret))}</div>${cf ? `<div class="small">${esc(fmt(T.ctr, `${cf.lr}/${100 - cf.lr} · ${cf.tb}/${100 - cf.tb}`, cf.n))}</div>` : ''}`
        : `<div class="small">${esc(T.aucun)}</div>`}
        <button type="button" class="btn p s" data-av="ajout">${mode === 'ajout' ? esc(T.annuler) : '＋ ' + esc(T.pointer)}</button>
        <button type="button" class="lnk" data-av="ctr">${esc(T.ajCtr)}</button></div></div>
      ${mode === 'ajout' ? `<div class="small av-hint">${esc(T.touche)}</div>` : ''}
      ${D.length ? `<div class="list av-list">${D.map((d, i) => row(d, i + 1)).join('')}</div><div class="row sp small"><span>${esc(T.legende)}</span><button type="button" class="lnk" data-av="signaler">${esc(T.signaler)}</button></div>`
        : `<div class="row sp small"><span></span><button type="button" class="lnk" data-av="signaler">${esc(T.signaler)}</button></div>`}
      <div class="row"><button type="button" class="btn s${moi.dt ? ' on' : ''}" data-av="doute" aria-pressed="${moi.dt}">${esc(moi.dt ? '✓ ' + T.doute : T.doute)}</button><span class="small">${esc(T.douteS)}</span></div>`;
    feuilleDessine(); ctrDessine();
  }

  // Feuille « Qu'est-ce que c'est ? » après avoir touché la carte
  function feuilleDessine() {
    let el = document.getElementById('av-sheet');
    if (!feuille) { if (el) el.remove(); const v = document.getElementById('av-dim'); if (v && !ctrEd) v.remove(); return; }
    if (!document.getElementById('av-dim')) document.body.insertAdjacentHTML('beforeend', '<div id="av-dim" class="av-dim" data-av="fermer"></div>');
    if (!el) { el = document.createElement('div'); el.id = 'av-sheet'; el.className = 'av-sheet'; document.body.appendChild(el); }
    const f = feuille, part = PART[f.t];
    el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.quoi)}</b>${part ? `<span class="av-tag">${esc(T.partie[part])}</span>` : ''}</div>
      <div class="av-chips">${TYPES.map(t => `<button type="button" class="chip${f.t === t ? ' on' : ''}" data-av="type" data-v="${t}">${esc(T.types[t])}</button>`).join('')}</div>
      ${f.t === 'autre' ? `<input class="av-in" maxlength="40" placeholder="${esc(T.precise)}" value="${esc(f.a || '')}" data-av-in="a">` : ''}
      <div class="small" style="margin-top:10px">${esc(T.taNote)}</div>
      <div class="av-chips">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button type="button" class="chip${f.n === n ? ' on' : ''}" data-av="note" data-v="${n}">${n}</button>`).join('')}</div>
      <div class="row sp" style="margin-top:14px"><button type="button" class="btn s" data-av="fermer">${esc(T.annuler)}</button><div class="row"><span class="small">${esc(T.unAvis)}</span><button type="button" class="btn p" data-av="envoyer"${f.t && (f.t !== 'autre' || (f.a || '').trim()) ? '' : ' disabled'}>${esc(T.envoyer)}</button></div></div>`;
  }

  // Ajuster le centrage : 4 traits bleus (bord de la carte) et 4 verts (début du dessin), à faire glisser
  function ctrDessine() {
    let el = document.getElementById('av-ctr');
    if (!ctrEd) { if (el) el.remove(); const v = document.getElementById('av-dim'); if (v && !feuille) v.remove(); return; }
    if (!document.getElementById('av-dim')) document.body.insertAdjacentHTML('beforeend', '<div id="av-dim" class="av-dim" data-av="fermer"></div>');
    if (!el) { el = document.createElement('div'); el.id = 'av-ctr'; el.className = 'av-sheet av-ctr'; document.body.appendChild(el); }
    const E = ctrEd, L = E.l[E.f], m = mesure(L), a = (C.appli || {})[E.f];
    const ln = (k, cls, pos, v) => `<i class="av-ln ${cls} ${v ? 'v' : 'h'}" data-ln="${k}" style="${v ? 'left' : 'top'}:${pos}%"></i>`;
    el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.ctrT)}</b>${faces.length > 1 ? `<div class="av-seg">${faces.map(k => `<button type="button" data-av="cface" data-v="${k}" class="${k === E.f ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : ''}</div>
      <div class="av-cc" id="av-cc"><img src="${esc(C.faces[E.f])}" alt="" draggable="false">
        ${ln('bl', 'b', L.bl, 1)}${ln('br', 'b', L.br, 1)}${ln('bt', 'b', L.bt, 0)}${ln('bb', 'b', L.bb, 0)}${ln('gl', 'g', L.gl, 1)}${ln('gr', 'g', L.gr, 1)}${ln('gt', 'g', L.gt, 0)}${ln('gb', 'g', L.gb, 0)}</div>
      <div class="small" style="text-align:center">${esc(T.ctrAide)}</div>
      <div class="box"><div class="row sp"><span class="small">${esc(T.ctrT)}</span><b class="num">${m ? `${m.lr}/${100 - m.lr} · ${m.tb}/${100 - m.tb}` : '–'}</b></div>${a ? `<div class="row sp"><span class="small">${esc(T.ctrApp)}</span><span class="small num">${nb(a.lr)}/${nb(Math.round((100 - a.lr) * 10) / 10)} · ${nb(a.tb)}/${nb(Math.round((100 - a.tb) * 10) / 10)}</span></div>` : ''}</div>
      <div class="row sp"><button type="button" class="btn s" data-av="fermer">${esc(T.annuler)}</button><div class="row"><span class="small">${esc(T.unAvis)}</span><button type="button" class="btn p" data-av="cenvoyer"${m ? '' : ' disabled'}>${esc(T.envoyer)}</button></div></div>`;
  }
  function mesure(L) {
    const l = L.gl - L.bl, r = L.br - L.gr, t = L.gt - L.bt, b = L.bb - L.gb;
    if (l <= 0 || r <= 0 || t <= 0 || b <= 0) return null;
    return { lr: Math.round(l / (l + r) * 1000) / 10, tb: Math.round(t / (t + b) * 1000) / 10 };
  }
  // Traits de départ : bord de la photo pour le bleu, et une bordure d'environ 6 % répartie comme le centrage de l'appli
  function traits(f) {
    const a = (C.appli || {})[f] || { lr: 50, tb: 50 }, bl = 1, br = 99, bt = 1, bb = 99, W = 2 * 5.5, H = 2 * 4.2;
    return { bl, br, bt, bb, gl: bl + W * a.lr / 100, gr: br - W * (100 - a.lr) / 100, gt: bt + H * a.tb / 100, gb: bb - H * (100 - a.tb) / 100 };
  }
  // Glisser un trait
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const t = e.target.closest('.av-ln'); if (!t || !ctrEd) return;
    const box = document.getElementById('av-cc').getBoundingClientRect(); drag = { k: t.dataset.ln, v: t.classList.contains('v'), box };
    t.setPointerCapture && t.setPointerCapture(e.pointerId); e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return; const b = drag.box, p = drag.v ? (e.clientX - b.left) / b.width * 100 : (e.clientY - b.top) / b.height * 100;
    ctrEd.l[ctrEd.f][drag.k] = Math.round(Math.max(0, Math.min(100, p)) * 10) / 10;
    const el = document.querySelector(`.av-ln[data-ln="${drag.k}"]`); if (el) el.style[drag.v ? 'left' : 'top'] = ctrEd.l[ctrEd.f][drag.k] + '%';
    const m = mesure(ctrEd.l[ctrEd.f]), nEl = document.querySelector('#av-ctr .num'); if (nEl) nEl.textContent = m ? `${m.lr}/${Math.round((100 - m.lr) * 10) / 10} · ${m.tb}/${Math.round((100 - m.tb) * 10) / 10}` : '–';
  });
  document.addEventListener('pointerup', () => { if (drag) { drag = null; ctrDessine(); } });

  document.addEventListener('input', e => { const i = e.target.closest('[data-av-in]'); if (i && feuille) { feuille.a = i.value; const b = document.querySelector('#av-sheet [data-av="envoyer"]'); if (b) b.disabled = !i.value.trim(); } });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-av]'); if (!b) return; const a = b.dataset.av;
    if (a === 'carte') {
      if (mode !== 'ajout') return; const r = b.getBoundingClientRect();
      const x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10;
      feuille = { f: face, x, y, t: '', a: '', n: moi.n }; mode = ''; dessine(); return;
    }
    if (a === 'face') { face = b.dataset.v; dessine(); return; }
    if (a === 'ajout') { mode = mode === 'ajout' ? '' : 'ajout'; dessine(); return; }
    if (a === 'voir') { const r = document.getElementById('av-' + b.dataset.id); if (r) { r.scrollIntoView({ behavior: 'smooth', block: 'center' }); r.classList.add('flash'); setTimeout(() => r.classList.remove('flash'), 1200); } return; }
    if (a === 'type') { feuille.t = b.dataset.v; feuilleDessine(); return; }
    if (a === 'note') { const n = +b.dataset.v; feuille.n = feuille.n === n ? null : n; feuilleDessine(); return; }
    if (a === 'fermer') { feuille = null; ctrEd = null; dessine(); return; }
    if (a === 'envoyer') {
      const nv = { f: feuille.f, x: feuille.x, y: feuille.y, t: feuille.t, a: feuille.t === 'autre' ? (feuille.a || '').trim().slice(0, 40) : '' };
      const trou = moi.d.indexOf(null); if (moi.d.length < 8) moi.d.push(nv); else moi.d[trou >= 0 ? trou : 7] = nv; moi.n = feuille.n;
      b.disabled = true; feuille = null; await envoyer(T.merci); return;
    }
    if (a === 'oui' || a === 'non') { const s = a === 'oui' ? 1 : -1, id = b.dataset.id; if (moi.v[id] === s) delete moi.v[id]; else moi.v[id] = s; dessine(); await envoyer(''); return; }
    if (a === 'retirer') { const i = +b.dataset.id.slice(6); if (!Number.isInteger(i) || !moi.d[i]) return; moi.d[i] = null; while (moi.d.length && moi.d[moi.d.length - 1] === null) moi.d.pop(); await envoyer(''); return; }
    if (a === 'doute') { moi.dt = !moi.dt; dessine(); await envoyer(moi.dt ? T.douteOn : ''); return; }
    if (a === 'signaler') { try { await api('signaler', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); toast(T.signale); } catch (er) { toast(T.erreur); } return; }
    if (a === 'ctr') { const l = {}; faces.forEach(k => { l[k] = traits(k); }); ctrEd = { f: face, l }; dessine(); return; }
    if (a === 'cface') { ctrEd.f = b.dataset.v; ctrDessine(); return; }
    if (a === 'cenvoyer') { const m = mesure(ctrEd.l[ctrEd.f]); if (!m) return; moi.c = Object.assign({}, moi.c, { [ctrEd.f]: m }); ctrEd = null; await envoyer(T.merci); return; }
  });

  // Onglets : Analyse publique (ouvert d'abord) et Analyse CallIt! (la page d'avant, sans changement)
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    document.getElementById('t-pub').hidden = b.dataset.tab !== 'pub'; document.getElementById('t-app').hidden = b.dataset.tab !== 'app';
  }));
  dessine(); charger();
})();
