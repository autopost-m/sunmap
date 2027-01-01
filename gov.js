// 政府三維建物：臺北市用都發局 LOD1（含樓層、地面高程），其他縣市用國土測繪中心全國建物模型
const rad=Math.PI/180;
const UDD='https://www.historygis.udd.gov.taipei/arcgis/rest/services/Hosted/LOD1_2025/SceneServer/layers/0';
const NLSC='https://i3s.nlsc.gov.tw/building/i3s/SceneServer/layers/';
const LAYER={臺中市:1,基隆市:2,臺南市:3,高雄市:4,新北市:5,宜蘭縣:6,桃園市:7,嘉義市:8,新竹縣:9,苗栗縣:10,南投縣:11,彰化縣:12,新竹市:13,雲林縣:14,嘉義縣:15,屏東縣:16,花蓮縣:17,臺東縣:18,澎湖縣:19,金門縣:20,連江縣:21};
const get=async(u,t)=>{for(let i=0;;i++){try{const r=await fetch(u);if(!r.ok)throw Error(r.status+' '+u);return await r[t]()}catch(e){if(i)throw e}}};
// 找出範圍內最細的節點
async function leaves(base,lat,lng,R){
 const pages=new Map,page=i=>{if(!pages.has(i))pages.set(i,get(base+'/nodepages/'+i,'json').then(j=>j.nodes));return pages.get(i)};
 const kx=111320*Math.cos(lat*rad),ky=110770,sl=Math.sin(lng*rad),cl=Math.cos(lng*rad),sp=Math.sin(lat*rad),cp=Math.cos(lat*rad),E=[-sl,cl,0],N=[-sp*cl,-sp*sl,cp],out=[];let q=[0];
 while(q.length){const ns=await Promise.all(q.map(async i=>(await page(i>>6))[i&63])),nx=[];
  for(const n of ns){const[x,y,z,w]=n.obb.quaternion,h=n.obb.halfSize,ax=[[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)],[2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)],[2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)]],ext=v=>ax.reduce((s,a,k)=>s+Math.abs((a[0]*v[0]+a[1]*v[1]+a[2]*v[2])*h[k]),0);
   if(Math.abs((n.obb.center[0]-lng)*kx)>ext(E)+R||Math.abs((n.obb.center[1]-lat)*ky)>ext(N)+R)continue;
   if(n.children&&n.children.length)nx.push(...n.children);else if(n.mesh)out.push(n)}
  q=nx}
 return out}
// 一次最多同時抓幾個
async function pool(list,n,fn){const out=[];let i=0;await Promise.all([...Array(Math.min(n,list.length))].map(async()=>{while(i<list.length){const k=i++;out[k]=await fn(list[k])}}));return out}

// 從三角面取出屋頂外框。tri：[x,y,z]*3 的陣列（公尺）
function outline(P){
 let hi=-1e9,lo=1e9;for(let i=2;i<P.length;i+=3){if(P[i]>hi)hi=P[i];if(P[i]<lo)lo=P[i]}
 const key=(x,y)=>Math.round(x*20)+'_'+Math.round(y*20),ed=new Map,pt=new Map;
 for(let i=0;i<P.length;i+=9){if(Math.abs(P[i+2]-hi)>.3||Math.abs(P[i+5]-hi)>.3||Math.abs(P[i+8]-hi)>.3)continue;
  let t=[[P[i],P[i+1]],[P[i+3],P[i+4]],[P[i+6],P[i+7]]];const a=(t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[2][0]-t[0][0])*(t[1][1]-t[0][1]);if(Math.abs(a)<1e-4)continue;if(a<0)t=[t[0],t[2],t[1]];
  const k=t.map(q=>key(...q));t.forEach((q,j)=>pt.set(k[j],q));
  for(let j=0;j<3;j++){const a=k[j],b=k[(j+1)%3];if(a==b)continue;const r=b+'|'+a;if(ed.has(r))ed.delete(r);else ed.set(a+'|'+b,[a,b])}}
 const next=new Map;for(const[a,b]of ed.values())(next.get(a)||next.set(a,[]).get(a)).push(b);
 const rings=[];for(const s of[...next.keys()]){while(next.get(s)?.length){const r=[];let c=s;for(let g=0;g<4000;g++){const n=next.get(c);if(!n||!n.length)break;r.push(pt.get(c));c=n.pop();if(c==s)break}if(r.length>2&&c==s)rings.push(r)}}
 return{rings,hi,lo}}

let draco;const decoder=()=>draco||(draco=(async()=>{if(!window.DracoDecoderModule)await new Promise((ok,no)=>{const e=document.createElement('script');e.src='lib/draco_wasm_wrapper.js';e.onload=ok;e.onerror=no;document.head.append(e)});const wasmBinary=await get('lib/draco_decoder.wasm','arrayBuffer');return new Promise(ok=>window.DracoDecoderModule({wasmBinary,onModuleLoaded:m=>ok({m})}))})());
const nums=b=>{const d=new DataView(b),c=d.getUint32(0,true);return[...Array(c)].map((_,i)=>d.getFloat64(8+8*i,true))};
const strs=b=>{const d=new DataView(b),c=d.getUint32(0,true),o=[],td=new TextDecoder();let p=8+4*c;for(let i=0;i<c;i++){const l=d.getUint32(8+4*i,true);o.push(td.decode(new Uint8Array(b,p,l)).replace(/\0/g,''));p+=l}return o};

