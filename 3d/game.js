import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const $=id=>document.getElementById(id),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t<.5?2*t*t:1-(-2*t+2)**2/2;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;},rr=(a,b)=>a+rnd()*(b-a);

/* ---------- сцена ---------- */
const R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
R.shadowMap.enabled=true;R.shadowMap.autoUpdate=false;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;
$('view').appendChild(R.domElement);
const S=new THREE.Scene(),cam=new THREE.PerspectiveCamera(36,1,.5,260);
S.fog=new THREE.Fog(0x201820,60,150);
{const p=new THREE.PMREMGenerator(R);S.environment=p.fromScene(new RoomEnvironment(),.04).texture;}
const ctl=new OrbitControls(cam,R.domElement);Object.assign(ctl,{enableDamping:true,dampingFactor:.08,minDistance:7,maxDistance:95,maxPolarAngle:1.42,minPolarAngle:.15,panSpeed:.7});
const comp=new EffectComposer(R,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4}));
const bloom=new UnrealBloomPass(new THREE.Vector2(4,4),.5,.55,.92);
comp.addPass(new RenderPass(S,cam));comp.addPass(bloom);comp.addPass(new OutputPass());
const sun=new THREE.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.04;
Object.assign(sun.shadow.camera,{left:-31,right:31,top:22,bottom:-22,near:5,far:110});S.add(sun,sun.target);
const hemi=new THREE.HemisphereLight(0xffffff,0x443322,1);S.add(hemi);
/* источников света всегда одинаковое число: иначе видеокарта заново собирает все шейдеры и игра замирает */
const LP=Array.from({length:3},()=>{const l=new THREE.PointLight(0xffffff,0,16,1.5);S.add(l);return l;}),[LV,LF,LD]=LP;
const TL=[0,1].map(()=>{const l=new THREE.PointLight(0xffffff,0,13,1.6);S.add(l);return l;});
/* склейка мелких деталей с одним материалом: меньше команд видеокарте */
function squash(root,keep=[]){const nodes=[];root.traverse(o=>nodes.push(o));for(const n of nodes){const by=new Map();for(const c of n.children)if(c.isMesh&&!c.children.length&&!keep.includes(c)&&!c.material.transparent){const k=c.material.uuid+c.castShadow;by.has(k)?by.get(k).push(c):by.set(k,[c]);}
 for(const L of by.values()){if(L.length<2)continue;const g=mergeGeometries(L.map(m=>{m.updateMatrix();const q=(m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()).applyMatrix4(m.matrix);for(const a in q.attributes)if(!['position','normal','uv'].includes(a))q.deleteAttribute(a);if(!q.attributes.uv)q.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count*2),2));return q;}));
  const o=new THREE.Mesh(g,L[0].material);o.castShadow=L[0].castShadow;o.receiveShadow=true;L.forEach(m=>{n.remove(m);m.geometry.dispose();});n.add(o);}}}
const mats=[],M=(c,o={})=>{const m=new THREE.MeshStandardMaterial({color:c,roughness:.75,...o});mats.push(m);return m;};
const mesh=(g,m,p,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p&&p.add(o);return o;};

/* ---------- шум и текстуры ---------- */
const hash=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);};
const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return lerp(lerp(hash(i,j),hash(i+1,j),a),lerp(hash(i,j+1),hash(i+1,j+1),a),b);};
const fbm=(x,y)=>vn(x,y)*.55+vn(x*2.1+7,y*2.1)*.28+vn(x*4.3,y*4.3+3)*.17;
function tex(n,f,rx=1,ry=1,srgb=true){const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),d=g.createImageData(n,n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=f(x,y,n),i=(y*n+x)*4;d.data[i]=v[0];d.data[i+1]=v[1];d.data[i+2]=v[2];d.data[i+3]=255;}
 g.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;}
const wrapN=(x,y,n,k)=>{const u=x/n,v=y/n,f=(a,b)=>fbm(a*k,b*k);return lerp(lerp(f(u,v),f(u-1,v),u),lerp(f(u,v-1),f(u-1,v-1),u),v);};
const gritT=tex(256,(x,y,n)=>{const v=150+wrapN(x,y,n,22)*110+(hash(x,y)-.5)*34;return[v,v,v];},16,9);
const gritB=tex(256,(x,y,n)=>{const v=wrapN(x,y,n,22)*190+hash(x,y)*60;return[v,v,v];},16,9,false);
const stoneB=tex(128,(x,y,n)=>{const v=wrapN(x,y,n,9)*200+hash(x,y)*55;return[v,v,v];},1,1,false);
const woodT=(rx,ry)=>tex(256,(x,y,n)=>{const g=Math.sin((y/n)*12.566*4+wrapN(x,y,n,3)*9)*.5+.5,p=(y%64<2)?.45:1,v=(.5+g*.22+wrapN(x,y*6%n,n,30)*.3)*p;return[118*v,72*v,42*v];},rx,ry);
const waterN=tex(256,(x,y,n)=>{const e=2,h=(a,b)=>wrapN((a+n)%n,(b+n)%n,n,12);const dx=(h(x+e,y)-h(x-e,y))*5,dy=(h(x,y+e)-h(x,y-e))*5,l=Math.hypot(dx,dy,1);return[(-dx/l*.5+.5)*255,(-dy/l*.5+.5)*255,(1/l*.5+.5)*255];},3,8,false);

/* ---------- доска ---------- */
const N=11,W=55,D=27,laneZ=x=>2.2*Math.sin(x*.21),cellX=i=>-15+i*3,CP=i=>{const x=cellX(clamp(i,-1,N));return V(x,.12,laneZ(x));};
const riverX=z=>Math.sin(z*.24)*2.2,BX=20.4;
const laneD=(x,z)=>{const s=.462*Math.cos(x*.21);return Math.abs(z-laneZ(x))/Math.sqrt(1+s*s)+Math.max(0,Math.abs(x)-18);};
function gh(x,z){const l=laneD(x,z),c=Math.min(Math.hypot(x-BX,z),Math.hypot(x+BX,z)),fl=smooth(1.7,5,l)*smooth(5.5,9,c);
 let h=(fbm(x*.16+9,z*.16)-.32)*3.4*fl;h=Math.max(h,-.1*fl);
 const rv=Math.abs(x-riverX(z));return lerp(-1.15,h,smooth(.9,2.7,rv));}
{const g=new THREE.PlaneGeometry(W,D,220,108);g.rotateX(-Math.PI/2);const p=g.attributes.position,c=new Float32Array(p.count*3),q=new THREE.Color(),A=new THREE.Color();
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),n=fbm(x*.5,z*.5),k=smooth(-2.5,4.5,x+(n-.5)*7);p.setY(i,gh(x,z));
  q.set(0x6f9440).lerp(A.set(0x3f6a2c),n).lerp(A.set(0x4a3a44).lerp(new THREE.Color(0x251a28),n),k);
  const l=laneD(x,z)+(n-.5)*.9;q.lerp(A.set(k>.5?0x6a5454:0xb79a6a),1-smooth(1.05,1.75,l));
  q.lerp(A.set(0x7d6c50),(1-smooth(1.6,2.7,Math.abs(x-riverX(z))))*.8);c.set([q.r,q.g,q.b],i*3);}
 g.setAttribute('color',new THREE.BufferAttribute(c,3));g.computeVertexNormals();
 mesh(g,M(0xffffff,{vertexColors:true,map:gritT,bumpMap:gritB,bumpScale:2.2,roughness:.95}),S).castShadow=false;}
const water=mesh(new THREE.PlaneGeometry(9,D),M(0x1f6f8f,{normalMap:waterN,normalScale:new THREE.Vector2(.35,.35),roughness:.22,metalness:.2,transparent:true,opacity:.86}),S,0,-.5,0);water.rotation.x=-Math.PI/2;water.castShadow=false;
{const w=M(0xffffff,{map:woodT(6,.35),roughness:.55}),gold=M(0xd9a441,{metalness:.95,roughness:.3});
 for(const s of[-1,1]){mesh(new THREE.BoxGeometry(W+3,2.6,1.5),w,S,0,-.55,s*(D/2+.75));mesh(new THREE.BoxGeometry(1.5,2.6,D),w,S,s*(W/2+.75),-.55,0);
  mesh(new THREE.BoxGeometry(W+3.1,.12,.14),gold,S,0,.78,s*(D/2+.35));mesh(new THREE.BoxGeometry(.14,.12,D),gold,S,s*(W/2+.35),.78,0);
  for(const t of[-1,1]){const o=mesh(new THREE.CylinderGeometry(1.25,1.45,3,8),gold,S,s*(W/2+.75),-.45,t*(D/2+.75));o.rotation.y=.39;mesh(new THREE.SphereGeometry(.62,20,12),M(s<0?0x2f86d8:0xc22a3a,{metalness:.2,roughness:.12}),S,s*(W/2+.75),1.25,t*(D/2+.75));}}
 const t=mesh(new THREE.PlaneGeometry(320,320),M(0x7a6658,{map:woodT(9,9),roughness:.6}),S,0,-1.9,0);t.rotation.x=-Math.PI/2;t.castShadow=false;}
/* клетки */
const cells=[],stoneM=M(0xb9ad97,{bumpMap:stoneB,bumpScale:2,roughness:.85}),stoneD=M(0x6d5f6c,{bumpMap:stoneB,bumpScale:2,roughness:.85});
for(let i=0;i<N;i++){const p=CP(i),o=mesh(new THREE.CylinderGeometry(1.02,1.12,.22,28),i<6?stoneM:stoneD,S,p.x,.02,p.z);
 const rg=mesh(new THREE.RingGeometry(.9,1.12,40),new THREE.MeshBasicMaterial({color:0x7dff9a,transparent:true,opacity:0,depthWrite:false}),S,p.x,.16,p.z);rg.rotation.x=-Math.PI/2;rg.castShadow=false;
 o.userData.cell=i;cells.push({o,rg,i});}
{const s=M(0x9a8d7c,{bumpMap:stoneB,bumpScale:2});mesh(new THREE.BoxGeometry(6,.34,2.9),s,S,0,-.17,0).rotation.y=-.43;
 for(const z of[-1.5,1.5])for(let k=-3;k<=3;k++){const a=.43,x=k*.95,q=V(x,0,z).applyAxisAngle(V(0,1,0),-a);mesh(new THREE.BoxGeometry(.6,.75,.3),s,S,q.x,.25,q.z).rotation.y=-a;}
 for(const x of[-1.4,1.4])mesh(new THREE.CylinderGeometry(.4,.55,1.4,10),s,S,x,-.9,laneZ(x));}
