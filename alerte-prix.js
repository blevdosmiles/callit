'use strict';
/* Alerte de prix avec la carte en image (26/12/2026, Jérémie : « je montrerai directement les cartes pour donner envie de cliquer »).
   Une seule par ouverture de l'appli, dans cet ordre :
   1. une carte de Mes envies trouvée sur eBay au prix max choisi ou en dessous ;
   2. une envie au plus 10 % au-dessus, chez un vendeur qui accepte les offres ;
   3. une carte à vendre dont la cote a atteint le prix voulu (collection.js).
   eBay donne 5 000 lectures par jour à tout CallIt! : 3 envies au plus par ouverture, celles lues il y a le plus longtemps, et jamais deux
   fois la même en 12 heures. Annonces gardées : vendeur bien noté, carte non gradée en bon état ou sans état écrit, ni lot, ni 1re édition, ni
   autre numéro, et pas moins de 40 % de la cote (souvent une copie). Une carte occidentale
   n'est jamais signalée pour un exemplaire asiatique, qui porte parfois le même numéro (151). La même offre n'est signalée qu'une fois. Lien partenaire, écrit dessus. */
(() => {
  const PRES = 1.1, PAR_FOIS = 3, REPOS = 12 * 36e5, PLANCHER = .4;
  let fin = 0;
  const pars = el => { clearTimeout(fin); if (!el || el.classList.contains('part')) return; el.classList.add('part'); setTimeout(() => el.remove(), calmMotion() ? 0 : 260); };
  function montre({ cartes, titre, sous, pied, href, dehors }) {
    document.querySelectorAll('.alp').forEach(e => e.remove()); clearTimeout(fin);
    const d = document.createElement('div'), l = cartes.slice(0, 3); d.className = 'alp'; d.setAttribute('role', 'status');
    d.innerHTML = `<a href="${esc(href)}"${dehors ? ' target="_blank" rel="noopener sponsored"' : ''}><span class="alp-c n${l.length}">${l.map(c => imgNue(c)).join('')}</span><span class="alp-t"><b>${titre}</b><span>${sous}</span>${pied ? `<small>${pied}</small>` : ''}</span></a><button type="button" aria-label="${esc(tr('Fermer'))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    d.querySelector('button').addEventListener('click', () => pars(d)); d.querySelector('a').addEventListener('click', () => pars(d));
    document.body.append(d); fin = setTimeout(() => pars(d), 9000);
  }
  // La meilleure annonce d'une envie : { px, offre } au prix de la personne, ou null
  function meilleure(e, d) {
    const max = wishMax(e.x), cote = price(e.c) ? toUser(price(e.c)) : 0; if (!(max > 0) || !d) return null;
    const asie = /^(ja|zh|ko)/.test(e.x.key) || !!(e.c.set && e.c.set.reg === 'ja');
    const l = (d.vendeurs || []).filter(v => !v.g && !v.hors && !v.x && (asie || !v.j && !/^(JP|KR|CN|TW|HK|TH|ID)$/.test(v.pays || '')) && v.av && v.av.pc >= 95 && v.av.n >= 10 && (!v.e || /^(MT|NM|EX)$/.test(v.e)))
      .map(v => { const eur = enEur(v.prix, d.devise); return { ...v, px: eur == null ? null : toUser(eur) }; }).filter(v => v.px > 0 && v.px >= cote * PLANCHER).sort((a, b) => a.px - b.px);
    if (l[0] && l[0].px <= max) return { ...l[0], offre: false };
    const o = l.find(v => v.o); return o && o.px <= max * PRES ? { ...o, offre: true } : null;
  }
  const nom = c => { const n = cardName(c), s = setName(c.set) || '', t = n + ' ' + s; return s && t.length <= 24 ? t : n; };
  function montreEnvies(l) {
    const sous = l.filter(t => !t.a.offre);
    if (sous.length > 1) return montre({ cartes: sous.map(t => t.e.c), titre: F('{0} envies à ton prix', sous.length), sous: esc(sous.map(t => cardName(t.e.c)).join(', ')), href: '#/envies' });
    const { e, a } = sous[0] || l[0], lien = ebayLink(a.url), px = prixEn(a.px), max = prixEn(wishMax(e.x)), n = esc(nom(e.c));
    montre({ cartes: [e.c], titre: PKM && e.c.dex ? F('Ton {0} à {1}', n, px) : F('{0} à {1}', n, px), sous: a.offre ? F('Ton max est {0}, mais ce vendeur <span class="ok">accepte les offres</span>', max) : `<span class="ok">${F('Sous ton prix max de {0}', max)}</span>`,
      pied: 'eBay · ' + linkTag(lien), href: lien.url, dehors: true });
  }
  async function envies() {
    const vus = load('envieVue', {}), quand = x => (vus[x.id] || {}).t || 0, t0 = Date.now();
    const l = enviesEbay(x => x.max > 0 && !x.key.startsWith('sealed:') && t0 - quand(x) > REPOS, Infinity).filter(e => e.c).sort((a, b) => quand(a.x) - quand(b.x)).slice(0, PAR_FOIS), trouve = [];
    for (const e of l) {
      let d = null; try { const r = await fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ ...e.params, ench: '0' })); if (!r.ok) break; d = await r.json(); } catch (err) { break; }
      const a = meilleure(e, d), v = vus[e.x.id] || {}, cle = a && a.id + '|' + a.prix;
      if (a && v.a !== cle) trouve.push({ e, a }); vus[e.x.id] = { t: Date.now(), a: cle || v.a };
    }
    if (l.length) { const la = new Set(wish.items.map(x => x.id)); save('envieVue', Object.fromEntries(Object.entries(vus).filter(([id]) => la.has(id)))); }
    return trouve;
  }
  // Pas par-dessus une fenêtre ouverte ni pendant un scan : on attend un peu, puis on laisse tomber
  async function libre() { for (let i = 0; i < 6; i++) { if (!document.querySelector('dialog[open], video') && !document.hidden) return true; await new Promise(ok => setTimeout(ok, 5000)); } return false; }
  async function ouverture(vente) {
    let l = []; try { l = await envies(); } catch (e) { console.error(e); }
    if (!await libre()) return;
    if (l.length) montreEnvies(l); else { const v = vente(); if (v) montre(v); }
  }
  window.CallItAlerte = { montre, ouverture, meilleure };
})();