async function udd(lat,lng,R,step){
 const{m}=await decoder(),ns=await leaves(UDD,lat,lng,R),kx=111320*Math.cos(lat*rad),ky=110770,out=[];let done=0;
 await pool(ns,6,async n=>{const r=n.mesh.geometry.resource,a=n.mesh.attribute.resource,at=k=>get(`${UDD}/nodes/${a}/attributes/${k}/0`,'arrayBuffer');
  const[buf,L,H,G]=await Promise.all([get(`${UDD}/nodes/${r}/geometries/1`,'arrayBuffer'),at('f_2').then(strs),at('f_3').then(nums),at('f_4').then(nums)]);
  const d=new m.Decoder,db=new m.DecoderBuffer,me=new m.Mesh,mq=new m.MetadataQuerier;db.Init(new Int8Array(buf),buf.byteLength);const st=d.DecodeBufferToMesh(db,me);if(!st.ok())throw Error('draco');
  const pa=d.GetAttributeId(me,m.POSITION),pos=d.GetAttribute(me,pa),pm=d.GetAttributeMetadata(me,pa),sx=mq.GetDoubleEntry(pm,'i3s-scale_x')||1,sy=mq.GetDoubleEntry(pm,'i3s-scale_y')||1;let fa=null;for(let i=0;i<me.num_attributes();i++){const t=d.GetAttributeMetadata(me,i);if(t.ptr&&i!=pa&&mq.GetStringEntry(t,'i3s-attribute-type')=='feature-index')fa=d.GetAttribute(me,i)}
  const pv=new m.DracoFloat32Array;d.GetAttributeFloatForAllPoints(me,pos,pv);const fv=new m.DracoInt32Array;d.GetAttributeInt32ForAllPoints(me,fa,fv);
  const np=me.num_points(),X=new Float64Array(np),Y=new Float64Array(np),Zz=new Float64Array(np),ox=(n.obb.center[0]-lng)*kx,oy=(n.obb.center[1]-lat)*ky;for(let i=0;i<np;i++){X[i]=pv.GetValue(i*3)*sx*kx+ox;Y[i]=pv.GetValue(i*3+1)*sy*ky+oy;Zz[i]=pv.GetValue(i*3+2)+n.obb.center[2]}
  const F=new Map,ia=new m.DracoInt32Array,nf=me.num_faces();for(let i=0;i<nf;i++){d.GetFaceFromMesh(me,i,ia);const v=[ia.GetValue(0),ia.GetValue(1),ia.GetValue(2)],f=fv.GetValue(v[0]);let l=F.get(f);if(!l)F.set(f,l=[]);for(const k of v)l.push(X[k],Y[k],Zz[k])}
  for(const[f,P]of F){if(Math.hypot(P[0],P[1])>R+150)continue;push(out,P,{H:H[f],ge:G[f],label:L[f]},R)}
  for(const o of[pv,fv,ia,mq,me,db,d])m.destroy(o);step&&step(++done,ns.length)});
 return out}

async function nlsc(layer,lat,lng,R,step){
 const B=NLSC+layer,ns=await leaves(B,lat,lng,R),kx=111320*Math.cos(lat*rad),ky=110770,out=[];let done=0;
 await pool(ns,10,async n=>{const buf=await get(`${B}/nodes/${n.mesh.geometry.resource}/geometries/0`,'arrayBuffer'),d=new DataView(buf),vc=d.getUint32(0,true),fc=d.getUint32(4,true),p=new Float32Array(buf,8,vc*3),ox=(n.obb.center[0]-lng)*kx,oy=(n.obb.center[1]-lat)*ky,oz=n.obb.center[2],fr=8+vc*(12+12+8+4+8)+fc*8;
  for(let f=0;f<fc;f++){const a=d.getUint32(fr+f*8,true),b=d.getUint32(fr+f*8+4,true),P=[];for(let i=a*3;i<(b+1)*3&&i<vc;i++)P.push(p[i*3]*kx+ox,p[i*3+1]*ky+oy,p[i*3+2]+oz);if(P.length>=9&&Math.hypot(P[0],P[1])<R+150)push(out,P,{},R)}
  step&&step(++done,ns.length)});
 return out}

const area=r=>{let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=r[j][0]*r[i][1]-r[i][0]*r[j][1];return s/2};
function push(out,P,a,R){
 const o=outline(P);if(!o.rings.length)return;const rs=o.rings.map(q=>({q,A:area(q)})),H=a.H>1&&a.H<520?a.H:Math.min(520,o.hi-o.lo),ge=a.ge>-20&&a.ge<3000?a.ge:o.lo,fl=parseInt(a.label)||0;if(!(H>1))return;
 for(const r of rs.filter(r=>r.A>8)){const c=[r.q.reduce((s,q)=>s+q[0],0)/r.q.length,r.q.reduce((s,q)=>s+q[1],0)/r.q.length];if(Math.hypot(...c)>R)continue;out.push({q:r.q,holes:rs.length>1?rs.filter(h=>h.A<-2&&within(h.q[0],r.q)).map(h=>h.q):[],c,A:r.A,H,ge,fl,known:true,gov:true})}}
const within=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>p[1])!=(r[j][1]>p[1])&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};

export async function loadGov(city,lat,lng,step){
 const c=(city||'').replace('台','臺');if(c=='臺北市')return{bs:await udd(lat,lng,430,step),R:430,src:'臺北市都發局 2025 年'};
 if(LAYER[c]!=null)return{bs:await nlsc(LAYER[c],lat,lng,300,step),R:300,src:'國土測繪中心'};return null}
