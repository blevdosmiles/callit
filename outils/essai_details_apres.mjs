// CallIt! · Essai des photos de détail ajoutées à une carte déjà analysée (1/1/2027) : 10 crédits la photo, lues par la même analyse que
// les autres (ctrIaRun, app/analyse.js), la première lecture de la face gardée (live.js, CallItIA.bords, option avant). Et des détails
// ajoutés avant la première analyse : le prix écrit à gauche du bouton est le prix payé, « Offerte » quand le serveur ne la compte pas.
// Le vrai écran « Scanner une carte » et ses vrais boutons, avec un faux compte, un faux solde, et un faux relais qui compte les lectures de
// chaque ticket comme le vrai (outils/supabase/analyse_bords.sql : 3 par face et 1 par photo en plus). Rien ne sort, aucune vraie lecture.
// Usage : node outils/essai_details_apres.mjs   (2 minutes environ ; en trois fenêtres à la fois : 1/3, 2/3 et 3/3 ; un mot : seulement les cas
// qui le contiennent)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), QUOI = process.argv[2] || '', PART = /^(\d)\/(\d)$/.exec(QUOI);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(RACINE, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = srv.address().port, dit = JSON.stringify, REF = 'gumeodpxjyjtkihynnsu';
let rates = 0; const t = (nom, ok, vu) => { if (!ok) rates++; console.log((ok ? 'OK   ' : 'RATÉ ') + nom + (ok ? '' : '  → ' + dit(vu))); };

/* ---------- Le faux serveur : compte, crédits, tickets, lectures ---------- */
const C0 = { hg: 0, hd: 0, bg: 0, bd: 0 }, B0 = { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 };
const NET30 = o => Object.assign(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 'net'])), o);
const ZONES = o => Object.assign({ visible: true, coins_blanc_mm: { ...C0 }, coins_arrondis: [], bords_points: { ...B0 }, bords_continu_mm: { ...B0 }, plis: [], poils: [], rayures: [], taches: [], frottements_pct: 0 }, o);
const FACE = { visible: true, plis: 'aucun', taches: 'aucune', coins_niveau: 'parfaits', bords_niveau: 'parfaits', surface_niveau: 'parfaite', coins: 'x', bords: 'x', surface: 'x', defauts: [], caches: [], fiabilite: 'bonne', etat: 'NM', psa: [9, 10], notes: { coins: 5, bords: 5, surface: 5 }, zones: [], courts: {} };
// La première lecture : un trait de 4 mm sur le bord gauche (5 à 6) et une rayure ; un détail montre ensuite, ou non, un coin très blanchi
const RAYURE = { bloc: 1, x1: 300, y1: 300, x2: 420, y2: 420 }, TRAIT = NET30({ 3: 'marque 4' }), PREMIERE = ZONES({ rayures: [RAYURE] }), COIN = ZONES({ coins_blanc_mm: { ...C0, bd: 5 } });
// offertes : les analyses offertes qui restent aujourd'hui ; null : outils/supabase/credits_offertes.sql pas lancé, l'appli ne le sait pas
const S = { reste: 300, tickets: new Map(), lectures: [], achats: [], rep: {}, offre: 'gratuit', offertes: 3 };
const payer = (a, offerte) => { if (offerte && S.offertes === 0) return { ok: false, raison: 'social_max' }; if (offerte && S.offertes) S.offertes--; const cout = offerte ? 0 : 10 + 10 * a.photos; S.achats.push({ ...a, offerte, cout }); if (cout > S.reste) return { ok: false, raison: 'solde', cout, reste: S.reste }; S.reste -= cout; const ticket = randomUUID(); S.tickets.set(ticket, a.faces * 3 + a.photos); return { ok: true, ticket, cout, reste: S.reste }; };
const moi = { id: '11111111-1111-1111-1111-111111111111', email: 'essai@exemple.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' };
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*', 'content-type': 'application/json' };
const nav = await chromium.launch(), page = await (await nav.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'fr-FR' })).newPage(), erreurs = [];
page.on('pageerror', e => erreurs.push(String(e).slice(0, 200)));
await page.route('**/*', async r => {
  const u = new URL(r.request().url()), rend = (o, status = 200) => r.fulfill({ status, headers: H, body: dit(o) });
  if (u.hostname === 'localhost') return u.pathname.startsWith('/api/') ? r.abort() : r.continue();
  if (u.protocol === 'blob:' || u.protocol === 'data:') return r.continue();
  const ia = u.hostname === 'api.anthropic.com'; if (!ia && u.hostname !== REF + '.supabase.co') return r.abort(); // rien ne sort
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
  const b = JSON.parse(r.request().postData() || '{}'), rpc = (/\/rpc\/(\w+)/.exec(u.pathname) || [])[1];
  if (rpc === 'credits_offertes') return S.offertes === null ? rend({ code: 'PGRST202', message: 'Could not find the function' }, 404) : rend(S.offertes);
  if (rpc) return rend(rpc === 'credits_statut' ? { ok: true, offre: S.offre, reste: S.reste } : rpc === 'credits_analyse' || rpc === 'credits_analyse_social' ? payer(b, rpc === 'credits_analyse_social') : null);
  if (!ia && !u.pathname.endsWith('/ia-relais')) return rend(u.pathname.includes('/auth/') ? moi : []);
  if (b.statut) return rend({ acces: true, testeur: true, offre: S.offre, reste: S.reste, reste_jour: 300 });
  if (!b.messages) return rend({ data: [] }); // la clé de l'appareil est vérifiée avant une analyse
  const q = dit(b.messages), sorte = q.includes('en 30 cases') ? 'bords' : q.includes('tu COMPTES') ? 'zones' : q.includes('correcteur PSA : juge') ? 'face' : 'autre', permis = b.ticket ? S.tickets.get(b.ticket) : null;
  const l = { sorte, modele: b.model, ticket: !!b.ticket, cle: ia, images: q.split('"type":"image"').length - 1, refus: !!b.ticket && !(permis > 0) }; S.lectures.push(l);
  if (b.ticket) { if (l.refus) return rend({ erreur: 'ticket' }, 402); S.tickets.set(b.ticket, permis - 1); }
  let rep = S.rep[sorte]; if (typeof rep === 'function') rep = rep(l); if (rep === 'panne') return rend({ erreur: 'anthropic', statut: 500 }, 502);
  return rend({ id: 'x', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: typeof rep === 'string' ? rep : dit(rep || { bords: NET30(), zones: ZONES(), face: FACE }[sorte] || {}) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
});
const b64 = o => Buffer.from(dit(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 86400;
await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('onboarded', '1'); }, ['sb-' + REF + '-auth-token', dit({ access_token: [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: moi.id, exp, role: 'authenticated', aud: 'authenticated' }), 'x'].join('.'), refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: moi })]);
await page.goto(`http://localhost:${port}/index.html#/scanner`);
await page.waitForFunction(() => window.CallItIA && window.CallItLumiere && window.CallItScanner && window.CallItZooms && window.CallItCredits && window.CallItDefauts && typeof me === 'object' && !!me && typeof CARDS !== 'undefined' && CARDS.length > 1000, null, { timeout: 60000 });
await page.evaluate(() => CallItIA.rafraichir());

