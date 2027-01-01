import{suggest,load as loadList,byAddress}from'./search.js?v=6';
import{compose}from'./compose.js?v=6';
import{loadGov}from'./gov.js?v=6';
import{CATS,FLOOR,rad,inside,innerPoint,loadScene,loadNear,sunAt,axisOf,edgesOf,facePoint,blocked,boxOf,roadAngle}from'./data.js?v=6';
const $=i=>document.getElementById(i),wait=ms=>new Promise(r=>setTimeout(r,ms));
const script=s=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=s;e.onload=ok;e.onerror=()=>no(Error(s));document.head.append(e)});
const store={get(k,d){try{return JSON.parse(localStorage.getItem('sunmap:'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('sunmap:'+k,JSON.stringify(v))}catch{}}};
// 名稱與署名放在 # 後面，不會傳到伺服器
const b64=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const un64=s=>{try{return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))}catch{return''}};
const readHash=()=>{const o=new URLSearchParams(location.hash.slice(1)),p=(o.get('p')||'').split(',').map(Number);if(p.length!=2||!(p[0]>21&&p[0]<27&&p[1]>117&&p[1]<123))return null;const[n='',a='']=un64(o.get('x')||'').split('\n');
 return{p,n:n.slice(0,40),a:a.slice(0,80),u:+o.get('u')||0,s:o.get('s')=='1',h:(o.get('h')||'').split('~').filter(Boolean).map(t=>t.split('.').map(Number)).filter(t=>(t.length==3||t.length==4)&&t[2]>0&&t[2]<102&&t.every(Number.isFinite))}};
const makeHash=(s,share)=>`#p=${s.p.map(v=>v.toFixed(5))}&x=${b64(s.n+'\n'+s.a)}&u=${s.u}${s.h.length?'&h='+s.h.map(t=>t.join('.')).join('~'):''}${share?'&s=1':''}`;
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(Math.round(m)%60).padStart(2,'0');
const dir=a=>['北','北北東','東北','東北東','東','東南東','東南','南南東','南','南南西','西南','西南西','西','西北西','西北','北北西'][Math.round(a/22.5)%16];
const today=()=>new Date(Date.now()+288e5).toISOString().slice(0,10);
// 搜尋結果的名字要真的像使用者打的字，免得搜社區跑出外縣市山路
const alike=(q,n)=>{const a=q.replace(/\s|台北市?|臺北市?|新北市?|內湖區?|社區/g,'')||q.replace(/\s/g,'');if(a.length<2)return n.includes(a);let k=0;for(let i=0;i<a.length-1;i++)if(n.includes(a.slice(i,i+2)))k++;return k/(a.length-1)>=.5};
// ---- 地址搜尋（OpenStreetMap Nominatim，按搜尋才送出，間隔一秒以上）----
let lastCall=0;
const osm=async(path,o)=>{await wait(Math.max(0,lastCall+1100-Date.now()));lastCall=Date.now();const r=await fetch('https://nominatim.openstreetmap.org/'+path+'?'+new URLSearchParams({format:'jsonv2','accept-language':'zh-TW',addressdetails:1,...o}));if(!r.ok)throw Error('search '+r.status);return r.json()};
const placeName=r=>{const a=r.address||{};return r.name&&!/^\d+號?$/.test(r.name)?r.name:(a.road||'')+(a.house_number?String(a.house_number).replace(/號$/,'')+'號':'')};
const placeArea=r=>{const a=r.address||{};return[...new Set([a.city||a.county||a.state,a.suburb||a.city_district||a.town||a.village,a.road])].filter(Boolean).join('')};

