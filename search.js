// 臺北市社區名單（建管處公寓大廈組織報備）：本機比對，邊打邊出現
import{PLACES}from'./places.js?v=5';
const norm=s=>s.toLowerCase().replace(/[\s　・．.\-－—()（）]/g,'').replace(/臺/g,'台'),core=s=>norm(s).replace(/(社區|大廈|大樓|公寓)$/,'');
let job;export const load=()=>job||(job=fetch('communities.json?v=1').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(d=>d.flatMap(([k,l])=>l.map(([n,a])=>({n,a,k,c:core(n)})))).catch(e=>{console.error(e);job=null;return[]}));
export async function suggest(text,max=12){
 let q=norm(text),dist='';const m=q.match(/(內湖|南港|松山|信義|大安|中山|中正|大同|萬華|文山|士林|北投)區/);if(m){dist=m[0];q=q.replace(m[0],'')}q=q.replace(/^台北市?/,'').replace(/(社區|大廈|大樓)$/,'');
 if(!q||/^[\d]+$/.test(q))return[];
 const list=await load(),bi=q.length>2?[...Array(q.length-1)].map((_,i)=>q.slice(i,i+2)):[],out=[];
 for(const x of list){if(dist&&x.k!=dist)continue;let s=x.c==q?0:x.c.startsWith(q)?1:x.c.includes(q)?2:x.c.length>2&&q.includes(x.c)?3:9;if(s==9&&bi.length){const k=bi.filter(b=>x.c.includes(b)).length/bi.length;if(k>=.6)s=5-k}if(s<9)out.push([s,x])}
 const own=PLACES.filter(p=>norm(p[0]).includes(q)).map(p=>({n:p[0],a:p[1].replace(/^臺北市..區/,''),k:p[1].slice(3,6),p:[p[2],p[3]]}));
 return[...own,...out.sort((a,b)=>a[0]-b[0]||a[1].n.length-b[1].n.length).map(o=>o[1]).filter(x=>!own.some(o=>core(o.n).includes(x.c)&&o.k==x.k))].slice(0,max)}
// 門牌剛好是某個社區的登記地址
export const byAddress=async(k,a)=>(await load()).find(x=>x.k==k&&x.a==a)?.n||'';
