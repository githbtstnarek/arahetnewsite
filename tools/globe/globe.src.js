/* Кофейный глобус для #coffeeblog. Исходник; в сайт идёт собранный js/coffee-globe.js.
   Сборка: node tools/globe/build.js (нужны npm-пакеты esbuild, d3-geo, topojson-client, world-atlas).
   Два слоя: снизу Земля по снимку NASA Blue Marble (WebGL2, одна сфера в шейдере), сверху обычный canvas
   со странами, столбиками и подписями (ортографическая проекция d3-geo). Нет WebGL2 или снимка: шар рисуется на верхнем слое. */
import {geoOrthographic,geoPath,geoGraticule10,geoContains,geoDistance} from 'd3-geo';
import GEO from 'globe-data';
const RAD=Math.PI/180,calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const mix=(a,b,t)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const x=p(a),y=p(b);return 'rgb('+x.map((v,i)=>Math.round(v+(y[i]-v)*t)).join(',')+')'};
const C={sea0:'#2F6FA8',sea1:'#174A7C',sea2:'#081F3D',land:'#5E7A4C',off:'#7C9468',line:'#DDE6EE',grid:'rgba(255,255,255,.08)',belt:'rgba(255,214,150,.06)',tropic:'rgba(255,226,170,.55)',glow:'90,160,240',a:'#FF8B33',r:'#B684FF',ink:'#FFFFFF',halo:'rgba(4,11,24,.82)'};
const rgba=(h,a)=>'rgba('+[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(',')+','+a+')';
const TROPICS={type:'MultiLineString',coordinates:[23.4,-23.4].map(y=>Array.from({length:73},(_,i)=>[i*5-180,y]))};
const VS='#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS=`#version 300 es
precision highp float;
uniform vec2 c;uniform float R,px;uniform vec2 ce;uniform sampler2D tx;out vec4 o;
float h(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec2 q=(gl_FragCoord.xy-c)/R;float r=length(q);vec3 L=normalize(vec3(-.42,.46,.78));
  // космос: редкие звёзды и свечение атмосферы вокруг шара
  vec2 g=floor(gl_FragCoord.xy/(7.*px)),f=fract(gl_FragCoord.xy/(7.*px))-.5;float s=step(.985,h(g))*h(g+9.)*smoothstep(.22,.0,length(f));
  vec3 bg=vec3(.012,.026,.058)+vec3(.8,.88,1.)*s*.75;
  float side=clamp(dot(normalize(vec3(q,.25)),L)*.75+.55,0.,1.2);
  bg+=vec3(.20,.48,1.)*exp(-max(r-1.,0.)*17.)*.75*side;
  vec3 col=bg;
  float aa=1.5/R;
  if(r<1.+aa){
    vec2 e=q/max(1.,r+1e-4);float z=sqrt(max(0.,1.-dot(e,e)));vec3 n=vec3(e,z);
    float sl=sin(ce.y),cl=cos(ce.y);float lat=asin(clamp(z*sl+e.y*cl,-1.,1.)),lon=ce.x+atan(e.x,z*cl-e.y*sl);
    vec2 uv=vec2(lon/6.2831853+.5,.5-lat/3.14159265);
    // два варианта долготы, чтобы не было шва на 180-м меридиане
    float u2=fract(uv.x+.5)-.5;float u1=fract(uv.x);vec2 dx=dFdx(vec2(u1,uv.y)),dy=dFdy(vec2(u1,uv.y));
    if(abs(dFdx(u2))+abs(dFdy(u2))<abs(dx.x)+abs(dy.x)){dx.x=dFdx(u2);dy.x=dFdy(u2);}
    vec3 t=pow(textureGrad(tx,vec2(u1,uv.y),dx,dy).rgb,vec3(2.2));
    float d=dot(n,L),lit=smoothstep(-.35,.95,d);
    float w=smoothstep(1.3,2.2,t.b/(t.r+.004))*step(t.r,.25);
    float sp=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),26.);
    vec3 k=t*(.10+1.75*lit)+vec3(1.,.93,.8)*sp*w*.20;
    float fr=pow(1.-z,2.6);k=mix(k,vec3(.22,.50,.98)*(.15+.95*lit),fr*.72);
    k=pow(k/(1.+k*.22),vec3(1./2.2));
    col=mix(k,bg,smoothstep(1.-aa,1.+aa,r));
  }
  o=vec4(col,1.);
}`;
// Земля по снимку. Вернёт null, если WebGL2 недоступен
function photo(cv,img){
  const gl=cv.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'});if(!gl)return null;
  const P=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(P,h)}
  gl.linkProgram(P);if(!gl.getProgramParameter(P,gl.LINK_STATUS))return null;gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const l=gl.getAttribLocation(P,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());const T=(k,v)=>gl.texParameteri(gl.TEXTURE_2D,k,v);
  T(gl.TEXTURE_WRAP_S,gl.REPEAT);T(gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);T(gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);T(gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const ax=gl.getExtension('EXT_texture_filter_anisotropic');if(ax)T(ax.TEXTURE_MAX_ANISOTROPY_EXT,4);
  const put=i=>{if(i.naturalWidth>gl.getParameter(gl.MAX_TEXTURE_SIZE))return;gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,i);gl.generateMipmap(gl.TEXTURE_2D)};
  put(img);if(gl.getError())return null;const u=n=>gl.getUniformLocation(P,n),uc=u('c'),uR=u('R'),ue=u('ce'),up=u('px');
  return {put,draw(R,rot,d){gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(uc,cv.width/2,cv.height/2);gl.uniform1f(uR,R*d);gl.uniform1f(up,d);gl.uniform2f(ue,-rot[0]*RAD,-rot[1]*RAD);gl.drawArrays(gl.TRIANGLES,0,3)},
    free(){const x=gl.getExtension('WEBGL_lose_context');if(x)x.loseContext()}}}
const BELT={type:'MultiPolygon',coordinates:[-180,-90,0,90].map(o=>{const r=[];for(let x=0;x<=90;x+=5)r.push([o+x,23.4]);for(let x=90;x>=0;x-=5)r.push([o+x,-23.4]);r.push(r[0]);return [r]})};
function mount(stage,o){
  let gw=null,ph=null;if(o.img){gw=document.createElement('canvas');gw.className='cgw';gw.setAttribute('aria-hidden','true');try{ph=photo(gw,o.img)}catch(_){}if(ph){stage.appendChild(gw);gw.addEventListener('webglcontextlost',()=>{ph=null;gw.remove();kick()})}}
  const cv=document.createElement('canvas');cv.className='cgl';cv.setAttribute('role','img');cv.setAttribute('aria-label',o.label);stage.appendChild(cv);
  const g=cv.getContext('2d');if(!g){cv.remove();return null}
  const tip=document.createElement('div');tip.className='cgt';tip.hidden=true;stage.appendChild(tip);
  const L=o.list.map(c=>({...c,f:GEO.c[c.id],at:GEO.p[c.id]})),by=Object.fromEntries(L.map(c=>[c.id,c]));
  let W=0,H=0,R=0,rot=[28,14],z=1,vel=0,st={mode:'c',ids:[],kind:'a'},lift={},grow=calm()?1:0,fly=null,spin=!calm(),seen=true,raf=0,last=0,drag=null,dead=false,moved=false,hover='',slow=0,dpr=2,D=1;
  const pr=geoOrthographic().clipAngle(90).precision(0),path=geoPath(pr,g),grid=geoGraticule10();
  const end0=()=>{if(dead)return;dead=true;ro.disconnect();io.disconnect();if(ph)ph.free();ph=null};
  const size=()=>{if(!cv.isConnected)return end0();const b=stage.getBoundingClientRect();if(!b.width)return;const d=D=Math.min(dpr,devicePixelRatio||1);W=b.width;H=b.height;cv.width=Math.round(W*d);cv.height=Math.round(H*d);if(ph){gw.width=cv.width;gw.height=cv.height}g.setTransform(d,0,0,d,0,0);R=Math.min(W,H)*.41;kick()};
  const vis=p=>geoDistance(p,[-rot[0],-rot[1]])<Math.PI/2;
  const ang=p=>geoDistance(p,[-rot[0],-rot[1]]);
  const shape=(f,s)=>{pr.scale(s);g.beginPath();path(f)};
  function draw(){
    const s=R*z,cx=W/2,cy=H/2;g.clearRect(0,0,W,H);pr.translate([cx,cy]).rotate([rot[0],rot[1]]).scale(s);
    if(ph)ph.draw(s,rot,D);
    else{const at=g.createRadialGradient(cx,cy,s*.97,cx,cy,s*1.16);at.addColorStop(0,'rgba('+C.glow+',.55)');at.addColorStop(1,'rgba('+C.glow+',0)');g.fillStyle=at;g.beginPath();g.arc(cx,cy,s*1.16,0,7);g.fill();
    const sea=g.createRadialGradient(cx-s*.38,cy-s*.42,s*.05,cx,cy,s);sea.addColorStop(0,C.sea0);sea.addColorStop(.62,C.sea1);sea.addColorStop(1,C.sea2);
    g.beginPath();g.arc(cx,cy,s,0,7);g.fillStyle=sea;g.fill();
    shape(grid,s);g.strokeStyle=C.grid;g.lineWidth=1;g.stroke();
    shape(GEO.land,s);g.fillStyle=C.land;g.fill()}
    shape(BELT,s);g.fillStyle=C.belt;g.fill();shape(TROPICS,s);g.strokeStyle=C.tropic;g.lineWidth=1;g.setLineDash([5,5]);g.stroke();g.setLineDash([]);
    const focusOnly=st.mode!=='c';
    for(const c of L){const on=st.ids.includes(c.id),k=lift[c.id]||0,col=st.mode==='v'?C[st.kind]:C[c.k];
      // страна подсвечена прозрачным цветом и контуром, снимок под ней виден; у выбранной ещё и свечение
      const q=(focusOnly?0:.30)+.24*k;if(!ph&&q<.05){shape(c.f,s);g.fillStyle=C.off;g.fill();continue}
      shape(c.f,s);g.fillStyle=ph?rgba(col,q):col;if(q>.02)g.fill();
      if(k>.02){g.strokeStyle=rgba(col,.38*k);g.lineWidth=7;g.stroke()}
      g.strokeStyle=k>.5?'#FFFFFF':focusOnly?'rgba(255,255,255,.38)':mix(col,'#FFFFFF',.25);g.lineWidth=1+.6*k;g.stroke()}
    // столбики: высота = доля в мировом урожае
    const tops={};const order=L.filter(c=>vis(c.at)).sort((a,b)=>ang(b.at)-ang(a.at));
    for(const c of order){const on=st.ids.includes(c.id),b0=1;pr.scale(s);const a=pr(c.at);let t=a;
      if(st.mode==='c'&&c.p>0){const hh=(.05+Math.sqrt(c.p/38)*.36)*grow;pr.scale(s*(b0+hh));t=pr(c.at);const w=Math.max(3.5,s*.02),col=C[c.k];const dl=Math.hypot(t[0]-a[0],t[1]-a[1])||1,nx=dl<2?1:Math.abs((t[1]-a[1])/dl),ny=dl<2?0:(t[1]<a[1]?1:-1)*(t[0]-a[0])/dl,gr=g.createLinearGradient(a[0]-nx*w/2,a[1]-ny*w/2,a[0]+nx*w/2,a[1]+ny*w/2);gr.addColorStop(0,mix(col,'#FFFFFF',.3));gr.addColorStop(.5,mix(col,'#FFFFFF',.05));gr.addColorStop(1,mix(col,'#1B0D05',.45));
        g.lineCap='round';g.strokeStyle='rgba(30,12,4,.28)';g.lineWidth=w+2;g.beginPath();g.moveTo(...a);g.lineTo(...t);g.stroke();g.strokeStyle=gr;g.lineWidth=w;g.beginPath();g.moveTo(...a);g.lineTo(t[0]+.01,t[1]);g.stroke();
        g.beginPath();g.arc(t[0],t[1],w/2,0,7);g.fillStyle=mix(col,'#FFFFFF',on?.75:.4);g.fill()}
      else if(on){g.beginPath();g.arc(a[0],a[1],3.5,0,7);g.fillStyle='#fff';g.fill();g.strokeStyle='#12233C';g.lineWidth=1.5;g.stroke()}
      tops[c.id]=t}
    // подписи без наложений: сначала выбранные, потом самые крупные
    const used=[[W-64,0,W,166],[0,H-64,170,H]];g.textAlign='center';g.textBaseline='alphabetic';g.lineJoin='round';
    order.filter(c=>st.mode==='c'||st.ids.includes(c.id)).sort((a,b)=>(st.ids.includes(b.id)-st.ids.includes(a.id))||b.p-a.p).forEach(c=>{const on=st.ids.includes(c.id);if(ang(c.at)>1.35)return;g.font=(on?'700 14px':'500 12px')+' Inter,"Noto Sans Armenian",sans-serif';const w=g.measureText(c.name).width,[x,y]=tops[c.id];
      const spots=[[x,y-11],[x+w/2+10,y+4],[x-w/2-10,y+4],[x,y+20]];for(const [tx,ty] of spots){const b=[tx-w/2-3,ty-13,tx+w/2+3,ty+5];if(b[0]<2||b[2]>W-2||b[1]<2||b[3]>H-2)continue;if(used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1]))continue;used.push(b);g.strokeStyle=C.halo;g.lineWidth=4;g.strokeText(c.name,tx,ty);g.fillStyle=C.ink;g.fillText(c.name,tx,ty);break}});
    pr.scale(s)}
  function tick(t){raf=0;if(dead)return;if(!cv.isConnected){end0();return}
    const raw=last?t-last:0;
    // сам по себе шар крутится 30 кадров в секунду; на медленном телефоне автоповорот отключается, а чёткость снижается
    if(spin&&!fly&&!drag&&grow>=1&&raw&&raw<28){raf=requestAnimationFrame(tick);return}
    if(raw>70){if(++slow===12&&dpr>1){dpr=1;spin=false;size()}}else if(slow)slow-=.5;
    const dt=Math.min(50,raw);last=t;let busy=false;
    if(fly){const q=Math.min(1,(t-fly.t0)/fly.d),e=q<.5?4*q*q*q:1-Math.pow(-2*q+2,3)/2;rot=[fly.a[0]+(fly.b[0]-fly.a[0])*e,fly.a[1]+(fly.b[1]-fly.a[1])*e];z=fly.z0+(fly.z1-fly.z0)*e-Math.sin(Math.PI*q)*fly.dip;if(q>=1)fly=null;busy=true}
    else if(!drag){if(Math.abs(vel)>.01){rot[0]+=vel*dt;vel*=Math.pow(.994,dt);busy=true}else if(spin){rot[0]+=dt*.006;busy=true}}
    for(const c of L){const to=st.ids.includes(c.id)?1:0,k=lift[c.id]||0;if(Math.abs(to-k)>.01){lift[c.id]=k+(to-k)*Math.min(1,dt*.009);busy=true}else lift[c.id]=to}
    if(grow<1){grow=Math.min(1,grow+dt/900);busy=true}
    draw();if(busy&&seen)raf=requestAnimationFrame(tick);else last=0}
  const kick=()=>{if(!raf&&!dead&&seen)raf=requestAnimationFrame(tick)};
  const goto=(p,z1,tilt)=>{const b=[-p[0],Math.max(-50,Math.min(50,tilt-p[1]))];let d=((b[0]-rot[0])%360+540)%360-180;b[0]=rot[0]+d;vel=0;spin=false;if(calm()){rot=b;z=z1;kick();return}fly={t0:performance.now(),d:500+Math.min(900,Math.abs(d)*8),a:rot.slice(),b,z0:z,z1,dip:Math.abs(d)>60?.12:0};kick()};
  const hit=(x,y)=>{pr.translate([W/2,H/2]).rotate(rot).scale(R*z);let best='',bd=20;for(const c of L){if(!vis(c.at))continue;const q=pr(c.at),d=Math.hypot(q[0]-x,q[1]-y);if(d<bd){bd=d;best=c.id}}if(Math.hypot(x-W/2,y-H/2)<R*z){const ll=pr.invert([x,y]);const f=ll&&L.find(c=>geoContains(c.f,ll));if(f)return f.id}return best};
  const xy=e=>{const b=cv.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
  cv.addEventListener('pointerdown',e=>{const p=xy(e);drag={x:p[0],y:p[1],r:rot.slice(),t:e.timeStamp,lx:p[0]};moved=false;vel=0;fly=null;spin=false;try{cv.setPointerCapture(e.pointerId)}catch(_){}});
  cv.addEventListener('pointermove',e=>{const [x,y]=xy(e);if(drag){if(Math.hypot(x-drag.x,y-drag.y)>5)moved=true;if(moved){const k=57.3/(R*z);rot=[drag.r[0]+(x-drag.x)*k,Math.max(-60,Math.min(60,drag.r[1]-(y-drag.y)*k))];const dt=Math.max(1,e.timeStamp-drag.t);vel=.7*vel+.3*(x-drag.lx)*k/dt;drag.t=e.timeStamp;drag.lx=x;tip.hidden=true;kick()}return}
    if(e.pointerType!=='mouse')return;const id=hit(x,y);if(id!==hover){hover=id;cv.style.cursor=id?'pointer':'grab'}if(id){tip.textContent=o.tip(id);tip.hidden=false;tip.style.left=Math.min(W-tip.offsetWidth-6,x+14)+'px';tip.style.top=Math.max(4,y-34)+'px'}else tip.hidden=true});
  const end=e=>{if(!drag)return;const was=moved;drag=null;if(e.type==='pointerup'&&!was){vel=0;const id=hit(...xy(e));if(id)o.pick(id)}else if(e.timeStamp&&calm())vel=0;kick()};
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);cv.addEventListener('pointerleave',()=>{tip.hidden=true});
  const ro=new ResizeObserver(size);ro.observe(stage);
  const io=new IntersectionObserver(en=>{seen=en[en.length-1].isIntersecting;last=0;if(seen)kick()});io.observe(stage);
  size();
  return {show(v){[gw,cv].forEach(e=>{if(e)e.style.display=v?'':'none'})},sharpen(i){if(ph){ph.put(i);kick()}},photo:!!ph,
    set(n,move){st=n;if(move&&n.ids.length){const P=(n.focus?[n.focus]:n.ids).map(i=>by[i].at);let v=[0,0,0];P.forEach(([a,b])=>{v[0]+=Math.cos(b*RAD)*Math.cos(a*RAD);v[1]+=Math.cos(b*RAD)*Math.sin(a*RAD);v[2]+=Math.sin(b*RAD)});let m=[Math.atan2(v[1],v[0])/RAD,Math.atan2(v[2],Math.hypot(v[0],v[1]))/RAD],far=Math.max(...P.map(q=>geoDistance(q,m)));if(far>1.1){m=P[0];far=0}goto(m,P.length===1&&far<.1?1.35:far<.35?1.5:1,st.mode==='c'?24:6)}kick()},
    zoom(d){const z1=Math.max(1,Math.min(2.6,z*d));spin=false;fly={t0:performance.now(),d:calm()?1:260,a:rot.slice(),b:rot.slice(),z0:z,z1,dip:0};kick()},
    world(){spin=!calm();fly={t0:performance.now(),d:calm()?1:500,a:rot.slice(),b:[rot[0],14],z0:z,z1:1,dip:0};kick()}}
}
window.COFGLOBE={mount};