/* растительность, камни, кристаллы */
function scatter(n,ok,mk){const a=[];let g=0;while(a.length<n&&g++<n*40){const x=rr(-W/2+.8,W/2-.8),z=rr(-D/2+.8,D/2-.8);if(ok(x,z))a.push(mk(x,z));}return a;}
const free=(x,z)=>{const d=z-laneZ(x);return Math.abs(x-riverX(z))>2.5&&Math.hypot(x-BX,z)>6.4&&Math.hypot(x+BX,z)>6.4&&(d>6.3||d<-6.6||(d<-3&&Math.abs(Math.abs(x)-9)>2.6&&x<-11));};
function inst(g,m,list,shadow=true){const I=new THREE.InstancedMesh(g,m,list.length),o=new THREE.Object3D(),c=new THREE.Color();
 list.forEach((t,i)=>{o.position.set(t.x,t.y,t.z);o.rotation.set(t.rx||0,t.ry||0,t.rz||0);o.scale.set(t.sx||t.s,t.sy||t.s,t.sz||t.s);o.updateMatrix();I.setMatrixAt(i,o.matrix);if(t.c!=null)I.setColorAt(i,c.set(t.c));});I.castShadow=shadow;I.receiveShadow=true;S.add(I);return I;}
function lump(g,k){const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=1+(fbm(x*1.7+y*2.3+5,z*1.9-y+9)-.5)*k;p.setXYZ(i,x*f,y*f,z*f);}g.computeVertexNormals();return g;}
{const T=scatter(120,(x,z)=>free(x,z)&&x<rr(-1,2),(x,z)=>({x,z,y:gh(x,z),s:rr(.75,1.45),ry:rr(0,6)})),leaf=[];
 T.forEach(t=>{const pine=rnd()<.4;if(pine)t.pine=1;for(let k=0;k<(pine?3:4);k++)leaf.push(pine?{pine:1,x:t.x,z:t.z,y:t.y+(1+k*.62)*t.s,s:(1.02-k*.26)*t.s,ry:rr(0,6),c:[0x2f5d35,0x376b3a,0x274e30][k]}:{x:t.x+(k?rr(-.5,.5)*t.s:0),z:t.z+(k?rr(-.5,.5)*t.s:0),y:t.y+(k?rr(1.1,1.8):1.75)*t.s,s:(k?rr(.42,.62):.72)*t.s,ry:rr(0,6),c:[0x5f9a3a,0x79ab42,0x4b8433,0x97b34a][k]});});
 inst(new THREE.CylinderGeometry(.09,.17,1.5,7),M(0x5a3d28),T.map(t=>({...t,y:t.y+.6*t.s})));
 inst(lump(new THREE.IcosahedronGeometry(1,2),.55),M(0xffffff,{roughness:.9}),leaf.filter(l=>!l.pine));
 inst(new THREE.ConeGeometry(.85,1.15,9),M(0xffffff,{roughness:.9,flatShading:true}),leaf.filter(l=>l.pine));
 const dead=scatter(46,(x,z)=>free(x,z)&&x>3.5,(x,z)=>({x,z,y:gh(x,z),s:rr(.8,1.4)})),br=[];
 dead.forEach(t=>{br.push({x:t.x,z:t.z,y:t.y+.75*t.s,sx:t.s,sy:t.s*1.7,sz:t.s,rx:rr(-.12,.12),rz:rr(-.12,.12)});for(let k=0;k<4;k++){const a=rr(0,6.3),l=rr(.5,.9)*t.s;br.push({x:t.x+Math.cos(a)*l*.4,z:t.z+Math.sin(a)*l*.4,y:t.y+rr(.9,1.6)*t.s,sx:t.s*.5,sy:l,sz:t.s*.5,rz:-Math.cos(a)*.9,rx:Math.sin(a)*.9});}});
 inst(new THREE.CylinderGeometry(.04,.15,1,6),M(0x2a2026),br);
 const rocks=scatter(110,(x,z)=>laneD(x,z)>1.9&&Math.hypot(x-BX,z)>5.6&&Math.hypot(x+BX,z)>5.6,(x,z)=>({x,z,y:gh(x,z)+.05,sx:rr(.15,.6),sy:rr(.15,.45),sz:rr(.15,.6),ry:rr(0,6),c:x<0?0x9c968a:0x4b404e}));
 inst(lump(new THREE.IcosahedronGeometry(1,1),.5),M(0xffffff,{flatShading:true}),rocks);
 const cr=[];scatter(16,(x,z)=>free(x,z)&&x>5,(x,z)=>{for(let k=0;k<4;k++)cr.push({x:x+rr(-.4,.4),z:z+rr(-.4,.4),y:gh(x,z)+.3,sx:rr(.1,.2),sy:rr(.5,1.1),sz:rr(.1,.2),rx:rr(-.4,.4),rz:rr(-.4,.4)});return{};});
 inst(new THREE.OctahedronGeometry(1),M(0x7a2bd0,{emissive:0x8a2be8,emissiveIntensity:1.5,roughness:.2}),cr);
 const gr=scatter(2400,(x,z)=>laneD(x,z)>1.6&&Math.abs(x-riverX(z))>2&&x<rr(-1,5)&&Math.hypot(x+BX,z)>5.3,(x,z)=>({x,z,y:gh(x,z)+.13,sx:rr(.5,1),sy:rr(.7,1.6),sz:1,ry:rr(0,3.2),rx:rr(-.2,.2),c:[0x86ab48,0x5f8d38,0xa9b45a][rnd()*3|0]}));
 inst(new THREE.ConeGeometry(.05,.3,3),M(0xffffff,{roughness:1}),gr,false);
 const fl=scatter(170,(x,z)=>free(x,z)&&x<-2,(x,z)=>({x,z,y:gh(x,z)+.2,s:rr(.05,.09),c:[0xfff2c0,0xf08a9a,0x8fc4ff][rnd()*3|0]}));inst(new THREE.IcosahedronGeometry(1,0),M(0xffffff),fl,false);}

/* ---------- частицы ---------- */
class Parts{constructor(n,add){this.n=n;this.i=0;this.a=Array.from({length:n},()=>({l:0}));const g=this.g=new THREE.BufferGeometry();
  this.p=new Float32Array(n*3);this.c=new Float32Array(n*4);this.s=new Float32Array(n);g.setAttribute('position',new THREE.BufferAttribute(this.p,3));g.setAttribute('col',new THREE.BufferAttribute(this.c,4));g.setAttribute('sz',new THREE.BufferAttribute(this.s,1));
  this.m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,uniforms:{h:{value:800}},
   vertexShader:'attribute vec4 col;attribute float sz;varying vec4 v;uniform float h;void main(){v=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(sz*h/-p.z,420.);}',
   fragmentShader:'varying vec4 v;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(v.rgb,v.a*a);}'});
  const o=new THREE.Points(g,this.m);o.frustumCulled=false;S.add(o);}
 add(x,y,z,o){const q=this.a[this.i];this.i=(this.i+1)%this.n;const k=o.v||1;Object.assign(q,{x,y,z,vx:(Math.random()-.5)*k+(o.vx||0),vy:(Math.random()-.5)*k+(o.vy||0),vz:(Math.random()-.5)*k+(o.vz||0),g:o.g||0,L:o.l*(.6+Math.random()*.7),s:o.s*(.6+Math.random()*.8),gr:o.gr||0,c:o.c,a:o.a??1});q.l=q.L;}
 step(dt){for(let i=0;i<this.n;i++){const q=this.a[i];if(q.l<=0){this.s[i]=0;this.c[i*4+3]=0;continue;}q.l-=dt;q.vy-=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(q.g>0&&q.y<.1){q.y=.1;q.vy*=-.3;q.vx*=.6;q.vz*=.6;}q.s+=q.gr*dt;
   const f=clamp(q.l/q.L,0,1);this.p.set([q.x,q.y,q.z],i*3);this.c.set([q.c[0],q.c[1],q.c[2],q.a*Math.min(1,f*1.6)*Math.min(1,(1-f)*8+.1)],i*4);this.s[i]=q.s;}
  for(const k in this.g.attributes)this.g.attributes[k].needsUpdate=true;}}
const smoke=new Parts(700,false),fire=new Parts(1500,true);
const FIRE=[3,1.1,.25],EMB=[4,1.9,.5],GOLD=[2.6,1.9,.8],VIO=[1.6,.5,3],SM=[.2,.17,.19],DUST=[.5,.43,.36];
const burst=(ps,p,n,o)=>{for(let i=0;i<n;i++)ps.add(p.x+(Math.random()-.5)*(o.r||0),p.y+(Math.random()-.5)*(o.ry??o.r??0),p.z+(Math.random()-.5)*(o.r||0),o);};

/* ---------- время, твины, звук ---------- */
let T=0,tw=[],shake=0;
const tween=(d,f=()=>{})=>new Promise(r=>tw.push({t:0,d:Math.max(d,.001),f,r})),wait=d=>tween(d);
let AC=null,snd=true;
function noise(f,d,v,type='lowpass',f2=f*.3){if(!snd||!AC)return;const t=AC.currentTime,n=AC.sampleRate*d|0,b=AC.createBuffer(1,n,AC.sampleRate),q=b.getChannelData(0);for(let i=0;i<n;i++)q[i]=(Math.random()*2-1)*(1-i/n)**1.6;const s=AC.createBufferSource(),l=AC.createBiquadFilter(),g=AC.createGain();s.buffer=b;l.type=type;l.frequency.setValueAtTime(f,t);l.frequency.exponentialRampToValueAtTime(Math.max(30,f2),t+d);g.gain.value=v;s.connect(l).connect(g).connect(AC.destination);s.start();}
function tone(f,d,v,f2=f,ty='triangle'){if(!snd||!AC)return;const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type=ty;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(AC.destination);o.start();o.stop(t+d);}
const SND={hit(){noise(2600,.12,.3,'bandpass',900);tone(420,.12,.06,180)},step(){noise(500,.06,.12)},boom(){noise(420,1.3,.9,'lowpass',50);tone(70,.9,.5,32,'sine')},shot(){tone(900,.25,.07,240)},smite(){noise(5000,.7,.3,'highpass',900);tone(1300,.7,.1,300)},roar(){tone(150,1.4,.28,58,'sawtooth');noise(700,1.4,.45,'lowpass',160)}};
addEventListener('pointerdown',()=>{try{AC=AC||new AudioContext();if(AC.state==='suspended')AC.resume();}catch(e){}},true);

