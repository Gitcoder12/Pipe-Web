/* Pipe-Web World Engine — lightweight strategy-map view. Scenario figures are illustrative, never telemetry. */
(() => {
"use strict";
const root=document.getElementById("worldEngine");if(!root)return;
const $=id=>root.querySelector("#"+id);
const NS="http://www.w3.org/2000/svg";
const palette={power:"#e8a34d",water:"#62b7cf",transport:"#b7a7e5",compute:"#d9d7c7",all:"#d8b27b"};
const nodes=[
{id:"north",name:"Northern energy hub",type:"power",x:175,y:116,role:"Generation",supply:"420 MW",demand:"280 MW",status:"estimated",detail:"Illustrative generation cluster; connect verified plant and grid data to measure supply."},
{id:"west",name:"Western logistics",type:"transport",x:365,y:218,role:"Transport interchange",supply:"—",demand:"—",status:"unknown",detail:"Road and rail interchange. Import public network geometry to map real corridors."},
{id:"central",name:"Central industrial zone",type:"compute",x:565,y:155,role:"Compute & industry",supply:"65 MW",demand:"100 MW",status:"estimated",detail:"Illustrative industrial demand node. Example shortfall is 35 MW, not a live measurement."},
{id:"south",name:"Southern water works",type:"water",x:390,y:390,role:"Water treatment",supply:"72 ML/day",demand:"58 ML/day",status:"estimated",detail:"Illustrative water production and demand balance. No real utility telemetry is connected."},
{id:"east",name:"Eastern demand district",type:"compute",x:760,y:310,role:"Population & services",supply:"—",demand:"—",status:"unknown",detail:"Demand location awaiting a verified source dataset."},
{id:"storage",name:"Regional storage",type:"power",x:600,y:390,role:"Storage",supply:"120 MWh",demand:"—",status:"estimated",detail:"Illustrative storage capacity. State of charge and dispatch are not connected."}
];
const edges=[
{a:"north",b:"west",type:"power",label:"Grid corridor",capacity:"500 MW",util:62,status:"estimated"},
{a:"west",b:"central",type:"transport",label:"Freight corridor",capacity:"Unknown",util:null,status:"unknown"},
{a:"central",b:"east",type:"compute",label:"Digital backbone",capacity:"Unknown",util:null,status:"unknown"},
{a:"south",b:"west",type:"water",label:"Water transfer",capacity:"90 ML/day",util:71,status:"estimated"},
{a:"south",b:"storage",type:"transport",label:"Service road",capacity:"Unknown",util:null,status:"unknown"},
{a:"storage",b:"central",type:"power",label:"Distribution link",capacity:"160 MW",util:78,status:"estimated"},
{a:"west",b:"east",type:"transport",label:"Regional route",capacity:"Unknown",util:null,status:"unknown"}
];
let active="all",selected="central",paused=false;
const svg=el("svg",{viewBox:"0 0 900 520",role:"img","aria-label":"Schematic resource network map with production, transport, storage and demand nodes"});
$("worldMap").appendChild(svg);
function el(tag,attrs={},parent){const n=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(parent)parent.appendChild(n);return n;}
function html(tag,attrs={},parent){const n=document.createElement(tag);Object.entries(attrs).forEach(([k,v])=>{if(k==="className")n.className=v;else if(k==="text")n.textContent=v;else n.setAttribute(k,v);});if(parent)parent.appendChild(n);return n;}
function visible(item){return active==="all"||item.type===active;}
function draw(){
svg.replaceChildren();
const defs=el("defs",{},svg),grad=el("radialGradient",{id:"worldGlow"},defs);el("stop",{offset:"0%","stop-color":"#c88748","stop-opacity":".18"},grad);el("stop",{offset:"100%","stop-color":"#c88748","stop-opacity":"0"},grad);
el("rect",{x:0,y:0,width:900,height:520,fill:"#10191c"},svg);
el("rect",{x:0,y:0,width:900,height:520,fill:"url(#worldGlow)"},svg);
for(let x=20;x<900;x+=40)el("path",{d:`M${x} 0V520`,stroke:"#9fb6b0","stroke-opacity":".055","stroke-width":1},svg);
for(let y=20;y<520;y+=40)el("path",{d:`M0 ${y}H900`,stroke:"#9fb6b0","stroke-opacity":".055","stroke-width":1},svg);
const land="M55 125 L150 55 260 75 315 145 285 225 355 270 320 355 235 440 120 395 75 300 35 215Z";
el("path",{d:land,fill:"#34413d","fill-opacity":".58",stroke:"#8c9d8e","stroke-opacity":".32","stroke-width":2},svg);
el("path",{d:"M420 50 L560 35 690 85 810 65 865 165 815 250 855 350 760 450 650 475 560 410 480 345 450 245Z",fill:"#293a39","fill-opacity":".55",stroke:"#8c9d8e","stroke-opacity":".32","stroke-width":2},svg);
["M90 165Q200 105 300 190T390 340","M470 100Q600 35 780 130T830 360","M120 330Q220 260 320 340","M500 350Q620 270 790 360"].forEach(d=>el("path",{d,fill:"none",stroke:"#c4c7a2","stroke-opacity":".15","stroke-width":2,"stroke-dasharray":"3 9"},svg));
edges.filter(visible).forEach((e,i)=>{const a=nodes.find(n=>n.id===e.a),b=nodes.find(n=>n.id===e.b);if(!a||!b)return;const c=palette[e.type];const path=el("path",{d:`M${a.x} ${a.y} Q${(a.x+b.x)/2} ${(a.y+b.y)/2-25} ${b.x} ${b.y}`,fill:"none",stroke:c,"stroke-width":e.util?3+e.util/55:2,"stroke-opacity":e.status==="unknown"?.35:.78,"stroke-dasharray":e.status==="unknown"?"5 8":"none","class":"world-route","data-edge":i},svg);if(e.status!=="unknown"&&!paused){el("circle",{r:3.5,fill:c,class:"world-particle"},svg).appendChild(el("animateMotion",{dur:(5+i%3)+"s",repeatCount:"indefinite",path:path.getAttribute("d")},null));}});
nodes.filter(visible).forEach(n=>{const g=el("g",{class:"world-node"+(n.id===selected?" selected":""),tabindex:"0",role:"button","aria-label":n.name,"data-node":n.id},svg);el("circle",{cx:n.x,cy:n.y,r:35,fill:palette[n.type],"fill-opacity":".08",stroke:palette[n.type],"stroke-opacity":".22"},g);el("circle",{cx:n.x,cy:n.y,r:23,fill:"#182426",stroke:palette[n.type],"stroke-width":2},g);el("circle",{cx:n.x,cy:n.y,r:5,fill:palette[n.type]},g);el("text",{x:n.x,y:n.y+49,"text-anchor":"middle",fill:"#e5e5d8","font-size":12,"font-family":"Arial"},g).textContent=n.name;g.addEventListener("click",()=>select(n.id));g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(n.id);}});});
el("text",{x:24,y:28,fill:"#c5d0c5","font-size":10,"letter-spacing":2},svg).textContent="SCHEMATIC REGION / NOT TO SCALE";
el("text",{x:24,y:496,fill:"#92a49e","font-size":10},svg).textContent="ILLUSTRATIVE SCENARIO · REPLACE WITH VERIFIED GEOSPATIAL DATA";
}
function select(id){selected=id;const n=nodes.find(x=>x.id===id);if(!n)return;root.querySelectorAll(".world-node").forEach(x=>x.classList.toggle("selected",x.dataset.node===id));if($("worldSelectedName"))$("worldSelectedName").textContent=n.name;if($("worldSelectedRole"))$("worldSelectedRole").textContent=n.role;if($("worldSelectedSupply"))$("worldSelectedSupply").textContent=n.supply;if($("worldSelectedDemand"))$("worldSelectedDemand").textContent=n.demand;if($("worldSelectedStatus"))$("worldSelectedStatus").textContent=n.status.toUpperCase();if($("worldSelectedDetail"))$("worldSelectedDetail").textContent=n.detail;const linked=edges.filter(e=>e.a===id||e.b===id);if($("worldSelectedRoutes"))$("worldSelectedRoutes").innerHTML=linked.length?linked.map(e=>'<div class="world-route-row"><span>'+e.label+'</span><b>'+e.capacity+'</b><small>'+e.status.toUpperCase()+(e.util===null?"":" · "+e.util+"% utilization")+'</small></div>').join(""):'<p>No connected routes in this scenario.</p>';}
root.querySelectorAll("[data-world-layer]").forEach(b=>b.addEventListener("click",()=>{active=b.dataset.worldLayer;root.querySelectorAll("[data-world-layer]").forEach(x=>x.classList.toggle("active",x===b));draw();select(selected);}));
$("worldPause").addEventListener("click",()=>{paused=!paused;$("worldPause").textContent=paused?"RESUME FLOW":"PAUSE FLOW";draw();select(selected);});
$("worldReset").addEventListener("click",()=>{active="all";paused=false;root.querySelectorAll("[data-world-layer]").forEach(x=>x.classList.toggle("active",x.dataset.worldLayer==="all"));$("worldPause").textContent="PAUSE FLOW";draw();select("central");});
draw();select(selected);
})();