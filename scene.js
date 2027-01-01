// 3D 場景
import{rad,sunAt}from'./data.js?v=6';
const T=window.THREE,DOME=300;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),css=a=>`rgb(${a.map(Math.round)})`,clamp=v=>Math.max(0,Math.min(1,v));
const SKY=[[-14,[8,18,38],[24,42,74]],[-5,[30,44,92],[190,104,110]],[1,[74,104,160],[255,160,96]],[10,[104,166,214],[255,214,170]],[28,[72,156,214],[196,230,244]],[90,[58,146,212],[190,228,246]]];
const sky=a=>{let i=0;while(i<SKY.length-2&&a>SKY[i+1][0])i++;const A=SKY[i],B=SKY[i+1],t=clamp((a-A[0])/(B[0]-A[0]));return[mix(A[1],B[1],t),mix(A[2],B[2],t)]};
const dir3=(q,r)=>new T.Vector3(Math.sin(q.az*rad)*Math.cos(q.alt*rad)*r,Math.sin(q.alt*rad)*r,-Math.cos(q.az*rad)*Math.cos(q.alt*rad)*r);

export function createScene({stage,labels,data,lat,lng,year,dayOf,onPick}){
 const R=new T.WebGLRenderer({antialias:true,alpha:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;R.outputEncoding=T.sRGBEncoding;stage.prepend(R.domElement);
 const S=new T.Scene,C=new T.PerspectiveCamera(42,1,5,4000),K=new T.OrbitControls(C,R.domElement);
 K.enableDamping=true;K.enablePan=false;K.minDistance=90;K.maxDistance=1100;K.maxPolarAngle=86*rad;K.autoRotateSpeed=.9;
 const hc=data.home.c,TX=hc[0],TZ=-hc[1];K.target.set(TX,22,TZ);
 // 地面貼圖
 let ground;
 {const N=2048,cv=document.createElement('canvas');cv.width=cv.height=N;const c=cv.getContext('2d'),k=N/1200,P=q=>[(q[0]+600)*k,(600-q[1])*k],line=p=>{c.beginPath();p.forEach((q,i)=>c[i?'lineTo':'moveTo'](...P(q)))};
  c.fillStyle='#dcdcd2';c.fillRect(0,0,N,N);
  for(const g of data.green){line(g.q);c.closePath();c.fillStyle=/school|univ|coll/.test(g.c)?'#e6cfa8':g.c=='pitch'?'#d9a983':'#a5c884';c.fill()}
  for(const g of data.water){line(g.q);c.closePath();c.fillStyle='#5fa9cf';c.fill()}
  const W=[0,7,12,20,17],rs=data.roads.filter(r=>!r.b).sort((a,b)=>a.w-b.w);c.lineCap=c.lineJoin='round';
  for(const pass of[0,1])for(const r of rs){line(r.p);c.lineWidth=(W[r.w]+(pass?0:2.5))*k;c.strokeStyle=pass?(r.w>2?'#8d979d':'#a4adb1'):'#f6f5ef';c.stroke()}
  for(const r of data.rails||[]){if(r.b)continue;line(r.p);c.lineWidth=5*k;c.strokeStyle=r.sub?'#1769d2':'#4a4f55';c.setLineDash(r.t?[16*k,10*k]:[]);c.globalAlpha=r.t?.75:1;c.stroke()}c.setLineDash([]);c.globalAlpha=1;
  c.globalCompositeOperation='destination-in';const g=c.createRadialGradient(N/2,N/2,N*.34,N/2,N/2,N*.495);g.addColorStop(0,'#000');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,N,N);
  const t=new T.CanvasTexture(cv);t.encoding=T.sRGBEncoding;t.anisotropy=R.capabilities.getMaxAnisotropy();
  const pg=new T.PlaneGeometry(1200,1200,data.rough?60:1,data.rough?60:1);if(data.rough){const a=pg.attributes.position;for(let i=0;i<a.count;i++)a.setZ(i,data.gz(a.getX(i),a.getY(i)));pg.computeVertexNormals()}
  const m=ground=new T.Mesh(pg,new T.MeshLambertMaterial({map:t,transparent:true}));m.rotation.x=-Math.PI/2;m.receiveShadow=true;m.renderOrder=-1;S.add(m)}
 // 材質
 const win=(wall,glass,lit)=>{const a=document.createElement('canvas');a.width=a.height=256;const b=a.getContext('2d');b.fillStyle=wall;b.fillRect(0,0,256,256);let s=7;const rnd=()=>(s=s*16807%2147483647)/2147483647;for(let y=0;y<8;y++)for(let x=0;x<8;x++){b.fillStyle=lit&&rnd()>.42?'#000':glass;b.fillRect(x*32+6,y*32+8,20,16)}const t=new T.CanvasTexture(a);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/30,1/29.3);if(!lit)t.encoding=T.sRGBEncoding;return t};
 const lit=win('#000','#ffd28a',true),wall=(a,b)=>new T.MeshLambertMaterial({map:win(a,b),emissive:0xffffff,emissiveMap:lit,emissiveIntensity:0}),flat=c=>new T.MeshLambertMaterial({color:c});
 const M={homeW:wall('#ff8a50','#7a2c08'),homeR:flat(0xff7a3c),knownW:wall('#f1f3f2','#9db4c0'),knownR:flat(0xe3e8e8),noneW:flat(0xf3ead9),noneR:flat(0xf3ead9),pickW:flat(0x2f9bd0),pickR:flat(0x58b6e4)};
 // 大樓：同材質合併成一個網格
 let meshes=[],picked=null;
 const build=()=>{meshes.forEach(m=>{S.remove(m);m.geometry.dispose()});meshes=[];const G={};
  for(const b of data.bs){const v=q=>new T.Vector2(q[0],q[1]),sh=new T.Shape(b.q.map(v));sh.holes=b.holes.map(h=>new T.Path(h.map(v)));const g=new T.ExtrudeGeometry(sh,{depth:Math.max(1,b.top-b.base),bevelEnabled:false});g.translate(0,0,b.base);g.rotateX(-Math.PI/2);
   const kind=b==picked?'pick':b.home?'home':b.fixed||b.known?'known':'none';for(const gr of g.groups){const k=kind+(gr.materialIndex?'W':'R'),o=G[k]=G[k]||{p:[],n:[],u:[],ids:[]};for(const[a,l,s]of[['position','p',3],['normal','n',3],['uv','u',2]])o[l].push(g.attributes[a].array.slice(gr.start*s,(gr.start+gr.count)*s));o.ids.push([gr.count/3,b])}g.dispose()}
  for(const k in G){const o=G[k],g=new T.BufferGeometry,cat=l=>{const n=l.reduce((a,x)=>a+x.length,0),r=new Float32Array(n);let i=0;for(const x of l){r.set(x,i);i+=x.length}return r};g.setAttribute('position',new T.BufferAttribute(cat(o.p),3));g.setAttribute('normal',new T.BufferAttribute(cat(o.n),3));g.setAttribute('uv',new T.BufferAttribute(cat(o.u),2));const m=new T.Mesh(g,M[k]);m.castShadow=m.receiveShadow=true;m.userData.ids=o.ids;S.add(m);meshes.push(m)}
  R.shadowMap.needsUpdate=true};
 // 高架路
 {const deck=new T.MeshLambertMaterial({color:0x9aa4a9}),box=new T.BoxGeometry(1,1.2,13);const rail=new T.MeshLambertMaterial({color:0x3c82d6}),box2=new T.BoxGeometry(1,2,8);for(const r of[...data.roads,...(data.rails||[]).map(r=>({...r,rail:true}))])if(r.b)for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy),n=Math.ceil(L/40);for(let j=0;j<n;j++){const x=a[0]+dx*(j+.5)/n,y=a[1]+dy*(j+.5)/n;if(Math.hypot(x,y)>470)continue;const m=r.rail?new T.Mesh(box2,rail):new T.Mesh(box,deck);m.scale.x=L/n+1;m.position.set(x,(r.rail?13:9)+data.gz(x,y),-y);m.rotation.y=Math.atan2(dy,dx);m.castShadow=m.receiveShadow=true;S.add(m)}}}
 // 光與太陽
 const sun=new T.DirectionalLight(0xffffff,1),hemi=new T.HemisphereLight(0xffffff,0xcfc6b4,.6);sun.castShadow=true;const ms=innerWidth>900?4096:2048;sun.shadow.mapSize.set(ms,ms);Object.assign(sun.shadow.camera,{left:-440,right:440,top:440,bottom:-440,near:50,far:2000});sun.shadow.bias=-.0006;sun.shadow.normalBias=.6;S.add(sun,sun.target,hemi);
 const at=(q,r=DOME)=>dir3(q,r).add(new T.Vector3(TX,0,TZ));
 const ball=new T.Mesh(new T.SphereGeometry(10,24,16),new T.MeshBasicMaterial({color:0xfff0b8}));S.add(ball);
 const gc=document.createElement('canvas');gc.width=gc.height=128;{const b=gc.getContext('2d'),g=b.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,214,130,.95)');g.addColorStop(.35,'rgba(255,160,80,.35)');g.addColorStop(1,'rgba(255,140,60,0)');b.fillStyle=g;b.fillRect(0,0,128,128)}
 const glow=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(gc),depthWrite:false}));glow.scale.set(105,105,1);S.add(glow);
 const curve=d=>{const z=dayOf(d),o=[];for(let i=0;i<=60;i++){const q=sunAt(lat,lng,d,z.r+(z.s-z.r)*i/60);q.alt=Math.max(0,q.alt);o.push(at(q))}return new T.CatmullRomCurve3(o)};
 let arc;const arcM=new T.MeshBasicMaterial({color:0xffc46b}),dash=new T.LineDashedMaterial({color:0xffffff,transparent:true,opacity:.55,dashSize:9,gapSize:8}),ghosts=['-06-21','-12-22'].map(d=>{const l=new T.Line(new T.BufferGeometry().setFromPoints(curve(year+d).getPoints(90)),dash);l.computeLineDistances();S.add(l);return l});
 // 標籤
 let stems=null,link=null,fly=null;R.domElement.addEventListener('pointerdown',()=>fly=null);const LB=[],measure=o=>{o.w=o.e.offsetWidth;o.h=o.e.offsetHeight};
 const label=(t,cl,v)=>{const e=document.createElement('span');e.className=cl;e.textContent=t;labels.append(e);const o={e,v};measure(o);LB.push(o);return o};
 const homeL=label('','home',new T.Vector3),ev=[label('','ev',new T.Vector3),label('','ev',new T.Vector3)];
 [['北',0],['東',90],['南',180],['西',270]].forEach(([t,a])=>label(t,'dir',at({az:a,alt:0},400)));
 data.roadNames.forEach(r=>label(r.n,'road',new T.Vector3(r.q[0],4+data.gz(...r.q),-r.q[1])));
 let W=0,H=0;const v=new T.Vector3;
 const size=()=>{W=stage.clientWidth;H=stage.clientHeight;R.setSize(W,H);C.aspect=W/H;C.fov=W<H?54:42;C.updateProjectionMatrix();LB.forEach(measure)};
 const ro=new ResizeObserver(size);ro.observe(stage);size();
 let seen=true;const io=new IntersectionObserver(e=>seen=e[0].isIntersecting);io.observe(stage);
 // 起始視角：挑一個看得到主角、又面向日落的方向
 const view=()=>{let best=[1e9,30];for(let a=0;a<360;a+=15){const x=Math.sin(a*rad),y=Math.cos(a*rad);let bad=Math.abs(((a-30+540)%360)-180)/60;for(const b of data.bs){if(b.home)continue;const dx=b.c[0]-hc[0],dy=b.c[1]-hc[1],t=dx*x+dy*y,s=Math.abs(dx*y-dy*x);if(t>0&&t<320&&s<45)bad+=Math.max(0,b.top-8-t*.34)/18}if(bad<best[0])best=[bad,a]}const a=best[1]*rad,tall=Math.max(0,data.home.top-60);C.position.set(TX+Math.sin(a)*(585+tall),225+tall,TZ-Math.cos(a)*(585+tall));K.target.y=Math.min(60,data.home.top*.4)};
 // 點選大樓
 const rc=new T.Raycaster;let dn;R.domElement.addEventListener('pointerdown',e=>dn=[e.clientX,e.clientY]);
 R.domElement.addEventListener('pointerup',e=>{if(!dn||Math.hypot(e.clientX-dn[0],e.clientY-dn[1])>6)return;const b=stage.getBoundingClientRect(),tx=e.clientX-b.left,ty=e.clientY-b.top,hitL=LB.find(o=>o.item&&o.box&&tx>=o.box[0]-4&&tx<=o.box[2]+4&&ty>=o.box[1]-6&&ty<=o.box[3]+6);if(hitL){onPick(null,null,hitL.item);return}rc.setFromCamera(new T.Vector2((e.clientX-b.left)/W*2-1,1-(e.clientY-b.top)/H*2),C);const h=rc.intersectObjects(meshes)[0];let got=null;if(h){let f=h.faceIndex;for(const[n,x]of h.object.userData.ids){if(f<n){got=x;break}f-=n}}let gp=null;if(!got){const g=rc.intersectObject(ground)[0]?.point;if(g&&Math.hypot(g.x,g.z)<420)gp=[Math.round(g.x),Math.round(-g.z)]}onPick(got,gp)});
 return{build(p){picked=p||null;build();homeL.v.set(TX,data.home.top+12,TZ)},view,
  // 周邊設施標示：近的立在原地，遠的放在地圖邊緣並寫距離
  pins(list,color){stems=new T.Group;S.add(stems);for(const p of list){const d=Math.hypot(...p.q),far=d>500,q=far?p.q.map(v=>v/d*530):p.q,g=data.gz(...q);let y=g+18;if(!far)for(const b of data.bs)if(Math.hypot(b.c[0]-q[0],b.c[1]-q[1])<45)y=Math.max(y,Math.min(b.top+10,g+110));
    const o=label('',far?'poi far':'poi',new T.Vector3(q[0],y+5,-q[1])),i=document.createElement('i'),t=document.createElement('em');i.textContent=p.i;i.style.background=color[p.k];o.e.append(i,p.n);if(far){t.textContent=p.d>=1000?(p.d/1000).toFixed(1)+' 公里':Math.round(p.d/10)*10+' 公尺';o.e.append(t)}measure(o);o.item=p;
    const l=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(q[0],g,-q[1]),new T.Vector3(q[0],y,-q[1])]),new T.LineBasicMaterial({color:color[p.k]}));l.userData=p;stems.add(l);p.at=new T.Vector3(q[0],y,-q[1])}},
  filter(k){LB.forEach(o=>{if(o.item)o.off=!!k&&o.item.k!=k});stems&&stems.children.forEach(l=>l.visible=!k||l.userData.k==k)},
  // 從主角拉一條弧線到選到的設施
  focus(p,color){if(link){S.remove(link);link.geometry.dispose();link=null}LB.forEach(o=>o.top=!!p&&o.item==p);if(!p)return;const a=new T.Vector3(TX,data.home.top+4,TZ),b=p.at,m=a.clone().add(b).multiplyScalar(.5);m.y=Math.max(a.y,b.y)+a.distanceTo(b)*.22;link=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(a,m,b),48,1.6,6),new T.MeshBasicMaterial({color}));S.add(link);
   // 轉到主角背後，讓主角和設施同時入鏡
   const h=Math.atan2(p.at.x-TX,p.at.z-TZ)+.35,L=C.position.distanceTo(K.target)>380?C.position.distanceTo(K.target):480;fly={t:0,a:C.position.clone(),b:new T.Vector3(TX-Math.sin(h)*L*.9,K.target.y+L*.42,TZ-Math.cos(h)*L*.9)}},
  name(n){homeL.e.textContent=n;measure(homeL)},
  day(ds,day,hm){if(arc){S.remove(arc);arc.geometry.dispose()}arc=new T.Mesh(new T.TubeGeometry(curve(ds),80,.9,6),arcM);S.add(arc);[[day.r,'日出 '],[day.s,'日落 ']].forEach(([m,t],i)=>{const q=sunAt(lat,lng,ds,m);q.alt=3;ev[i].v.copy(at(q));ev[i].e.textContent=t+hm(m);measure(ev[i])})},
  time(q){const up=q.alt>-.8,a=Math.max(q.alt,1.2),s=clamp((q.alt+1)/12),d=clamp((q.alt+9)/18);sun.position.copy(dir3({az:q.az,alt:a},1000));sun.intensity=up?.25+.4*s:0;sun.color.setRGB(1,.62+.36*s,.36+.56*s);hemi.intensity=.2+d*(.55-.27*Math.sin(a*rad));hemi.color.setRGB(.5+.48*d,.6+.38*d,.95+.05*d);
   M.homeW.emissiveIntensity=1.1*(1-d);M.knownW.emissiveIntensity=.75*(1-d);ball.visible=glow.visible=q.alt>-3;ball.position.copy(at(q));glow.position.copy(ball.position);ball.material.color.setRGB(1,.68+.28*s,.4+.42*s);const k=sky(q.alt);stage.style.background=`linear-gradient(${css(k[0])},${css(k[1])} 72%)`;R.shadowMap.needsUpdate=true},
  frame(spin){if(!seen||!W)return;if(fly){fly.t=Math.min(1,fly.t+.03);const e=fly.t*fly.t*(3-2*fly.t),L=fly.b.distanceTo(K.target);C.position.lerpVectors(fly.a,fly.b,e).sub(K.target).setLength(fly.a.distanceTo(K.target)*(1-e)+L*e).add(K.target);if(fly.t==1)fly=null}K.autoRotate=spin&&!fly;K.update();const far=C.position.distanceTo(K.target)>395;if(arc)arc.visible=far;ghosts.forEach(l=>l.visible=far);R.render(S,C);const used=[[0,0,Math.min(W,300),84],[W-110,0,W,64]];
   for(const o of LB.slice().sort((a,b)=>(b.top?1:0)-(a.top?1:0))){if(o.off&&!o.top){o.box=null;o.e.style.visibility='hidden';continue}v.copy(o.v).project(C);const x=(v.x+1)/2*W-o.w/2,y=(1-v.y)/2*H-o.h/2,b=[x,y,x+o.w,y+o.h],ok=v.z<1&&x>4&&y>4&&b[2]<W-4&&b[3]<H-62&&!used.some(u=>b[0]<u[2]+4&&b[2]>u[0]-4&&b[1]<u[3]+4&&b[3]>u[1]-4);o.box=ok?b:null;o.e.style.visibility=ok?'visible':'hidden';if(ok){o.e.style.transform=`translate(${x}px,${y}px)`;used.push(b)}}}}}
