// 抓地圖圖磚、解碼、換算成以中心點為原點的公尺座標（x 向東、y 向北）
const Z=14,N=2**Z,rad=Math.PI/180,SOURCE='https://tiles.openfreemap.org/planet';
const FLOOR=3.66; // 圖資用的每層高度（公尺）
const lng2x=l=>(l+180)/360*N,lat2y=l=>(1-Math.asinh(Math.tan(l*rad))/Math.PI)/2*N;
const inside=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>p[1])!=(r[j][1]>p[1])&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};
const area=r=>{let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=r[j][0]*r[i][1]-r[i][0]*r[j][1];return s/2};
const mean=r=>[r.reduce((a,q)=>a+q[0],0)/r.length,r.reduce((a,q)=>a+q[1],0)/r.length];
// 一定落在外框裡面的點，用來記住「修正過樓高的是哪一棟」
const innerPoint=r=>{const c=mean(r);if(inside(c,r))return c;const xs=[];for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>c[1])!=(r[j][1]>c[1]))xs.push((r[j][0]-r[i][0])*(c[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0]);xs.sort((a,b)=>a-b);let b=c,w=0;for(let i=0;i+1<xs.length;i+=2)if(xs[i+1]-xs[i]>w){w=xs[i+1]-xs[i];b=[(xs[i]+xs[i+1])/2,c[1]]}return b};

function decode(buf,want){
 const u=new Uint8Array(buf),dv=new DataView(buf),td=new TextDecoder();let p=0;
 const vi=()=>{let r=0,m=1,b;do{b=u[p++];r+=(b&127)*m;m*=128}while(b&128);return r};
 const msg=(end,cb)=>{while(p<end){const t=vi(),f=t>>3,w=t&7;if(w==2){const l=vi(),e=p+l;cb(f,e);p=e}else if(w==0)cb(f,vi());else{cb(f,p);p+=w==5?4:8}}};
 const str=e=>td.decode(u.subarray(p,e)),out={};
 msg(u.length,(f,end)=>{if(f!=3)return;const L={feats:[],keys:[],vals:[],ext:4096};
  msg(end,(f,e)=>{if(f==1)L.name=str(e);else if(f==3)L.keys.push(str(e));else if(f==5)L.ext=e;
   else if(f==4){let v;msg(e,(f,e)=>{v=f==1?str(e):f==2?dv.getFloat32(e,true):f==3?dv.getFloat64(e,true):f==6?(e%2?-(e+1)/2:e/2):e});L.vals.push(v)}
   else if(f==2)L.feats.push([p,e])});
  if(!want.includes(L.name))return;
  out[L.name]=L.feats.map(([s,e])=>{p=s;const pr={},g=[];let type=0;msg(e,(f,e)=>{if(f==2)while(p<e){const k=vi();pr[L.keys[k]]=L.vals[vi()]}else if(f==3)type=e;else if(f==4)while(p<e)g.push(vi())});
   let x=0,y=0,i=0,r;const rings=[];while(i<g.length){const c=g[i++],id=c&7;for(let k=c>>3;k>0;k--){if(id==7)break;const a=g[i++],b=g[i++];x+=(a>>1)^-(a&1);y+=(b>>1)^-(b&1);if(id==1)rings.push(r=[]);r.push([x/L.ext,y/L.ext])}}
   return{pr,type,rings}})});
 return out}

let tpl;const cache=new Map;
const tile=(x,y,want)=>{const k=x+'/'+y;if(!cache.has(k))cache.set(k,(async()=>{tpl=tpl||fetch(SOURCE).then(r=>{if(!r.ok)throw Error('tilejson');return r.json()}).then(j=>j.tiles[0]);const u=(await tpl).replace('{z}',Z).replace('{x}',x).replace('{y}',y),r=await fetch(u);if(!r.ok)throw Error('tile '+r.status);return r.arrayBuffer()})());return cache.get(k).then(b=>b.byteLength?decode(b,want):{})};

async function load(lat,lng,radius,want){
 const kx=111320*Math.cos(lat*rad),ky=110770,dx=radius/kx,dy=radius/ky,jobs=[];
 for(let x=Math.floor(lng2x(lng-dx));x<=Math.floor(lng2x(lng+dx));x++)for(let y=Math.floor(lat2y(lat+dy));y<=Math.floor(lat2y(lat-dy));y++)
  jobs.push(tile(x,y,want).then(t=>{const m=q=>[((x+q[0])/N*360-180-lng)*kx,(Math.atan(Math.sinh(Math.PI*(1-2*(y+q[1])/N)))/rad-lat)*ky];for(const l in t)for(const f of t[l]){f.out=f.type==3?f.rings.map(r=>area(r)>0):0;f.rings=f.rings.map(r=>r.map(m))}return t}));
 const all={};for(const t of await Promise.all(jobs))for(const l in t)(all[l]=all[l]||[]).push(...t[l]);return all}

