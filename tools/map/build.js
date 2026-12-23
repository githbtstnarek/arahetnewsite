// Собирает js/coffee-map.js (карта стран на странице «Блог о кофе»). Нужны npm-пакеты: esbuild d3-geo@3 topojson-client@3 topojson-simplify@3 world-atlas@2 (NODE_PATH=…/node_modules).
// Список стран берётся из const CMC в js/app.js: добавили страну там, запустите сборку.
const fs=require('fs'),path=require('path'),topo=require('topojson-client'),simp=require('topojson-simplify'),es=require('esbuild'),{geoMercator,geoPath,geoArea}=require('d3-geo');
const root=path.join(__dirname,'../..');
// упрощаем всю топологию сразу, чтобы соседние границы совпадали
const w0=JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-50m.json'))),w=simp.simplify(simp.presimplify(w0),.006);
// точка внутри страны там, где центр контура попадает к соседям
const AT={'704':[108.2,13.6]};
const m=fs.readFileSync(path.join(root,'js/app.js'),'utf8').match(/const CMC=(\[\[[\s\S]*?\]\]);/);
const ids=eval(m[1]).map(c=>c[0]),all=w.objects.countries.geometries;
const pr=geoMercator().scale(1000/(2*Math.PI)).translate([500,280]).precision(.3);
const polys=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates,area=c=>geoArea({type:'Polygon',coordinates:c});
const draw=(cs,dg)=>geoPath(pr).digits(dg)({type:'MultiPolygon',coordinates:cs});
const HAW=c=>c[0][0][0]<-154&&c[0][0][0]>-161&&c[0][0][1]<23;
const out={},rest=[];
for(const id of ids){const gs=all.filter(x=>x.id===id);if(!gs.length)throw new Error('нет контура '+id);
 const get=t=>t.objects.countries.geometries.filter(x=>x.id===id).flatMap(g=>polys(topo.feature(t,g).geometry)).filter(c=>c[0]&&c[0].length>3);
 let cs=get(w0).reduce((s,c)=>s+area(c),0)<.002?get(w0):get(w);if(id==='840')cs=cs.filter(HAW);
 cs.sort((a,b)=>area(b)-area(a));const big=area(cs[0]);cs=cs.filter(c=>area(c)>big*.002);
 // рамка и точка: по самому крупному куску, у островных государств по всем заметным
 const main=geoPath(pr),bx=main.bounds({type:'MultiPolygon',coordinates:cs.filter(c=>area(c)>big*.12)}),[x,y]=AT[id]?pr(AT[id]):main.centroid({type:'Polygon',coordinates:cs[0]});
 out[id]={d:draw(cs,big>.002?1:2),b:[...bx[0],...bx[1]].map(v=>+v.toFixed(1)),x:+x.toFixed(1),y:+y.toFixed(1)}}
const land=topo.merge(w,all.filter(x=>x.id!=='010'&&(!ids.includes(x.id)||x.id==='840')));
const land2=polys(land).filter(c=>c[0]&&c[0].length>3&&area(c)>.00003&&!HAW(c));
const data={land:draw(land2,1),c:out};
es.build({entryPoints:[path.join(__dirname,'map.src.js')],bundle:true,minify:true,target:'es2019',outfile:path.join(root,'js/coffee-map.js'),
 banner:{js:'/* Карта стран, где растёт кофе. Исходник: tools/map/. Контуры: Natural Earth. */'},
 plugins:[{name:'d',setup(b){b.onResolve({filter:/^map-data$/},()=>({path:'d',namespace:'d'}));b.onLoad({filter:/.*/,namespace:'d'},()=>({contents:JSON.stringify(data),loader:'json'}))}}]}).then(()=>console.log('ok',ids.length,fs.statSync(path.join(root,'js/coffee-map.js')).size));
