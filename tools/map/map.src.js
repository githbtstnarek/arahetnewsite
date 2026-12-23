/* Плоская карта на canvas. Работает мышью, пальцем и двумя пальцами.
   На общем виде вертикальный жест листает страницу, в приближении палец двигает карту. */
import GEO from 'map-data';
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,TAU=Math.PI*2;
const LAND=new Path2D(GEO.land),SH={};for(const id in GEO.c)SH[id]=new Path2D(GEO.c[id].d);
// регионы в единицах карты: [x0,y0,x1,y1]
const REG={all:[160,178,935,372],la:[158,215,415,355],af:[430,232,650,352],as:[600,200,1000,350]};
const COL={light:{sea:'#D7EAF4',land:'#F7F3EC',edge:'#C9BFB2',a:'#E8702A',r:'#6A45A8',b:'#1F8F7A',u:'#A88F78',off:'#E3DACE',ink:'#1B120D',halo:'rgba(255,255,255,.92)',sel:'#1B120D'},
 dark:{sea:'#13232E',land:'#2B2622',edge:'#4A413A',a:'#F08A3E',r:'#9C78DC',b:'#35B49B',u:'#9A8470',off:'#3A332D',ink:'#FFFFFF',halo:'rgba(10,14,18,.88)',sel:'#FFFFFF'}};