// 中心 600 公尺的場景資料
async function loadScene(lat,lng){
 const t=await load(lat,lng,620,['building','water','landcover','landuse','transportation','transportation_name']),bs=[],seen=new Set;
 for(const f of t.building||[]){let b;f.rings.forEach((r,i)=>{if(r.length>3&&Math.hypot(r[0][0]-r.at(-1)[0],r[0][1]-r.at(-1)[1])<.05)r=r.slice(0,-1);if(!f.out[i]){b&&b.holes.push(r);return}b=null;if(r.length<3)return;const c=mean(r),d=Math.hypot(...c),A=Math.abs(area(r));if(A<20||(d>440&&!inside([0,0],r)))return;const k=f.pr.render_height+':'+r.length+':'+c.map(v=>Math.round(v*2));if(seen.has(k))return;seen.add(k);const h=f.pr.render_height||5;bs.push(b={q:r,holes:[],h,base:f.pr.render_min_height||0,known:h!=5,c,d,A})})}
 const near=b=>{let m=1e9;for(let i=0,j=b.q.length-1;i<b.q.length;j=i++){const[a,c]=[b.q[j],b.q[i]],vx=c[0]-a[0],vy=c[1]-a[1],s=Math.max(0,Math.min(1,-(a[0]*vx+a[1]*vy)/(vx*vx+vy*vy||1)));m=Math.min(m,Math.hypot(a[0]+s*vx,a[1]+s*vy))}return m};
 let home=bs.filter(b=>inside([0,0],b.q)).sort((a,b)=>b.A-a.A);if(!home.length){const c=bs.map(b=>[near(b),b]).sort((a,b)=>a[0]-b[0])[0];home=c&&c[0]<12?[c[1]]:[]}
 home.forEach(b=>b.home=true);
 const rails=[];for(const f of t.transportation||[])if(f.type==2&&/^(rail|transit)$/.test(f.pr.class))for(const p of f.rings)rails.push({p,sub:f.pr.class=='transit',b:f.pr.brunnel=='bridge',t:f.pr.brunnel=='tunnel'});
 const W={motorway:4,trunk:4,primary:3,secondary:3,tertiary:2,minor:1,service:0},roads=[];
 for(const f of t.transportation||[]){const w=W[f.pr.class];if(w&&f.pr.brunnel!='tunnel'&&f.type==2)for(const p of f.rings)roads.push({w,b:f.pr.brunnel=='bridge'&&w>2,p})}
 const names={};for(const f of t.transportation_name||[]){const n=f.pr.name;if(!n||/巷|弄|匝道|車道|自行車|出口|入口|平面|高架|步道|公路|橋|專用道|新建|確認/.test(n))continue;const w=W[f.pr.class]||0;for(const r of f.rings)for(const q of r){const d=Math.hypot(...q);if(d<70||d>430)continue;const o=names[n];if(!o||Math.abs(d-170)<Math.abs(o.d-170))names[n]={n,q,d,w}}}
 const flat=l=>(t[l]||[]).filter(f=>f.type==3).flatMap(f=>f.rings.filter((r,i)=>f.out[i]).map(q=>({q,c:f.pr.class})));
 return{bs,home:home[0],roads,rails,roadNames:Object.values(names).sort((a,b)=>b.w-a.w||a.d-b.d).slice(0,6),water:flat('water'),green:[...flat('landcover').filter(f=>/grass|wood/.test(f.c)),...flat('landuse').filter(f=>/school|university|college|pitch|cemetery/.test(f.c))]}}

