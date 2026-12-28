/* CallIt! · Photo guidée (24/12/2026, Jérémie : la photo se prend toute seule quand la carte est bien placée, recto puis verso).
   Caméra plein écran ouverte par « Photo » de « Analyser une carte » (scanner-carte.js) et par « Analyser une carte » de la fenêtre
   du scan (voyage.js). Le contour suit la carte (detectCorners, redresse.js) ; carte entière, assez grande, téléphone à plat et
   immobile : le contour se remplit, la photo part. Rien n'est envoyé. Le déclencheur et la galerie restent toujours là.
   Netteté : vraie photo de l'appareil quand le navigateur sait la prendre (ImageCapture : Chrome Android) ; sinon (iPhone)
   l'image de la vidéo, demandée dans la plus grande taille possible. */
(function () {
  'use strict';
  const T = s => (typeof tr === 'function' ? tr(s) : s);
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const etape = n => { if (window.CallItEtape) CallItEtape(n); };
  const GUIDE = [[0.12, 0.2], [0.88, 0.2], [0.88, 0], [0.12, 0]]; // les deux derniers y se calculent avec la taille de l'écran (carte 63 × 88)
  const R = {
    pas: 90,        // pause entre deux lectures de l'image (ms) : l'écran reste fluide
    largeur: 0.5,   // la carte fait au moins la moitié de la largeur de l'écran
    biais: 0.06,    // côtés opposés presque égaux : téléphone à plat au-dessus de la carte
    bouge: 0.022,   // déplacement permis pendant la mise au point (part de la largeur)
    tient: 800,     // carte immobile pendant ce temps (ms) avant la photo
    autre: 0.45     // image assez différente du recto : la carte a été retournée (même mesure que scan-continu.js)
  };
  const dispo = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.CallItRedresse && CallItRedresse.detectCorners
    && window.HTMLDialogElement && window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const FLECHE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  const IMAGE = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l5-5 4 4 3-3 4 4"/></svg>';
  let ouverte = null;

  // Petite empreinte de la carte (12 × 16 gris, lumière égalisée), pour savoir si elle a été retournée
  function empreinte(cv, q) {
    const xs = q.map(p => p[0] * cv.width), ys = q.map(p => p[1] * cv.height), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
    const c = document.createElement('canvas'); c.width = 12; c.height = 16; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(cv, x, y, w, h, 0, 0, 12, 16);
    const d = g.getImageData(0, 0, 12, 16).data, a = new Float32Array(192); let m = 0, v = 0;
    for (let i = 0; i < 192; i++) { a[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; m += a[i]; }
    m /= 192; for (const b of a) v += (b - m) ** 2; v = Math.sqrt(v / 192) || 1;
    return a.map(b => (b - m) / v);
  }
  const ecart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return 1 - s / a.length; };

  /* o.face : 'recto' ou 'verso' ; o.deux : le verso suit le recto ; o.fini({ recto, verso }) : fichiers pris ; o.reste() : faux si l'écran a changé */
  function ouvrir(o) {
    if (ouverte) return;
    const d = document.createElement('dialog'); d.className = 'pg'; ouverte = d;
    const deux = !!o.deux, faces = deux ? ['recto', 'verso'] : [o.face === 'verso' ? 'verso' : 'recto'], pris = {};
    d.setAttribute('aria-label', T('Prendre la photo'));
    d.innerHTML = `<video playsinline muted autoplay></video><svg class="pg-c" aria-hidden="true"><path class="a"/><path class="b" pathLength="100"/></svg>
      <div class="pg-h"><button type="button" class="pg-r" data-pg="fermer" aria-label="${E(T('Retour'))}">${FLECHE}</button><h1></h1>${deux ? '<div class="pg-v" aria-hidden="true"><i></i><i></i></div>' : ''}</div>
      <div class="pg-m" role="status" aria-live="polite"><span></span></div>
      <div class="pg-b"><label class="pg-r" aria-label="${E(T('Choisir une photo'))}">${IMAGE}<input type="file" accept="image/*" class="sr"></label><button type="button" class="pg-d" data-pg="photo" aria-label="${E(T('Prendre la photo'))}" disabled></button><button type="button" class="pg-t" data-pg="fin" hidden>${E(T('Terminer'))}</button></div>`;
    document.body.appendChild(d); d.showModal();
    const vid = d.querySelector('video'), svg = d.querySelector('svg.pg-c'), A = svg.querySelector('.a'), B = svg.querySelector('.b'), bt = d.querySelector('.pg-d'), msg = d.querySelector('.pg-m span');
    let flux = null, face = '', vu = null, repere = null, debut = 0, occupe = false, fini = false, trace = null, prog = 0, recto = null, tour = 0, raf = 0, minuteur = 0;
    const petit = document.createElement('canvas');

    const dit = m => { if (msg.dataset.m === m) return; msg.dataset.m = m; msg.textContent = m ? T(m) : ''; msg.classList.toggle('on', !!m); };
    function vers(f) {
      face = f; vu = repere = null; debut = 0; prog = 0;
      d.querySelector('h1').textContent = T(f === 'recto' ? 'Recto' : 'Verso');
      d.querySelectorAll('.pg-v i').forEach((x, i) => x.classList.toggle('on', faces[i] === f));
      d.querySelector('.pg-t').hidden = !(deux && f === 'verso');
      dit(f === 'verso' && recto ? 'Retourne la carte' : 'Place la carte dans le cadre');
    }
    const guide = (W, H) => { const w = 0.76 * W, h = w * 88 / 63, y = Math.max(70, Math.min(0.2 * H, H - 230 - h)) / H; return GUIDE.map(([x], i) => [x, i < 2 ? y : y + h / H]); };
    // Partie de la vidéo visible à l'écran (object-fit: cover)
    function visible() {
      const W = d.clientWidth, H = d.clientHeight, s = Math.max(W / vid.videoWidth, H / vid.videoHeight), w = Math.min(vid.videoWidth, W / s), h = Math.min(vid.videoHeight, H / s);
      return { x: (vid.videoWidth - w) / 2, y: (vid.videoHeight - h) / 2, w, h };
    }

    /* ---------- Caméra ---------- */
    async function demarre() {
      try {
        const grand = typeof window.ImageCapture === 'function' ? [1920, 1080] : [3840, 2160]; // sans vraie photo, la vidéo doit être la plus fine possible
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: grand[0] }, height: { ideal: grand[1] } }, audio: false });
        if (fini || document.hidden) { s.getTracks().forEach(t => t.stop()); return; }
        flux = s; vid.srcObject = s; await vid.play().catch(() => {}); bt.disabled = false;
        const p = s.getVideoTracks()[0], cap = p.getCapabilities ? p.getCapabilities() : {};
        if (cap.focusMode && cap.focusMode.includes('continuous')) p.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
        lire();
      } catch (e) { if (!fini) refus(e && e.name === 'NotAllowedError'); }
    }
    function coupe() { clearTimeout(minuteur); if (flux) flux.getTracks().forEach(t => t.stop()); flux = null; bt.disabled = true; }
    // Caméra refusée ou absente : l'appareil photo du téléphone, comme avant
    function refus(bloquee) {
      etape('photo-guidee/' + (bloquee ? 'refus' : 'sans-camera')); dit(''); svg.style.display = 'none';
      const p = document.createElement('div'); p.className = 'pg-x';
      p.innerHTML = `<p>${E(T(bloquee ? 'La caméra est bloquée pour CallIt!. Prends la photo avec l’appareil photo de ton téléphone.' : 'Pas de caméra disponible ici. Prends la photo avec l’appareil photo de ton téléphone.'))}</p><label class="btn primary">${E(T('Prendre la photo'))}<input type="file" accept="image/*" capture="environment" class="sr"></label>`;
      d.appendChild(p); d.classList.add('sans');
    }

    /* ---------- Lecture de l'image, une à la fois ---------- */
    function lire() {
      clearTimeout(minuteur); if (fini || !flux) return;
      if (!occupe && vid.videoWidth) { try { regarde(); } catch (e) { vu = null; } }
      minuteur = setTimeout(lire, R.pas);
    }
    function regarde() {
      const v = visible(), W = petit.width = 400, H = petit.height = Math.max(2, Math.round(400 * v.h / v.w));
      petit.getContext('2d', { willReadFrequently: true }).drawImage(vid, v.x, v.y, v.w, v.h, 0, 0, W, H);
      petit.naturalWidth = W; petit.naturalHeight = H; // detectCorners attend une image
      const r = CallItRedresse.detectCorners(petit), L = (a, b) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H);
      if (!r || !r.ok) { vu = null; repere = null; debut = 0; if (!(recto && face === 'verso' && tour)) dit('Place la carte dans le cadre'); return; }
      const q = r.q, haut = L(q[0], q[1]), bas = L(q[3], q[2]), ga = L(q[0], q[3]), dr = L(q[1], q[2]);
      // Le verso attend que la carte soit vraiment retournée : même image que le recto = pas encore
      if (recto && face === 'verso' && tour) { if (ecart(recto, empreinte(petit, q)) < R.autre) { vu = null; return; } tour = 0; }
      vu = q;
      if (Math.min(haut, bas) < R.largeur * W) { repere = null; debut = 0; dit('Approche le téléphone'); return; }
      if (Math.max(Math.abs(haut / bas - 1), Math.abs(ga / dr - 1)) > (debut ? R.biais * 1.4 : R.biais)) { repere = null; debut = 0; dit('Mets le téléphone à plat'); return; }
      dit('Ne bouge plus');
      const t = performance.now();
      if (!repere || Math.max(...q.map((p, i) => L(p, repere[i]))) > R.bouge * W) { repere = q; debut = t; return; }
      if (t - debut >= R.tient) prendre(true);
    }

    /* ---------- La photo ---------- */
    const enJpeg = cv => new Promise(r => cv.toBlob(r, 'image/jpeg', 0.95));
    async function declic() {
      const v = visible(), cv = document.createElement('canvas'); cv.width = Math.round(v.w); cv.height = Math.round(v.h);
      cv.getContext('2d').drawImage(vid, v.x, v.y, v.w, v.h, 0, 0, cv.width, cv.height);
      if (typeof window.ImageCapture === 'function' && flux) {
        try {
          // Certains téléphones ne répondent jamais : au bout de 3 s, l'image de la vidéo prise au déclic suffit
          const b = await Promise.race([new ImageCapture(flux.getVideoTracks()[0]).takePhoto(), new Promise((_, ko) => setTimeout(ko, 3000))]);
          const im = await createImageBitmap(b), w = im.width, h = im.height; im.close();
          // Couchée alors que la vidéo est debout, ou plus petite que la vidéo : on garde l'image de la vidéo
          if ((w > h) === (vid.videoWidth > vid.videoHeight) && Math.max(w, h) >= Math.max(vid.videoWidth, vid.videoHeight)) { etape('photo-guidee/photo-' + Math.round(Math.min(w, h) / 500) * 500); return { blob: b, cv }; }
        } catch (e) { /* pas de vraie photo : l'image de la vidéo */ }
      }
      etape('photo-guidee/video-' + Math.round(cv.width / 500) * 500);
      return { blob: await enJpeg(cv), cv };
    }
    async function prendre(seule) {
      if (occupe || fini || !flux || !vid.videoWidth) return;
      occupe = true; bt.disabled = true; prog = 1; const q = vu, f = face; dit(seule ? 'Ne bouge plus' : '');
      const emp = q ? empreinte(petit, q) : null;
      const r = await declic(); if (fini) return;
      if (!r.blob) { occupe = false; bt.disabled = false; return; }
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* sans vibreur */ }
      garde(f, new File([r.blob], f + '.jpg', { type: r.blob.type || 'image/jpeg' }), r.cv, q, emp);
    }
    function garde(f, file, cv, q, emp) {
      pris[f] = file; dit('');
      if (!deux || f === 'verso') { rend(); return; }
      if (cv) vignette(f, cv, q);
      recto = emp; tour = emp ? 1 : 0; vers('verso'); occupe = false; bt.disabled = !flux;
    }
    // La photo rejoint sa petite case en haut
    function vignette(f, cv, q) {
      const c = d.querySelectorAll('.pg-v i')[faces.indexOf(f)]; if (!c) return;
      const Q = q || guide(d.clientWidth, d.clientHeight), xs = Q.map(p => p[0]), ys = Q.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
      const m = document.createElement('canvas'); m.width = 252; m.height = 352; m.getContext('2d').drawImage(cv, x * cv.width, y * cv.height, w * cv.width, h * cv.height, 0, 0, 252, 352); c.appendChild(m);
      if (!m.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      const b = c.getBoundingClientRect(), W = d.clientWidth, H = d.clientHeight;
      m.animate([{ transform: `translate(${x * W - b.x}px,${y * H - b.y}px) scale(${w * W / b.width},${h * H / b.height})` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
    function rend() { const ok = pris.recto || pris.verso; ferme(); if (ok) o.fini(pris); }
    function ferme() { if (fini) return; fini = true; coupe(); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', cache); window.removeEventListener('hashchange', change); ouverte = null; if (d.open) d.close(); d.remove(); }

    /* ---------- Le contour ---------- */
    const chemin = (Q, r) => Q.map((p, i) => { const a = Q[(i + 3) % 4], b = Q[(i + 1) % 4], v = n => { const l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1; return (p[0] + (n[0] - p[0]) * r / l).toFixed(1) + ' ' + (p[1] + (n[1] - p[1]) * r / l).toFixed(1); }; return (i ? 'L' : 'M') + v(a) + 'Q' + p.map(x => x.toFixed(1)).join(' ') + ' ' + v(b); }).join('') + 'Z';
    let avant = 0;
    function dessine(t) {
      if (fini) return; raf = requestAnimationFrame(dessine);
      const dt = Math.min(60, t - (avant || t)); avant = t;
      const W = d.clientWidth, H = d.clientHeight, but = (vu || guide(W, H)).map(p => [p[0] * W, p[1] * H]), k = 1 - Math.exp(-dt / 70);
      trace = trace ? trace.map((p, i) => [p[0] + (but[i][0] - p[0]) * k, p[1] + (but[i][1] - p[1]) * k]) : but;
      const vise = occupe ? 1 : debut ? Math.min(1, (performance.now() - debut) / R.tient) : 0; prog += (vise - prog) * (1 - Math.exp(-dt / 90));
      const p = chemin(trace, 16); A.setAttribute('d', p); B.setAttribute('d', p); A.classList.toggle('vu', !!vu);
      B.style.strokeDasharray = `${(prog * 100).toFixed(1)} 200`; B.style.opacity = prog < 0.02 ? 0 : 1;
    }

    const cache = () => { if (document.hidden) coupe(); else if (!flux && !d.classList.contains('sans')) demarre(); };
    const change = () => { if (o.reste && !o.reste()) ferme(); };
    document.addEventListener('visibilitychange', cache); window.addEventListener('hashchange', change);
    // Retour du téléphone au verso : le recto déjà pris est gardé
    d.addEventListener('cancel', e => { if (e.target === d) { e.preventDefault(); rend(); } });
    d.addEventListener('close', e => { if (e.target === d) ferme(); });
    d.addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if (!b) return; if (b.dataset.pg === 'photo') prendre(false); else rend(); });
    d.addEventListener('change', e => { const i = e.target, f = i.files && i.files[0]; if (!f || occupe) return; i.value = ''; e.stopPropagation(); garde(face, f, null, null, null); });
    vers(faces[0]); raf = requestAnimationFrame(dessine); demarre(); etape('photo-guidee/ouverte');
  }
  window.CallItPhotoGuidee = { dispo, ouvrir, REGLES: R };
})();
