// Essai du contrôle automatique avec un faux Sightengine : node outils/essai_moderation.mjs (attendu : post 1 ok, post 2 refuse, commentaire 9 refuse)
import { modererTout } from '../cloudflare/moderation.js';
const log=[]; const U='11111111-1111-1111-1111-111111111111';
globalThis.fetch = async (url, o={}) => {
  url=String(url);
  if (url.includes('/rest/v1/sl_posts?controle')) return new Response(JSON.stringify([
    {id:1,user_id:U,kind:'carte',carte:{photos:[U+'/aaaaaa.jpg']},texte:'belle carte',a_valider:true},
    {id:2,user_id:U,kind:'carte',carte:{photos:[U+'/bbbbbb.jpg']},texte:null,a_valider:true}]));
  if (url.includes('sl_commentaires?controle')) return new Response(JSON.stringify([{id:9,texte:'insulte'}]));
  if (url.includes('api.sightengine.com/1.0/check.json')) return new Response(JSON.stringify({status:'success',nudity:{sexual_activity: url.includes('bbbbbb')?0.9:0.01,sexual_display:0,erotica:0,very_suggestive:0}}));
  if (url.includes('text/check.json')) { const t=o.body.get('text'); return new Response(JSON.stringify({status:'success',moderation_classes:{available:['x'],insulting: t==='insulte'?0.95:0.01}})); }
  if (o.method==='PATCH') { log.push(url.split('/rest/v1/')[1]+' '+o.body); return new Response('[]'); }
  return new Response('[]');
};
await modererTout({SIGHTENGINE_USER:'u',SIGHTENGINE_SECRET:'s',SUPABASE_SERVICE_KEY:'k'});
console.log(log.join('\n'));
