// Fond du mode sombre (01/01/2027, « G1 »), à lancer depuis la racine du dépôt : node outils/identite/nuit/dessiner.cjs, puis python3 outils/identite/nuit/composer.py
// Rend les nuages seuls puis les étoiles seules avec le dessin de l'appli (attente-analyse.js, FRAG), en verts.
const { chromium } = require('playwright'), fs = require('fs'), sortie = process.argv[2] || '/tmp/nuit-callit';
fs.mkdirSync(sortie, { recursive: true });
const src=fs.readFileSync('attente-analyse.js','utf8');const F=src.match(/const FRAG = `([\s\S]*?)`;/)[1];
const nu=F.replace('i < 5','i < 7').replace(/  col \+= star\([^\n]*\n/,'');
const fil=nu.replace(/  col \*= 1\. - lane[^\n]*/,`  float r1 = 1. - abs(2. * fbm(p * 1.3 + w * 2.4 + 9.) - 1.), r2b = 1. - abs(2. * fbm(p * 2.1 + w * 3.1 + 55.) - 1.);
  float corps = smoothstep(.32, .95, f), filet = pow(r1, 7.) * .55 + pow(r2b, 9.) * .35;
  col = vec3((corps * .55 + filet * (.25 + corps)) * (1. - lane * .5), smoothstep(.35,.65,g2), corps);`);
const et=F.replace('  col += star(','  col = vec3(0.);\n  col += star(');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage();
for(const [n,w,h,Z,Ts] of [['tel',780,1688,2.3,[4]],['pc',1920,1080,2.1,[4]]])for(const T of Ts)for(const [k,f] of [['n',fil],['e',et]]){ 
const d=await p.evaluate(([f,w,h,Z,T])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('webgl',{preserveDrawingBuffer:true,alpha:false});const P=g.createProgram();for(const [t,s] of [[g.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'],[g.FRAGMENT_SHADER,f]]){const s0=g.createShader(t);g.shaderSource(s0,s);g.compileShader(s0);if(!g.getShaderParameter(s0,g.COMPILE_STATUS))return g.getShaderInfoLog(s0);g.attachShader(P,s0)}g.linkProgram(P);g.useProgram(P);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
const u=x=>g.getUniformLocation(P,x);g.viewport(0,0,w,h);g.uniform2f(u('R'),w,h);g.uniform2f(u('W'),.7,.5);g.uniform1f(u('T'),T);g.uniform1f(u('RI'),1);g.uniform1f(u('TR'),0);g.uniform3f(u('C1'),.17,.72,.42);g.uniform3f(u('C2'),.2,.62,.3);g.uniform3f(u('C3'),.16,.62,.52);g.drawArrays(g.TRIANGLES,0,3);return c.toDataURL('image/png')},[k=='n'?f.replace('vec2 uv = gl_FragCoord.xy / R.y,',`vec2 uv = gl_FragCoord.xy / R.y * ${Z.toFixed(2)} + vec2(0., ${n=="tel"?"-.30":"0."}),`).replace(/col \*= smoothstep\(1\.3[^;]*;/,''):f,w,h,Z,T]);
if(!d.startsWith('data'))throw d;fs.writeFileSync(`${sortie}/${n}-${k}.png`,Buffer.from(d.split(',')[1],'base64'))}
await b.close()})()