// 周邊設施分類：名稱、顏色
const CATS=[['交通','#1769d2'],['學校','#9a5b00'],['圖書館','#7a3fb0'],['公園','#2f7d32'],['採買','#c02672'],['醫療','#c62828'],['公共設施','#46606e'],['地標','#0f766e']];
async function loadNear(lat,lng){
 const t=await load(lat,lng,1250,['poi','transportation_name']),all=(t.poi||[]).filter(f=>f.rings[0]).map(f=>({n:f.pr.name||'',c:f.pr.class,s:f.pr.subclass,q:f.rings[0][0]}));
 for(const f of t.transportation_name||[])if(f.type==1&&f.pr.class=='motorway'&&/交流道$/.test(f.pr.name||''))all.push({n:f.pr.name,c:'junction',s:'junction',q:f.rings[0][0]});
 const P=all.map(p=>({...p,d:Math.hypot(...p.q)})).filter(p=>p.d<1300).sort((a,b)=>a.d-b.d),out=[];
 // k 分類、i 圖示字、num 最多幾個
 const add=(k,i,test,num,fix)=>{let c=0;for(const p of P){if(c>=num)break;if(!p.n||/^(綠地|公園|廣場|步道|游泳池|圖書館|閱覽室|市場|郵局)$/.test(p.n)||!test(p))continue;const n=fix?fix(p.n):p.n;if(!n||out.some(o=>o.n==n))continue;c++;out.push({n,k,i,d:p.d,q:p.q})}},gates=P.filter(p=>p.s=='subway_entrance');
 const st=n=>/站$/.test(n)?n:n+'站';
 add('交通','捷',p=>p.c=='railway'&&/^(subway|light_rail|tram_stop)$/.test(p.s),4,st);add('交通','車',p=>p.c=='railway'&&/^(station|halt)$/.test(p.s),2,n=>/車站$/.test(n)?n:n.replace(/站$/,'')+'車站');
 out.forEach(o=>{for(const g of gates)if(Math.hypot(g.q[0]-o.q[0],g.q[1]-o.q[1])<260&&g.d<o.d)o.d=g.d});
 add('交通','預',p=>/站預定地$/.test(p.n),3,n=>'捷運'+n);add('交通','巴',p=>p.s=='bus_station'||/轉運站$/.test(p.n),1);add('交通','國',p=>p.c=='junction',2);add('交通','巴',p=>p.c=='bus'&&p.s=='bus_stop',1,n=>'公車站 '+n);add('交通','單',p=>p.s=='bicycle_rental',1,n=>'YouBike '+n.replace(/^YouBike.*?_/,''));
 const SC=/國小|小學|國中|中學|高中|高工|高商|家商|工農|大學|學院|實驗學校|雙語/;
 add('學校','學',p=>p.c=='school'&&p.s!='kindergarten'&&SC.test(p.n),8);add('學校','大',p=>p.c=='college'&&!/校區$|學院$/.test(p.n)||p.c=='college'&&/大學.*校區$/.test(p.n),2);add('學校','幼',p=>p.s=='kindergarten',2);
 add('圖書館','書',p=>p.s=='library'&&/圖書館|分館|閱覽/.test(p.n)&&!/國小|國中|高中|大學|圖書室|K書/.test(p.n),3,n=>/圖書館/.test(n)?n:'圖書館'+n);
 add('公園','園',p=>p.c=='park'&&/公園|綠地|廣場|步道/.test(p.n),6);
 add('採買','買',p=>/^(wholesale|mall|department_store)$/.test(p.s)&&!/超商|鐘錶/.test(p.n),3);add('採買','市',p=>p.s=='marketplace',2);add('採買','超',p=>p.s=='supermarket'&&!/超商|萊爾富|全家便利|7-E|OK/i.test(p.n),3);add('採買','商',p=>p.s=='convenience',1);
 add('醫療','醫',p=>p.c=='hospital'&&p.s=='hospital'&&!/診所/.test(p.n),3);add('醫療','藥',p=>p.c=='pharmacy',1);
 add('公共設施','運',p=>/運動中心$|游泳池$|網球中心$/.test(p.n),2);add('公共設施','公',p=>p.c=='town_hall'&&/區公所|行政中心|活動中心|親子館/.test(p.n),2);add('公共設施','警',p=>p.c=='police',1);add('公共設施','消',p=>p.c=='fire_station'&&!/義消/.test(p.n),1);add('公共設施','郵',p=>p.c=='post'&&/郵局$/.test(p.n),1);
 add('地標','景',p=>p.c=='attraction'&&p.s=='attraction'&&!/遺址|復育|特區|戰鬥機/.test(p.n),2);add('地標','館',p=>/^(museum|arts_centre|theatre)$/.test(p.s),2);add('地標','影',p=>p.c=='cinema',1);add('地標','廟',p=>p.c=='place_of_worship'&&/宮$|寺$|廟$|大教堂$/.test(p.n),1);
 const order=new Map(CATS.map((c,i)=>[c[0],i]));return out.sort((a,b)=>order.get(a.k)-order.get(b.k)||a.d-b.d)}

