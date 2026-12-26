/* Civilian infrastructure coverage-gap analyser for user-supplied GeoJSON. */
(() => {
"use strict";
const rad=x=>x*Math.PI/180;
function distance(a,b){const R=6371,dLat=rad(b[1]-a[1]),dLon=rad(b[0]-a[0]),q=Math.sin(dLat/2)**2+Math.cos(rad(a[1]))*Math.cos(rad(b[1]))*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(q)));}
function key(p){return p.map(v=>Number(v).toFixed(5)).join(",");}
function linesOf(g){if(g.type==="LineString")return [g.coordinates];if(g.type==="MultiLineString")return g.coordinates;if(g.type==="GeometryCollection")return g.geometries.flatMap(linesOf);return [];}
function pointsOf(g){if(g.type==="Point")return [g.coordinates];if(g.type==="MultiPoint")return g.coordinates;if(g.type==="GeometryCollection")return g.geometries.flatMap(pointsOf);return [];}
function run(data,threshold){
const features=data.type==="FeatureCollection"?data.features:data.type==="Feature"?[data]:[];
const edges=[],nodes=new Map(),demands=[],sources=[];
const addNode=p=>{const k=key(p);if(!nodes.has(k))nodes.set(k,{key:k,coord:p,links:[]});return nodes.get(k);};
features.forEach(f=>{if(!f.geometry)return;const props=f.properties||{},role=String(props.role||props.type||"").toLowerCase();
linesOf(f.geometry).forEach(line=>{for(let i=1;i<line.length;i++){const a=addNode(line[i-1]),b=addNode(line[i]);a.links.push(b.key);b.links.push(a.key);edges.push([a.key,b.key]);}});
pointsOf(f.geometry).forEach(p=>{const item={name:String(props.name||props.id||"Unnamed location"),coord:p};if(/demand|consumer|destination|settlement|facility/.test(role))demands.push(item);if(/source|supply|origin|producer/.test(role))sources.push(item);});
});
if(!edges.length)throw new Error("No LineString or MultiLineString network features found. Add public road, rail, pipeline or fibre line features.");
const seen=new Set(),components=[];
nodes.forEach(n=>{if(seen.has(n.key))return;const stack=[n.key],group=[];seen.add(n.key);while(stack.length){const k=stack.pop();group.push(k);nodes.get(k).links.forEach(next=>{if(!seen.has(next)){seen.add(next);stack.push(next);}});}components.push(group);});
const nearest=(p,list)=>list.reduce((best,x)=>{const d=distance(p,x.coord);return d<best.distance?{item:x,distance:d}:best;},{item:null,distance:Infinity});
const gaps=demands.map(d=>{const n=nearest(d.coord,[...nodes.values()].map(x=>({name:x.key,coord:x.coord})));return {...d,distance:n.distance,nearest:n.item?.name};}).filter(x=>x.distance>threshold).sort((a,b)=>b.distance-a.distance);
const isolated=components.filter(c=>c.length<2).length;
return {features:features.length,edges:edges.length,nodes:nodes.size,components:components.length,isolated,gaps,demands:demands.length,sources:sources.length,threshold};
}
if(typeof module!=="undefined"&&module.exports)module.exports={distance,run};
if(typeof document==="undefined")return;
const root=document.getElementById("route-gaps");if(!root)return;
const $=id=>root.querySelector("#"+id);
let analysis=null;
function show(result){
analysis=result;
$("gapStats").innerHTML=[["NETWORK NODES",result.nodes],["NETWORK SEGMENTS",result.edges],["CONNECTED COMPONENTS",result.components],["UNSERVED DEMAND POINTS",result.gaps.length]].map(x=>'<div class="gap-stat"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join("");
$("gapRows").innerHTML=result.gaps.length?result.gaps.map((x,i)=>'<article class="gap-row"><span>'+String(i+1).padStart(2,"0")+'</span><div><strong>'+escapeHtml(x.name)+'</strong><small>Nearest network node: '+escapeHtml(x.nearest||"Unknown")+'</small></div><b>'+x.distance.toFixed(1)+' km</b></article>').join(""):'<p class="gap-empty">No demand points exceed the selected distance threshold in this dataset.</p>';
$("gapStatus").textContent="ANALYSIS COMPLETE · "+result.features+" FEATURES";
$("gapExport").disabled=false;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("gapFile").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());const result=run(data,Number($("gapThreshold").value));show(result);}catch(err){$("gapStatus").textContent="ERROR · "+err.message;$("gapStats").innerHTML="";$("gapRows").innerHTML="";$("gapExport").disabled=true;}});
$("gapThreshold").addEventListener("change",()=>{if(!analysis)return;try{const file=$("gapFile").files?.[0];if(file)file.text().then(t=>show(run(JSON.parse(t),Number($("gapThreshold").value))));}catch(e){$("gapStatus").textContent=e.message;}});
$("gapExport").addEventListener("click",()=>{if(!analysis)return;const rows=[["Demand location","Latitude","Longitude","Nearest network node","Distance km"],...analysis.gaps.map(x=>[x.name,x.coord[1],x.coord[0],x.nearest,x.distance.toFixed(2)])];const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));const a=document.createElement("a");a.href=url;a.download="pipeweb-coverage-gaps.csv";a.click();URL.revokeObjectURL(url);});
})();