/* ---------- здания из блоков: рушатся по камню ---------- */
let dyn=new THREE.Group();S.add(dyn);let upd=[];
const boxG=new THREE.BoxGeometry(1,1,1),_o=new THREE.Object3D(),_q=new THREE.Quaternion();
class Blocks{constructor(list,m){this.it=list.map(b=>({...b,p:V(b.x,b.y,b.z),q:new THREE.Quaternion().setFromEuler(new THREE.Euler(b.rx||0,b.ry||0,0)),st:0}));const I=this.I=new THREE.InstancedMesh(boxG,m,list.length),c=new THREE.Color(),c2=new THREE.Color();I.castShadow=I.receiveShadow=true;I.frustumCulled=false;
  this.it.forEach((b,i)=>{I.setColorAt(i,c.set(b.c||0xffffff).lerp(c2.set(0x000000),rnd()*.2));this.set(i);});dyn.add(I);upd.push(this);}
 set(i){const b=this.it[i];_o.position.copy(b.p);_o.quaternion.copy(b.q);_o.scale.set(b.sx,b.sy,b.sz);_o.updateMatrix();this.I.setMatrixAt(i,_o.matrix);this.I.instanceMatrix.needsUpdate=true;}
 drop(b,c,k){b.st=1;b.v=V(b.p.x-c.x,0,b.p.z-c.z).normalize().multiplyScalar(k*(.4+Math.random())).add(V((Math.random()-.5)*2,Math.random()*k*.7,(Math.random()-.5)*2));b.w=V(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();b.ws=Math.random()*7;}
 chip(n,c){const a=this.it.filter(b=>!b.st&&b.p.y>1);for(let i=0;i<n&&a.length;i++)this.drop(a.splice(Math.random()*a.length|0,1)[0],c,3.2);}
 collapse(c){this.it.forEach(b=>{if(!b.st){b.st=2;b.d=Math.max(0,(b.p.y)*.07+Math.random()*.25);b.c0=c;}});}
 step(dt){for(let i=0;i<this.it.length;i++){const b=this.it[i];if(!b.st||b.st===3)continue;if(b.st===2){b.d-=dt;if(b.d<=0)this.drop(b,b.c0,2.6);continue;}
   b.v.y-=17*dt;b.p.addScaledVector(b.v,dt);b.q.premultiply(_q.setFromAxisAngle(b.w,b.ws*dt));const f=Math.max(-.4,gh(b.p.x,b.p.z))+Math.min(b.sy,b.sz)*.42;
   if(b.p.y<f){b.p.y=f;if(Math.abs(b.v.y)<1.4){b.st=3;}b.v.y*=-.22;b.v.x*=.45;b.v.z*=.45;b.ws*=.35;}this.set(i);}}}
const ring=(L,cx,cz,r,rows,per,h,y0=0,tp=0,c)=>{for(let y=0;y<rows;y++)for(let k=0;k<per;k++){const a=(k+(y%2)*.5)/per*Math.PI*2,q=r-tp*y;L.push({x:cx+Math.cos(a)*q,z:cz+Math.sin(a)*q,y:y0+h*(y+.5),sx:2*Math.PI*q/per*.965,sy:h*.95,sz:.46,ry:Math.PI/2-a,c});}return y0+rows*h;};
const merlon=(L,cx,cz,r,y,per,c)=>{for(let k=0;k<per;k++){const a=k/per*Math.PI*2;L.push({x:cx+Math.cos(a)*r,z:cz+Math.sin(a)*r,y:y+.12,sx:2*Math.PI*r/per*.98,sy:.26,sz:.6,ry:Math.PI/2-a,c});if(k%2)L.push({x:cx+Math.cos(a)*r,z:cz+Math.sin(a)*r,y:y+.48,sx:2*Math.PI*r/per*.85,sy:.46,sz:.4,ry:Math.PI/2-a,c});}};
const SC=[{c:0x56b0f2,stone:0xd9cbb0,trim:0xb99c6a,roof:0x2a63a8,glow:0x7fd0ff,win:0xffc560},{c:0xe4483c,stone:0x4d4254,trim:0x2f2636,roof:0x5b1530,glow:0xff4a5e,win:0xff3a2a}];
function flag(x,y,z,s){const g=new THREE.PlaneGeometry(1.3,.7,10,4);g.translate(.65,0,0);const f=mesh(g,M(SC[s].c,{side:THREE.DoubleSide,roughness:.9}),dyn,x,y+.95,z),pole=mesh(new THREE.CylinderGeometry(.04,.04,1.7,6),M(0xd9a441,{metalness:.8,roughness:.3}),dyn,x,y+.5,z),b=g.attributes.position.array.slice();
 upd.push({step(){const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(b[i*3]*4.5-T*6+x)*.16*b[i*3]);p.needsUpdate=true;}});return[f,pole];}
function building(s,cx,cz,castle){const C=SC[s],L=[],ex=[],stone=M(0xffffff,{bumpMap:stoneB,bumpScale:1.6,roughness:.88});let topY;
 const core=(x,z,r,h)=>ex.push(mesh(new THREE.CylinderGeometry(r*.88,r*.95,h,14),M(new THREE.Color(C.stone).multiplyScalar(.4)),dyn,x,h/2,z));
 const roof=(x,z,r,y,h)=>{const o=mesh(new THREE.ConeGeometry(r,h,s?6:14),M(C.roof,{roughness:.55,flatShading:!!s}),dyn,x,y+h/2,z);ex.push(o,...flag(x,y+h-.25,z,s));};
 const win=(x,y,z,a)=>{const o=mesh(new THREE.BoxGeometry(.3,.62,.1),new THREE.MeshStandardMaterial({color:0,emissive:C.win,emissiveIntensity:2.6}),dyn,x,y,z);o.rotation.y=a;o.castShadow=false;ex.push(o);};
 if(!castle){let y=ring(L,cx,cz,1.42,3,11,.52,0,.03,C.stone);y=ring(L,cx,cz,1.24,7,10,.5,y,.02,C.stone);merlon(L,cx,cz,1.4,y,12,C.trim);core(cx,cz,1.25,y);topY=y;
  for(const a of[0,1.57,3.14,4.71])win(cx+Math.sin(a)*1.38,2.9,cz+Math.cos(a)*1.38,a);
  const k=mesh(new THREE.OctahedronGeometry(.62),new THREE.MeshStandardMaterial({color:C.glow,emissive:C.glow,emissiveIntensity:1.7,roughness:.15}),dyn,cx,y+1.5,cz);k.scale.y=1.7;ex.push(k);
  upd.push({step(){k.rotation.y=T*1.2;if(!k.userData.f)k.position.y=y+1.5+Math.sin(T*2+cx)*.14;}});for(let i=0;i<4;i++){const a=i*1.57+.78,o=mesh(new THREE.ConeGeometry(.13,1.1,5),M(C.trim,{metalness:.5,roughness:.4}),dyn,cx+Math.cos(a)*.8,y+.7,cz+Math.sin(a)*.8);o.rotation.set(Math.sin(a)*-.35,0,Math.cos(a)*.35);ex.push(o);}
 }else{const h=3.1,g=s?-1:1;let y=ring(L,cx-g*.5,cz,1.95,12,13,.56,0,.03,C.stone);merlon(L,cx-g*.5,cz,1.85,y,14,C.trim);core(cx-g*.5,cz,1.9,y);roof(cx-g*.5,cz,1.75,y+.3,3);topY=y+3;
  for(const a of[0,.9,2.2,3.14,4.1,5.3])win(cx-g*.5+Math.sin(a)*1.98,4.4,cz+Math.cos(a)*1.98,a);
  for(const i of[-1,1])for(const j of[-1,1]){const x=cx+i*h,z=cz+j*h,t=ring(L,x,z,.98,8,8,.54,0,.012,C.stone);merlon(L,x,z,1.06,t,10,C.trim);core(x,z,.95,t);roof(x,z,.98,t+.25,1.9);win(x+Math.sin(.4)*1.02,3,z+Math.cos(.4)*1.02,.4);}
  for(let r=0;r<5;r++)for(let k=0;k<6;k++){const o=-2+k*.8+(r%2)*.2;for(const j of[-1,1])L.push({x:cx+o,z:cz+j*h,y:.27+r*.52,sx:.78,sy:.5,sz:.6,c:C.stone});L.push({x:cx-g*h,z:cz+o,y:.27+r*.52,sx:.6,sy:.5,sz:.78,c:C.stone});if(Math.abs(o)>.85||r>3)L.push({x:cx+g*h,z:cz+o,y:.27+r*.52,sx:.6,sy:.5,sz:.78,c:C.stone});}
  const d=mesh(new THREE.BoxGeometry(.2,2,1.7),M(s?0x2a1a20:0x6b4425,{map:woodT(1,1)}),dyn,cx+g*(h-.05),1,cz);ex.push(d);
  for(const j of[-1,1]){if(j>0){const l=TL[s];l.color.set(C.win);l.position.set(cx+g*(h+2.1),3,cz);l.userData.k=s?1.5:.7;torch.push(l);}const m=mesh(new THREE.SphereGeometry(.13,8,8),new THREE.MeshBasicMaterial({color:new THREE.Color(...(s?[4,.6,.4]:[4,2,.6]))}),dyn,cx+g*(h+.45),2.6,cz+j*1.5);m.castShadow=false;ex.push(m);upd.push({step(dt){if(m.visible&&Math.random()<dt*22)fire.add(m.position.x,m.position.y+.1,m.position.z,{v:.25,vy:.9,l:.5,s:.32,c:FIRE,a:.5});}});}}
 const b=new Blocks(L,stone),c=V(cx,1,cz);
 return{b,ex,c,topY,hit(n){b.chip(n,c);},fall(){b.collapse(c);ex.forEach(o=>{o.userData.f=1;const p=o.position.clone(),r=o.rotation.clone(),a=rr(-1.2,1.2),dl=.15+rnd()*.35;tween(1.5+dl,t=>{const k=clamp(t*(1.5+dl)-dl,0,1.4)/1.4;o.position.y=lerp(p.y,-3,k*k);o.position.x=p.x+a*k*1.5;o.rotation.z=r.z+a*k;}).then(()=>o.visible=false);});}};}

