// Synchronisation du compte entre appareils (app/synchro.js) : node outils/test_synchro.mjs
// Des appareils inventés partagent un faux serveur en mémoire ; « vieux » envoie comme l'appli d'avant le 02/01/2027. Rien ne sort de la machine.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const lire = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let rates = 0, n = 0; const t = (nom, ok, vu) => { n++; if (!ok) rates++; console.log((ok ? '  ok  ' : 'RATÉ  ') + nom + (ok ? '' : '  → ' + JSON.stringify(vu))); };
const copie = x => JSON.parse(JSON.stringify(x));
let HEURE = 1.8e12; const passe = (ms = 1000) => { HEURE += ms; };
class FDate extends Date { constructor(...a) { a.length ? super(...a) : super(HEURE); } static now() { return HEURE; } }

// Postgres réordonne les champs d'un jsonb, et PostgREST ne rend que 1 000 lignes
const jsonb = v => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, jsonb(v[k])])) : v;
function serveur(tables = ['collection_items', 'compte_donnees']) {
  const T = Object.fromEntries(tables.map(k => [k, new Map()])), S = { T, appels: 0, octets: 0, panne: '' };
  S.from = uid => nom => {
    const f = { ids: null, apres: null, max: 1000, cols: [] };
    const faire = () => {
      S.appels++; if (S.panne === nom || S.panne === 'tout') return { error: { message: 'panne' } }; if (!T[nom]) return { error: { code: 'PGRST205' } };
      let l = [...T[nom].values()].filter(r => r.user_id === uid && (!f.ids || f.ids.includes(r.id))).sort((a, b) => (a.id < b.id ? -1 : 1)); const count = l.length;
      if (f.apres != null) l = l.filter(r => r.id > f.apres); const data = copie(l.slice(0, Math.min(1000, f.max)).map(r => Object.fromEntries(f.cols.map(c => [c, r[c]])))); S.octets += JSON.stringify(data).length; return { data, error: null, count };
    };
    const q = { select(c) { f.cols = c.split(','); return q; }, order: () => q, limit(x) { f.max = x; return q; }, gt(c, v) { f.apres = v; return q; }, in(c, v) { f.ids = v; return q; }, then: (a, b) => Promise.resolve().then(faire).then(a, b),
      upsert: async l => { S.appels++; if (S.panne === nom || S.panne === 'tout') return { error: { message: 'panne' } }; if (!T[nom]) return { error: { code: 'PGRST205' } }; for (const r of l) T[nom].set(r.user_id + r.id, jsonb(copie(r))); return { error: null }; } };
    return q;
  };
  return S;
}