/* ---------- Les fausses photos : une carte couverte de dessins, ses zooms, la même sous une lampe ---------- */
const PHOTOS = await page.evaluate(() => {
  window.__L = [5, 9, 91, 95, 5, 9, 91, 95]; window.__img = {}; const out = {}, toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const carte = graine => { let a = graine; const al = () => (a = (a * 16807) % 2147483647) / 2147483647, c = toile(1000, 1400), g = c.getContext('2d'); g.fillStyle = '#15171c'; g.fillRect(0, 0, 1000, 1400); g.fillStyle = graine === 7 ? '#c8b070' : '#5070b8'; g.fillRect(50, 70, 900, 1260);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgb(${al() * 255 | 0},${al() * 255 | 0},${al() * 255 | 0})`; g.fillRect(90 + al() * 780, 110 + al() * 1140, 6 + al() * 40, 6 + al() * 40); } return c; };
  const R = carte(7), V = carte(11), zoom = (c, x, y, w, h, k) => { const z = toile(w * k, h * k); z.getContext('2d').drawImage(c, x, y, w, h, 0, 0, z.width, z.height); return z; };
  const lampe = c => { const z = toile(1200, 1640), g = z.getContext('2d'); g.fillStyle = '#15171c'; g.fillRect(0, 0, 1200, 1640); g.drawImage(c, 50, 70, 900, 1260, 150, 190, 900, 1260); const d = g.createLinearGradient(150, 0, 1050, 0); d.addColorStop(0, 'rgba(255,255,255,.55)'); d.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = d; g.fillRect(150, 190, 900, 1260); return z; };
  const ailleurs = () => { let a = 23; const al = () => (a = (a * 16807) % 2147483647) / 2147483647, z = toile(900, 900), g = z.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = `rgb(${al() * 255 | 0},${al() * 255 | 0},${al() * 255 | 0})`; g.fillRect(al() * 880, al() * 880, 30, 30); } return z; };
  __img.recto = R.toDataURL('image/jpeg', 0.92); __img.verso = V.toDataURL('image/jpeg', 0.92);
  Object.entries({ z1: zoom(R, 500, 700, 440, 600, 2), z2: zoom(R, 60, 80, 440, 600, 1.8), z3: zoom(R, 500, 80, 440, 600, 2), zv: zoom(V, 300, 400, 440, 600, 2), lampe: lampe(R), perdu: ailleurs() }).forEach(([k, c]) => { out[k] = c.toDataURL('image/jpeg', 0.92); });
  window.__cle = CARDS.find(c => c.set && c.num).key; return out;
});
const fichiers = l => l.map(k => ({ name: k + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(PHOTOS[k].split(',')[1], 'base64') }));

/* ---------- Les gestes ---------- */
// La carte sur l'écran du Scanner, ses faces déjà lues (lues : les lectures gardées plus bas) ou non. memoire : ces deux photos ont déjà été
// analysées sur cet appareil (CallItIA.dejaLu). sans : carte pas reconnue. offertes : ce que le serveur répond au prochain solde
const pose = async (o = {}) => {
  Object.assign(S, { reste: 300, lectures: [], achats: [], rep: {}, offre: 'gratuit' }, 'offertes' in o ? { offertes: o.offertes } : null); S.tickets.clear();
  await page.evaluate(async o => {
    if ('offertes' in o) await CallItCredits.statut(true);
    CallItAttente.fermer(); document.querySelectorAll('dialog').forEach(d => d.remove()); document.querySelectorAll('.toast').forEach(d => d.remove()); localStorage.removeItem('callit.corr'); localStorage.removeItem('callit.iaLu'); if (o.memoire) localStorage.setItem('callit.iaLu', __iaLu);
    if (location.hash !== '#/scanner') { location.hash = '#/scanner'; await new Promise(r => setTimeout(r, 60)); }
    CallItScanner.neuf(o.sans ? undefined : __cle); const copie = x => JSON.parse(JSON.stringify(x)), L = () => __L.slice();
    CTR.side = 'recto'; CTR.img = __img.recto; CTR.L = L(); CTR.faces = o.verso ? { verso: { img: __img.verso, L: L() } } : {}; CTR.iaAll = {}; CTR.ia = null; CTR.vu = new Set([__img.recto, __img.verso]); CTR.okd = new Set([__img.recto, __img.verso]); CTR.scan = true;
    for (const f of o.lues || []) { const r = { img: __img[f], ...copie(__lues[f]) }; CTR.iaAll[__img[f]] = r; if (f === 'recto') CTR.ia = r; else CTR.faces.verso.ia = r; }
    CallItLumiere.etat('recto').fait = null; CallItLumiere.etat('verso').fait = null; render();
  }, o);
};
// Les photos entrent par le vrai « + ». Leur sorte (zoom ou lampe) est donnée ici : elle se devine au contour, et ces dessins n'en ont pas
const ajoute = async (...l) => { const n = await page.evaluate(() => CallItScanner.SC.det.length); await page.setInputFiles('input[data-scdet] >> nth=0', fichiers(l)); await page.waitForFunction(n => CallItScanner.SC.det.length === n && !CallItScanner.SC.busy, n + l.length, { timeout: 20000 });
  await page.evaluate(({ n, l }) => { l.forEach((k, i) => Object.assign(CallItScanner.SC.det[n + i], { type: k === 'lampe' ? 'lampe' : 'gros', choisi: true })); render(); }, { n, l }); };
const bouton = () => page.evaluate(() => { const b = document.querySelector('.scn-det-go [data-sc="relance"]'), v = [...document.querySelectorAll('[data-sc="relance"]')].map(x => x.textContent.trim()); return { texte: b ? b.textContent.trim() : '', prix: b && b.previousElementSibling ? b.previousElementSibling.textContent.trim() : '', voir: v.includes('Voir le résultat'), seul: v.length === 1, attend: !!(b && b.disabled) }; });
// « Analyser » touché, sous les photos, jusqu'à la fin : tout est lu, ou refusé. fois : relancé aussitôt, avant que l'écran ait changé
const lance = async (fois = 1) => {
  S.lectures = []; S.achats = [];
  await page.evaluate(async fois => { window.__mots = []; const t0 = toast; if (!window.__toast) { window.__toast = true; toast = (...a) => { __mots.push(String(a[0])); return t0(...a); }; } document.querySelector('[data-sc="relance"]').click(); while (--fois > 0) CallItScanner.lancer(); }, fois);
  await page.waitForFunction(() => !CallItScanner.SC.busy && (__mots.length || (CallItAttente.ouvert() ? document.querySelector('.aa.fin') : location.hash !== '#/scanner' && !document.querySelector('.lum-spin'))), null, { timeout: 30000, polling: 60 }).catch(() => {});
  await page.waitForTimeout(250);
  return page.evaluate(() => {
    CallItAttente.fermer(); const face = f => { const r = (CTR.iaAll || {})[__img[f]]; return r && r.j ? { psa: (r.j.psa || []).join('-'), types: (r.j.zones || []).map(z => z.critere).sort().join(), photos: ((r.j.zones_lues || {}).comptes || {}).photos || 1, L: !!r.L, lus: !!r.j.bords_lus } : null; };
    return { recto: face('recto'), verso: face('verso'), page: location.hash.split('?')[0], mots: __mots.slice(), fait: ['recto', 'verso'].map(f => { const d = CallItLumiere.etat(f).fait; return d ? d.ids.split('-').length : 0; }) };
  });
};
const sortes = () => S.lectures.map(l => l.sorte).sort().join(), bonAgent = () => S.lectures.every(l => l.ticket && l.modele === 'claude-sonnet-5-5' && !l.refus), achat = () => S.achats.map(a => `${a.offerte ? 'offerte' : a.cout} ${a.mode} ${a.photos}/${a.faces}`).join();
let rang = 0; const cas = async (nom, f) => { rang++; if (PART ? rang % PART[2] !== PART[1] % PART[2] : !nom.includes(QUOI)) return; erreurs.length = 0; try { const [ok, vu] = await f(); t(nom, ok && !erreurs.length, erreurs.length ? [vu, erreurs] : vu); } catch (e) { t(nom, false, String(e).slice(0, 300)); } };

/* ---------- Les premières lectures, par le vrai bouton : elles servent à tous les cas ---------- */
await page.evaluate(() => { window.__lues = {}; });
await pose({ verso: true }); S.rep = { bords: TRAIT, zones: PREMIERE };
await page.evaluate(() => { CallItScanner.lancer(); }); await page.waitForFunction(() => { const r = CTR.iaAll || {}; return [__img.recto, __img.verso].every(i => r[i] && r[i].j); }, null, { timeout: 30000 }); await page.waitForTimeout(300);
const p0 = { l: sortes(), a: achat(), bon: bonAgent(), psa: await page.evaluate(() => { const s = ({ img, ...r }) => JSON.parse(JSON.stringify(r)); window.__iaLu = localStorage.getItem('callit.iaLu'); __lues.recto = s(CTR.iaAll[__img.recto]); __lues.verso = s(CTR.iaAll[__img.verso]); return [__lues.recto, __lues.verso].map(r => r.j.psa.join('-') + ' ' + r.j.zones.map(z => z.critere).join()); }) };
t('première analyse, avant et arrière : 2 questions par face, offerte par le jury comme avant', p0.l === 'bords,bords,zones,zones' && p0.a === 'offerte rapide 0/2' && p0.bon && p0.psa.every(x => x.startsWith('5-6') && /bords/.test(x) && /surface/.test(x)), p0);

await cas('la même photo relancée : le même résultat, sa page s\'ouvre, rien de relu ni de payé', async () => {
  await pose({ verso: true, memoire: true }); S.rep = { bords: NET30({ 12: 'marque 9' }), zones: COIN };
  await page.evaluate(() => { CallItScanner.lancer(); }); await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some(x => /déjà analysée/.test(x.textContent)) || document.querySelector('.aa.fin'), null, { timeout: 30000 }); await page.waitForTimeout(600);
  const r = await page.evaluate(() => ({ psa: [__img.recto, __img.verso].map(i => { const r = (CTR.iaAll || {})[i]; return r && r.j ? r.j.psa.join('-') : ''; }).join(), page: location.hash.split('?')[0], attente: CallItAttente.ouvert() }));
  return [r.psa === '5-6,5-6' && r.page === '#/centrage' && !r.attente && !S.lectures.length && !S.achats.length, { r, l: S.lectures, a: S.achats }];
});

/* ---------- Des photos en plus ---------- */
await cas('2 zooms : « 20 crédits » à gauche du bouton, payés d\'un coup, une seule lecture, et la première est gardée', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1', 'z2'); const b = await bouton(); S.rep = { zones: COIN, bords: NET30() }; const r = await lance();
  return [b.texte === 'Analyser' && b.prix === '20 crédits' && achat() === '20 rapide 1/2' && sortes() === 'zones' && bonAgent() && S.reste === 280 && r.recto.types === 'bords,coins,surface' && r.recto.psa === '3-4' && r.recto.lus && r.recto.photos === 2 && r.fait[0] === 2 && r.page === '#/centrage', { b, a: achat(), l: S.lectures, r }];
});
await cas('puis une photo sous la lampe : « 10 crédits », elle seule est lue, le défaut du premier détail reste', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: COIN }; await lance(); await page.evaluate(() => { location.hash = '#/scanner'; }); await page.waitForTimeout(200); const avant = await bouton();
  await ajoute('lampe'); const b = await bouton(), type = await page.evaluate(() => CallItScanner.SC.det.map(x => x.type).join()); S.rep = { zones: ZONES() }; const r = await lance();
  return [!avant.texte && avant.voir && type === 'gros,lampe' && b.prix === '10 crédits' && achat() === '10 rapide 0/2' && sortes() === 'zones' && bonAgent() && r.recto.types === 'bords,coins,surface' && r.recto.psa === '3-4' && r.recto.photos === 2 + 0 && r.fait[0] === 2, { avant, type, b, a: achat(), l: S.lectures, r }];
});
await cas('un détail qui ne montre rien : même note, mêmes défauts', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: ZONES(), bords: NET30() }; const r = await lance();
  return [sortes() === 'zones' && r.recto.psa === '5-6' && r.recto.types === 'bords,surface', { l: S.lectures, r }];
});
await cas('un détail de chaque face : « 20 crédits », une lecture par face', async () => {
  await pose({ verso: true, lues: ['recto', 'verso'] }); await ajoute('z1', 'zv'); const b = await bouton(); S.rep = { zones: COIN }; const r = await lance();
  return [b.prix === '20 crédits' && achat() === '20 rapide 1/2' && sortes() === 'zones,zones' && bonAgent() && r.recto.psa === '3-4' && r.verso.psa === '3-4' && r.fait.join() === '1,1', { b, a: achat(), l: S.lectures, r }];
});
await cas('un zoom sans place : la face est lue avec lui par le même bon agent, les bords gardés', async () => {
  await pose({ lues: ['recto'] }); await ajoute('perdu'); const b = await bouton(); const r = await lance();
  return [b.prix === '10 crédits' && achat() === '10 rapide 0/2' && sortes() === 'face' && bonAgent() && /bords/.test(r.recto.types) && r.recto.psa === '5-6' && r.fait[0] === 1, { b, a: achat(), l: S.lectures, r }];
});
await cas('contours déplacés depuis la première lecture : la face est relue en entier, au même prix', async () => {
  await pose({ lues: ['recto'] }); await page.evaluate(() => { CTR.L = CTR.L.map((v, i) => i < 4 ? v + 2 : v); render(); }); await ajoute('z1'); S.rep = { bords: TRAIT, zones: PREMIERE }; const r = await lance();
  return [achat() === '10 rapide 0/2' && sortes() === 'bords,zones,zones' && bonAgent() && r.recto.psa === '5-6', { a: achat(), l: S.lectures, r }];
});
await cas('lecture gardée d\'avant le 1/1 (sans les bords à part) : relue en entier, dans le même ticket', async () => {
  await pose({ verso: true, lues: ['recto', 'verso'] }); await page.evaluate(() => Object.values(CTR.iaAll).forEach(r => { delete r.j.bords_lus; })); await ajoute('z1', 'zv'); S.rep = { bords: TRAIT, zones: PREMIERE }; const r = await lance();
  return [achat() === '20 rapide 1/2' && sortes() === 'bords,bords,zones,zones,zones,zones' && bonAgent() && r.recto.lus && r.verso.lus, { a: achat(), l: S.lectures, r }];
});

/* ---------- Une photo retirée, une face ajoutée ---------- */
await cas('une photo lue puis retirée : rien à relancer, rien à payer', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1', 'z2'); await lance(); await page.evaluate(() => { location.hash = '#/scanner'; }); await page.waitForTimeout(200);
  await page.evaluate(() => { CallItScanner.SC.det.splice(0, 1); render(); }); const b = await bouton(); S.lectures = []; S.achats = [];
  return [!b.texte && b.voir && !S.lectures.length && !S.achats.length, { b }];
});
await cas('une photo retirée et une nouvelle : la face est relue sans elle, « 10 crédits »', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: COIN }; await lance(); await page.evaluate(() => { location.hash = '#/scanner'; }); await page.waitForTimeout(200);
  await page.evaluate(() => { CallItScanner.SC.det.splice(0, 1); render(); }); await ajoute('z2'); const b = await bouton(); S.rep = { bords: TRAIT, zones: PREMIERE }; const r = await lance();
  return [b.prix === '10 crédits' && achat() === '10 rapide 0/2' && sortes() === 'bords,zones,zones' && bonAgent() && r.recto.psa === '5-6' && !/coins/.test(r.recto.types) && r.fait[0] === 1, { b, a: achat(), l: S.lectures, r }];
});
await cas('un détail rangé sur la mauvaise face, puis corrigé : lu avec la bonne, et l\'autre face redevient ce qu\'elle était', async () => {
  await pose({ verso: true, lues: ['recto', 'verso'], memoire: true }); await ajoute('z1'); S.rep = { zones: COIN }; const r1 = await lance(); await page.evaluate(() => { location.hash = '#/scanner'; }); await page.waitForTimeout(200);
  await page.evaluate(() => { Object.assign(CallItScanner.SC.det[0], { face: 'verso', faceChoisie: true }); render(); }); const b = await bouton(); S.rep = {}; const r = await lance();
  return [r1.recto.psa === '3-4' && r1.verso.psa === '5-6' && b.prix === '10 crédits' && achat() === '10 rapide 0/2' && sortes() === 'face' && bonAgent() && r.recto.psa === '5-6' && r.recto.types === 'bords,surface' && r.fait.join() === '0,1', { r1, b, a: achat(), l: S.lectures, r }];
});
await cas('l\'arrière ajouté après : analyse normale de l\'arrière, l\'avant et son détail ni relus ni repayés', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: COIN }; await lance(); await page.evaluate(() => { CTR.faces.verso = { img: __img.verso, L: __L.slice() }; S.soumettre = false; location.hash = '#/scanner'; }); await page.waitForTimeout(200);
  const b = await bouton(); S.rep = { bords: TRAIT, zones: PREMIERE }; S.lectures = []; S.achats = []; await page.evaluate(() => { CallItScanner.lancer(); }); await page.waitForFunction(() => { const r = (CTR.iaAll || {})[__img.verso]; return r && r.j; }, null, { timeout: 20000 }); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { delete S.soumettre; return [__img.recto, __img.verso].map(i => CTR.iaAll[i].j.psa.join('-')); });
  return [b.texte === 'Lancer l’analyse' && b.prix === '10 crédits' && achat() === '10 rapide 0/1' && sortes() === 'bords,zones' && bonAgent() && r.join() === '3-4,5-6', { b, a: achat(), l: S.lectures, r }];
});

/* ---------- Refus, panne, double toucher ---------- */
await cas('pas assez de crédits : rien n\'est lu, on reste sur ses photos, le bouton revient', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1', 'z2'); S.reste = 15; const r = await lance(), b = await bouton();
  return [!S.lectures.length && S.reste === 15 && r.page === '#/scanner' && /20 crédits/.test(r.mots.join()) && /15/.test(r.mots.join()) && b.prix === '20 crédits' && r.recto.psa === '5-6' && !r.fait[0], { a: achat(), r, b }];
});
await cas('puis assez de crédits : le même bouton relance', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.reste = 5; await lance(); S.reste = 50; S.rep = { zones: COIN }; const r = await lance();
  return [achat() === '10 rapide 0/2' && sortes() === 'zones' && r.recto.psa === '3-4', { a: achat(), l: S.lectures, r }];
});
await cas('lecture ratée : le résultat d\'avant reste, c\'est dit, la photo reste à lire', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: 'panne' }; const r = await lance(); await page.evaluate(() => { location.hash = '#/scanner'; }); await page.waitForTimeout(200); const b = await bouton();
  return [r.recto.psa === '5-6' && r.recto.types === 'bords,surface' && /Ton résultat d’avant est gardé/.test(r.mots.join()) && !r.fait[0] && b.prix === '10 crédits', { l: S.lectures, r, b }];
});
await cas('une réponse illisible est une lecture ratée, pas une note', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: {} }; const r = await lance();
  return [r.recto.psa === '5-6' && /Ton résultat d’avant est gardé/.test(r.mots.join()) && !r.fait[0], { l: S.lectures, r }];
});
await cas('bouton touché deux fois : payé une fois, lu une fois', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); S.rep = { zones: COIN }; const r = await lance(2); await page.waitForTimeout(800);
  return [achat() === '10 rapide 0/2' && sortes() === 'zones' && r.recto.psa === '3-4', { a: achat(), l: S.lectures, r }];
});

/* ---------- Ce qui suit le résultat ---------- */
await cas('une correction de la personne suit son défaut, même quand l\'ordre de la liste change', async () => {
  await pose({ lues: ['recto'] }); await page.evaluate(() => { const j = CTR.iaAll[__img.recto].j, i = j.zones.findIndex(z => z.critere === 'surface'); CallItDefauts._garder(__img.recto, { z: { [i]: { v: 'no' } }, add: [] }); window.__i = i; });
  await ajoute('z1'); S.rep = { zones: COIN }; await lance();
  const r = await page.evaluate(() => { const c = CallItDefauts._lire(__img.recto).z, j = CTR.iaAll[__img.recto].j; return { avant: __i, apres: Object.keys(c).map(i => j.zones[i].critere), rang: Object.keys(c).map(Number), v: Object.values(c).map(x => x.v) }; });
  return [r.apres.join() === 'surface' && r.v.join() === 'no' && r.rang[0] !== r.avant, r];
});
await cas('la note gardée avec l\'exemplaire de la collection suit', async () => {
  await pose({ lues: ['recto'] }); await page.evaluate(() => { collection.push({ id: 'essai', key: __cle, lang: 'fr', cond: 'NM', qty: 1 }); CTR.itemId = 'essai'; ctrGarde(); });
  const lit = () => page.evaluate(() => { const it = collection.find(x => x.id === 'essai'); return it.ana && it.ana.n; }), avant = await lit(); await ajoute('z1'); S.rep = { zones: COIN }; await lance(); const apres = await lit(); await page.evaluate(() => { collection.splice(collection.findIndex(x => x.id === 'essai'), 1); });
  return [avant === 6 && apres === 4, { avant, apres }];
});
await cas('traits retouchés puis analyse refaite sans les détails : ils sont de nouveau à lire', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); await lance(); await page.evaluate(() => { location.hash = '#/scanner'; }); await page.waitForTimeout(200); const avant = await bouton();
  await page.evaluate(() => { CTR.L = CTR.L.map((v, i) => i < 4 ? v + 2 : v); ctrIaRun(); }); await page.waitForFunction(() => { const r = CTR.iaAll[__img.recto]; return r.L && Math.abs(r.L[0] - CTR.L[0]) < 0.1; }, null, { timeout: 20000 }); await page.waitForTimeout(300); await page.evaluate(() => { CallItAttente.fermer(); render(); }); const b = await bouton();
  return [avant.voir && b.prix === '10 crédits', { avant, b }];
});
await cas('sur l\'arrière resté sans photo, puis retour au Scanner : les photos partent quand même', async () => {
  await pose({ lues: ['recto'] }); await ajoute('z1'); await page.evaluate(() => { ctrFace('verso'); render(); }); const vide = await page.evaluate(() => !CTR.img); S.rep = { zones: COIN }; const r = await lance();
  return [vide && achat() === '10 rapide 0/2' && sortes() === 'zones' && r.recto.psa === '3-4', { vide, a: achat(), l: S.lectures, r }];
});

/* ---------- Avant la première analyse : la carte et ses détails d'un coup, le bouton avec les photos ---------- */
const jury = oui => page.evaluate(oui => { if (oui) delete S.soumettre; else S.soumettre = false; render(); }, oui);
await cas('2 détails avant l\'analyse, sans le jury : « 30 crédits » à gauche de « Lancer l\'analyse », un seul bouton, payés d\'un coup', async () => {
  await pose({ offertes: 3 }); await jury(false); const rien = await bouton(); await ajoute('z1', 'z2'); const b = await bouton(); S.rep = { bords: TRAIT, zones: PREMIERE }; const r = await lance(); await jury(true);
  return [!rien.texte && b.texte === 'Lancer l’analyse' && b.prix === '30 crédits' && b.seul && !b.attend && achat() === '30 rapide 2/1' && sortes() === 'bords,zones,zones' && bonAgent() && r.recto.psa === '5-6' && r.fait[0] === 2 && S.offertes === 3, { rien, b, a: achat(), l: S.lectures, r }];
});
await cas('le jury coché : « Offerte » tant qu\'il en reste une aujourd\'hui, puis le prix, et c\'est ce qui est payé', async () => {
  await pose({ offertes: 1 }); await ajoute('z1'); const b1 = await bouton(); await lance(); const a1 = achat();
  await pose({}); await ajoute('z1'); const b2 = await bouton(); await lance();
  return [b1.prix === 'Offerte' && a1 === 'offerte rapide 1/1' && b2.prix === '20 crédits' && achat() === '20 rapide 1/1' && S.reste === 280, { b1, a1, b2, a: achat() }];
});
await cas('analyses offertes pas encore connues du serveur : rien d\'écrit, et l\'analyse part comme avant', async () => {
  await pose({ offertes: null }); await ajoute('z1'); const b = await bouton(); await lance(); const a = achat(); await pose({ offertes: 3 });
  return [b.texte === 'Lancer l’analyse' && !b.prix && a === 'offerte rapide 1/1', { b, a }];
});
await cas('carte pas reconnue : le bouton est là quand même, et l\'analyse se fait', async () => {
  await pose({ sans: true, offertes: 3 }); await ajoute('z1'); const b = await bouton(), cle = await page.evaluate(() => CTR.key || ''); S.rep = { bords: TRAIT, zones: PREMIERE }; const r = await lance();
  return [!cle && b.texte === 'Lancer l’analyse' && b.prix === 'Offerte' && b.seul && achat() === 'offerte rapide 1/1' && sortes() === 'bords,zones,zones' && bonAgent() && r.recto && r.recto.psa === '5-6', { cle, b, a: achat(), l: S.lectures, r }];
});
await cas('carte encore en lecture : le bouton est à sa place mais attend, puis se touche', async () => {
  await pose({ sans: true }); await ajoute('z1'); await page.evaluate(() => { window.__sc = scanState; scanState = { reste: true, status: 'lecture', results: [] }; render(); }); const b1 = await bouton();
  await page.evaluate(() => { scanState = { reste: true, status: 'fini', results: [] }; render(); }); const b2 = await bouton(); await page.evaluate(() => { scanState = __sc; render(); });
  return [b1.texte === 'Lancer l’analyse' && b1.attend && !b2.attend, { b1, b2 }];
});
await cas('carte ajoutée à la collection d\'ici, puis des détails : un seul bouton vert, avec les photos', async () => {
  await pose({}); await page.evaluate(() => { collection.push({ id: 'essai', key: __cle, lang: 'fr', cond: 'NM', qty: 1 }); CallItScanner.SC.ajoutee = __cle; render(); }); const verts = () => page.evaluate(() => [...document.querySelectorAll('#app .btn.primary')].filter(x => x.offsetParent).map(x => x.textContent.trim()).join());
  const avant = await verts(); await ajoute('z1'); const apres = await verts(); await page.evaluate(() => { collection.splice(collection.findIndex(x => x.id === 'essai'), 1); render(); });
  return [avant === 'Carte suivante' && apres === 'Lancer l’analyse', { avant, apres }];
});

/* ---------- Ce qui ne change pas ---------- */
await cas('la clé de l\'appareil : aucun prix écrit, avant comme après l\'analyse, rien de payé, la première lecture gardée aussi', async () => {
  await pose({ lues: ['recto'] }); await page.evaluate(async () => { localStorage.setItem('callit.anthropicKey', 'cle-d-essai'); localStorage.setItem('callit.liveIA', '1'); render(); }); await ajoute('z1'); const b = await bouton(); S.rep = { zones: COIN }; const r = await lance(), l = S.lectures, a = S.achats, q = sortes();
  await pose({}); await ajoute('z1'); const p = await bouton(); await page.evaluate(() => { localStorage.removeItem('callit.anthropicKey'); localStorage.removeItem('callit.liveIA'); });
  return [b.texte === 'Analyser' && !b.prix && p.texte === 'Lancer l’analyse' && !p.prix && !a.length && q === 'zones' && l.every(l => l.cle) && r.recto.psa === '3-4', { b, p, a, l, r }];
});

await nav.close(); srv.close();
if (rates) { console.error(`\n${rates} cas ratés`); process.exit(1); }