/* ---------- фигуры ---------- */
const capG=(r,l)=>new THREE.CapsuleGeometry(r,l,5,12);
function figure(o){const g=new THREE.Group(),f=new THREE.Group(),keep=[];g.add(f);f.scale.setScalar(o.k);
 const base=mesh(new THREE.CylinderGeometry(.46,.52,.1,28),M(o.side?0x3a1620:0x24476b,{metalness:.7,roughness:.35}),g,0,.05,0);base.scale.setScalar(o.k*1.05);
 const A=o.armor,B=o.cloth,X=o.trim,skin=o.skin;const J={};
 const body=J.body=new THREE.Group();body.position.y=.98;f.add(body);
 const pts=[[.2,-.08],[.29,.02],[.25,.2],[.33,.45],[.35,.62],[.25,.76],[.11,.82]].map(a=>new THREE.Vector2(...a));const to=mesh(new THREE.LatheGeometry(pts,20),A,body);to.scale.set(1.12,1,.86);mesh(new THREE.SphereGeometry(.25,16,12),o.leg,body,0,-.05,0).scale.set(1.05,.75,.85);
 {const t=mesh(new THREE.TorusGeometry(.265,.045,8,22),X,body,0,.05,0);t.rotation.x=Math.PI/2;t.scale.set(1.1,.84,1);}
 const tab=mesh(new THREE.BoxGeometry(.3,.62,.05),B,body,0,-.24,.24);tab.rotation.x=-.07;const tb=mesh(new THREE.BoxGeometry(.34,.6,.05),B,body,0,-.24,-.22);tb.rotation.x=.08;
 if(o.hero){const s=new THREE.Shape();s.moveTo(0,.17);s.lineTo(.11,0);s.lineTo(0,-.2);s.lineTo(-.11,0);const e=mesh(new THREE.ExtrudeGeometry(s,{depth:.05,bevelSize:.012,bevelThickness:.012}),o.glow,body,0,.46,.235);e.castShadow=false;}
 const head=J.head=new THREE.Group();head.position.y=.86;body.add(head);mesh(new THREE.SphereGeometry(.185,20,16),skin,head,0,.14,0);
 for(const s of[-1,1]){const e=mesh(new THREE.SphereGeometry(.03,8,8),o.eye,head,s*.07,.16,.165);e.castShadow=false;}
 o.headgear(head,A,X,B);
 for(const s of[-1,1]){const l=new THREE.Group();l.position.set(s*.15,.98,0);f.add(l);mesh(capG(.135,.24),o.leg,l,0,-.22,0);const kn=new THREE.Group();kn.position.y=-.44;l.add(kn);mesh(capG(.12,.22),A,kn,0,-.2,0);mesh(new THREE.SphereGeometry(.115,12,10),X,kn,0,0,.04);const bt=mesh(new THREE.BoxGeometry(.22,.14,.38),A,kn,0,-.44,.07);J[s<0?'l0':'l1']=l;J[s<0?'k0':'k1']=kn;
  const a=new THREE.Group();a.position.set(s*.4,.62,0);body.add(a);mesh(capG(.1,.2),o.leg,a,0,-.2,0);const el=new THREE.Group();el.position.y=-.38;a.add(el);mesh(capG(.105,.17),A,el,0,-.16,0);mesh(new THREE.SphereGeometry(.095,12,10),o.glove||X,el,0,-.34,0);
  const pd=mesh(new THREE.SphereGeometry(o.hero?.22:.18,18,12,0,6.3,0,1.75),A,a,s*.03,-.02,0);pd.rotation.z=-s*.35;if(o.hero)mesh(new THREE.TorusGeometry(.2,.03,8,20),X,pd,0,-.03,0).rotation.x=Math.PI/2;if(o.spikes)for(let k=0;k<3;k++){const c=mesh(new THREE.ConeGeometry(.05,.34,6),X,pd,(k-1)*.1,.22,0);c.rotation.z=-(k-1)*.5;}
  J[s<0?'a0':'a1']=a;J[s<0?'e0':'e1']=el;}
 const hand=new THREE.Group();hand.position.y=-.34;J.e0.add(hand);o.weapon(hand,X,A);if(o.shield){const h=new THREE.Group();h.position.set(.16,-.2,.02);h.rotation.y=Math.PI/2;J.e1.add(h);o.shield(h,A,X);}
 if(o.cape){const cg=new THREE.PlaneGeometry(.78,1.35,8,10);cg.translate(0,-.68,0);const c=mesh(cg,o.cape,body,0,.72,-.24);keep.push(c);const b=cg.attributes.position.array.slice();J.cape=v=>{const p=cg.attributes.position;for(let i=0;i<p.count;i++){const d=-b[i*3+1];p.setZ(i,-d*(.12+v*.55)-Math.sin(d*4-T*(3+v*6)+b[i*3]*3)*.06*d*(1+v));p.setX(i,b[i*3]*(1+d*.35));}p.needsUpdate=true;cg.computeVertexNormals();};}
 const ring=mesh(new THREE.RingGeometry(.66,.84,36),new THREE.MeshBasicMaterial({color:0xff4a3a,transparent:true,opacity:0,depthWrite:false}),g,0,.09,0);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(o.k);ring.castShadow=false;
 squash(g,keep);g.userData={J,f,ring};return g;}
const gold=()=>M(0xe0a93c,{metalness:.95,roughness:.26}),steel=()=>M(0xc9d2dc,{metalness:.95,roughness:.28}),em=(c,k)=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:k,roughness:.3});
const MK={
 paladin:()=>figure({hero:1,side:0,k:1.42,armor:steel(),trim:gold(),cloth:M(0x2763b5),leg:M(0x39424f,{metalness:.5,roughness:.5}),skin:M(0xe0ab86),eye:em(0x9fe0ff,1.2),glow:em(0xffd36a,2),cape:M(0x2a6cc4,{side:THREE.DoubleSide,roughness:.9}),
  headgear(h,A,X){mesh(new THREE.SphereGeometry(.215,22,16,0,6.3,0,1.5),A,h,0,.16,0);mesh(new THREE.TorusGeometry(.212,.03,8,24),X,h,0,.17,0).rotation.x=Math.PI/2;mesh(new THREE.BoxGeometry(.04,.2,.05),X,h,0,.11,.2);for(const s of[-1,1]){mesh(new THREE.BoxGeometry(.06,.2,.2),A,h,s*.18,.05,.03);for(let k=0;k<3;k++){const w=mesh(new THREE.ConeGeometry(.045,.36-k*.07,5),X,h,s*(.23+k*.03),.32-k*.08,-.04);w.rotation.z=-s*(.35+k*.3);w.scale.z=.45;}}},
  weapon(h,X,A){const w=new THREE.Group();h.add(w);w.rotation.x=Math.PI/2;mesh(new THREE.CylinderGeometry(.035,.035,1.25,8),M(0x5a3a20),w,0,.3,0);mesh(new THREE.BoxGeometry(.3,.3,.56),A,w,0,.92,0);for(const s of[-1,1])mesh(new THREE.BoxGeometry(.36,.36,.08),X,w,0,.92,s*.25);const e=mesh(new THREE.BoxGeometry(.31,.1,.3),em(0xffd36a,2.4),w,0,.92,0);e.castShadow=false;mesh(new THREE.SphereGeometry(.06,10,8),X,w,0,-.33,0);},
  shield(h,A,X){const s=new THREE.Shape();s.moveTo(-.33,.38);s.quadraticCurveTo(0,.5,.33,.38);s.quadraticCurveTo(.36,-.2,0,-.52);s.quadraticCurveTo(-.36,-.2,-.33,.38);const o={depth:.05,bevelSize:.02,bevelThickness:.02};mesh(new THREE.ExtrudeGeometry(s,o),X,h);const i=mesh(new THREE.ExtrudeGeometry(s,o),M(0x2763b5,{roughness:.45,metalness:.3}),h,0,0,.04);i.scale.set(.84,.84,1);mesh(new THREE.BoxGeometry(.09,.55,.05),X,h,0,-.02,.13);mesh(new THREE.BoxGeometry(.36,.09,.05),X,h,0,.1,.13);}}),
 knight:()=>figure({hero:1,side:1,k:1.5,spikes:1,armor:M(0x3b3342,{metalness:.9,roughness:.34}),trim:M(0x9a2636,{metalness:.85,roughness:.32}),cloth:M(0x4a0f22),leg:M(0x1c161f,{roughness:.6}),skin:M(0x141016),eye:em(0xff3524,6),glow:em(0xff3050,3),cape:M(0x5c1226,{side:THREE.DoubleSide,roughness:.95}),
  headgear(h,A,X){mesh(new THREE.SphereGeometry(.225,20,14,0,6.3,0,1.75),A,h,0,.16,-.01);mesh(new THREE.BoxGeometry(.24,.09,.1),A,h,0,.04,.15);for(const s of[-1,1]){const c=new THREE.CatmullRomCurve3([V(s*.17,.24,0),V(s*.36,.3,.02),V(s*.44,.48,.08),V(s*.38,.68,.14)]);const g=new THREE.TubeGeometry(c,14,.05,8),p=g.attributes.position;for(let i=0;i<=14;i++){const q=c.getPoint(i/14),k=1-i/15;for(let j=0;j<=8;j++){const n=i*9+j;p.setXYZ(n,q.x+(p.getX(n)-q.x)*k,q.y+(p.getY(n)-q.y)*k,q.z+(p.getZ(n)-q.z)*k);}}mesh(g,X,h);}for(let k=0;k<3;k++){const c=mesh(new THREE.ConeGeometry(.04,.2,5),X,h,0,.4-k*.05,-.02-k*.11);c.rotation.x=-.4*k;}},
  weapon(h,X){const w=new THREE.Group();h.add(w);w.rotation.x=Math.PI/2;const s=new THREE.Shape();s.moveTo(-.1,0);s.lineTo(-.15,.25);s.lineTo(-.09,.4);s.lineTo(-.12,1.15);s.lineTo(0,1.5);s.lineTo(.12,1.15);s.lineTo(.09,.4);s.lineTo(.15,.25);s.lineTo(.1,0);const b=mesh(new THREE.ExtrudeGeometry(s,{depth:.03,bevelSize:.02,bevelThickness:.02}),M(0x4a4252,{metalness:.95,roughness:.25}),w,0,.16,-.015);const r=mesh(new THREE.BoxGeometry(.045,1.05,.08),em(0xff2a3c,3.4),w,0,.78,0);r.castShadow=false;mesh(new THREE.BoxGeometry(.46,.08,.1),X,w,0,.14,0);mesh(new THREE.CylinderGeometry(.035,.035,.42,8),M(0x1c1216),w,0,-.08,0);mesh(new THREE.OctahedronGeometry(.07),X,w,0,-.32,0);}}),
 guard:()=>figure({side:0,k:1.02,armor:steel(),trim:M(0xb98a3a,{metalness:.8,roughness:.4}),cloth:M(0x3d7fca),leg:M(0x50483e),skin:M(0xe0ab86),eye:M(0x1a1a1a),
  headgear(h,A,X){mesh(new THREE.SphereGeometry(.21,18,12,0,6.3,0,1.5),A,h,0,.16,0);mesh(new THREE.CylinderGeometry(.29,.29,.03,20),A,h,0,.17,0);},
  weapon(h){const w=new THREE.Group();h.add(w);w.rotation.x=Math.PI/2;mesh(new THREE.CylinderGeometry(.03,.03,1.9,7),M(0x6b4425),w,0,.25,0);const t=mesh(new THREE.OctahedronGeometry(.13),steel(),w,0,1.3,0);t.scale.set(.6,2,.3);},
  shield(h,A,X){const c=mesh(new THREE.CylinderGeometry(.34,.34,.06,24),M(0x3d7fca,{roughness:.5}),h);c.rotation.x=Math.PI/2;mesh(new THREE.TorusGeometry(.34,.035,8,26),X,h);mesh(new THREE.SphereGeometry(.09,12,8),X,h,0,0,.05);}}),
 imp:()=>figure({side:1,k:1.02,armor:M(0x57333f,{roughness:.6}),trim:M(0x2a1a22,{metalness:.6,roughness:.4}),cloth:M(0x33141d),leg:M(0x7a2f35),skin:M(0x9c3a36),eye:em(0xffc02a,5),glove:M(0x9c3a36),
  headgear(h,A,X){h.scale.setScalar(1.25);for(const s of[-1,1]){const c=mesh(new THREE.ConeGeometry(.055,.34,7),X,h,s*.13,.36,0);c.rotation.z=-s*.45;const e=mesh(new THREE.ConeGeometry(.06,.26,4),M(0x9c3a36),h,s*.26,.16,0);e.rotation.z=-s*1.5;}mesh(new THREE.BoxGeometry(.15,.03,.03),em(0xffe2a0,.5),h,0,.05,.18);},
  weapon(h,X){const w=new THREE.Group();h.add(w);w.rotation.x=Math.PI/2;mesh(new THREE.CylinderGeometry(.035,.035,1,7),M(0x2a1a14),w,0,.2,0);const s=new THREE.Shape();s.moveTo(0,-.12);s.quadraticCurveTo(.4,-.3,.42,.05);s.quadraticCurveTo(.4,.35,0,.16);mesh(new THREE.ExtrudeGeometry(s,{depth:.03,bevelSize:.012,bevelThickness:.012}),M(0x8c8590,{metalness:.9,roughness:.35}),w,0,.62,-.015);}})
};
function pose(u,dt){const J=u.g.userData.J,f=u.g.userData.f,s=Math.sin;u.at=(u.at||0)+dt;let run=u.anim==='run'?1:0;u.rk=lerp(u.rk||0,run,Math.min(1,dt*12));const k=u.rk,p=T*(u.hero?10.5:12)+u.id,br=s(T*2.1+u.id)*.03;
 J.l0.rotation.x=s(p)*.85*k+.05;J.l1.rotation.x=-s(p)*.85*k-.05;J.k0.rotation.x=Math.max(0,-s(p-.9))*1.15*k+.05;J.k1.rotation.x=Math.max(0,s(p-.9))*1.15*k+.08;
 J.body.position.y=.98+Math.abs(s(p))*.07*k+br*.35;J.body.rotation.set(.16*k+(u.id%2?.02:0)+(u.t==='imp'?.22:0),s(p)*.13*k,0);J.head.rotation.set(-.08*k,s(T*.7+u.id*2)*.22*(1-k),0);
 let a0x=-.45-s(p)*.5*k+br,a0z=.16,e0=-.75,a1x=-.3+s(p)*.45*k,e1=-.85,by=0;
 if(u.anim==='atk'){const t=u.at/.62;if(t<.42){const q=ease(t/.42);a0x=lerp(a0x,-2.75,q);e0=lerp(e0,-1.2,q);by=.5*q;}else{const q=clamp((t-.42)/.2,0,1),z=clamp((t-.72)/.28,0,1);a0x=lerp(lerp(-2.75,-.2,q),-.45,z);e0=lerp(lerp(-1.2,-.12,q),-.75,z);by=lerp(lerp(.5,-.55,q),0,z);J.body.rotation.x+=.32*q*(1-z);J.l1.rotation.x-=.45*q*(1-z);}if(t>=1)u.anim='idle';}
 if(u.anim==='cast'){const q=Math.min(1,u.at/.35)*(1-clamp((u.at-.9)/.3,0,1));a0x=lerp(a0x,-3,q);e0=lerp(e0,-.1,q);a1x=lerp(a1x,-1.4,q);J.body.rotation.x-=.15*q;if(u.at>1.2)u.anim='idle';}
 if(u.anim==='hit'){const q=s(clamp(u.at/.3,0,1)*Math.PI);J.body.rotation.x-=.45*q;f.position.z=-.16*q;if(u.at>.3){u.anim='idle';f.position.z=0;}}
 if(u.anim==='die'){const q=ease(clamp(u.at/.7,0,1));f.rotation.x=-1.5*q;f.position.y=.16*q;a0x=-2.4*q;J.l0.rotation.x=.4*q;}
 J.body.rotation.y+=by;J.a0.rotation.set(a0x,0,-a0z);J.e0.rotation.x=e0;J.a1.rotation.set(a1x,0,.2);J.e1.rotation.x=e1;if(J.cape)J.cape(k);
 let d=u.face-u.g.rotation.y;d=Math.atan2(s(d),Math.cos(d));u.g.rotation.y+=d*Math.min(1,dt*11);}