// 太陽位置（台灣時間）
const sunAt=(lat,lng,ds,min)=>{const t=Date.parse(ds+'T00:00:00Z')+(min-480)*6e4,n=t/864e5+2440587.5-2451545,L=(280.46+.9856474*n)%360,g=(357.528+.9856003*n)*rad,l=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*rad,e=(23.439-4e-7*n)*rad,ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),dc=Math.asin(Math.sin(e)*Math.sin(l)),H=(((18.697374558+24.06570982441908*n)%24)*15+lng)*rad-ra,p=lat*rad;
 return{alt:Math.asin(Math.sin(p)*Math.sin(dc)+Math.cos(p)*Math.cos(dc)*Math.cos(H))/rad,az:(Math.atan2(-Math.sin(H),Math.tan(dc)*Math.cos(p)-Math.sin(p)*Math.cos(H))/rad+360)%360}};

// 大樓主要朝向：邊長加權
const axisOf=q=>{const b=new Float64Array(90);for(let i=0,j=q.length-1;i<q.length;j=i++){const dx=q[i][0]-q[j][0],dy=q[i][1]-q[j][1],a=((Math.atan2(dx,dy)/rad)%90+90)%90;b[Math.round(a)%90]+=Math.hypot(dx,dy)}let m=0,k=0;for(let i=0;i<90;i++){let s=0;for(let d=-3;d<=3;d++)s+=b[(i+d+90)%90];if(s>m){m=s;k=i}}return k};

// 地圖缺的大樓用方塊代替：x、y、樓層、長邊方位
const boxOf=t=>{const[x,y,f,a]=t,u=[Math.sin(a*rad)*17,Math.cos(a*rad)*17],v=[Math.cos(a*rad)*10,-Math.sin(a*rad)*10],q=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([m,n])=>[x+u[0]*m+v[0]*n,y+u[1]*m+v[1]*n]);return{q,holes:[],H:f*3.5,f0:f,top:f*3.5,base:0,ge:0,known:false,fixed:f,c:[x,y],d:Math.hypot(x,y),A:680,syn:t}};
const roadAngle=(roads,p)=>{let m=1e9,k=0;for(const r of roads)for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i],vx=b[0]-a[0],vy=b[1]-a[1],s=Math.max(0,Math.min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/(vx*vx+vy*vy||1))),d=Math.hypot(a[0]+s*vx-p[0],a[1]+s*vy-p[1]);if(d<m){m=d;k=Math.atan2(vx,vy)/rad}}return(Math.round(k)+360)%180};

// 某一面、某一層在某方位高度的陽光會不會被擋
const edgesOf=bs=>{const o=[];for(const b of bs)if(!b.home)for(let i=0,j=b.q.length-1;i<b.q.length;j=i++)o.push(b.q[j][0],b.q[j][1],b.q[i][0],b.q[i][1],b.top,b.home?1:0);return Float64Array.from(o)};
const facePoint=(home,a)=>{const c=innerPoint(home.q),d=[Math.sin(a*rad),Math.cos(a*rad)];let far=0;for(let i=0,j=home.q.length-1;i<home.q.length;j=i++){const t=hit(c,d,home.q[j],home.q[i]);if(t>far)far=t}return[c[0]+d[0]*(far+1),c[1]+d[1]*(far+1)]};
const hit=(p,d,a,b)=>{const ex=b[0]-a[0],ey=b[1]-a[1],den=d[0]*ey-d[1]*ex;if(Math.abs(den)<1e-9)return-1;const wx=a[0]-p[0],wy=a[1]-p[1],t=(wx*ey-wy*ex)/den,s=(wx*d[1]-wy*d[0])/den;return t>0&&s>=0&&s<=1?t:-1};
const blocked=(E,p,z,sun)=>{const dx=Math.sin(sun.az*rad),dy=Math.cos(sun.az*rad),k=Math.tan(sun.alt*rad);for(let i=0;i<E.length;i+=6){const ex=E[i+2]-E[i],ey=E[i+3]-E[i+1],den=dx*ey-dy*ex;if(den>-1e-9&&den<1e-9)continue;const wx=E[i]-p[0],wy=E[i+1]-p[1],t=(wx*ey-wy*ex)/den;if(t<=.5)continue;const s=(wx*dy-wy*dx)/den;if(s>=0&&s<=1&&E[i+4]>z+t*k)return true}return false};

export{CATS,FLOOR,rad,inside,innerPoint,loadScene,loadNear,sunAt,axisOf,edgesOf,facePoint,blocked,boxOf,roadAngle};