function mount(stage,o){
 const cv=document.createElement('canvas');cv.className='cmcv';cv.setAttribute('role','img');cv.setAttribute('aria-label',o.label);
 const g=cv.getContext('2d');if(!g)return null;stage.prepend(cv);
 const L=o.list.filter(c=>GEO.c[c.id]).map(c=>({...c,...GEO.c[c.id],p:SH[c.id]})),by=Object.fromEntries(L.map(c=>[c.id,c]));
 let W=0,H=0,D=1,V={x:500,y:280,k:1},sel='',type='',hov='',fly=null,raf=0,vel=null,cur='all',dead=false;
 const pts=new Map();let g0=null,moved=false,down=0,lastTap=null;
 const dark=()=>{const c=document.documentElement;return c.classList.contains('th-dark')||(c.dataset.theme==='dark'&&!c.classList.contains('th-light'))};
 const fit=(b,pad)=>{const w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);return {x:(b[0]+b[2])/2,y:(b[1]+b[3])/2,k:Math.min((W-pad*2)/w,(H-pad*2)/h)}};
 const base=()=>fit(REG.all,6).k,kmin=()=>Math.min(base(),W/1000),kmax=26;
 const clamp=v=>{v.k=Math.max(kmin(),Math.min(kmax,v.k));const hw=W/2/v.k,hh=H/2/v.k;v.x=hw>=500?500:Math.max(hw,Math.min(1000-hw,v.x));v.y=hh>=250?270:Math.max(20+hh,Math.min(520-hh,v.y));return v};
 const px=(x,y)=>[(x-V.x)*V.k+W/2,(y-V.y)*V.k+H/2],un=(X,Y)=>[(X-W/2)/V.k+V.x,(Y-H/2)/V.k+V.y];
 const small=c=>Math.max(c.b[2]-c.b[0],c.b[3]-c.b[1])*V.k<13;
 const on=c=>!type||c.t===type;
 const kick=()=>{if(!raf&&!dead)raf=requestAnimationFrame(tick)};
 const touch=()=>{cv.style.touchAction=V.k>base()*1.08?'none':'pan-y'};
 function draw(){
  const C=COL[dark()?'dark':'light'];g.setTransform(D,0,0,D,0,0);g.fillStyle=C.sea;g.fillRect(0,0,W,H);
  g.setTransform(D*V.k,0,0,D*V.k,D*(W/2-V.x*V.k),D*(H/2-V.y*V.k));g.lineJoin='round';
  g.fillStyle=C.land;g.fill(LAND);g.strokeStyle=C.edge;g.lineWidth=.7/V.k;g.stroke(LAND);
  const x0=V.x-W/2/V.k,x1=V.x+W/2/V.k,y0=V.y-H/2/V.k,y1=V.y+H/2/V.k;
  const see=L.filter(c=>c.b[0]<x1&&c.b[2]>x0&&c.b[1]<y1&&c.b[3]>y0);
  for(const c of see){g.fillStyle=on(c)?C[c.t]:C.off;g.globalAlpha=c.id===hov&&c.id!==sel?.82:1;g.fill(c.p);g.globalAlpha=1;g.strokeStyle=C.land;g.lineWidth=.9/V.k;g.stroke(c.p)}
  const s=by[sel];if(s){g.strokeStyle=C.halo;g.lineWidth=6/V.k;g.stroke(s.p);g.fillStyle=C[s.t];g.fill(s.p);g.strokeStyle=C.sel;g.lineWidth=2.4/V.k;g.stroke(s.p)}
  g.setTransform(D,0,0,D,0,0);
  for(const c of see)if(small(c)){const [x,y]=px(c.x,c.y),r=c.id===sel?7:W<500?4:5;g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=on(c)?C[c.t]:C.off;g.fill();g.lineWidth=c.id===sel?2.5:1.5;g.strokeStyle=c.id===sel?C.sel:C.land;g.stroke()}
  // подписи: выбранная страна, потом крупные по урожаю, без наложений
  const used=[[0,H-128,70,H]],near=V.k/base();g.textAlign='center';g.textBaseline='middle';
  see.filter(c=>c.id===sel||c.id===hov||(on(c)&&(c.n<(near<1.5?W<500?7:16:near<3?34:99)))).sort((a,b)=>(b.id===sel)-(a.id===sel)||(b.id===hov)-(a.id===hov)||a.n-b.n).forEach(c=>{
   const big=c.id===sel;g.font=(big?'700 15px':W<500?'600 12px':'600 13px')+' Inter,"Noto Sans Armenian",sans-serif';const w=g.measureText(c.name).width,[x,y]=px(c.x,c.y),sm=small(c),up=(c.b[3]-c.b[1])*V.k/2;
   const inside=!sm&&w<(c.b[2]-c.b[0])*V.k*.9;const spots=inside?[[x,y]]:sm?[[x,y-16],[x+w/2+12,y],[x-w/2-12,y],[x,y+17]]:c.id===sel||c.id===hov?[[x,y],[x,y-up-10],[x,y+up+11]]:[[x,y]];
   for(const [X,Y] of spots){const b=[X-w/2-4,Y-10,X+w/2+4,Y+10];if(b[0]<2||b[2]>W-2||b[1]<2||b[3]>H-2)continue;if(used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1]))continue;used.push(b);g.strokeStyle=C.halo;g.lineWidth=4;g.strokeText(c.name,X,Y);g.fillStyle=C.ink;g.fillText(c.name,X,Y);break}});
 }
 function tick(t){raf=0;if(dead)return;if(!cv.isConnected){dead=true;ro.disconnect();mo.disconnect();return}
  let more=false;
  if(fly){const q=Math.min(1,Math.max(0,(t-fly.t)/fly.d)),e=1-Math.pow(1-q,3),l=Math.log;V.k=Math.exp(l(fly.a.k)+(l(fly.b.k)-l(fly.a.k))*e);
   // центр едет в экранных единицах, чтобы приближение не «уплывало»
   const r=Math.abs(fly.b.k-fly.a.k)<1e-4?e:(1/fly.a.k-1/V.k)/(1/fly.a.k-1/fly.b.k);V.x=fly.a.x+(fly.b.x-fly.a.x)*r;V.y=fly.a.y+(fly.b.y-fly.a.y)*r;
   if(q>=1){V={...fly.b};fly=null;touch()}else more=true}
  else if(vel){V.x-=vel[0]*16/V.k;V.y-=vel[1]*16/V.k;clamp(V);vel=[vel[0]*.92,vel[1]*.92];if(Math.hypot(...vel)<.02)vel=null;else more=true}
  draw();if(more)kick()}
 const go=v=>{v=clamp(v);vel=null;if(calm()||!W){V=v;fly=null;touch();kick();return}fly={t:performance.now(),d:520,a:{...V},b:v};kick()};
 const mark=r=>{cur=r;o.region(r)};
 const region=r=>{mark(r);go(fit(REG[r],r==='all'?6:10))};
 const zoom=(f,X,Y,now)=>{const a=fly?fly.b:V;const k=Math.max(kmin(),Math.min(kmax,a.k*f));X=X===undefined?W/2:X;Y=Y===undefined?H/2:Y;const ux=(X-W/2)/a.k+a.x,uy=(Y-H/2)/a.k+a.y;const v={k,x:ux-(X-W/2)/k,y:uy-(Y-H/2)/k};if(now){V=clamp(v);fly=null;kick();touch()}else go(v);if(cur)mark('')};
 const show=id=>{const c=by[id];if(!c)return;const v=fit(c.b,W<500?54:90);v.k=Math.min(v.k,Math.max(base()*2.2,W<500?6:8));v.k=Math.max(v.k,Math.min(V.k,v.k*1.6));if(Math.max(c.b[2]-c.b[0],c.b[3]-c.b[1])<1.5){v.k=Math.min(14,base()*9)}if(c.b[2]-c.b[0]<900){v.x=(c.b[0]+c.b[2])/2}go(v);mark('')};
 // палец попадает в маленькую страну рядом, даже если задел большую соседку
 const hit=(X,Y,tch)=>{const R=tch?22:11;let best='',bd=R;for(const c of L){const [x,y]=px(c.x,c.y),d=Math.hypot(x-X,y-Y);if(small(c)&&d<bd){bd=d;best=c.id}}
  g.setTransform(1,0,0,1,0,0);const [u,v]=un(X,Y);const inn=L.find(c=>g.isPointInPath(c.p,u,v));if(best&&(!inn||bd<(tch?13:8)))return best;if(inn)return inn.id;
  if(!tch)return best;let q='',qd=R;for(const [dx,dy] of [[8,0],[-8,0],[0,8],[0,-8],[14,14],[-14,14],[14,-14],[-14,-14]]){const [a,b]=un(X+dx,Y+dy),d=Math.hypot(dx,dy);const c=d<qd&&L.find(c=>g.isPointInPath(c.p,a,b));if(c){q=c.id;qd=d}}return q};
 const at=e=>{const b=cv.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
 const start=()=>{const p=[...pts.values()];g0={v:{...V},p:p.map(a=>a.slice())}};
 cv.addEventListener('pointerdown',e=>{if(e.button)return;pts.set(e.pointerId,at(e));if(pts.size===1){moved=false;down=e.timeStamp}else moved=true;fly=null;vel=null;start();try{cv.setPointerCapture(e.pointerId)}catch(_){}});
 cv.addEventListener('pointermove',e=>{const q=at(e);if(!pts.has(e.pointerId)){if(e.pointerType==='mouse'){const h=hit(q[0],q[1]);if(h!==hov){hov=h;cv.style.cursor=h?'pointer':'grab';kick()}}return}
  const old=pts.get(e.pointerId);pts.set(e.pointerId,q);const p=[...pts.values()];
  if(p.length===1){const dx=q[0]-g0.p[0][0],dy=q[1]-g0.p[0][1];if(!moved&&Math.hypot(dx,dy)<(e.pointerType==='mouse'?4:9))return;moved=true;V=clamp({k:g0.v.k,x:g0.v.x-dx/g0.v.k,y:g0.v.y-dy/g0.v.k});vel=null;g0.s=[(q[0]-old[0])/16,(q[1]-old[1])/16];g0.st=e.timeStamp}
  else if(g0.p.length>1){const m=a=>[(a[0][0]+a[1][0])/2,(a[0][1]+a[1][1])/2],d=a=>Math.max(20,Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])),A=m(g0.p),B=m(p),k=Math.max(kmin(),Math.min(kmax,g0.v.k*d(p)/d(g0.p))),ux=(A[0]-W/2)/g0.v.k+g0.v.x,uy=(A[1]-H/2)/g0.v.k+g0.v.y;V=clamp({k,x:ux-(B[0]-W/2)/k,y:uy-(B[1]-H/2)/k})}
  if(cur)mark('');kick()});
 const end=e=>{if(!pts.has(e.pointerId))return;const q=pts.get(e.pointerId);pts.delete(e.pointerId);touch();
  if(pts.size){start();return}
  if(e.type==='pointercancel')return;
  if(!moved&&e.timeStamp-down<700){const tch=e.pointerType!=='mouse',id=hit(q[0],q[1],tch);
   if(lastTap&&e.timeStamp-lastTap.t<320&&Math.hypot(q[0]-lastTap.x,q[1]-lastTap.y)<30&&!id){lastTap=null;zoom(2,q[0],q[1]);return}
   lastTap={t:e.timeStamp,x:q[0],y:q[1]};if(id)o.pick(id);return}
  if(moved&&g0.s&&e.timeStamp-g0.st<60&&!calm()){vel=g0.s;kick()}};
 cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);cv.addEventListener('pointerleave',()=>{if(hov){hov='';kick()}});
 // колесо листает страницу; масштаб колесом только с Ctrl (так же приходит щипок на тачпаде)
 cv.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();const [x,y]=at(e);zoom(Math.exp(-e.deltaY*.01),x,y,true)},{passive:false});
 const size=()=>{const b=stage.getBoundingClientRect();if(!b.width)return;const first=!W;W=b.width;H=b.height;D=Math.min(2,devicePixelRatio||1);cv.width=Math.round(W*D);cv.height=Math.round(H*D);if(first||cur){V=clamp(fit(REG[cur||'all'],6));fly=null}else clamp(V);touch();kick()};
 const ro=new ResizeObserver(size);ro.observe(stage);const mo=new MutationObserver(kick);mo.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme']});
 size();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(kick);
 return {select(id,move){sel=id;if(id&&move)show(id);kick()},type(t){type=t;kick()},region,zoom,at:id=>{const c=by[id];return c&&px(c.x,c.y)}}}
window.COFMAP={mount};