/* ---------- вулкан ---------- */
function volcano(x,z){const g=new THREE.Group();g.position.set(x,-4.6,z);dyn.add(g);const pts=[];for(let i=0;i<=14;i++){const t=i/14;pts.push(new THREE.Vector2(lerp(2.7,.62,t**.62),t*3.9));}pts.push(new THREE.Vector2(.42,3.65));
 const q=new THREE.LatheGeometry(pts,40),p=q.attributes.position,c=new Float32Array(p.count*3),C=new THREE.Color();const rad=(a,y)=>1+(fbm(Math.cos(a)*2.4+9,Math.sin(a)*2.4+y*.9)-.5)*.75*(1-y/5);
 for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i),k=rad(Math.atan2(Z,X),Y);p.setXYZ(i,X*k,Y,Z*k);C.set(0x3a2c30).lerp(new THREE.Color(0x15101a),fbm(X*2,Y*2+Z));c.set([C.r,C.g,C.b],i*3);}q.setAttribute('color',new THREE.BufferAttribute(c,3));q.computeVertexNormals();mesh(q,M(0xffffff,{vertexColors:true,roughness:.95,bumpMap:stoneB,bumpScale:3}),g);
 const lava=new THREE.MeshStandardMaterial({color:0x2a0500,emissive:0xff5312,emissiveIntensity:2.6});for(let k=0;k<7;k++){const a0=k*.9+.4,a=[];for(let i=0;i<=9;i++){const t=1-i/9*(.6+hash(k,3)*.4),an=a0+Math.sin(i*1.1+k)*.16,Y=t*3.85,r=lerp(2.7,.62,t**.62)*rad(an,Y)+.0;a.push(V(Math.cos(an)*r,Y,Math.sin(an)*r));}mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a),30,.085+hash(k,1)*.06,6),lava,g).castShadow=false;}
 const cr=mesh(new THREE.CircleGeometry(.56,20),new THREE.MeshBasicMaterial({color:new THREE.Color(5,1.7,.35)}),g,0,3.72,0);cr.rotation.x=-Math.PI/2;cr.castShadow=false;
 const L=LV;L.color.set(0xff6a22);L.position.set(x,5,z);const o={g,top:V(x,3.9,z),on:0};
 upd.push({step(dt){lava.emissiveIntensity=2.4+Math.sin(T*2.3)*.7;L.intensity=o.on*(38+Math.sin(T*11)*8);if(!o.on)return;const y=g.position.y+3.8;if(Math.random()<dt*26)fire.add(x,y,z,{v:1.3,vy:3.2,g:4.5,l:1.1,s:.26,c:EMB});if(Math.random()<dt*13)smoke.add(x,y+.4,z,{v:.4,vy:1.5,vx:.45,l:3,s:1,gr:.95,c:SM,a:.42});}});return o;}

/* ---------- дракон ---------- */
function dragon(){const g=new THREE.Group();g.visible=false;S.add(g);const sk=M(0xa3241c,{roughness:.42,metalness:.25,bumpMap:stoneB,bumpScale:2}),bel=M(0xe3a24a,{roughness:.5}),hr=M(0xead9b0,{roughness:.4}),mb=M(0xd4452a,{side:THREE.DoubleSide,roughness:.6,emissive:0x5a1206,emissiveIntensity:.6}),seg=[];
 const R0=[.5,.44,.46,.68,.92,1,.9,.7,.54,.42,.33,.26,.2,.15,.11,.08];R0.forEach((r,i)=>{const s=new THREE.Group();g.add(s);const b=mesh(new THREE.SphereGeometry(r,18,14),sk,s);b.scale.set(1,.95,1.45);const c=mesh(new THREE.SphereGeometry(r*.92,14,10),bel,s,0,-r*.16,0);c.scale.set(.8,.92,1.35);if(i){const k=mesh(new THREE.ConeGeometry(.13+r*.12,.35+r*.5,5),hr,s,0,r*1.1,0);k.rotation.x=.5;k.scale.x=.4;}seg.push(s);});
 const hd=seg[0];hd.children.forEach(c=>c.visible=false);mesh(new THREE.SphereGeometry(.44,18,14),sk,hd).scale.set(1,.85,1.2);const sn=mesh(new THREE.CylinderGeometry(.2,.36,.95,10),sk,hd,0,-.02,.72);sn.rotation.x=Math.PI/2;sn.scale.z=.62;const jw=new THREE.Group();jw.position.set(0,-.18,.25);hd.add(jw);const jm=mesh(new THREE.CylinderGeometry(.14,.28,.9,10),bel,jw,0,-.03,.42);jm.rotation.x=Math.PI/2;jm.scale.z=.4;
 for(const s of[-1,1]){const e=mesh(new THREE.SphereGeometry(.085,10,8),em(0xffe03a,6),hd,s*.27,.17,.38);e.castShadow=false;const h=mesh(new THREE.ConeGeometry(.11,1,7),hr,hd,s*.26,.42,-.45);h.rotation.x=-1.05;h.rotation.z=-s*.25;for(let k=0;k<3;k++){const t=mesh(new THREE.ConeGeometry(.035,.16,5),hr,hd,s*(.2-k*.03),-.2,.62+k*.22);t.rotation.x=Math.PI;}
  mesh(new THREE.SphereGeometry(.05,8,6),M(0x2a0806),hd,s*.1,.12,1.14);}
 const wings=[];for(const s of[-1,1]){const w=new THREE.Group();w.position.set(s*.6,.55,.2);seg[4].add(w);const arm=(p,a,b,r)=>{const d=b.clone().sub(a),m=mesh(new THREE.CylinderGeometry(r*.6,r,d.length(),7),sk,p);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());};
  const tri=(p,a)=>{const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(a.flatMap(v=>[v.x*s,v.y,v.z]),3));q.computeVertexNormals();mesh(q,mb,p);};
  const a=V(0,0,0),b=V(2.7,.35,.7),c=V(2.5,-.1,-2.1),d=V(0,-.15,-2),m=V(1.3,.05,-1.35);tri(w,[a,b,m,b,c,m,a,m,d]);arm(w,a.clone(),V(b.x*s,b.y,b.z),.17);arm(w,V(b.x*s,b.y,b.z),V(c.x*s,c.y,c.z),.06);
  const o=new THREE.Group();o.position.set(b.x*s,b.y,b.z);w.add(o);const e=V(3.1,.1,-.9),f=V(2.1,-.1,-2.6),k=V(-.2,-.45,-2.8),n=V(1.1,-.1,-1.7);tri(o,[a,e,n,e,f,n,f,k,n,a,n,k]);arm(o,a.clone(),V(e.x*s,e.y,e.z),.1);arm(o,a.clone(),V(f.x*s,f.y,f.z),.06);mesh(new THREE.ConeGeometry(.07,.4,6),hr,o,0,.2,.1);wings.push([w,o,s]);}
 for(const i of[4,7])for(const s of[-1,1]){const l=mesh(capG(.16,.5),sk,seg[i],s*.6,-.7,-.2);l.rotation.x=.9;for(let k=-1;k<2;k++){const c=mesh(new THREE.ConeGeometry(.05,.26,5),hr,seg[i],s*.6+k*.1,-.98,-.62);c.rotation.x=-2;}}
 const L=LD;L.color.set(0xff7a2a);L.distance=22;squash(g);
 return{g,seg,jw,L,put(path,t,br){const n=path.getLength();for(let i=0;i<seg.length;i++){const u=clamp(t-i*.72/n,0,1),p=path.getPointAt(u),q=path.getPointAt(clamp(u+.012,0,1));p.y+=Math.sin(T*3.4-i*.45)*.2;const s=seg[i];s.position.copy(p);if(q.distanceToSquared(p)>1e-5)s.lookAt(q.x,q.y+(i?0:-br*1.2),q.z);}
   const f=Math.sin(T*5.2);wings.forEach(([w,o,s])=>{w.rotation.z=s*(f*.62+.12);o.rotation.z=s*(Math.sin(T*5.2-.9)*.55);});jw.rotation.x=br*.6;L.position.copy(seg[0].position);L.intensity=br*150;}};}
