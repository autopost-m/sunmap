// 把政府實測大樓和開放街圖合在一起，並決定「主角」是哪幾塊
import{FLOOR,inside,innerPoint}from'./data.js?v=5';
const mean=r=>[r.reduce((a,q)=>a+q[0],0)/r.length,r.reduce((a,q)=>a+q[1],0)/r.length];
const toEdge=(p,q)=>{let m=1e9;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[j],b=q[i],vx=b[0]-a[0],vy=b[1]-a[1],s=Math.max(0,Math.min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/(vx*vx+vy*vy||1)));m=Math.min(m,Math.hypot(a[0]+s*vx-p[0],a[1]+s*vy-p[1]))}return m};
const dist=(p,b)=>inside(p,b.q)?0:toEdge(p,b.q);
const touch=(a,b)=>Math.hypot(a.c[0]-b.c[0],a.c[1]-b.c[1])<90&&(inside(a.in,b.q)||inside(b.in,a.q)||a.q.some(p=>toEdge(p,b.q)<.6)||b.q.some(p=>toEdge(p,a.q)<.6));
const hull=P=>{P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const h=s=>{const o=[];for(const p of s){while(o.length>1&&(o.at(-1)[0]-o.at(-2)[0])*(p[1]-o.at(-2)[1])-(o.at(-1)[1]-o.at(-2)[1])*(p[0]-o.at(-2)[0])<=0)o.pop();o.push(p)}o.pop();return o};return[...h(P),...h(P.reverse())]};
const group=(parts,q)=>{const hi=Math.max(...parts.map(b=>b.H)),main=parts.filter(b=>b.H>=hi*.6).sort((a,b)=>b.A-a.A)[0];parts.forEach(b=>b.home=true);return{home:true,parts,q,c:mean(q),H:main.H,f0:main.f0,ge:0,g0:main.ge,known:main.known,gov:main.gov}};

export function compose(d,g){
 for(const b of d.bs){b.H=b.h;b.f0=b.known?Math.max(1,Math.round(b.h/FLOOR)):0;b.ge=0;b.in=innerPoint(b.q)}
 const osmHome=d.home,osmParts=d.bs.filter(b=>b.home);d.gz=()=>0;d.gov=null;
 if(!g||!g.bs.length){d.home=osmHome&&group(osmParts,osmHome.q);return d}
 const ps=g.bs.filter(b=>b.A>15||b.H>20);for(const b of ps){b.in=innerPoint(b.q);b.f0=b.fl&&b.H/b.fl>2.3&&b.H/b.fl<8?b.fl:Math.max(1,Math.round(b.H/3.4));b.base=0}
 // 主角：有開放街圖外框就用外框圈；沒有就從點到的那塊往外接相連、差不多高的部分
 let home;const inO=osmHome?ps.filter(b=>inside(b.in,osmHome.q)):[];
 if(inO.length)home=group(inO,osmHome.q);
 else if(!osmHome){const near=ps.filter(b=>dist([0,0],b)<12),seed=near.filter(b=>b.A>40||near.length==1).sort((a,b)=>b.H-a.H)[0];
  if(seed){const set=new Set([seed]),q=[seed];let A=seed.A;while(q.length){const a=q.shift();for(const b of ps){if(set.has(b)||A>4000||Math.hypot(b.c[0]-seed.c[0],b.c[1]-seed.c[1])>60)continue;if((seed.f0>5?b.H>seed.H*.7&&b.H<seed.H*1.3:inside(b.in,seed.q))&&touch(a,b)){set.add(b);q.push(b);A+=b.A}}}const l=[...set];home=group(l,l.length>1?hull(l.flatMap(b=>b.q)):seed.q)}}
 // 政府資料沒有的大樓，才用開放街圖補
 const rest=d.bs.filter(o=>!ps.some(p=>Math.hypot(p.c[0]-o.c[0],p.c[1]-o.c[1])<150&&(inside(p.in,o.q)||inside(o.in,p.q))));
 if(!home&&osmHome&&osmParts.every(b=>rest.includes(b)))home=group(osmParts,osmHome.q);
 // 地面高低：以主角所在地面為 0
 const cells=new Map;for(const b of ps){const k=Math.round(b.c[0]/40)+'_'+Math.round(b.c[1]/40),c=cells.get(k)||cells.set(k,[0,0,0,0]).get(k);c[0]+=b.c[0];c[1]+=b.c[1];c[2]+=b.ge;c[3]++}
 const S=[...cells.values()].map(c=>[c[0]/c[3],c[1]/c[3],c[2]/c[3]]),idw=(x,y)=>{let a=0,w=0;for(const s of S){const k=1/((s[0]-x)**2+(s[1]-y)**2+60)**1.5;a+=k*s[2];w+=k}return a/w};
 const g0=home?.gov?home.g0:idw(0,0),lv=S.map(s=>s[2]),rough=Math.max(...lv)-Math.min(...lv)>3;
 d.gz=rough?(x,y)=>idw(x,y)-g0:()=>0;d.rough=rough;
 for(const b of ps){b.ge=rough?b.ge-g0:0;b.base=rough?b.ge-8:0}
 for(const b of rest){b.ge=d.gz(...b.c);b.base=rough?b.ge-8:b.base}
 d.bs=[...ps,...rest];d.home=home;d.gov=g.src;return d}