const SYNCHRO = lire('app/synchro.js').replace('catch (e) { if (!discret)', 'catch (e) { if (e instanceof Error) console.log(e.stack); if (!discret)'), REG = lire('app/reglages.js'), bout = (s, a, b) => { const i = s.indexOf(a); if (i < 0) throw new Error(a); return s.slice(i, s.indexOf(b, i)); };
const NETTOYER = bout(REG, 'const SAFE_ID', 'const LANGS');
function appareil(srv, uid = 'u1', garde = {}) {
  const ls = new Map(Object.entries(garde)), dits = [];
  const ctx = { Date: FDate, console, JSON, Math, setTimeout: () => 0, clearTimeout: () => {}, dispatchEvent: () => {}, Event: class {}, ADR: { hash: '#/' }, document: { addEventListener() {}, hidden: false },
    localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { if (ctx.plein && String(v).length > ctx.plein) throw new Error('quota'); ls.set(k, String(v)); }, removeItem: k => ls.delete(k) },
    toast: x => dits.push(x), sb: { from: k => srv.from(ctx.uid)(k) }, uid };
  ctx.window = ctx; vm.createContext(ctx);
  const faire = code => vm.runInContext(code, ctx);
  faire(`const STORE='callit.v1.', NATIF=false; const load=(k,d)=>{const v=localStorage.getItem(STORE+k);return v==null?d:JSON.parse(v)}; const save=(k,v)=>{localStorage.setItem(STORE+k,JSON.stringify(v));synchroSuit(k)}; function synchroSuit(){}
    const GAMES={pkm:{},mtg:{}}; let GAME='pkm'; const S=load('settings',{}); ${NETTOYER}
    let collection=load('collection',[]), sealedCol=load('sealed',[]), myDecks=load('decks',[]), wish=load('wish',{folders:[{id:'f0',name:'Mes envies'}],items:[]}), follows=load('follows',[]), anyLang=new Set(load('anyLang',[]));
    let me={id:uid}, syncing=false, syncT=null, lastSync=null, deletedIds=load('deletedIds',[]); const markDeleted=(id,kind)=>{deletedIds.push({id,kind,t:Date.now()});save('deletedIds',deletedIds)};
    let prochesN=0, wishFolder='', lastFolder='f0'; ${lire('app/proches.js').replace("'use strict';", '').replace('function voirProche(id) {', 'function voirProche(id) { return;')}
    const sansTr=t=>t, saveCol=()=>save('collection',collection), saveSealed=()=>save('sealed',sealedCol), saveWish=()=>save('wish',wish), procheRetirer0=id=>{globalThis.ask=(q,o,f)=>f();procheRetirer(id)};
    const knownKey=k=>!/^inconnu/.test(k), illKey=x=>x.toLowerCase(), render=()=>{}, pl=(n,a,b)=>n+' '+(n>1?b:a), F=(s)=>s;
    window.CallItDessin={suivi:{lire:g=>JSON.parse(localStorage.getItem('dessins-'+g)||'{}'),garder(g,id,d){const o=this.lire(g);if(d)o[id]=d;else delete o[id];try{localStorage.setItem('dessins-'+g,JSON.stringify(o));return true}catch(e){return false}}}};`);
  faire(SYNCHRO);
  // l'envoi de l'appli d'avant, tel qu'il était (toutes les lignes, sans date, suppression écrasée)
  faire(`async function vieux(full){const rows=[...collection.map(it=>({id:it.id,kind:'card',data:it,deleted:false})),...wish.items.map(it=>({id:it.id,kind:'wish',data:it,deleted:false})),...wish.folders.map(f=>({id:f.id,kind:'folder',data:f,deleted:false})),...deletedIds.map(d=>({id:d.id,kind:d.kind,data:{},deleted:true}))].map(r=>Object.assign(r,{user_id:me.id,updated_at:''}));
    if(full){const {data}=await sb.from('collection_items').select('id,kind,data,deleted');const gone=new Set(data.filter(r=>r.deleted).map(r=>r.id)),la=new Set(collection.map(x=>x.id));for(const r of data)if(!r.deleted&&r.kind==='card'&&!la.has(r.id))collection.push(cleanRow(r.data,'card'));collection=collection.filter(x=>!gone.has(x.id))}
    if(rows.length)await sb.from('collection_items').upsert(rows);deletedIds=[]}`);
  return { faire, dits, ctx, ls, sync: (f = true) => faire(`syncNow(${f})`), vieux: (f = true) => faire(`vieux(${f})`),
    col: () => copie(faire('collection')), classeurs: (g = 'pkm') => copie(faire(`clLire('${g}')`)), doc: k => copie(faire(`load('${k}',null)`)),
    classeur: (id, nom, cartes = [], g = 'pkm') => faire(`{const l=clLire('${g}').filter(x=>x.id!=='${id}');l.push({id:'${id}',nom:${JSON.stringify(nom)},couleur:'#8e2b2b',format:'3x3',cartes:${JSON.stringify(cartes)}});clEcrire('${g}',l)}`),
    carte: o => faire(`collection.push(${JSON.stringify(Object.assign({ lang: 'fr', cond: 'NM', qty: 1, paid: null, note: '' }, o))});save('collection',collection)`),
    change: (id, o) => faire(`Object.assign(collection.find(x=>x.id==='${id}'),${JSON.stringify(o)});save('collection',collection)`),
    jette: id => faire(`collection=collection.filter(x=>x.id!=='${id}');save('collection',collection);markDeleted('${id}','card')`),
    poser: (k, v) => faire(`save('${k}',${JSON.stringify(v)})`), rouvre: () => appareil(srv, uid, Object.fromEntries(ls)) };
}
const deux = () => { const s = serveur(); return [appareil(s), appareil(s), s]; };
const noms = a => a.classeurs().map(x => x.nom).sort().join();