const DR=dragon();

/* ---------- состояние ---------- */
let units=[],towers=[],castles=[],vol=null,torch=[],me,foe,round=1,busy=false,over=false,mode=null,auto=false,uid=1,cds={smite:0,volc:0,drg:0};
const alive=u=>u&&u.hp>0;
function lab(u,name,c,small){const d=document.createElement('div');d.className='lab'+(small?' s':'');d.style.setProperty('--c',c);d.innerHTML=`<b>${name}</b><i><u></u></i>`;$('labs').appendChild(d);u.el=d;u.bar=d.querySelector('u');}
function addUnit(t,side,cell,hp,atk){const g=MK[t]();dyn.add(g);const u={id:uid++,t,side,cell,hp,max:hp,atk,g,anim:'idle',hero:t==='paladin'||t==='knight',face:side?-Math.PI/2:Math.PI/2,h:t==='paladin'||t==='knight'?3.6:2.5};g.rotation.y=u.face;units.push(u);lab(u,u.hero?(side?'Рыцарь':'Паладин'):'',SC[side].c===0x56b0f2?'#56b0f2':'#e4483c',!u.hero);g.traverse(o=>o.userData.u=u);place(cell);g.position.copy(spot(u));return u;}
function spot(u){const L=units.filter(x=>alive(x)&&x.cell===u.cell),p=CP(u.cell);if(L.length<2)return p;const i=L.indexOf(u),same=L.filter(x=>x.side===u.side),k=same.indexOf(u),sd=u.side?1:-1,mix=L.some(x=>x.side!==u.side);return p.add(V(mix?sd*.75:(k%2?.55:-.55)*(same.length>1),0,(k-(same.length-1)/2)*(same.length>2?.72:.95)));}
const place=c=>units.forEach(u=>{if(u.cell===c&&alive(u)&&u.anim!=='run'){const a=u.g.position.clone(),b=spot(u);if(a.distanceTo(b)>.05&&a.distanceTo(b)<4)tween(.3,t=>u.g.position.lerpVectors(a,b,ease(t)));}});
function reset(){LV.intensity=LF.intensity=0;upd=[];tw=[];S.remove(dyn);dyn=new THREE.Group();S.add(dyn);$('labs').innerHTML='';units=[];torch=[];vol=null;round=1;busy=over=false;mode=null;uid=1;cds={smite:0,volc:0,drg:0};$('fin').style.display='none';
 castles=[0,1].map(s=>{const x=s?BX:-BX,o={kind:'castle',side:s,cell:s?N:-1,hp:24,max:24,def:0,bl:building(s,x,0,true),h:10.6};o.pos=V(x,0,0);lab(o,'Замок',s?'#e4483c':'#56b0f2');return o;});
 towers=[0,1].map(s=>{const c=s?8:2,p=CP(c),o={kind:'tower',side:s,cell:c,hp:26,max:26,atk:4,pos:V(p.x,0,p.z-2.75),h:7.9};o.bl=building(s,p.x,p.z-2.75,false);lab(o,'Башня',s?'#e4483c':'#56b0f2');return o;});
 me=addUnit('paladin',0,1,26,6);foe=addUnit('knight',1,9,26,6);addUnit('guard',0,3,8,3);addUnit('guard',0,2,8,3);addUnit('imp',1,7,8,3);addUnit('imp',1,8,8,3);me.steps=foe.steps=3;me.dead=foe.dead=0;setTime(tod);refresh();}

/* ---------- правила ---------- */
const enemies=s=>[...units.filter(u=>alive(u)&&u.side!==s),...towers.filter(t=>alive(t)&&t.side!==s),...castles.filter(c=>alive(c)&&c.side!==s&&!alive(towers[c.side]))];
const near=(u,r=1)=>enemies(u.side).filter(e=>Math.abs(e.cell-u.cell)<=r);
const canGo=(u,c)=>{if(c<0||c>=N)return false;const t=towers[1-u.side];return !alive(t)||(u.side?c>=t.cell:c<=t.cell);};
const at=e=>e.pos?e.pos.clone():e.g.position.clone();
function look(u,p){const q=u.g.position;if(Math.hypot(p.x-q.x,p.z-q.z)>.1)u.face=Math.atan2(p.x-q.x,p.z-q.z);}
function pop(p,t,c){const d=document.createElement('div');d.className='pop';d.textContent=t;d.style.color=c;$('labs').appendChild(d);const q=p.clone();tween(1,k=>{const s=q.clone();s.y+=k*1.3;proj(d,s,'-50%');d.style.opacity=1-k*k;}).then(()=>d.remove());}
async function go(u,cells){for(const c of cells){const old=u.cell;u.anim='run';u.cell=c;const a=u.g.position.clone(),b=spot(u);look(u,b);SND.step();await tween(u.hero?.34:.42,t=>u.g.position.lerpVectors(a,b,t));u.anim='idle';place(old);place(c);}u.face=u.side?-Math.PI/2:Math.PI/2;}
async function hurt(e,n,big){if(!alive(e)||over)return;e.hp=Math.max(0,e.hp-n);const p=at(e);pop(p.clone().add(V(0,e.pos?4:e.h*.9,0)),'-'+n,e.side?'#ffd98a':'#ff8a7a');
 if(e.bl){e.bl.hit(big?9:4);burst(smoke,p.clone().add(V(0,2.2,0)),8,{r:2,v:1.6,l:1.1,s:.9,gr:1,c:DUST,a:.4});shake=Math.max(shake,.12);if(!alive(e))await raze(e);}
 else{e.anim='hit';e.at=0;burst(fire,p.clone().add(V(0,1.3,0)),14,{r:.3,v:5,g:8,l:.45,s:.16,c:GOLD});if(!alive(e)){e.anim='die';e.at=0;burst(smoke,p,8,{r:.8,v:1,vy:.7,l:1.3,s:.8,gr:.7,c:DUST,a:.4});e.el.style.display='none';if(e.hero){e.dead=alive(towers[e.side])?2:3;wait(1.5).then(()=>{if(!alive(e))e.g.visible=false;});}else wait(1.4).then(()=>tween(.6,t=>e.g.position.y=-t*1.1)).then(()=>{dyn.remove(e.g);e.g.traverse(o=>o.geometry&&o.geometry.dispose());e.el.remove();units=units.filter(x=>x!==e);});place(e.cell);}}}
async function raze(e){const p=at(e),big=e.kind==='castle';e.el.style.display='none';const back=await shot(p.clone().add(V((e.side?-1:1)*(big?19:11),big?9:6,big?17:11)),p.clone().add(V(0,2.5,0)),.8);SND.boom();shake=big?.9:.6;e.bl.fall();
 burst(smoke,p.clone().add(V(0,1,0)),big?90:50,{r:big?7:3,ry:2,v:3.4,vy:1,l:2.8,s:1.7,gr:1.5,c:DUST,a:.5});burst(fire,p.clone().add(V(0,3,0)),70,{r:2,v:9,vy:3,g:9,l:1.2,s:.24,c:e.side?FIRE:GOLD});await wait(big?3.4:2.3);
 if(big){over=true;$('fint').textContent=e.side?'Победа!':'Замок пал';$('fin').style.display='grid';}else await back();}
