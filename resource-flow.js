/* Resource flow overlay. Imported telemetry is user-supplied; bundled demo data is explicitly simulated. */
(() => {
"use strict";
const map = () => window.pipeWebMap || null;
const COLORS = {energy:"#e6a23c",water:"#36a9c8",transport:"#9a8bd2",digital:"#70b88a",other:"#aab5bd"};
const DEMO = {
  type:"FeatureCollection",
  features:[
    {type:"Feature",properties:{id:"demo-energy-01",name:"Demo energy transfer",resource:"energy",status:"active",value:120,unit:"MW",source:"Pipe-Web simulated fixture",observed_at:"SIMULATED — NOT TELEMETRY"},geometry:{type:"LineString",coordinates:[[78.40,17.45],[78.58,17.42],[78.78,17.36],[78.96,17.31]]}},
    {type:"Feature",properties:{id:"demo-water-02",name:"Demo water transfer",resource:"water",status:"active",value:18,unit:"ML/day",source:"Pipe-Web simulated fixture",observed_at:"SIMULATED — NOT TELEMETRY"},geometry:{type:"LineString",coordinates:[[78.30,17.28],[78.48,17.20],[78.67,17.13],[78.86,17.08]]}},
    {type:"Feature",properties:{id:"demo-grid-03",name:"Demo distribution link",resource:"energy",status:"stopped",value:0,unit:"MW",source:"Pipe-Web simulated fixture",observed_at:"SIMULATED — NOT TELEMETRY"},geometry:{type:"LineString",coordinates:[[78.52,17.55],[78.67,17.50],[78.82,17.45]]}}
  ]
};
let layer=null,flows=[],raf=0,running=true,panel=null,mode="demo";
const $=id=>panel&&panel.querySelector("#"+id);
function validFeature(feature,index){
  if(!feature||feature.type!=="Feature"||!feature.geometry||feature.geometry.type!=="LineString"||!Array.isArray(feature.geometry.coordinates))return null;
  const coordinates=feature.geometry.coordinates.filter(pair=>Array.isArray(pair)&&pair.length>=2&&Number.isFinite(pair[0])&&Number.isFinite(pair[1])&&Math.abs(pair[0])<=180&&Math.abs(pair[1])<=90);
  if(coordinates.length<2)return null;
  const p=feature.properties&&typeof feature.properties==="object"?feature.properties:{};
  const status=String(p.status||"").toLowerCase();
  if(!["active","stopped"].includes(status))return null;
  const resource=String(p.resource||"other").toLowerCase();
  const value=Number(p.value);
  return {id:String(p.id||"flow-"+index),name:String(p.name||"Unnamed resource flow"),resource,status,value:Number.isFinite(value)?value:null,unit:String(p.unit||""),source:String(p.source||"Unspecified source"),observed_at:String(p.observed_at||"Not supplied"),coordinates};
}
function popupFor(flow){
  const box=document.createElement("div");
  const title=document.createElement("strong");title.textContent=flow.name;box.appendChild(title);
  [flow.resource.toUpperCase()+" · "+flow.status.toUpperCase(),flow.value===null?"Value: not supplied":"Value: "+flow.value+" "+flow.unit,"Source: "+flow.source,"Observed: "+flow.observed_at].forEach(line=>{const p=document.createElement("div");p.textContent=line;box.appendChild(p);});
  return box;
}
function makePanel(){
  if(panel)return;
  const host=map()?.getContainer();if(!host)return;
  panel=document.createElement("section");panel.id="pipeResourceFlowPanel";panel.setAttribute("aria-label","Resource flow status");
  panel.innerHTML='<header><strong>RESOURCE FLOWS</strong><span id="pipeFlowMode">SIMULATED DEMO</span></header><div class="pipe-flow-actions"><button id="pipeFlowDemo" type="button">DEMO</button><label class="pipe-flow-upload">IMPORT GEOJSON<input id="pipeFlowFile" type="file" accept=".geojson,.json,application/geo+json,application/json"></label><button id="pipeFlowToggle" type="button">PAUSE</button></div><div class="pipe-flow-counts"><span id="pipeFlowActive">0 ACTIVE</span><span id="pipeFlowStopped">0 STOPPED</span></div><div id="pipeFlowStatus" role="status">Load the simulated example or import a telemetry GeoJSON.</div><small>Animated movement is a visualization. Only imported source data can represent measured flows.</small>';
  host.appendChild(panel);
  $("pipeFlowDemo").addEventListener("click",()=>loadData(DEMO,"demo"));
  $("pipeFlowToggle").addEventListener("click",()=>{running=!running;$("pipeFlowToggle").textContent=running?"PAUSE":"RESUME";if(running)animate();else cancelAnimationFrame(raf);});
  $("pipeFlowFile").addEventListener("change",async event=>{
    const file=event.target.files&&event.target.files[0];if(!file)return;
    try{const payload=JSON.parse(await file.text());loadData(payload,"imported");}
    catch(error){setStatus("Could not read GeoJSON: "+error.message);}
    event.target.value="";
  });
}
function setStatus(message){if($("pipeFlowStatus"))$("pipeFlowStatus").textContent=message;}
function clear(){if(layer&&map())map().removeLayer(layer);layer=null;flows=[];cancelAnimationFrame(raf);}
function loadData(payload,nextMode){
  if(!payload||payload.type!=="FeatureCollection"||!Array.isArray(payload.features)){setStatus("Expected a GeoJSON FeatureCollection.");return;}
  const parsed=payload.features.map(validFeature).filter(Boolean);
  if(!parsed.length){setStatus("No valid LineString flows. Each feature needs status=active or stopped and at least two coordinates.");return;}
  clear();mode=nextMode;layer=L.layerGroup().addTo(map());
  parsed.forEach(flow=>{
    const latlngs=flow.coordinates.map(pair=>[pair[1],pair[0]]);
    const active=flow.status==="active",color=active?(COLORS[flow.resource]||COLORS.other):"#d66b63";
    const line=L.polyline(latlngs,{color,weight:active?4:3,opacity:active?.9:.7,dashArray:active?"9 8":"4 8",lineCap:"round"}).addTo(layer);
    line.bindPopup(popupFor(flow));
    if(active){
      const marker=L.circleMarker(latlngs[0],{radius:5,color:"#fff",weight:1.5,fillColor:color,fillOpacity:1}).addTo(layer);
      flows.push({marker,latlngs,progress:0,duration:9000+Math.min(12000,latlngs.length*1500)});
    }else{
      L.circleMarker(latlngs[latlngs.length-1],{radius:6,color:"#fff",weight:1.5,fillColor:color,fillOpacity:1}).bindTooltip("STOPPED").addTo(layer);
    }
  });
  const active=parsed.filter(f=>f.status==="active").length,stopped=parsed.length-active;
  const allPoints=parsed.flatMap(flow=>flow.coordinates.map(pair=>[pair[1],pair[0]]));
  if(allPoints.length>1)map().fitBounds(L.latLngBounds(allPoints).pad(0.2),{maxZoom:8});
  $("pipeFlowActive").textContent=active+" ACTIVE";$("pipeFlowStopped").textContent=stopped+" STOPPED";
  $("pipeFlowMode").textContent=mode==="demo"?"SIMULATED DEMO":"IMPORTED DATA";
  setStatus(mode==="demo"?"Demo scenario only · not real utility telemetry":parsed.length+" imported flow records · source and timestamps shown per route");
  if(running)animate();
}
function pointAt(flow,progress){
  const lengths=[];let total=0;
  for(let i=1;i<flow.latlngs.length;i++){const length=L.latLng(flow.latlngs[i-1]).distanceTo(L.latLng(flow.latlngs[i]));lengths.push(length);total+=length;}
  let remaining=(progress%1)*total;
  for(let i=0;i<lengths.length;i++){
    if(remaining<=lengths[i]||i===lengths.length-1){const t=lengths[i]?remaining/lengths[i]:0,a=flow.latlngs[i],b=flow.latlngs[i+1];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];}
    remaining-=lengths[i];
  }
  return flow.latlngs[0];
}
let lastFrame=0;
function animate(timestamp=0){
  cancelAnimationFrame(raf);if(!running||!flows.length)return;
  const delta=lastFrame?Math.min(64,timestamp-lastFrame):16;lastFrame=timestamp;
  flows.forEach(flow=>{flow.progress=(flow.progress+delta/flow.duration)%1;flow.marker.setLatLng(pointAt(flow,flow.progress));});
  raf=requestAnimationFrame(animate);
}
function init(){if(!map())return;makePanel();if(panel&&!layer)loadData(DEMO,"demo");}
window.addEventListener("pipeweb:map-ready",init);
if(map())init();
})();