{ // Classeurs
  const [a, b, s] = deux(); a.carte({ id: 'x1', key: 'en:base1:4' }); a.classeur('maaa', 'Feu', ['x1', '-', 'k:en:base1:2']); b.classeur('mbbb', 'Eau', ['k:en:base1:9']); b.classeur('mccc', 'Magie', [], 'mtg');
  a.ls.set('callit-classeurs-pages', JSON.stringify({ maaa: { 0: 'Dracaufeu' } })); a.ls.set('dessins-pkm', JSON.stringify({ maaa: { w: 1, p: '1' } }));
  await a.sync(); await b.sync(); await a.sync();
  t('des classeurs différents sur deux appareils : tous gardés, des deux côtés', noms(a) === 'Eau,Feu' && noms(b) === 'Eau,Feu' && a.classeurs('mtg').length === 1, [noms(a), noms(b)]);
  t('avec leurs cartes, leurs poches vides, leurs pages et leur couverture', b.classeurs().find(x => x.id === 'maaa').cartes.join() === 'x1,-,k:en:base1:2' && JSON.parse(b.ls.get('callit-classeurs-pages')).maaa[0] === 'Dracaufeu' && JSON.parse(b.ls.get('dessins-pkm')).maaa.p === '1');
  const av = s.appels, oc = s.octets; passe(); await a.sync(false); t('rien de changé : aucune demande au serveur', s.appels === av);
  a.classeur('maaa', 'Feu et flammes', ['x1']); await a.sync(false); await b.sync();
  t('modifié sur l’un : modifié sur l’autre, sans copie', noms(b) === 'Eau,Feu et flammes', noms(b));
  passe(); a.classeur('mbbb', 'Eau', ['k:a']); b.classeur('mbbb', 'Eau', ['k:b']); await a.sync(false); passe(); await b.sync(); await a.sync();
  t('modifié des deux côtés hors ligne : les deux versions restent', noms(a) === 'Eau,Eau (2),Feu et flammes' && noms(b) === noms(a), [noms(a), noms(b)]);
  await b.sync(); await a.sync(); await b.sync(); t('et la copie ne se multiplie pas', a.classeurs().length === 3 && b.classeurs().length === 3);
  passe(); a.faire(`{clEcrire('pkm',clLire('pkm').filter(x=>x.id!=='mbbb'));markDeleted('c:pkm:mbbb','suivi')}`); await a.sync(false); await b.sync(); await a.sync();
  t('supprimé sur l’un : supprimé sur l’autre', !a.classeurs().concat(b.classeurs()).some(x => x.id === 'mbbb'));
  a.ls.delete('callit-salle-3d-appli'); await a.sync();
  t('un classeur disparu sans avoir été supprimé revient du compte', a.classeurs().length === 2 && b.classeurs().length === 2, noms(a));
}
{ // Plus de 21
  const [a, b] = deux(); for (let i = 0; i < 15; i++) { a.classeur('ma' + i, 'A' + i); b.classeur('mb' + i, 'B' + i); } await a.sync(); await b.sync(); await a.sync();
  t('15 + 15 classeurs : les 30 sont là, 21 au plus dans la salle', a.classeurs().length === 30 && b.classeurs().length === 30 && JSON.parse(a.ls.get('callit-salle-3d-appli')).mesClasseurs.length === 21);
}
{ // Salle 3D ouverte : elle réécrit sa copie
  const [a, b] = deux(); a.classeur('m1', 'Un'); a.classeur('m2', 'Deux'); await a.sync(); await b.sync();
  a.ctx.ADR.hash = '#/salle'; a.faire("salleOuverte('pkm')"); b.classeur('m3', 'Trois'); await b.sync(false); await a.sync();
  t('salle ouverte : ses classeurs ne bougent pas', noms(a) === 'Deux,Un', noms(a));
  a.ls.set('callit-salle-3d-appli', JSON.stringify({ mesClasseurs: a.classeurs().filter(x => x.id !== 'm1'), mur: 'vert' })); passe();
  a.ctx.ADR.hash = '#/'; a.faire('salleFermee()'); await a.sync(false); await b.sync();
  t('en sortant : le supprimé part partout, celui de l’autre appareil arrive', noms(a) === 'Deux,Trois' && noms(b) === 'Deux,Trois', [noms(a), noms(b)]);
  t('la décoration de la salle n’est pas touchée', JSON.parse(a.ls.get('callit-salle-3d-appli')).mur === 'vert');
}
{ // Ventes, enchères, préférences
  const [a, b, s] = deux(), fin = HEURE + 864e5, en = (id, no, x = {}) => ({ id, url: 'https://www.ebay.fr/itm/' + no, title: 'Dracaufeu', end: fin, max: null, cur: 'EUR', remind: [10], done: {}, p: 20, nb: 3, ...x });
  a.poser('sold', [{ id: 'v1', key: 'en:base1:4', price: 100, fee: 10, paid: 40, qty: 1, date: '2026-12-01' }]); b.poser('sold', [{ id: 'v2', key: 'en:base1:2', price: 50, fee: 0, paid: null, qty: 1, date: '2026-12-05' }]);
  a.poser('encheres', [en('e1', '123456789012', { max: 80 })]); b.poser('encheres', [en('e9', '123456789012'), en('e2', '222222222222')]);
  a.poser('favs', { pkm: [{ t: 'dex', v: 6 }] }); b.poser('favs', { pkm: [{ t: 'dex', v: 25 }], mtg: [{ t: 'u', v: 'X' }] }); a.faire("follows=['Arita'];save('follows',follows)"); b.faire("follows=['arita','Himeno'];save('follows',follows)");
  a.poser('boutiques', { n1: { tags: ['a'] } }); b.poser('boutiques', { n2: { tags: [] } }); a.poser('monmax', { pct: 80 }); b.poser('monmax', { pct: 60 }); a.poser('listes', { 'pkm:': { code: 'abc', cle: 'k1', h: 'zz' } });
  await a.sync(); await b.sync(); await a.sync(); await b.sync();
  t('ventes réunies', a.doc('sold').map(x => x.id).join() === 'v2,v1' && b.doc('sold').length === 2, a.doc('sold'));
  t('la même enchère suivie deux fois : une seule, avec son maximum', b.doc('encheres').length === 2 && b.doc('encheres').find(x => x.id === 'e9').max === 80 && a.doc('encheres').length === 2, b.doc('encheres'));
  t('préférés, illustrateurs et boutiques réunis', a.doc('favs').pkm.length === 2 && b.doc('favs').pkm.length === 2 && !!a.doc('favs').mtg && a.faire('follows.length') === 2 && b.faire('follows.length') === 2 && Object.keys(a.doc('boutiques')).length === 2, [a.doc('favs'), copie(a.faire('follows'))]);
  t('deux réglages contraires : chacun garde le sien…', a.doc('monmax').pct === 80 && b.doc('monmax').pct === 60);
  passe(); b.poser('monmax', { pct: 70 }); await b.sync(false); await a.sync(); t('… jusqu’à la prochaine modification, qui vaut partout', a.doc('monmax').pct === 70);
  t('le lien d’une liste de cadeaux reste sur l’appareil', !b.doc('listes') && !s.T.compte_donnees.has('u1p:listes'));
  a.poser('encheres', a.doc('encheres').map(x => ({ ...x, p: 99 }))); await a.sync(false); const av = s.appels; await a.sync(false); t('un prix relu sur eBay n’est pas une modification', s.appels === av && a.faire('Object.values(SY.b).every(e=>!(e[3]>0))'));
  passe(); a.faire("save('encheres',load('encheres').filter(x=>x.id!=='e1'));markDeleted('e:123456789012','suivi')"); await a.sync(false); await b.sync(); t('enchère retirée : retirée partout', b.doc('encheres').length === 1);
  passe(4 * 864e5); const c = appareil(s); await c.sync(); t('enchère finie depuis 48 h : ne revient pas', !(c.doc('encheres') || []).length && c.doc('sold').length === 2);
}
{ // Cartes : la suppression et la modification
  const [a, b, s] = deux(); a.carte({ id: 'x1', key: 'k1' }); a.carte({ id: 'x2', key: 'k2' }); await a.sync(); await b.sync();
  passe(); a.change('x1', { paid: 12 }); await a.sync(false); await b.sync(); await a.sync(); t('prix payé changé sur l’un : changé sur l’autre', b.col().find(x => x.id === 'x1').paid === 12 && a.col().find(x => x.id === 'x1').paid === 12);
  passe(); a.jette('x2'); await a.sync(false); await b.sync(); await a.sync(); t('carte supprimée : supprimée partout, et ne revient pas', a.col().length === 1 && b.col().length === 1 && s.T.collection_items.get('u1x2').deleted);
  passe(); b.jette('x1'); passe(); a.change('x1', { note: 'belle' }); await b.sync(false); await a.sync(); await b.sync(); t('supprimée d’un côté puis modifiée de l’autre : gardée', a.col()[0].note === 'belle' && b.col().length === 1);
  passe(); const x = a.col()[0]; a.jette('x1'); await a.sync(false); passe(); a.carte(x); await a.sync(false); await b.sync(); t('« Défaire » après l’envoi : elle est de retour partout', a.col().length === 1 && b.col().length === 1);
}
{ // Premières rencontres, appareils déjà remplis
  const [a, b] = deux(); a.carte({ id: 'x1', key: 'k1', paid: 30 }); b.carte({ id: 'x1', key: 'k1', note: 'vitrine' }); a.carte({ id: 'x2', key: 'k2', qty: 3 }); b.carte({ id: 'x2', key: 'k2', qty: 1 });
  await a.sync(); await b.sync(); await a.sync(); await b.sync();
  t('ce que l’un avait en plus est ajouté à l’autre', [a, b].every(d => d.col()[0].paid === 30 && d.col()[0].note === 'vitrine'), [a.col(), b.col()]);
  t('deux valeurs contraires : aucune n’est écrasée', a.col()[1].qty === 3 && b.col()[1].qty === 1);
}
{ // Une appli pas encore à jour sur le même compte
  const s = serveur(), a = appareil(s), v = appareil(s); a.carte({ id: 'x1', key: 'k1' }); a.carte({ id: 'x2', key: 'k2' }); a.classeur('m1', 'Un'); await a.sync(); await v.vieux();
  passe(); a.change('x1', { paid: 50 }); a.jette('x2'); await a.sync(false); v.carte({ id: 'x3', key: 'k3' }); await v.vieux(false); await a.sync();
  t('elle renvoie sa vieille copie : notre modification et notre suppression tiennent', a.col().map(x => x.id + (x.paid || '')).join() === 'x150,x3', a.col());
  t('sa nouvelle carte arrive quand même', a.col().some(x => x.id === 'x3'));
  await a.sync(); const d = s.T.collection_items; t('et le compte est remis d’aplomb', d.get('u1x1').data.paid === 50 && d.get('u1x2').deleted, d.get('u1x1'));
  t('elle n’a rien reçu qu’elle ne connaît pas', ![...d.values()].some(r => !['card', 'sealed', 'wish', 'folder', 'deck'].includes(r.kind)) && s.T.compte_donnees.size === 1);
  const r = v.rouvre(); await r.sync(); await a.sync(); t('une fois à jour, elle reprend la bonne version', r.col().find(x => x.id === 'x1').paid === 50 && !r.col().some(x => x.id === 'x2') && r.classeurs().length === 1, r.col());
}
{ // Envies
  const [a, b] = deux(), en = (d, id, o = {}) => d.faire(`wish.items.push(${JSON.stringify({ id, key: 'k1', folder: 'f0', max: null, lang: '', ...o })});save('wish',wish)`); en(a, 'wb', { max: 15 }); en(b, 'wa', { lang: 'fr' });
  for (const d of [a, b, a, b, a]) { passe(); await d.sync(); }
  const l = [a, b].map(d => copie(d.faire('wish.items'))); t('la même envie ajoutée deux fois : une seule, complète, partout', l.every(x => x.length === 1 && x[0].id === 'wa' && x[0].max === 15 && x[0].lang === 'fr'), l);
}
{ // Grande collection, pannes, place, comptes
  const s = serveur(), a = appareil(s); a.faire("for(let i=0;i<2600;i++)collection.push({id:'x'+i,key:'k'+i,qty:1})"); const t0 = performance.now(); await a.sync(); const b = appareil(s); await b.sync(); t(`2 600 cartes : toutes reviennent (${Math.round(performance.now() - t0)} ms)`, b.col().length === 2600, b.col().length);
  const s2 = serveur(['collection_items']), c = appareil(s2), d = appareil(s2); c.carte({ id: 'x1', key: 'k1' }); c.classeur('m1', 'Un'); await c.sync(); await d.sync(); t('table pas encore créée : les cartes suivent, sans message', d.col().length === 1 && !c.dits.some(x => /impossible/.test(x)) && c.classeurs().length === 1, c.dits);
  s2.T.compte_donnees = new Map(); await c.sync(); await d.sync(); t('une fois créée : les classeurs partent tout seuls', d.classeurs().length === 1);
  passe(); s2.panne = 'tout'; c.change('x1', { paid: 9 }); c.jette('zz'); await c.sync(false); const c2 = c.rouvre(); passe(); s2.panne = ''; await c2.sync(); await d.sync(); t('réseau coupé, appli fermée puis rouverte : rien n’est perdu', d.col()[0].paid === 9);
  passe(); d.ctx.plein = 5000; c2.ls.set('dessins-pkm', JSON.stringify({ m1: { p: 'x'.repeat(9000) } })); c2.carte({ id: 'x5', key: 'k5' }); await c2.sync(false); await d.sync(); const o = s2.octets; await d.sync();
  t('plus de place pour une couverture : le reste arrive, elle n’est pas rechargée à chaque fois ni effacée du compte', d.col().length === 2 && s2.octets - o < 2000 && !s2.T.compte_donnees.get('u1d:pkm:m1').deleted, s2.octets - o);
  d.ctx.uid = 'u2'; d.faire("me={id:'u2'}"); await d.sync(); await c2.sync(); t('un autre compte : rien de mélangé chez le premier', [...s2.T.compte_donnees.keys()].some(k => k.startsWith('u2')) && c2.classeurs().length === 1);
}
{ // Le fichier « Sauvegarder »
  const [a, b] = deux(); a.classeur('m1', 'Un', ['x1']); a.poser('sold', [{ id: 'v1', key: 'k', price: 5, date: '2026-01-01' }]); a.poser('favs', { pkm: [{ t: 'dex', v: 1 }] }); const f = copie(a.faire('sauvegardeSuivie()')); await a.sync();
  b.classeur('m2', 'Deux'); b.poser('favs', { pkm: [{ t: 'dex', v: 2 }] }); const k = b.faire(`restaurerSuivie(${JSON.stringify(f)})`); t('restauré à côté de ce qui était là', k === 2 && noms(b) === 'Deux,Un' && b.doc('sold').length === 1 && b.doc('favs').pkm.length === 2, [k, noms(b)]);
  passe(); a.faire(`{clEcrire('pkm',[]);markDeleted('c:pkm:m1','suivi')}`); await a.sync(false); passe(); a.faire(`restaurerSuivie(${JSON.stringify(f)})`); await a.sync(false); await b.sync(); await a.sync(); t('un classeur supprimé puis restauré reste', noms(a) === 'Deux,Un' && noms(b) === 'Deux,Un', [noms(a), noms(b)]);
  t('un fichier abîmé ne casse rien', b.faire(`restaurerSuivie([null,['c:pkm:../x',{}],['p:favs',[1]],['zz',1],['v:q',{price:'a'}]])`) === 0);
}
{ // Les proches (app/proches.js)
  const [a, b] = deux(); a.faire(`prochesGarder([{id:'qleo',nom:'Léo'}])`); a.carte({ id: 'x1', key: 'k1', pour: 'qleo' }); a.carte({ id: 'x2', key: 'k2' });
  a.faire(`{const l=[{id:'m1',nom:'Mien',couleur:'#1b1c20',format:'3x3',cartes:['x2']},{id:'m2',nom:'De Léo',couleur:'#1b1c20',format:'3x3',cartes:['x1'],pour:'qleo'}];clEcrire('pkm',l)}`); await a.sync(); await b.sync();
  t('proche, carte et classeur arrivent à la bonne personne', b.faire('nomProche("qleo")') === 'Léo' && b.faire('colDe("qleo").length') === 1 && b.faire('colMoi().length') === 1 && b.classeurs().find(x => x.id === 'm2').pour === 'qleo' && !b.classeurs().find(x => x.id === 'm1').pour, b.classeurs());
  t('le classeur d’un proche reste hors de la salle 3D', JSON.parse(b.ls.get('callit-salle-3d-appli')).mesClasseurs.map(x => x.id).join() === 'm1');
  passe(); a.faire(`wish.items.push({id:'w1',key:'k9',folder:'f0'});save('wish',wish)`); b.faire(`wish.items.push({id:'w2',key:'k9',folder:'f0',pour:'qleo'});save('wish',wish)`); await a.sync(); await b.sync(); await a.sync();
  t('la même envie pour deux personnes : les deux restent', a.faire('wish.items.length') === 2 && b.faire('wish.items.length') === 2);
  passe(); b.faire(`prochesGarder([...PROCHES,{id:'qcam',nom:'Camille'}])`); a.faire(`procheRetirer0('qleo')`); await a.sync(); await b.sync(); await a.sync();
  t('retiré d’un côté, un autre ajouté de l’autre : chacun sa place, les cartes reviennent', [a, b].every(x => x.faire('[...procheIds].join()') === 'qcam' && x.faire('colMoi().length') === 2 && x.classeurs().every(c => !c.pour)), [a.doc('proches'), b.doc('proches'), b.classeurs()]);
}
console.log(rates ? `\n${rates} raté(s) sur ${n}` : `\n${n} essais, tout va bien`); process.exit(rates ? 1 : 0);