async function melee(u,e){look(u,at(e));u.anim='atk';u.at=0;await wait(.31);if(!alive(u))return;SND.hit();const n=u.atk+(Math.random()*2|0)+Math.max(0,Math.floor((round-6)/3));const p=at(e).add(V(0,1.4,0)).lerp(u.g.position.clone().add(V(0,1.4,0)),e.pos?.35:.25);burst(fire,p,u.hero?26:10,{r:.2,v:6,g:7,l:.4,s:.18,c:u.side?FIRE:GOLD});if(u.hero)shake=Math.max(shake,.1);await hurt(e,n);await wait(.34);}
async function bolt(from,e,n,col,arc,sz){const o=mesh(new THREE.IcosahedronGeometry(sz,1),new THREE.MeshBasicMaterial({color:new THREE.Color(...col)}),dyn);o.castShadow=false;LF.color.setRGB(...col).multiplyScalar(.3);LF.intensity=30;const b=at(e).add(V(0,e.pos?3:1.2,0)),d=clamp(from.distanceTo(b)*.055,.3,1);SND.shot();await tween(d,t=>{o.position.lerpVectors(from,b,t);o.position.y+=Math.sin(t*Math.PI)*arc;LF.position.copy(o.position);fire.add(o.position.x,o.position.y,o.position.z,{v:.5,l:.45,s:sz*2.2,c:col,a:.6});});dyn.remove(o);o.geometry.dispose();LF.intensity=0;burst(fire,b,arc>1?60:20,{r:.4,v:arc>1?8:4,g:6,l:.6,s:.28,c:col});if(arc>1){SND.boom();shake=.3;burst(smoke,b,10,{r:1,v:1.6,l:1.5,s:1.1,gr:1.2,c:SM,a:.5});}await hurt(e,n,arc>1);}
async function smite(u,e){cds.smite=3;u.anim='cast';u.at=0;look(u,at(e));await wait(.35);SND.smite();const p=at(e),m=new THREE.MeshBasicMaterial({color:new THREE.Color(1.7,1.25,.6),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),b=mesh(new THREE.CylinderGeometry(.75,1.05,26,28,1,true),m,dyn,p.x,13,p.z),l=LF;b.castShadow=false;l.color.set(0xffdf9a);l.position.set(p.x,3,p.z);
 let done=0;await tween(1.1,t=>{m.opacity=Math.sin(Math.min(1,t*1.25)*Math.PI)*.75;b.scale.x=b.scale.z=.35+Math.min(1,t*4)*.65;l.intensity=m.opacity*110;fire.add(p.x+(Math.random()-.5)*1.6,Math.random()*3,p.z+(Math.random()-.5)*1.6,{v:.6,vy:4,l:.8,s:.22,c:GOLD});if(t>.3&&!done){done=1;shake=.35;hurt(e,10,true);}});dyn.remove(b);b.geometry.dispose();l.intensity=0;await wait(.3);while(!over&&e.kind&&!alive(e)&&camT)await wait(.2);}
async function makeVolc(i){cds.volc=99;const p=CP(i),x=p.x,z=p.z-5.2,back=await shot(V(x+9,7.5,z+15),V(x,2,z),.8);SND.boom();vol=volcano(x,z);vol.cell=i;vol.top.set(x,3.9,z);await tween(2.4,t=>{vol.g.position.y=lerp(-4.6,-.15,ease(t));shake=Math.max(shake,.22*(1-t*.5));const a=Math.random()*6.3;smoke.add(x+Math.cos(a)*2.5,.3,z+Math.sin(a)*2.5,{v:1,vy:1.4,l:1.7,s:1.1,gr:1.2,c:DUST,a:.45});});vol.on=1;SND.boom();burst(fire,vol.top,170,{r:.6,v:8,vy:9,g:9,l:1.7,s:.3,c:EMB});await wait(1.1);await back();await volcFire();}
async function volcFire(){if(!vol||over)return;const e=enemies(0).filter(e=>Math.abs(e.cell-vol.cell)<=4).sort((a,b)=>Math.abs(a.cell-vol.cell)-Math.abs(b.cell-vol.cell)||(a.pos?1:0)-(b.pos?1:0))[0];if(e)await bolt(vol.top.clone(),e,7,EMB,4.5,.34);}
async function callDragon(){cds.drg=99;me.anim='cast';me.at=0;SND.roar();const path=new THREE.CatmullRomCurve3([V(-60,24,-16),V(-38,17,-8),V(-20,10.5,2),V(-8,6.6,1.5),V(1,5.6,.6),V(10,6,2.2),V(18,11,1),V(32,19,-10),V(62,30,-22)]);DR.g.visible=true;const hitS=new Set(),sv=calm?null:{p:cam.position.clone(),t:ctl.target.clone()};if(sv)camT='dragon';let end=0;
 await tween(6.8,t=>{const k=t*.98+.02,h=path.getPointAt(k),br=smooth(-7,-4,h.x)*(1-smooth(12,15,h.x));DR.put(path,k,br);
  if(camT==='dragon'){const q=DR.seg[4].position,g=smooth(0,.2,t);cam.position.lerp(V(Math.min(12,q.x*.62+6),lerp(17,8.5,g),q.z+lerp(24,19,g)),calm?0:.055);ctl.target.lerp(V(Math.min(11,q.x*.9+2),Math.min(6,q.y*.6),q.z*.5),.09);}
  if(br>.1){const d=DR.seg[0],o=d.localToWorld(V(0,-.05,1.25)),dir=V(.5,-1,0).normalize();for(let i=0;i<9;i++){const v=13+Math.random()*4;fire.add(o.x,o.y,o.z,{v:2.4,vx:dir.x*v,vy:dir.y*v,l:.42,s:.6,gr:2.4,c:Math.random()<.5?FIRE:EMB,a:.55});}
   const gx=o.x+2.3;for(let i=0;i<2;i++)fire.add(gx+(Math.random()-.5)*2,.2,laneZ(gx)+(Math.random()-.5)*2,{v:.6,vy:1.6,l:1.5,s:.9,c:FIRE,a:.5});if(Math.random()<.5)smoke.add(gx,1,laneZ(gx),{v:1,vy:1.4,l:2,s:1,gr:1.1,c:SM,a:.4});shake=Math.max(shake,.1);if(Math.random()<.09)noise(900,.5,.35,'lowpass',200);
   enemies(0).forEach(e=>{if(!hitS.has(e)&&!(e.kind==='castle')&&cellX(e.cell)<gx){hitS.add(e);if(e.kind==='tower')end=e;else hurt(e,9);}});}});
 DR.g.visible=false;DR.L.intensity=0;if(end)await hurt(end,12,true);if(sv&&camT==='dragon'&&!over){camT=null;await flyTo(sv.p,sv.t,1);}camT=null;}
/* ход героя под управлением бота (рыцарь, а в автобое и паладин) */
async function brain(u){if(!alive(u))return;const f=u.side?-1:1,ab=u===me;
 if(ab&&!cds.drg&&round>=4&&enemies(0).filter(e=>e.cell<10&&!e.kind).length>1){await callDragon();if(over)return;}
 if(ab&&!cds.volc&&round>=2){await makeVolc(4);if(over)return;}
 if(ab&&!cds.smite){const e=near(u,3).sort((a,b)=>a.hp-b.hp)[0];if(e){await smite(u,e);if(over)return;}}
 if(u.hp<9){const p=[];for(let i=1;i<=3;i++)if(canGo(u,u.cell-f*i))p.push(u.cell-f*i);if(p.length){await go(u,p);u.hp=Math.min(u.max,u.hp+6);pop(u.g.position.clone().add(V(0,2.6,0)),'+6','#8affa0');}if(!near(u).length)return;}
 const p=[];let c=u.cell,s=3;const inR=c=>enemies(u.side).filter(e=>Math.abs(e.cell-c)<=1);while(s--&&!inR(c).length&&canGo(u,c+f)){const mine=units.some(x=>alive(x)&&x!==u&&x.side===u.side&&f*(x.cell-c)>0);if(!mine&&alive(towers[1-u.side])&&Math.abs(c+f-towers[1-u.side].cell)<=1&&u.hp<14)break;c+=f;p.push(c);}
 if(p.length)await go(u,p);const sc=a=>a.hp-(a.hp<=u.atk?50:0)-(a.kind==='castle'?90:0),e=inR(u.cell).sort((a,b)=>sc(a)-sc(b))[0];if(e)await melee(u,e);}
async function endTurn(){if(busy||over)return;busy=true;mode=null;refresh();say('Ход противника','Рыцарь выбирает цель.');await brain(foe);if(over)return;
 say('Конец раунда','Крипы идут вперёд, башни стреляют.');
 for(const u of units.filter(u=>!u.hero)){if(over)return;if(!alive(u))continue;const f=u.side?-1:1,mg=u.max>8?-1:1,e=near(u).sort((a,b)=>(a.pos?mg:0)-(b.pos?mg:0))[0];if(e)await melee(u,e);else if(canGo(u,u.cell+f))await go(u,[u.cell+f]);}
 for(const t of towers){if(over)return;if(!alive(t))continue;const e=units.filter(u=>alive(u)&&u.side!==t.side&&Math.abs(u.cell-t.cell)<=1).sort((a,b)=>a.hero-b.hero)[0];if(e)await bolt(t.pos.clone().add(V(0,t.bl.topY+1.5,0)),e,t.atk,t.side?[4,.5,.7]:[.7,2,4],.4,.2);}
 await volcFire();if(over)return;
 round++;for(const s of[0,1])if(units.filter(u=>!u.hero&&alive(u)&&u.side===s).length<4&&(alive(towers[s])||round%2)){const mg=!alive(towers[1-s]),u=addUnit(s?'imp':'guard',s,s?N-1:0,mg?14:8,mg?5:3);if(mg)u.g.scale.setScalar(1.22);burst(fire,u.g.position.clone().add(V(0,.5,0)),24,{r:1,v:1,vy:2.4,l:.8,s:.24,c:s?VIO:GOLD});}
 for(const h of[me,foe])if(!alive(h)&&--h.dead<=0){Object.assign(h,{hp:h.max,cell:h.side?N-1:0,anim:'idle'});h.g.visible=true;h.g.userData.f.rotation.x=0;h.g.userData.f.position.set(0,0,0);h.g.position.copy(spot(h));h.el.style.display='';burst(fire,h.g.position,50,{r:1,v:2,vy:3.4,l:1,s:.3,c:h.side?VIO:GOLD});}
 if(cds.smite>0)cds.smite--;me.steps=3;me.acted=false;busy=false;refresh();if(auto)autoRun();else if(!alive(me)){say('Паладин пал','Он вернётся через раунд.');await wait(1);endTurn();}}
async function autoRun(){if(!auto||busy||over)return;busy=true;refresh();say('Автобой','Обе стороны играют сами. Крути камеру.');await brain(me);busy=false;await wait(.25);if(!over)endTurn();}

/* ---------- камера ---------- */
let camT=null,tod='sunset',ql=1;const QN=['простая','средняя','высокая'];
const over0=()=>{const a=cam.aspect;if(a<.8)return[V(-45,43,9),V(-3,0,0)];const d=clamp(31/Math.tan(cam.fov*Math.PI/360)/a,44,88);return[V(0,d*.6,d*.8),V(0,0,a<1?0:1.2)];};
async function flyTo(p,t,d){if(calm)d=.01;const a=cam.position.clone(),b=ctl.target.clone(),k={};camT=k;await tween(d,q=>{if(camT!==k)return;const e=ease(q);cam.position.lerpVectors(a,p,e);ctl.target.lerpVectors(b,t,e);});if(camT===k)camT=null;}
async function shot(p,t,d){const a=cam.position.clone(),b=ctl.target.clone();if(calm)return async()=>{};await flyTo(p,t,d);const k=camT='hold';return async()=>{if(camT===k)await flyTo(a,b,.9);};}
ctl.addEventListener('start',()=>{camT=null;});
const TOD={day:{n:'День',s:[0xfff1d6,3.6],p:[-16,34,20],h:[0xcfe4ff,0x6b5a42,1.15],bg:0x5a4c48,e:.55,x:.95,t:0,b:.32},sunset:{n:'Закат',s:[0xffa860,4.4],p:[-34,20,16],h:[0xc4b0dc,0x6a4838,1.35],bg:0x35242f,e:.42,x:1,t:9,b:.45},night:{n:'Ночь',s:[0x86a8ff,1.5],p:[18,32,14],h:[0x6078c8,0x2a2036,1.05],bg:0x0d0b18,e:.16,x:1.12,t:26,b:.6}};
function setTime(k){tod=k;const c=TOD[k];sun.color.set(c.s[0]);sun.intensity=c.s[1];sun.position.set(...c.p);hemi.color.set(c.h[0]);hemi.groundColor.set(c.h[1]);hemi.intensity=c.h[2];S.background=new THREE.Color(c.bg).multiplyScalar(.55);S.fog.color.copy(S.background);R.toneMappingExposure=c.x;mats.forEach(m=>m.envMapIntensity=c.e);torch.forEach(l=>l.intensity=c.t*l.userData.k);bloom.strength=c.b;$('b-time').textContent=c.n;}

/* ---------- интерфейс ---------- */
const say=(a,b)=>{$('ht').textContent=a;$('hs').textContent=b;};
function refresh(){const my=!busy&&!over&&!auto&&alive(me);units.forEach(u=>u.g.userData.ring.material.opacity=0);cells.forEach(c=>c.tg=0);
 if(my){if(mode==='volc'){cells.forEach(c=>{if(c.i>=1&&c.i<=5){c.tg=1;c.rg.material.color.set(0xff8a3a);}});say('Куда поставить вулкан?','Выбери оранжевую клетку. Он встанет рядом с линией и будет бить на 4 клетки.');}
  else{const r=mode==='smite'?3:1;if(!me.acted||mode==='smite')near(me,r).forEach(e=>{if(e.g){const m=e.g.userData.ring.material;m.opacity=1;m.color.set(mode==='smite'?0xffd36a:0xff4a3a);}else{const c=cells[clamp(e.cell,0,N-1)];c.tg=1;c.rg.material.color.set(0xff4a3a);}});
   if(!mode)cells.forEach(c=>{const d=Math.abs(c.i-me.cell);if(d&&d<=me.steps&&canGo(me,c.i)&&!c.tg){c.tg=1;c.rg.material.color.set(0x6dff96);}});
   if(mode==='smite')say('Удар с небес','Нажми на врага не дальше 3 клеток.');else say('Твой ход, раунд '+round,`Шагов: ${me.steps}. ${me.acted?'Удар уже сделан.':near(me).length?'Нажми на врага рядом, чтобы ударить.':'Нажми на зелёную клетку, чтобы идти.'}`);}}
 const B=(id,ok,t,on)=>{$('a-'+id).disabled=!ok;$('s-'+id).textContent=t;$('a-'+id).classList.toggle('on',!!on);};
 B('smite',my&&!cds.smite&&near(me,3).length,cds.smite?`через ${cds.smite} р.`:my&&!near(me,3).length?'нет цели рядом':'10 урона, 3 клетки',mode==='smite');B('volc',my&&!cds.volc,cds.volc?'уже на карте':'бьёт каждый раунд',mode==='volc');B('drg',my&&!cds.drg,cds.drg?'улетел':'сжигает линию');$('end').disabled=!my;$('s-end').textContent=my?'ход врага и крипов':'подожди...';$('b-auto').classList.toggle('on',auto);}
async function act(f){busy=true;mode=null;refresh();say('Паладин действует','');await f();if(over)return;while(camT&&typeof camT==='object')await wait(.1);busy=false;refresh();if(!alive(me))endTurn();}
const ray=new THREE.Raycaster(),ms=new THREE.Vector2();let dn=null;
R.domElement.addEventListener('pointerdown',e=>dn=[e.clientX,e.clientY]);
R.domElement.addEventListener('pointerup',e=>{if(!dn||Math.hypot(e.clientX-dn[0],e.clientY-dn[1])>8)return;if(busy||over||auto||!alive(me))return;ms.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(ms,cam);
 const L=[...units.filter(u=>alive(u)&&u.side===1).map(u=>u.g),...cells.map(c=>c.o),...towers.concat(castles).filter(t=>t.side===1&&alive(t)).map(t=>(t.bl.b.I.userData.u=t,t.bl.b.I))];
 const h=ray.intersectObjects(L,true)[0];let tg=h&&h.object.userData.u,ci=h&&h.object.userData.cell;
 if(!h){const p=V();if(ray.ray.intersectPlane(new THREE.Plane(V(0,1,0),-.1),p)){const c=cells.map(c=>[c.o.position.distanceTo(p),c.i]).sort((a,b)=>a[0]-b[0])[0];if(c[0]<1.6)ci=c[1];}}
 if(mode==='volc'){const c=ci??(tg&&tg.cell);if(c>=1&&c<=5)act(()=>makeVolc(c));return;}
 if(ci!=null&&!tg&&cells[ci].tg&&cells[ci].rg.material.color.getHex()===0xff4a3a)tg=towers.concat(castles).find(t=>t.side===1&&alive(t)&&clamp(t.cell,0,N-1)===ci&&enemies(0).includes(t));
 if(tg){if(mode==='smite'){if(near(me,3).includes(tg))act(()=>smite(me,tg));return;}if(!me.acted&&near(me).includes(tg)){me.acted=true;act(()=>melee(me,tg));return;}if(ci==null)ci=tg.cell;}
 if(ci!=null&&!mode){const d=ci-me.cell,n=Math.abs(d);if(n&&n<=me.steps&&canGo(me,ci)){me.steps-=n;const p=[];for(let i=1;i<=n;i++)p.push(me.cell+Math.sign(d)*i);act(()=>go(me,p));}}});
$('a-smite').onclick=()=>{mode=mode==='smite'?null:'smite';refresh();};$('a-volc').onclick=()=>{mode=mode==='volc'?null:'volc';refresh();};$('a-drg').onclick=()=>act(callDragon);
$('end').onclick=endTurn;$('again').onclick=()=>{reset();const o=over0();cam.position.copy(o[0]);ctl.target.copy(o[1]);if(auto)autoRun();};
$('b-over').onclick=()=>flyTo(...over0(),1);$('b-hero').onclick=()=>{const p=me.g.position;flyTo(V(p.x-3.6,5.6,p.z+9),V(p.x+2.6,1.4,p.z-.4),1);};
$('b-time').onclick=()=>{const k=Object.keys(TOD);setTime(k[(k.indexOf(tod)+1)%3]);};$('b-snd').onclick=()=>{snd=!snd;$('b-snd').classList.toggle('on',snd);};
$('b-auto').onclick=()=>{auto=!auto;refresh();if(auto)autoRun();};
function quality(q){ql=q;$('b-q').textContent='Графика: '+QN[q];sun.shadow.mapSize.setScalar([512,1024,2048][q]);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}size();}
$('b-q').onclick=()=>{lockQ=true;quality((ql+1)%3);};
function size(){const w=innerWidth,h=innerHeight,pr=Math.min(devicePixelRatio||1,[.75,1,1.6][ql]);cam.aspect=w/h;cam.updateProjectionMatrix();R.setPixelRatio(pr);R.setSize(w,h,false);if(ql>1){comp.setPixelRatio(pr);comp.setSize(w,h);}const s=h*pr/(2*Math.tan(cam.fov*Math.PI/360));smoke.m.uniforms.h.value=fire.m.uniforms.h.value=s;}
addEventListener('resize',size);
const _v=V();function proj(el,p,ty){_v.copy(p).project(cam);if(_v.z>1){el.style.visibility='hidden';return;}el.style.visibility='';el.style.transform=`translate(${((_v.x+1)/2*innerWidth).toFixed(1)}px,${((1-_v.y)/2*innerHeight).toFixed(1)}px) translateY(${ty})`;}