async function picker(){
 $('pick').hidden=false;
 const css=document.createElement('link');css.rel='stylesheet';css.href='lib/maplibre-gl.css';document.head.append(css);
 for(const r of store.get('recent',[])){const a=document.createElement('a');a.href=r.u;a.textContent=r.n;$('recent').append(a)}
 const so=new ResizeObserver(()=>$('pick').style.setProperty('--sheet',$('sheet').offsetHeight+'px'));so.observe($('sheet'));
 let map,pin,sel=null,keep=null;
 const choose=(lat,lng,name)=>{if(name)keep={n:name,at:[lat,lng]};sel={p:[lat,lng],n:name||'',a:store.get('sign',''),u:4,h:[],s:false};if(map){pin=pin||new maplibregl.Marker({color:'#ff6a2b'});pin.setLngLat([lng,lat]).addTo(map)}$('tip').textContent=name?'已選「'+name+'」，可以再點地圖微調位置。':'已選這棟，也可以再點別棟。';$('go').hidden=false};
 $('go').onclick=()=>{location.hash=makeHash(sel).slice(1)};
 const show=(l,note)=>{$('hits').replaceChildren();if(note){const p=document.createElement('p');p.textContent=note;$('hits').append(p)}l.forEach(r=>{const b=document.createElement('button'),n=document.createElement('b'),s=document.createElement('small');b.type='button';n.textContent=placeName(r)||r.display_name.split(',')[0];s.textContent=placeArea(r);b.append(n,s);b.onclick=()=>{$('hits').replaceChildren();map&&map.jumpTo({center:[+r.lon,+r.lat],zoom:17.3});choose(+r.lat,+r.lon,placeName(r))};$('hits').append(b)})};
 // 門牌換成位置；找不到門牌就退到巷弄、再退到路
 const parse=t=>t.replace(/\s/g,'').replace(/[０-９]/g,c=>'０１２３４５６７８９'.indexOf(c)).replace(/(\d+)段/g,(x,n)=>'零一二三四五六七八九'[+n]+'段').match(/^(?:(.{2}[縣市]))?(?:([^路街道]{1,3}?[區鄉鎮市]))?(.+[路街道巷弄段])(\d+)(?!\d*[巷弄])(?:[之\-~至]\d+)*號?/);
 const opts=()=>{const c=map?map.getCenter():{lng:121.58,lat:25.07};return{countrycodes:'tw',limit:6,viewbox:[c.lng-.06,c.lat+.05,c.lng+.06,c.lat-.05].join()}};
 const locate=async m=>{const where=[m[2],m[1]].filter(Boolean).join(' '),num=r=>String(r.address?.house_number||'').split(/[號之-]/)[0]==m[4];
  let r=(await osm('search',{...opts(),q:`${m[4]} ${m[3]} ${where}`.trim()})).filter(num);if(r.length)return{r,exact:true};
  for(let road=m[3];road;){r=await osm('search',{...opts(),q:`${road} ${where}`.trim()});if(r.length)return{r,exact:false,road};const up=road.replace(/\d+(弄|巷)$/,'');if(up==road)break;road=up}
  return{r:[],exact:false}};
 const row=(a,b,fn)=>{const e=document.createElement('button'),n=document.createElement('b'),s=document.createElement('small');e.type='button';n.textContent=a;s.textContent=b;e.append(n,s);e.onclick=fn;$('hits').append(e)};
 const go=(lat,lng,z=17.3)=>map&&map.jumpTo({center:[lng,lat],zoom:z});
 // 選了名單裡的社區
 const pickCommunity=async x=>{$('hits').replaceChildren();$('q').value=x.n;keep={n:x.n,at:null};if(x.p){go(...x.p);choose(...x.p,x.n);return}
  $('tip').textContent=`正在找「${x.n}」的位置`;$('go').hidden=true;try{const m=parse(x.a),f=m?(m[2]=x.k,m[1]='臺北市',await locate(m)):{r:[]},p=f.r[0];
   if(p&&f.exact){go(+p.lat,+p.lon);choose(+p.lat,+p.lon,x.n)}else if(p){go(+p.lat,+p.lon,17.6);keep.at=[+p.lat,+p.lon];$('tip').textContent=`地圖沒有「${x.a}」的門牌，已移到附近，請點「${x.n}」那棟。`}else $('tip').textContent=`找不到「${x.a}」，請自己在地圖上點「${x.n}」那棟。`}
  catch(e){console.error(e);$('tip').textContent=`定位暫時連不上，請在地圖上點「${x.n}」，地址是${x.k}${x.a}。`}};
 const list=l=>{$('hits').replaceChildren();l.forEach(x=>row(x.n,x.k+x.a,()=>pickCommunity(x)))};
 let seq=0;$('q').onfocus=()=>{loadList()};$('q').oninput=async()=>{const k=++seq,l=await suggest($('q').value);if(k==seq)list(l)};
 $('find').onsubmit=async e=>{e.preventDefault();seq++;$('q').blur();const q=$('q').value.trim();if(!q)return;const m=parse(q);
  if(!m){const l=await suggest(q);if(l.length)return list(l)}show([],'搜尋中');
  try{let r,note='';if(m){const f=await locate(m);r=f.r;if(f.exact){const c=r[0].address||{},n=await byAddress(c.suburb||c.city_district,m[3]+m[4]+'號');if(n)r=[{...r[0],name:n}]}else note='地圖上沒有這個門牌，先到這條路再點大樓'}else r=(await osm('search',{...opts(),q})).filter(x=>alike(q,x.display_name));
   const seen=new Set;r=r.filter(x=>{const k=placeName(x)+placeArea(x);return!seen.has(k)&&seen.add(k)});keep=null;
   show(r,r.length?note:'找不到這個名稱，請改打門牌，例如「行善路183號」，或直接點大樓')}catch(err){console.error(err);show([],'搜尋暫時連不上，請直接點地圖上的大樓')}};
 try{await script('lib/maplibre-gl.js');const style=await fetch('https://tiles.openfreemap.org/styles/liberty').then(r=>r.json());
  for(const l of style.layers)if(l.type=='symbol'&&l.layout&&/name/.test(JSON.stringify(l.layout['text-field']||'')))l.layout['text-field']=['coalesce',['get','name:zh-Hant'],['get','name:zh'],['get','name']];
  const at=store.get('map',{c:[121.5845,25.0655],z:15.6});
  map=new maplibregl.Map({container:'map',style,center:at.c,zoom:at.z,maxZoom:19,minZoom:7,pitch:0,maxPitch:0,dragRotate:false,attributionControl:{compact:true}});window.__map=map;map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true}}),'bottom-right');
  map.on('click',e=>{$('hits').replaceChildren();if(map.getZoom()<15){map.easeTo({center:e.lngLat,zoom:16.5});$('tip').textContent='再點一次要看的大樓。';return}const p=e.lngLat,near=keep&&(!keep.at||Math.hypot((p.lat-keep.at[0])*110770,(p.lng-keep.at[1])*100900)<250);choose(p.lat,p.lng,near?keep.n:'');if(!near)keep=null});
  map.on('moveend',()=>store.set('map',{c:map.getCenter().toArray(),z:map.getZoom()}))}
 catch(e){console.error(e);$('tip').textContent='地圖載不進來，請檢查網路後重新整理。'}
}

