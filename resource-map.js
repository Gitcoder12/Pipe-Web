/* Minimal source-backed resource points; map-first and intentionally quiet. */
(() => {
"use strict";
const categories={
energy:{label:"Energy",selectors:['node["power"~"plant|substation|generator"]({bbox});','way["power"~"plant|substation|generator"]({bbox});']},
water:{label:"Water",selectors:['node["man_made"~"reservoir_covered|water_works|water_tower"]({bbox});','way["man_made"~"reservoir_covered|water_works|water_tower"]({bbox});']},
transport:{label:"Transport",selectors:['node["railway"~"station|halt"]({bbox});','node["aeroway"~"aerodrome|terminal"]({bbox});','node["amenity"="ferry_terminal"]({bbox});']},
agriculture:{label:"Agriculture",selectors:['node["landuse"~"farmland|orchard|vineyard"]({bbox});','way["landuse"~"farmland|orchard|vineyard"]({bbox});']},
industry:{label:"Industry",selectors:['node["landuse"="industrial"]({bbox});','way["landuse"="industrial"]({bbox});']}
};
let map=null,layer=null,active="energy",request=null,timer=null,pollTimer=null;
const status=message=>{const el=document.getElementById("resourceMapStatus");if(el)el.textContent=message;};
function init(){if(!window.L||!window.pipeWebMap)return false;if(map)return true;map=window.pipeWebMap;layer=L.layerGroup().addTo(map);refresh();map.on("moveend",schedule);if(pollTimer===null)pollTimer=window.setInterval(()=>{if(!document.hidden)refresh();},120000);return true;}
function schedule(){clearTimeout(timer);timer=setTimeout(refresh,900);}
async function refresh(){
if(!map)return;
if(map.getZoom()<7){status("Zoom in to view mapped resource points.");layer.clearLayers();return;}
const b=map.getBounds();if(b.getNorth()-b.getSouth()>4||b.getEast()-b.getWest()>4){status("Zoom further in for a bounded resource query.");layer.clearLayers();return;}
if(request)request.abort();const controller=new AbortController();request=controller;
const bbox=[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].join(","),spec=categories[active];
const query='[out:json][timeout:20];('+spec.selectors.map(s=>s.replaceAll("{bbox}",bbox)).join("")+');out center tags 200;';
status("Loading "+spec.label+" points from OpenStreetMap…");
try{
const response=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});
if(!response.ok)throw new Error("Overpass HTTP "+response.status);
const payload=await response.json();if(request!==controller)return;layer.clearLayers();
const rows=(payload.elements||[]).filter(row=>Number.isFinite(row.lat??row.center?.lat)&&Number.isFinite(row.lon??row.center?.lon));
rows.forEach(row=>{
const lat=row.lat??row.center.lat,lon=row.lon??row.center.lon,tags=row.tags||{},name=typeof tags.name==="string"?tags.name:"Unnamed mapped feature";
const marker=L.circleMarker([lat,lon],{radius:5,weight:1,color:"#f5f7fa",fillColor:"#397a91",fillOpacity:.9});
const safe=name.replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
marker.bindPopup("<strong>"+safe+"</strong><br>"+spec.label+"<br>Source: OpenStreetMap").addTo(layer);
});
status(rows.length+" mapped "+spec.label.toLowerCase()+" points · OpenStreetMap");
}catch(error){if(request!==controller)return;if(error.name!=="AbortError")status("Resource source unavailable · "+error.message);}
finally{if(request===controller)request=null;}
}
document.addEventListener("click",event=>{const button=event.target.closest("[data-resource-category]");if(!button)return;active=button.dataset.resourceCategory;document.querySelectorAll("[data-resource-category]").forEach(item=>item.setAttribute("aria-pressed",String(item===button)));refresh();});
if(window.pipeWebMap)init();else window.addEventListener("pipeweb:map-ready",init,{once:true});
})();
