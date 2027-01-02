/* CallIt! · l'image du centrage seul (29/12/2026 : « il y a les angles, la surface… mais nous, ça apparaît pas dedans.
   Est-ce que c'est pas mieux de faire une meilleure photo du centrage, avec les traits bien dessinés, la taille des bordures,
   recto et verso ? »). Quand la carte n'a pas été analysée, elle remplace l'image de l'Analyse, dont trois lignes sur quatre
   disaient « À vérifier ». Les traits, les mm, les ratios et les notes sont ceux de l'écran, rien d'autre. */
(function () {
  'use strict';
  const charge = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  function mm(L) {
    const m = String((typeof GI === 'object' && GI && GI.size) || '').match(/([\d,.]+)\s*×\s*([\d,.]+)/);
    const [W, H] = m ? [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))] : [63, 88], w = L[3] - L[0], h = L[7] - L[4];
    return { l: (L[1] - L[0]) / w * W, r: (L[3] - L[2]) / w * W, t: (L[5] - L[4]) / h * H, b: (L[7] - L[6]) / h * H };
  }
  window.ctrImageCentrage = async function (lang, rr, rv, link, type) {
    // Photos et traits pris tout de suite : l'écran peut passer à la suite pendant que l'image se dessine
    const src = k => k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {};
    const f = [['recto', rr], ['verso', rv]].filter(x => x[1]).map(([k, r]) => ({ k, r, img: src(k).img, L: (src(k).L || []).slice(), C: window.CallItCourbe ? CallItCourbe.copie(src(k).img) : null }));
    if (!f.length) return null;
    const G = ctrGrades(rr, rv), cle = CTR.key, premiere = CTR.first, sansBord = CTR.type === 'full';
    const lue = ctrIaFaces().length, usure = window.CallItUsure && !lue ? CallItUsure.attend().catch(() => []) : []; // usure repérée sur les bordures (usure.js) ; carte analysée : c'est l'analyse qui en parle
    const D = await shareDict(lang), T = (k, ...a) => (D[k] || k).replace(/\{(\d)\}/g, (m, i) => a[+i] == null ? '' : a[+i]);
    link = await link; // un lien en cours de création (ctrCopieCentrage) : les photos et les traits sont déjà pris
    const pics = await Promise.all(f.map(x => charge(x.img))); if (pics.some(x => !x)) return null;
    try { await document.fonts.ready; } catch (e) {}
    const W = 1080, H = 1350, P = 40, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), encre = '#16161a', gris = '#6b6b64', vert = '#0a7a44', ambre = '#a86400', brique = '#b4472f', serif = 'Fraunces, Georgia, serif', sans = 'Fraunces, system-ui, sans-serif';
    const rond = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
    const tient = (t, max) => { t = String(t || ''); if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
    g.fillStyle = '#ebebe8'; g.fillRect(0, 0, W, H);

    // En haut : le logo à gauche, la carte au milieu, le lien à droite (31/12/2026)
    g.textAlign = 'left'; g.font = `700 56px ${serif}`; g.fillStyle = encre; g.fillText('Call', P, 82); const lc = g.measureText('Call').width; g.fillStyle = vert; g.fillText('It!', P + lc, 82);
    const logo = lc + g.measureText('It!').width, url = link ? link.url.replace('https://', '') : 'callitcards.com';
    g.font = `700 24px ${sans}`; { let x = W - P - g.measureText(url).width; for (const [t, col] of [['call', encre], ['it', vert], [url.slice(6), encre]]) { g.fillStyle = col; g.fillText(t, x, 74); x += g.measureText(t).width; } } // « callitcards.com » aux couleurs du logo
    const reste = W - 2 * P - 2 * Math.max(logo, g.measureText(url).width) - 48;
    const c = cle && BYKEY.get(cle), sc = !c && window.CallItSport ? CallItSport.agInfo(cle) : null;
    const nom = c ? nomPartage(c, lang) : sc && sc.name || T('Centrage mesuré');
    const info = c ? [setPartage(c.set, lang), numLabel(c), premiere && (c.f & 2) ? T('1re édition') : ''].filter(Boolean).join(' · ') : sc ? sc.sub || '' : '';
    g.textAlign = 'center'; g.fillStyle = encre; let tn = 40; do { g.font = `700 ${tn}px ${serif}`; tn -= 2; } while (tn > 26 && g.measureText(nom).width > reste); g.fillText(tient(nom, reste), W / 2, info ? 62 : 80);
    if (info) { g.fillStyle = gris; g.font = `500 24px ${sans}`; g.fillText(tient(info, reste), W / 2, 98); }

    // La scène : recto et verso, leurs traits, leurs bordures en mm et leurs deux ratios
    const Y = 128, S = 884, x = f[0], attends = ms => new Promise(ok => setTimeout(() => ok(null), ms));
    const neb = window.CallItAttente && CallItAttente.nebImage ? await Promise.race([CallItAttente.nebImage(W, S, x.img, x.L).catch(() => null), attends(1500)]) : null;
    g.fillStyle = '#15131f'; g.fillRect(0, Y, W, S); if (neb) g.drawImage(neb, 0, Y);
    g.fillStyle = 'rgba(12,10,20,.38)'; g.fillRect(0, Y, W, S);
    const deux = f.length > 1, cw = deux ? 452 : 466, ch = cw * 88 / 63, y0 = Y + (S - ch - 230) / 2 + 30;
    const n1 = v => (Math.round(Math.max(0, v) * 10) / 10).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mm';
    f.forEach(({ k, r, L, C }, n) => {
      const i = pics[n], nw = i.naturalWidth, nh = i.naturalHeight, cx = deux ? (n ? W - 44 - cw / 2 : 44 + cw / 2) : W / 2;
      const a = [L[0] / 100 * nw, L[3] / 100 * nw, L[4] / 100 * nh, L[7] / 100 * nh], e = Math.min(cw / (a[1] - a[0]), ch / (a[3] - a[2])), w = (a[1] - a[0]) * e, h = (a[3] - a[2]) * e;
      const X = cx - w / 2, yc = y0 + 16 + 48, Yc = yc + (ch - h) / 2;
      // Un trait, droit ou courbé comme sur l'écran (centrage-courbe.js), de d0 à d1 (en % de la photo)
      const ligne = (j, d0, d1) => (window.CallItCourbe ? CallItCourbe.points(C, L, j, d0, d1) : [d0, d1].map(m => j < 4 ? [L[j], m] : [m, L[j]])).map(([x, y]) => [X + (x / 100 * nw - a[0]) * e, Yc + (y / 100 * nh - a[2]) * e]);
      const contour = (g0, d0, h0, b0) => { [...ligne(h0, L[g0], L[d0]), ...ligne(d0, L[h0], L[b0]), ...ligne(b0, L[d0], L[g0]), ...ligne(g0, L[b0], L[h0])].forEach(([x, y], q) => q ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `700 34px ${serif}`; g.fillText(T(k === 'recto' ? 'Avant' : 'Arrière'), cx, y0);
      // La carte seule, un filet de photo autour pour voir que le trait est bien sur son bord
      const m = 8, sx0 = Math.max(0, a[0] - m / e), sy0 = Math.max(0, a[2] - m / e), sx1 = Math.min(nw, a[1] + m / e), sy1 = Math.min(nh, a[3] + m / e);
      const bx = X - (a[0] - sx0) * e, by = Yc - (a[2] - sy0) * e, bw = (sx1 - sx0) * e, bh = (sy1 - sy0) * e;
      g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 40; g.shadowOffsetY = 16; g.fillStyle = '#15131f'; rond(bx, by, bw, bh, 12); g.fill(); g.restore();
      g.save(); rond(bx, by, bw, bh, 12); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(i, sx0, sy0, sx1 - sx0, sy1 - sy0, bx, by, bw, bh);
      // Hachures foncées sur une bordure claire, claires sur une bordure foncée (dos bleu), pour les voir partout
      let clair = true; try { const t = document.createElement('canvas'); t.width = t.height = 1; const q = t.getContext('2d'); q.drawImage(i, a[0], a[2] + (a[3] - a[2]) * .3, Math.max(1, (L[1] - L[0]) / 100 * nw), (a[3] - a[2]) * .4, 0, 0, 1, 1); const o = q.getImageData(0, 0, 1, 1).data; clair = o[0] * .3 + o[1] * .59 + o[2] * .11 > 110; } catch (e) {}
      // Bordures : hachures vertes entre le bord de la carte et la fin de la bordure
      g.beginPath(); contour(0, 3, 4, 7); contour(1, 2, 5, 6); g.clip('evenodd');
      g.fillStyle = 'rgba(31,163,92,.16)'; g.fillRect(X - 8, Yc - 8, w + 16, h + 16); g.strokeStyle = clair ? 'rgba(6,84,44,.6)' : 'rgba(110,235,165,.6)'; g.lineWidth = 1.5; g.beginPath();
      for (let d = -h - 11; d < w + 11; d += 11) { g.moveTo(X + d - 8, Yc + h + 8); g.lineTo(X + d + h + 8, Yc - 8); } g.stroke(); g.restore();
      // Les 8 traits, fins et en pointillé comme dans l'appli (styles.css, .ctr-line), qui dépassent un peu comme sur un plan
      const dep = 14; g.setLineDash([14, 8]); L.forEach((v, j) => { const bord = j % 4 === 0 || j % 4 === 3, dm = dep / e / (j < 4 ? nh : nw) * 100, l = j < 4 ? ligne(j, L[4] - dm, L[7] + dm) : ligne(j, L[0] - dm, L[3] + dm);
        const trace = () => { g.beginPath(); l.forEach(([x, y], q) => q ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; trace(); g.strokeStyle = bord ? '#fff' : '#3fe08a'; g.lineWidth = 2; trace(); }); g.setLineDash([]);
      // La largeur de chaque bordure, à côté d'elle
      const M = mm(L); g.fillStyle = '#fff'; g.font = `600 28px ${sans}`;
      g.fillText(n1(M.t), cx, Yc - 22); g.fillText(n1(M.b), cx, Yc + h + 40);
      [[X - 20, M.l, -1], [X + w + 20, M.r, 1]].forEach(([u, v, s]) => { g.save(); g.translate(u, Yc + h / 2); g.rotate(s * Math.PI / 2); g.fillText(n1(v), 0, 0); g.restore(); });
      // Les deux ratios, sous la carte ; mêmes seuils que l'image de l'Analyse
      const yr = yc + ch + 48 + 16, seuil = k === 'recto' ? [50, 55, 60] : [55, 75, 90], l = (deux ? cw - 16 : 440) / 2;
      [['↔', r.lr], ['↕', r.tb]].forEach(([fl, v], q) => { const u = Math.max(v, 100 - v), xp = cx - l - 8 + q * (l + 16);
        g.fillStyle = u === 50 ? '#000' : u <= seuil[1] ? vert : u <= seuil[2] ? ambre : brique; rond(xp, yr, l, 72, 16); g.fill();
        if (u === 50) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.stroke(); }
        const t = `${v}/${100 - v}`; g.textAlign = 'left'; g.font = `500 30px ${sans}`; const wf = g.measureText(fl).width; g.font = `700 42px ${sans}`; const wt = g.measureText(t).width, xt = xp + (l - wf - 12 - wt) / 2;
        g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `500 30px ${sans}`; g.fillText(fl, xt, yr + 47); g.fillStyle = '#fff'; g.font = `700 42px ${sans}`; g.fillText(t, xt + wf + 12, yr + 51); });
    });

    // Les notes que ce centrage permet
    const bl0 = rr && G.bl === 'oui' ? T('Black Label possible chez Beckett (BGS)') + '.' : '';
    // Compagnies et notes en grand (essai du 29/12/2026 : « c'est écrit en trop petit le nom, c'est mal rempli »)
    const yn = Y + S + 16, hn = 244, nb = v => v.toLocaleString(lang);
    g.fillStyle = '#fff'; rond(P, yn, W - 2 * P, hn, 18); g.fill();
    if (rr && G.bgs != null) {
      g.textAlign = 'center'; g.fillStyle = encre; g.font = `700 44px ${serif}`; g.fillText(T('Centrage seul'), W / 2, yn + 60);
      const cases = [['PSA', G.psa, G.psa >= 9 ? vert : G.psa <= 7 ? brique : encre], ['CGC', G.cgc || '< 9', G.cgc === 10 ? vert : encre], ['BGS', G.bgs ? nb(G.bgs) : '< 8', G.bgs >= 9.5 ? vert : encre], ['TAG', G.tag ? nb(G.tag) : '< ' + nb(8.5), G.tag === 10 ? vert : encre], ['PCA', G.pca || '< 10', G.pca ? vert : encre]];
      const pas = (W - 2 * P) / 5; cases.forEach(([t, v, col], q) => { const u = P + pas * (q + .5);
        if (q) { g.fillStyle = '#e6e6e2'; g.fillRect(u - pas / 2, yn + 96, 2, 124); }
        g.fillStyle = gris; g.font = `600 32px ${sans}`; g.fillText(t, u, yn + 122);
        let c = 84; do { g.font = `700 ${c}px ${sans}`; c -= 4; } while (c > 40 && g.measureText(String(v)).width > pas - 28); g.fillStyle = col; g.fillText(String(v), u, yn + 206); });
    } else { g.textAlign = 'center'; g.fillStyle = gris; g.font = `500 26px ${sans}`; g.fillText(T('L’avant n’est pas mesuré.'), W / 2, yn + hn / 2 + 9); }

    // En bas : l'adresse, et ce qu'il faut savoir de la mesure
    // Trop de choses à dire pour une ligne : « L'arrière n'est pas mesuré » part en premier (l'image ne montre qu'une face), jamais une phrase coupée (02/01/2027)
    const notes = [sansBord && rr ? T('Carte sans bordure : simple indication.') : '', rr && window.CallItOr && CallItOr.deduit() ? T(CallItOr.deduit()) : '', T('Avis sur photo, à 1 ou 2 points près.')], dos = rr && !rv ? T('L’arrière n’est pas mesuré.') : '';
    const note = max => { const tout = [notes[0], notes[1], dos, notes[2]].filter(Boolean).join(' '); return max == null || g.measureText(tout).width <= max ? tout : notes.filter(Boolean).join(' '); };
    const us = await usure;
    if (us.length) {
      const u = T(CallItUsure.phrase(us)) + '.'; g.textAlign = 'left'; g.font = `700 24px ${sans}`; const lu = g.measureText(u + ' ').width; g.font = `500 24px ${sans}`;
      const s = tient(note(W - 2 * P - lu), W - 2 * P - lu), x0 = (W - lu - g.measureText(s).width) / 2; g.fillStyle = gris; g.fillText(s, x0 + lu, H - 34); g.fillStyle = brique; g.font = `700 24px ${sans}`; g.fillText(u, x0, H - 34);
    } else { g.textAlign = 'center'; g.fillStyle = gris; const tete = [bl0, lue ? '' : T('Coins, bords et surface pas vérifiés.')].filter(Boolean).join(' '); g.font = `500 19px ${sans}`; const bas = [tete, bl0 ? '' : note(W - 2 * P - g.measureText(tete + ' ').width)].filter(Boolean).join(' '); let c = 24; do g.font = `500 ${c}px ${sans}`; while (g.measureText(bas).width > W - 2 * P && --c >= 19); g.fillText(tient(bas, W - 2 * P), W / 2, H - 34); }
    return await new Promise(ok => cv.toBlob(ok, type || 'image/jpeg', .92));
  };

  /* « Copier » : l'image part dans le presse-papiers pendant le geste (Safari le refuse après une attente). Si l'appareil ne sait
     pas copier une image, elle s'ouvre dans le menu de partage, sinon elle s'enregistre. */
  window.ctrCopieCentrage = async function (rr, rv) {
    const lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : UI;
    toast(F('Préparation de l’image…'));
    // L'image copiée porte le lien de ce centrage, pour le retrouver (31/12/2026) ; sans connexion, l'adresse du site
    const img = CTR.img, L = CTR.L.join(), valide = new Set(CTR.okd), lien = ctrLink(rr, rv, lang).catch(() => null);
    const suite = async () => { const l = await lien; if (!l || CTR.img !== img || CTR.L.join() !== L) return; const bl = await ctrImageCentrage(lang, rr, rv, l).catch(() => null);
      if (bl) ctrLinkImage(l, bl, lang, rr, rv); const o = CTR.okd; CTR.okd = valide; ctrLinkFaces(l); CTR.okd = o; };
    const png = ctrImageCentrage(lang, rr, rv, lien, 'image/png').then(b => { if (!b) throw new Error('image'); return b; }); png.catch(() => {});
    try {
      if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) throw new Error('presse-papiers');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      suite(); toast(F('Image copiée')); if (window.CallItEtape) CallItEtape('partage/centrage/copie'); return;
    } catch (e) {}
    const b = await png.catch(() => null); if (!b) { toast(tr('Image illisible ou trop lourde')); return; }
    suite(); const fichier = new File([b], 'callit-centrage.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [fichier] })) { const t = document.querySelector('.toast'); if (t) t.remove(); await navigator.share({ files: [fichier] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fichier.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(F('Image enregistrée'));
  };

  /* « Copier le lien » dès l'écran des traits (29/12/2026 : « peut-être on met juste copier le lien pour l'analyse ») :
     le même lien que « Partager mon centrage », avec les mêmes réglages. L'image et les faces suivent en arrière-plan. */
  window.ctrCopieLien = async function (rr, rv, b) {
    const lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : UI; if (b) b.disabled = true;
    const lien = ctrLink(rr, rv, lang).then(l => { if (!l) throw new Error('lien'); return l; }), url = lien.then(l => l.url); url.catch(() => {});
    try {
      try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': url.then(u => new Blob([u], { type: 'text/plain' })) })]); }
      catch (e) { const u = await url; try { await navigator.clipboard.writeText(u); } catch (er) { prompt('', u); } }
      const l = await lien; if (b) b.disabled = false; 
      // Sans compte, personne ne peut être prévenu : on le propose là, le lien rejoindra le compte (avisRattacher, app/lien-analyse.js)
      if (!me && l.pub) toastAction(tr('Lien copié'), F('Me prévenir des avis'), () => demandeCompte({ pour: F('Pour suivre les avis sur tes analyses.') }), 8000); else toast(tr('Lien copié'));
      if (window.CallItEtape) CallItEtape('partage/analyse/lien-copie'); return l;
    } catch (e) { if (b) b.disabled = false; toast(F('Pas de lien sans connexion')); return null; }
  };
})();