/* ---------- кадр ---------- */
function step(dt){T+=dt;const L=tw;tw=[];L.forEach(q=>{q.t+=dt;const k=Math.min(1,q.t/q.d);q.f(k);if(k<1)tw.push(q);else q.r();});
 units.forEach(u=>pose(u,dt));upd.forEach(u=>u.step(dt));smoke.step(dt);fire.step(dt);waterN.offset.set(Math.sin(T*.1)*.05,T*.035);
 cells.forEach(c=>{const m=c.rg.material;m.opacity=lerp(m.opacity,c.tg?.65+Math.sin(T*4)*.25:0,Math.min(1,dt*10));});
 if(tod!=='day'&&Math.random()<dt*5){const x=rr(-24,-2),z=rr(-11,11);fire.add(x,Math.max(0,gh(x,z))+rr(.4,2),z,{v:.5,vy:.15,l:3.5,s:.13,c:[1.8,2,.6]});}
 if(Math.random()<dt*4){const x=rr(4,25),z=rr(-11,11);fire.add(x,.4,z,{v:.4,vy:.8,l:3,s:.12,c:FIRE});}
 ctl.enabled=!camT;if(!camT)ctl.update();else cam.lookAt(ctl.target);shake=Math.max(0,shake-dt*.7);}
function draw(){const k=calm?0:shake*shake*1.6+shake*.12,o=cam.position.clone();cam.position.add(V((Math.random()-.5)*k,(Math.random()-.5)*k,(Math.random()-.5)*k));cam.updateMatrixWorld();
 for(const u of[...units,...towers,...castles]){if(!alive(u)){continue;}const p=u.pos?_v2.copy(u.pos):_v2.copy(u.g.position);p.y+=u.h;proj(u.el,p,'-100%');u.bar.style.width=u.hp/u.max*100+'%';}
 R.shadowMap.needsUpdate=ql>1||(fr%(ql?2:4))===0||fr<3;if(ql>1)comp.render();else R.render(S,cam);cam.position.copy(o);}
const _v2=V();let last=0,run=true,lockQ=false,slow=0,fr=0;
function loop(t){if(!run)return;requestAnimationFrame(loop);const dt=Math.min(.05,(t-last)/1000||.016),raw=t-last;last=t;fr++;if(!lockQ&&ql&&fr>30&&raw<500){slow=slow?slow*.95+raw*.05:raw;if(slow>30&&fr>90)quality(0);}step(dt);draw();}
quality(1);{const x=R.getContext(),e=x.getExtension('WEBGL_debug_renderer_info'),n=e?x.getParameter(e.UNMASKED_RENDERER_WEBGL):'';if(/swiftshader|llvmpipe|basic render|software/i.test(n)){const d=$('soft');d.style.display='block';d.onclick=()=>d.remove();}}
{const o=over0();cam.position.copy(o[0]).multiplyScalar(1.5);ctl.target.copy(o[1]);}reset();
{DR.g.visible=true;const v=volcano(0,-6);draw();DR.g.visible=false;dyn.remove(v.g);upd.pop();}
window.demo={R,step,draw,stop(){run=false;},cam,ctl,get st(){return{units,towers,castles,me,foe,busy,over,round,cds,vol,camT,info:R.info.render};},setTime,DR,flyTo};
if(!location.hash.includes('test')){requestAnimationFrame(loop);$('load').style.opacity=0;setTimeout(()=>$('load').remove(),700);flyTo(...over0(),calm?0:2.4);}else{$('load').remove();run=false;const o=over0();cam.position.copy(o[0]);}
