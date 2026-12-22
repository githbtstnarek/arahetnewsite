// Собирает js/coffee-globe.js. Один раз: npm i --no-save esbuild d3-geo@3 topojson-client@3 world-atlas@2 (или NODE_PATH).
const fs=require('fs'),path=require('path'),topo=require('topojson-client'),{geoCentroid}=require('d3-geo'),es=require('esbuild');
const w=JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-110m.json')));
const C={br:'076',vn:'704',co:'170',et:'231',id:'360',ug:'800',in:'356',hn:'340',pe:'604',mx:'484',gt:'320',ni:'558',cn:'156',cr:'188',ke:'404',pa:'591'};
// у больших стран точка стоит там, где на самом деле растёт кофе
const AT={br:[-46,-19],cn:[101,24],mx:[-94,17.5],id:[104,-3],in:[76,13],vn:[108,12.7],et:[38,7.5],pe:[-76,-9.5]};
const r=x=>Array.isArray(x)?x.map(r):Math.round(x*10)/10,g=o=>({type:o.type,coordinates:r(o.coordinates)});
const all=w.objects.countries.geometries,ids=Object.values(C),c={},p={};
for(const k in C){const f=topo.feature(w,all.find(x=>x.id===C[k]));c[k]=g(f.geometry);p[k]=AT[k]||r(geoCentroid(f))}
const data={land:g(topo.merge(w,all.filter(x=>!ids.includes(x.id)))),c,p};
es.build({entryPoints:[path.join(__dirname,'globe.src.js')],bundle:true,minify:true,target:'es2019',outfile:path.join(__dirname,'../../js/coffee-globe.js'),nodePaths:(process.env.NODE_PATH||'').split(':').filter(Boolean),
 banner:{js:'/* Кофейный глобус. Исходник: tools/globe/. d3-geo (ISC, Mike Bostock), контуры Natural Earth. */'},
 plugins:[{name:'d',setup(b){b.onResolve({filter:/^globe-data$/},()=>({path:'d',namespace:'d'}));b.onLoad({filter:/.*/,namespace:'d'},()=>({contents:JSON.stringify(data),loader:'json'}))}}]}).then(()=>console.log('ok',fs.statSync(path.join(__dirname,'../../js/coffee-globe.js')).size));