async function viewer(st){
 $('view').hidden=false;const[lat,lng]=st.p,K=st.p.map(v=>v.toFixed(5)).join();
 if(!st.s){const o=store.get('b:'+K,null);if(o){if(!st.h.length)st.h=o.h||[];if(!st.u)st.u=o.u}}
 st.u=[1,4,7,12].includes(st.u)?st.u:4;
 $('gsv').href=`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
 for(const i of['tool','back','step'])$(i).hidden=st.s;
 const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const dayOf=ds=>{let r,s;for(let m=240;m<1200;m++)if(sunAt(lat,lng,ds,m).alt>-.833){r??=m;s=m}return{r,s}};
 let ds=today(),day=dayOf(ds),now=day.s-80,playing=false,spin=!calm,G=null,data,home,picked=null,lv=1,last=0;
 const setSpin=s=>{spin=s;$('spin').textContent=s?'停止環繞':'自動環繞';$('spin').setAttribute('aria-pressed',s)};$('spin').onclick=()=>setSpin(!spin);setSpin(spin);
 const naming=()=>{const n=st.n||'這棟大樓';$('nm').textContent=n;document.title=n+' 3D 日照地圖';G&&G.name(n);$('who').textContent=st.a};naming();
 const limit=(p,ms)=>Promise.race([p,wait(ms).then(()=>null)]),rev=osm('reverse',{lat,lon:lng,zoom:18}).catch(()=>null);
 try{const[d,,g]=await Promise.all([loadScene(lat,lng),script('lib/three.min.js').then(()=>script('lib/OrbitControls.js')),limit(limit(rev,6000).then(r=>{const a=r?.address||{};return loadGov([a.city,a.county,a.state].find(x=>/[縣市]$/.test(x||'')),lat,lng,(i,n)=>$('load').textContent=`正在載入實際樓高 ${Math.round(i/n*100)}%`)}).catch(e=>(console.error(e),null)),30000)]);data=compose(d,g)}
 catch(e){console.error(e);$('load').textContent='地圖資料載不進來，請檢查網路後重新整理。';return}
 const real=data.bs;if(data.gov)st.h=st.h.filter(t=>t.length<4||!(data.home&&!t[0]&&!t[1])&&!real.some(b=>b.gov&&inside(t,b.q)));if(data.gov&&data.home?.gov)st.h=st.h.filter(t=>t[0]||t[1]);
 // 點到的位置沒有大樓外形：在原點放一個方塊當主角
 if(!data.home){const z=st.h.find(t=>!t[0]&&!t[1]);if(!z||z.length<4){const f=z?z[2]:st.u;st.h=st.h.filter(t=>t!=z);st.h.unshift([0,0,f,roadAngle(data.roads,[0,0])])}}
 else st.h=st.h.map(t=>t[0]||t[1]||t.length>3?t:[...innerPoint(data.home.q).map(Math.round),t[2]]);
 const ghost=!data.home,syn=()=>{const l=st.h.filter(t=>t.length==4).map(boxOf);for(const b of l){b.ge=data.gz(...b.c);b.top=b.ge+b.H;b.base=data.rough?b.ge-8:0}if(ghost){const h=l.find(b=>!b.syn[0]&&!b.syn[1]);h.home=true;data.home=home=h}data.bs=[...real,...l];if(picked?.syn)picked=l.find(b=>b.syn==picked.syn)||null};
 home=data.home;
 // 樓高：修正值 > 圖資 > 假設值
 const plain=b=>b.known?b.H:st.u*3.5,base0=b=>b.f0||st.u,floors=b=>b.fixed||base0(b);
 const heights=()=>{syn();const put=(b,f)=>{const k=f?f/base0(b):1;for(const p of b.parts||[b]){p.fixed=f?Math.max(1,Math.round(base0(p)*k)):0;p.top=p.ge+plain(p)*k}b.fixed=f||0;b.now=plain(b)*k;if(b.parts)b.top=Math.max(...b.parts.map(p=>p.top))};
  for(const b of real)put(b,0);if(!ghost)put(home,0);else{home.now=home.H}
  for(const[x,y,f,s]of st.h){if(s!=null)continue;if(!ghost&&inside([x,y],home.q)){put(home,f);continue}const l=real.filter(b=>!b.home&&inside([x,y],b.q)).sort((a,b)=>b.H-a.H);if(l[0]){const k=f/base0(l[0]);l.forEach(b=>put(b,Math.max(1,Math.round(base0(b)*k))))}}};heights();
 const yr=ds.slice(0,4);
 try{const{createScene}=await import('./scene.js?v=6');G=createScene({stage:$('stage'),labels:$('labels'),data,lat,lng,year:yr,dayOf,onPick:pick});G.build();G.view()}
 catch(e){console.error(e);$('load').textContent='這個瀏覽器開不了 3D 畫面，請改用 Chrome 或 Safari。';return}
 $('load').hidden=true;naming();
 // ---- 各面日照 ----
 let faces;const pc=m=>(m-270)/9;let E,FP;
 const shade=()=>{const ax=home.syn?home.syn[3]:axisOf(home.q);faces=[0,90,180,270].map(a=>(ax+a)%360);E=edgesOf(data.bs);FP=faces.map(a=>facePoint(home,a));const n=floors(home);$('lv').max=n;$('lv').disabled=n<2;lv=Math.min(lv,n)};
 const drawFaces=()=>{const z=(lv-.5)*home.now/floors(home),rows=faces.map((a,i)=>{const on=[],off=[];let A=null,B=null,sum=0;for(let m=day.r;m<=day.s+4;m+=4){const q=sunAt(lat,lng,ds,Math.min(m,day.s)),f=m<=day.s&&Math.cos((q.az-a)*rad)>.02&&q.alt>-.8,b=f&&blocked(E,FP[i],z,{az:q.az,alt:Math.max(.05,q.alt)}),L=f&&!b;if(L)sum+=4;if(L&&A==null)A=m;if(!L&&A!=null){on.push([A,Math.min(m,day.s)]);A=null}if(b&&B==null)B=m;if(!b&&B!=null){off.push([B,Math.min(m,day.s)]);B=null}}return{a,on,off,sum}}),top=rows.slice().sort((x,y)=>y.sum-x.sum)[0],face=a=>dir(Math.round(a/45)*45)+'面',seg=(w,c)=>w.map(s=>`<i class="${c}" style="left:${pc(s[0])}%;width:${pc(s[1])-pc(s[0])}%"></i>`).join('');
  $('lv').value=lv;$('lvn').textContent=lv;$('ft').textContent=top.sum?`${face(top.a)}曬得最久，這天約 ${(top.sum/60).toFixed(1)} 小時`:'這一層這天四面都曬不到';
  const txt=w=>{const l=w.filter(s=>s[1]-s[0]>=8);return l.length>3?`${hm(l[0][0])} 到 ${hm(l.at(-1)[1])} 之間斷續`:l.map(s=>hm(s[0])+' 到 '+hm(s[1])).join('、')};
  $('bars').innerHTML=rows.map(r=>`<div class="f"><strong>${face(r.a)}</strong><div class="bar">${seg(r.off,'off')}${seg(r.on,'')}<u></u></div><small>${txt(r.on)||(r.off.length?'太陽被旁邊大樓擋住':'這天曬不到')}</small></div>`).join('');
  const un=data.bs.filter(b=>!b.known&&!b.fixed).length;$('un').hidden=$('unl').hidden=!un&&!ghost;$('hs').textContent=(data.gov?`樓高來自${data.gov}的三維建物資料，加上人工修正。`:'樓高來自開放地圖和人工修正。')+(un?'米色大樓沒有樓高資料，用假設值。':'')+(data.rough?'地面高低有算進去，':'地面以平地計算，')+'沒有算山的遮擋。模擬僅供參考，以現場為準。';$('fnote').textContent=(ghost?'地圖沒有這棟的外形，畫面先用方塊代替，實際形狀和朝向可能不同。':'')+'橘色曬得到，灰色是被大樓擋住。'+(data.gov?`樓高用${data.gov}的測量資料。`:'')+(un?`周邊有 ${un} 棟沒有樓高資料，先當作 ${st.u} 層，時間可能有誤差。`:'');marks()};
 const marks=()=>document.querySelectorAll('.bar u').forEach(u=>u.style.left=pc(now)+'%');
 $('lv').oninput=e=>{lv=+e.target.value;drawFaces()};
 // ---- 時間 ----
 const showTime=()=>{const q=sunAt(lat,lng,ds,now);$('clock').textContent=hm(now);$('t').value=now;$('t').setAttribute('aria-valuetext',hm(now));$('where').textContent=q.alt>-.833?`太陽在${dir(q.az)}方，高度 ${Math.max(0,Math.round(q.alt))} 度`:now<day.r?'太陽還沒出來':'太陽已經下山';marks();G.time(q)};
 const showDay=()=>{day=dayOf(ds);$('rise').textContent=`日出 ${hm(day.r)} ${dir(sunAt(lat,lng,ds,day.r).az)}`;$('set').textContent=`日落 ${hm(day.s)} ${dir(sunAt(lat,lng,ds,day.s).az)}`;$('d').value=ds;document.querySelectorAll('[data-d]').forEach(e=>e.setAttribute('aria-pressed',(e.dataset.d=='today'?today():yr+'-'+e.dataset.d)==ds));drawFaces();G.day(ds,day,hm);showTime()};
 const play=p=>{playing=p;$('play').textContent=p?'暫停':'播放一天'};
 $('t').oninput=e=>{play(false);now=+e.target.value;showTime()};$('d').onchange=e=>{if(e.target.value){ds=e.target.value;showDay()}};
 document.querySelectorAll('[data-d]').forEach(e=>e.onclick=()=>{ds=e.dataset.d=='today'?today():yr+'-'+e.dataset.d;showDay()});
 $('play').onclick=()=>{if(!playing&&now>=day.s+30)now=day.r-30;play(!playing)};
 // ---- 點大樓、修正樓高 ----
 let spot=null;function pick(b,p,item){if(item){focus(item);return}G.focus(null);if(b?.home&&!b.syn)b=home;const was=!$('chip').hidden;picked=b;spot=!b&&p&&!st.s&&!was?p:null;$('chip').hidden=!b&&!spot;$('step').hidden=!b||st.s;$('add').hidden=!spot;if(spot)$('ct').textContent='這裡沒有大樓資料';G.build(!b||b.home||st.s?null:b);if(b)chip()}
 const chip=()=>{const n=floors(picked),who=picked.home?(st.n||'這棟')+'，':'';$('turn').hidden=!picked.syn;$('ct').textContent=picked.syn?(picked.home?`${who}地圖沒有外形，先用方塊代替`+(st.s?'':'，請調整樓層和方向'):`補上的大樓，${n} 層`):picked.fixed?`${who}已修正為 ${n} 層`:picked.known?`${who}${picked.fl||picked.parts?.some(p=>p.fl)?'':'約 '}${n} 層，高 ${Math.round(picked.now)} 公尺`:st.s?`${who}沒有樓高資料`:`${who}沒有樓高資料，先當 ${n} 層，請調整`;$('fl').textContent=n+' 層'};
 const fix=d=>{if(picked.syn){const t=picked.syn;if(t[2]+d<1){if(!picked.home){st.h=st.h.filter(x=>x!=t);picked=null;$('chip').hidden=true}}else t[2]=Math.min(101,t[2]+d);return changed()}const b=picked.home?home:picked,n=Math.max(1,Math.min(101,floors(b)+d)),c=innerPoint(b.q).map(Math.round);st.h=st.h.filter(t=>t.length>3||!inside(t,b.q));st.h.push([...c,n]);changed()};
 $('turn').onclick=()=>{picked.syn[3]=(picked.syn[3]+15)%180;changed()};$('add').onclick=()=>{const t=[...spot,st.u,roadAngle(data.roads,spot)];st.h.push(t);$('chip').hidden=true;syn();pick(data.bs.find(b=>b.syn==t));changed()};
 $('less').onclick=()=>fix(-1);$('more').onclick=()=>fix(1);
 let tm;const changed=()=>{heights();if(picked)chip();clearTimeout(tm);tm=setTimeout(()=>{G.build(picked&&!picked.home?picked:null);shade();drawFaces();save()},120)};
 // ---- 分享 ----
 const url=()=>location.origin+location.pathname+makeHash(st,true);
 const save=()=>{if(st.s)return;history.replaceState(null,'',makeHash(st));store.set('b:'+K,{h:st.h,u:st.u});const r=store.get('recent',[]).filter(x=>x.k!=K);r.unshift({k:K,n:st.n||'未命名',u:makeHash(st)});store.set('recent',r.slice(0,10));
  $('fixn').textContent=st.h.length?`已修正或補上 ${st.h.length} 棟，會一起放進連結。`:'點 3D 畫面裡的大樓可以修正樓高，點空地可以補一棟缺的大樓。';$('see').href=url();
  if(window.qrcode){const q=qrcode(0,'M');q.addData(url());q.make();const n=q.getModuleCount(),s=Math.max(4,Math.floor(900/(n+8))),c=document.createElement('canvas');c.width=c.height=(n+8)*s;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.width);x.fillStyle='#000';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect((j+4)*s,(i+4)*s,s,s);let im=$('qr').firstChild;if(!im){im=new Image;im.alt='這個物件的 QR Code';$('qr').append(im)}$('dl').href=im.src=c.toDataURL('image/png')}};
 if(!st.s){$('in').value=st.n;$('ic').value=st.a;$('un').value=st.u;$('in').oninput=e=>{st.n=e.target.value.trim();naming();save()};$('ic').oninput=e=>{st.a=e.target.value.trim();store.set('sign',st.a);naming();save()};$('un').onchange=e=>{st.u=+e.target.value;changed()};
  const copy=async()=>{try{await navigator.clipboard.writeText(url());$('msg').textContent='連結複製好了，可以貼到 LINE。'}catch{$('msg').textContent=url()}};$('copy').onclick=copy;
  $('share').onclick=async()=>{if(!navigator.share)return copy();try{await navigator.share({title:(st.n||'')+' 3D 日照地圖',text:(st.n||'')+' 3D 日照地圖',url:url()})}catch(e){if(e.name!='AbortError')copy()}};
  script('lib/qrcode.js').then(save,()=>{})}
 shade();lv=Math.ceil(floors(home)/2);showDay();if(!st.s)save();
 const loop=t=>{const dt=Math.min(60,t-last);last=t;if(playing){now+=dt*.036;if(now>=day.s+40)play(false);showTime()}G.frame(spin);requestAnimationFrame(loop)};requestAnimationFrame(loop);window.__ready=true;if(!st.s&&(ghost||!home.known&&!home.fixed))pick(home);
 // ---- 名稱與周邊（晚一點載入）----
 rev.then(r=>{if(!r)return;$('ar').textContent=placeArea(r);const q=[(r.lon-lng)*111320*Math.cos(lat*rad),(r.lat-lat)*110770];if(!st.n&&!st.s){const ad=r.address||{},set=n=>{st.n=n;$('in').value=n;naming();save()};if(inside(q,home.q)){set(placeName(r));if(ad.road&&ad.house_number&&(!r.name||/號$/.test(r.name)))byAddress(ad.suburb||ad.city_district,ad.road+String(ad.house_number).replace(/號$/,'')+'號').then(n=>{if(n&&st.n==placeName(r))set(n)})}}}).catch(()=>{});
 const mins=d=>Math.max(1,Math.round(d*1.3/80)),far=d=>d>=1000?(d/1000).toFixed(1)+' 公里':Math.max(10,Math.round(d/10)*10)+' 公尺',color=Object.fromEntries(CATS);
 loadNear(lat,lng).then(l=>{const esc=s=>s.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),cats=CATS.filter(c=>l.some(o=>o.k==c[0])),five=[];
  for(const[k]of cats){const a=l.filter(o=>o.k==k&&mins(o.d)<=5);if(!a.length||/公共|地標/.test(k))continue;five.push(k!='交通'?k:a.some(o=>o.i=='捷')?'捷運站':'公車站')}
  $('nt').textContent=five.length?'走路 5 分鐘內有'+five.slice(0,5).join('、'):'周邊設施';G.pins(l,color);
  const show=(k,first)=>{G.filter(k);if(!first){G.focus(null);$('chip').hidden=true}document.querySelectorAll('#cats button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k==k));document.querySelectorAll('#nl .g').forEach(g=>g.hidden=!!k&&g.dataset.k!=k)};
  $('cats').innerHTML=`<button data-k="">全部</button>`+cats.map(c=>`<button data-k="${c[0]}"><i style="background:${c[1]}"></i>${c[0]}</button>`).join('');$('cats').onclick=e=>{const b=e.target.closest('button');if(b)show(b.dataset.k)};
  $('nl').innerHTML=l.length?cats.map(c=>`<div class="g" data-k="${c[0]}"><h3><i style="background:${c[1]}"></i>${c[0]}</h3>${l.map((o,i)=>o.k==c[0]?`<button class="n" data-i="${i}"><span>${esc(o.n)}</span><span>${far(o.d)}・約 ${mins(o.d)} 分</span></button>`:'').join('')}</div>`).join(''):'<p>1.2 公里內沒有找到設施資料。</p>';
  $('nl').onclick=e=>{const b=e.target.closest('.n');if(!b)return;focus(l[+b.dataset.i]);$('stage').scrollIntoView({behavior:calm?'auto':'smooth',block:'start'})};show('',true)}).catch(e=>{console.error(e);$('nl').innerHTML='<p>周邊設施載不進來，請重新整理。</p>'});
 function focus(o){setSpin(false);picked=null;G.build(null);G.focus(o,color[o.k]);$('chip').hidden=false;$('step').hidden=$('add').hidden=true;$('ct').textContent=`${o.n}，直線 ${far(o.d)}，走路約 ${mins(o.d)} 分鐘`+(o.i=='預'?'（規劃中，還沒蓋）':'')}
}
addEventListener('hashchange',()=>location.reload());
const st=readHash();st?viewer(st):picker();
