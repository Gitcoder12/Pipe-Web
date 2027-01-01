/* Pipe-Web flow-first map. Corridor classes are illustrative until measured datasets are connected. */
(() => {
"use strict";
const $=id=>document.getElementById(id);
const state={map:null,layer:null,ribbonLayers:[],ribbonRenderer:null,toastTimer:null};
const OSM_MIN_ZOOM=7;
const makeRoute=(name,kind,points,labels=[])=>({name,kind,points,labels});
const corridors={
sea:{label:"SEA ROUTES",legend:"Sea corridors (illustrative)",routes:[
makeRoute("Suez–Singapore corridor","fast",[[51.9,4.5],[36,12],[30,32],[12,44],[1.3,103.8],[22.3,114.2],[31.2,121.5]],["Rotterdam","","Suez Canal","","Singapore","Hong Kong","Shanghai"]),
makeRoute("Cape of Good Hope route","slow",[[1.3,103.8],[-6,80],[-20,55],[-29.9,31],[-33.9,18.4]],["Singapore","","","Durban","Cape Town"]),
makeRoute("Panama–Americas corridor","fast",[[40.7,-74],[18,-60],[8.9,-79.5],[34,-118.2]],["New York","","Panama Canal","Los Angeles"]),
makeRoute("South Pacific connection","special",[[31.2,121.5],[20,150],[0,160],[-33.9,151.2]],["Shanghai","","","Sydney"])
]},
road:{label:"ROAD ROUTES",legend:"Road corridors (illustrative)",routes:[
makeRoute("Western Europe corridor","fast",[[51.5,-.1],[48.9,2.35],[50.1,8.7],[52.4,13.4],[52.2,21],[55.8,37.6]],["London","Paris","Frankfurt","Berlin","Warsaw","Moscow"]),
makeRoute("South Asia–Gulf corridor","slow",[[28.6,77.2],[26.9,75.8],[24.9,67],[25.3,55.3],[24.7,46.7]],["Delhi","Jaipur","Karachi","Dubai","Riyadh"]),
makeRoute("North American transcontinental","fast",[[40.7,-74],[41.88,-87.63],[34,-118.2]],["New York","Chicago","Los Angeles"]),
makeRoute("East China corridor","special",[[31.2,121.5],[30.6,104.1],[23.1,113.3],[22.3,114.2]],["Shanghai","Chengdu","Guangzhou","Hong Kong"])
]},
air:{label:"AIR CONNECTIVITY ROUTES",legend:"Air corridors (illustrative)",routes:[
makeRoute("North Atlantic trunk","fast",[[40.7,-74],[51.5,-.1]],["New York","London"]),
makeRoute("Europe–Asia connection","fast",[[51.5,-.1],[48.9,2.35],[28.6,77.2],[1.3,103.8]],["London","Paris","Delhi","Singapore"]),
makeRoute("Transpacific connection","slow",[[34,241.8],[35.7,139.7],[-33.9,151.2]],["Los Angeles","Tokyo","Sydney"]),
makeRoute("South Atlantic connection","special",[[40.7,-74],[-23.6,-46.6],[-33.9,18.4]],["New York","São Paulo","Cape Town"])
]},
rail:{label:"RAIL CONNECTIVITY ROUTES",legend:"Rail corridors (illustrative)",routes:[
makeRoute("Central European rail corridor","fast",[[51.5,-.1],[48.9,2.35],[50.1,8.7],[52.4,13.4],[52.2,21],[55.8,37.6]],["London","Paris","Frankfurt","Berlin","Warsaw","Moscow"]),
makeRoute("South Asian rail corridor","slow",[[28.6,77.2],[26.9,75.8],[24.9,67],[25.3,55.3]],["Delhi","Jaipur","Karachi","Dubai"]),
makeRoute("China east–west rail corridor","special",[[31.2,121.5],[30.6,104.1],[39.9,116.4]],["Shanghai","Chengdu","Beijing"])
]},
pipe:{label:"ENERGY PIPELINE ROUTES",legend:"Pipeline corridors (illustrative)",routes:[
makeRoute("North Sea energy corridor","fast",[[51.9,4.5],[48.9,2.35],[43.3,5.4],[41.39,2.17]],["Rotterdam","Paris","Marseille","Barcelona"]),
makeRoute("Caspian–Mediterranean corridor","slow",[[40.4,49.9],[41,44],[39.9,32.9],[36.8,30.8]],["Baku","Tbilisi","Ankara","Ceyhan"]),
makeRoute("Gulf energy corridor","special",[[25.3,55.3],[24.7,46.7],[29.3,47.9]],["Dubai","Riyadh","Kuwait"])
]},
digital:{label:"DIGITAL BACKBONE ROUTES",legend:"Digital corridors (illustrative)",routes:[
makeRoute("Transatlantic digital corridor","fast",[[38.9,-77.5],[40.7,-74],[51.5,-.1],[52.4,4.9]],["Virginia","New York","London","Amsterdam"]),
makeRoute("Europe–Asia digital corridor","fast",[[51.5,-.1],[43.3,5.4],[19.1,72.9],[1.3,103.8],[22.3,114.2]],["London","Marseille","Mumbai","Singapore","Hong Kong"]),
makeRoute("Africa connectivity corridor","slow",[[6.5,3.4],[-1.3,36.8],[-33.9,18.4]],["Lagos","Nairobi","Cape Town"]),
makeRoute("Americas digital route","special",[[34,-118.2],[-23.6,-46.6],[-34.6,-58.4]],["Los Angeles","São Paulo","Buenos Aires"])
]}
};
const ribbonColors={sea:"#0077b6",road:"#e4572e",air:"#2ecc40",rail:"#008f95",pipe:"#ff8c00",digital:"#9b59b6"};
const routes={
 "#live-flows":"live-flows",
 "#/live-flows":"live-flows",
 "#intelligence":"intelligence",
 "#/intelligence":"intelligence",
 "#route-planner":"route-planner",
 "#/route-planner":"route-planner",
 "#disruption-lab":"disruption-lab",
 "#/disruption-lab":"disruption-lab",
 "#worldEngine":"worldEngine",
 "#/world-engine":"worldEngine",
 "#compute-flow":"compute-flow",
 "#/compute-flow":"compute-flow",
 "#military-data":"military-data",
 "#/military-data":"military-data",
 "#route-gaps":"route-gaps",
 "#/route-gaps":"route-gaps",
 "#/corridors":"intelligence",
 "#/bottlenecks":"intelligence",
 "#/sankey":"live-flows",
 "#/statistics":"flowMetrics"
};
function toast(message){const el=$("landingToast");if(!el)return;el.textContent=message;el.classList.add("show");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove("show"),2600);}
function status(message){const el=$("liveCounts");if(el)el.textContent=message;const pulse=$("feedPulse");if(pulse)pulse.className="feed-pulse is-idle";}
function initMap(){
if(state.map)return true;if(!window.L){status("Map library unavailable · reload after connection");return false;}
const host=$("liveMap");if(!host)return false;host.hidden=false;
try{state.map=L.map(host,{zoomControl:false,worldCopyJump:true,preferCanvas:true,attributionControl:true,minZoom:2,maxZoom:18}).setView([22,15],2);
L.control.zoom({position:"topright"}).addTo(state.map);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{minZoom:2,maxZoom:19,crossOrigin:true,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'}).addTo(state.map);
state.ribbonRenderer=typeof L.svg==="function"?L.svg({padding:.5}).addTo(state.map):null;
requestAnimationFrame(()=>state.map&&state.map.invalidateSize());return true;
}catch(error){console.error("Pipe-Web map initialization failed:",error);status("Map initialization failed");return false;}
}
function isMonochromeMode(){return document.body.classList.contains("bw-monochrome");}
function flowIconSvg(color){
 const stroke=isMonochromeMode()?"#ffffff":color;
 const fill=isMonochromeMode()?"#000000":"#ffffff";
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6.5" fill="'+fill+'" stroke="'+stroke+'" stroke-width="2"/><path d="M12 5 15.8 13l-3.8-1.8L8.2 13z" fill="'+stroke+'"/></svg>';
}
function clearRibbonLayers(){
 state.ribbonLayers.forEach(layer=>{if(state.map&&state.map.hasLayer(layer))state.map.removeLayer(layer);});state.ribbonLayers=[];
}
function unwrapSegment(from,to){
 const aLat=Number(from[0]),aLng=Number(from[1]),bLat=Number(to[0]);
 let bLng=Number(to[1]);
 if(bLng-aLng>180)bLng-=360;
 else if(bLng-aLng<-180)bLng+=360;
 const pairs=[[{lat:aLat,lng:aLng},{lat:bLat,lng:bLng}]];
 if(aLng>180||bLng>180)pairs.push([{lat:aLat,lng:aLng-360},{lat:bLat,lng:bLng-360}]);
 else if(aLng<-180||bLng<-180)pairs.push([{lat:aLat,lng:aLng+360},{lat:bLat,lng:bLng+360}]);
 return pairs;
}
function drawFlowPath(from,to,options){
 const color=isMonochromeMode()?"#ffffff":options.color;
 const reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const css="pipeweb-flow-ribbon pipeweb-flow-ribbon--"+options.mode;
 let lastLayer=null;
 unwrapSegment(from,to).forEach(points=>{
   let layer;
   if(typeof L.bezier==="function"&&state.ribbonRenderer){
     const settings={curve:"arc",deep:5,color,weight:isMonochromeMode()?2.1:2.7,opacity:isMonochromeMode()?.82:.9,dashArray:"8 6",lineCap:"round",lineJoin:"round",className:css,renderer:state.ribbonRenderer};
     if(!reduce){settings.animate=1500;settings.duration=8000;settings.easing="flight";settings.travel=1;settings.loop=true;}
     layer=L.bezier({path:[points],icon:reduce?undefined:{svg:flowIconSvg(color),size:16,rotate:true,scaleWithZoom:false,className:"pipeweb-flow-token"}},settings).addTo(state.map);
     if(layer&&typeof layer.eachLayer==="function")layer.eachLayer(part=>part.bindTooltip(options.label,{sticky:true}));
   }else{
     layer=L.polyline([[points[0].lat,points[0].lng],[points[1].lat,points[1].lng]],{color,weight:isMonochromeMode()?2.1:2.7,opacity:isMonochromeMode()?.82:.9,dashArray:"8 6",className:css}).addTo(state.map);
     layer.bindTooltip(options.label,{sticky:true});
   }
   state.ribbonLayers.push(layer);lastLayer=layer;
 });
 return lastLayer;
}
function drawCorridorRibbons(name){
 clearRibbonLayers();
 const section=corridors[name],color=ribbonColors[name];if(!section||!color)return 0;
 const mono=isMonochromeMode();
 section.routes.forEach(route=>{
   for(let i=1;i<route.points.length;i++){
     drawFlowPath(route.points[i-1],route.points[i],{mode:name,color,label:route.name+" · Illustrative corridor ("+i+"/"+(route.points.length-1)+")"});
   }
   route.points.forEach((point,idx)=>{
     const label=route.labels[idx];
     if(!label)return;
     const tooltip=String(label)+" · "+route.name+" · Illustrative corridor";
     const copies=[point];
     if(point[1]>180)copies.push([point[0],point[1]-360]);
     else if(point[1]<-180)copies.push([point[0],point[1]+360]);
     copies.forEach(pt=>{
       const marker=L.circleMarker(pt,{radius:3.2,color:"#ffffff",weight:1.4,fillColor:mono?"#000000":color,fillOpacity:1,className:"pipeweb-flow-endpoint"}).addTo(state.map);
       marker.bindTooltip(tooltip,{direction:"top",offset:[0,-5]});
       state.ribbonLayers.push(marker);
     });
   });
 });
 return section.routes.length;
}
const liveLayers={
 sea:{label:"SEA INFRASTRUCTURE",selector:'way["route"="ferry"]'},
 road:{label:"ROAD NETWORK",selector:'way["highway"~"motorway|trunk|primary"]'},
 rail:{label:"RAIL NETWORK",selector:'way["railway"~"rail|narrow_gauge"]'},
 pipe:{label:"PIPELINE NETWORK",selector:'way["man_made"="pipeline"]'}
};
const OSM_ENDPOINTS=["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"];
const OSM_CACHE_TTL_MS=5*60*1000;
const fallbackOsmCache=new Map();
const MAX_AIRCRAFT_MARKERS=600,MAX_VESSEL_MARKERS=500;
let liveRequest=0,activeRequest=null,renderTimer=null,activeLayer="sea";
let seaAisEnabled=false,landingOwnsMaritime=false,lastAircraftSnapshot=null,lastMaritimeSnapshot=null;
state.aircraftLayer=null;state.vesselLayer=null;

function esc(value){return String(value??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
function getEndpoints(){
 if(window.PipeWebConfig&&typeof window.PipeWebConfig.getEndpoints==="function")return window.PipeWebConfig.getEndpoints();
 const cfg=window.PIPEWEB_CONFIG||{};
 return {aircraftApi:cfg.aircraftApi||"",vesselsApi:cfg.vesselsApi||"",aircraftSource:cfg.aircraftApi?"config":"none",vesselsSource:cfg.vesselsApi?"config":"none"};
}
function isLandingActive(){return !document.body.classList.contains("legacy-route");}
function setFeedState(message,mode="idle"){
 const el=$("liveCounts");if(el)el.textContent=message;
 const pulse=$("feedPulse");if(pulse)pulse.className="feed-pulse"+(mode==="live"?" is-live":mode==="error"?" is-error":mode==="idle"?" is-idle":"");
}
function setSettingsBadge(text,mode="idle"){
 const badge=$("liveFeedBadge");if(!badge)return;
 badge.textContent=text;
 badge.className="settings-badge"+(mode==="live"?" is-live":mode==="error"?" is-error":mode==="loading"?" is-loading":" is-idle");
}
function setSettingsFeedback(message,isError=false){
 const el=$("settingsFeedback");if(!el)return;
 el.textContent=message||"";
 el.className="settings-feedback"+(isError?" is-error":"");
}
function syncSettingsUI(){
 const ep=getEndpoints();
 const airInput=$("aircraftApiInput"),vesselInput=$("vesselsApiInput"),seaCheck=$("seaLiveToggle"),airNote=$("airLayerNote"),seaBtn=$("seaAisToggle");
 if(airInput&&document.activeElement!==airInput)airInput.value=ep.aircraftApi||"";
 if(vesselInput&&document.activeElement!==vesselInput)vesselInput.value=ep.vesselsApi||"";
 if(seaCheck)seaCheck.checked=seaAisEnabled;
 if(seaBtn){
  seaBtn.hidden=activeLayer!=="sea";
  seaBtn.setAttribute("aria-pressed",String(seaAisEnabled));
  seaBtn.textContent=seaAisEnabled?"Live AIS: On":"Live AIS: Off";
 }
 if(airNote){
  airNote.innerHTML=ep.aircraftApi
   ?"Live aircraft endpoint configured ("+esc(ep.aircraftSource)+"). Select the <code>Air</code> layer to stream live positions."
   :"Air layer displays illustrative hub corridors until a live aircraft endpoint is configured here or in <code>config.js</code>.";
 }
 if(activeLayer==="air"&&ep.aircraftApi&&lastAircraftSnapshot){
  if(lastAircraftSnapshot.status==="LIVE")setSettingsBadge("Live: "+lastAircraftSnapshot.count.toLocaleString()+" aircraft","live");
  else if(lastAircraftSnapshot.status==="CONNECTING")setSettingsBadge("Connecting…","loading");
  else if(lastAircraftSnapshot.status==="ERROR")setSettingsBadge("Aircraft feed offline","error");
  else setSettingsBadge("Configured · Idle","idle");
 }else if(activeLayer==="sea"&&seaAisEnabled&&lastMaritimeSnapshot){
  if(lastMaritimeSnapshot.status==="LIVE")setSettingsBadge("Live: "+lastMaritimeSnapshot.count.toLocaleString()+" vessels","live");
  else if(lastMaritimeSnapshot.status==="CONNECTING")setSettingsBadge("Connecting…","loading");
  else if(lastMaritimeSnapshot.status==="ERROR"||lastMaritimeSnapshot.status==="RECONNECTING"||lastMaritimeSnapshot.status==="UNSUPPORTED")setSettingsBadge("AIS feed offline","error");
  else setSettingsBadge("Idle","idle");
 }else if(ep.aircraftApi||ep.vesselsApi){
  setSettingsBadge("Configured · Ready","idle");
 }else{
  setSettingsBadge("Idle · No custom feeds","idle");
 }
}
function clearAircraftLayer(){
 if(state.aircraftLayer&&state.map&&state.map.hasLayer(state.aircraftLayer))state.map.removeLayer(state.aircraftLayer);
 state.aircraftLayer=null;
}
function clearVesselLayer(){
 if(state.vesselLayer&&state.map&&state.map.hasLayer(state.vesselLayer))state.map.removeLayer(state.vesselLayer);
 state.vesselLayer=null;
}
function stopLandingAircraft(){
 clearAircraftLayer();
 lastAircraftSnapshot=null;
 if(window.PipeWebAircraft&&typeof window.PipeWebAircraft.stop==="function")window.PipeWebAircraft.stop(true);
}
function stopLandingMaritime(){
 clearVesselLayer();
 lastMaritimeSnapshot=null;
 if(landingOwnsMaritime){
  landingOwnsMaritime=false;
  if(window.PipeWebMaritime&&typeof window.PipeWebMaritime.disconnect==="function")window.PipeWebMaritime.disconnect(true);
 }
}
function computeSeaBbox(){
 if(!state.map)return [[54,-5],[72,32]];
 const b=state.map.getBounds(),south=Math.max(-85,b.getSouth()),north=Math.min(85,b.getNorth()),west=b.getWest(),east=b.getEast();
 const spanLat=north-south,spanLng=east-west,area=spanLat*spanLng;
 if(!Number.isFinite(area)||spanLat<=0||spanLng<=0)return [[54,-5],[72,32]];
 if(area<=30000)return [[south,west],[north,east]];
 const ratio=spanLng/spanLat,w=Math.sqrt(30000*ratio),h=Math.sqrt(30000/ratio),lat=(south+north)/2,lng=(west+east)/2;
 return [[Math.max(-85,lat-h/2),lng-w/2],[Math.min(85,lat+h/2),lng+w/2]];
}
function drawAircraftMarkers(feed){
 clearAircraftLayer();
 if(!state.map||!isLandingActive()||activeLayer!=="air"||!feed||!Array.isArray(feed.aircraft)||!feed.aircraft.length)return;
 const bounds=state.map.getBounds();
 const inView=feed.aircraft.filter(ac=>bounds.contains([ac.lat,ac.lon]));
 const list=(inView.length?inView:feed.aircraft).slice(0,MAX_AIRCRAFT_MARKERS);
 const group=L.layerGroup();
 list.forEach(ac=>{
  const altText=ac.onGround?"On ground":(ac.altitudeM!=null?Math.round(ac.altitudeM).toLocaleString()+" m ("+Math.round(ac.altitudeM*3.28084).toLocaleString()+" ft)":"Altitude unavailable");
  const hdgText=ac.headingDeg!=null?Math.round(ac.headingDeg)+"°":"Heading unavailable";
  const spdText=ac.velocityMs!=null?Math.round(ac.velocityMs*1.94384)+" kt":"Speed unavailable";
  const title=ac.callsign||ac.icao24||"Aircraft";
  const color=ac.onGround?"#94a3b8":"#2ecc40";
  const marker=L.circleMarker([ac.lat,ac.lon],{radius:3.6,color:"#ffffff",weight:1,fillColor:color,fillOpacity:.92}).addTo(group);
  marker.bindTooltip("<b>"+esc(title)+"</b>"+(ac.originCountry?" · "+esc(ac.originCountry):"")+"<br>Alt: "+esc(altText)+" · Hdg: "+esc(hdgText)+" · "+esc(spdText),{direction:"top",offset:[0,-5]});
 });
 state.aircraftLayer=group.addTo(state.map);
}
function handleAircraftUpdate(feed){
 lastAircraftSnapshot=feed;
 if(!isLandingActive()||activeLayer!=="air")return;
 const ribbonCount=corridors.air?.routes.length||0;
 if(feed.status==="CONNECTING"){
  setFeedState("Connecting to live aircraft feed…","loading");
 }else if(feed.status==="LIVE"){
  drawAircraftMarkers(feed);
  const stamp=feed.fetchedAt?new Date(feed.fetchedAt).toLocaleTimeString():new Date().toLocaleTimeString();
  setFeedState("Live aircraft ("+feed.count.toLocaleString()+") · "+feed.source+" · "+ribbonCount+" illustrative corridors · "+stamp,"live");
 }else if(feed.status==="ERROR"){
  clearAircraftLayer();
  setFeedState("Live aircraft feed offline ("+(feed.error||"unavailable")+") · "+ribbonCount+" illustrative air corridors visible","error");
 }
 syncSettingsUI();
}
function drawSeaVessels(feed){
 clearVesselLayer();
 if(!state.map||!isLandingActive()||activeLayer!=="sea"||!seaAisEnabled||!feed||!Array.isArray(feed.ships)||!feed.ships.length)return;
 const group=L.layerGroup();
 feed.ships.slice(0,MAX_VESSEL_MARKERS).forEach(ship=>{
  const speed=ship.sog==null?0:ship.sog,color=speed>15?"#e7b96c":speed>5?"#65d5b0":"#70b9ee";
  const marker=L.circleMarker([ship.lat,ship.lon],{radius:4,color:"#ffffff",weight:1,fillColor:color,fillOpacity:.92}).addTo(group);
  marker.bindTooltip("<b>"+esc(ship.name||"Vessel "+ship.mmsi)+"</b><br>"+(ship.sog==null?"Speed unavailable":ship.sog.toFixed(1)+" kn")+" · "+(ship.cog==null?"Heading unavailable":ship.cog.toFixed(0)+"°"),{direction:"top",offset:[0,-5]});
 });
 state.vesselLayer=group.addTo(state.map);
}
function handleMaritimeUpdate(feed){
 if(!isLandingActive()||activeLayer!=="sea"||!seaAisEnabled||!landingOwnsMaritime)return;
 lastMaritimeSnapshot=feed;
 const ribbonCount=corridors.sea?.routes.length||0;
 if(feed.status==="CONNECTING"){
  setFeedState("Connecting… · live AIS vessels ("+(feed.source||"OpenSeaFeed")+")","loading");
 }else if(feed.status==="LIVE"){
  drawSeaVessels(feed);
  setFeedState("Live: "+feed.count.toLocaleString()+" vessels · "+(feed.source||"OpenSeaFeed")+" · "+ribbonCount+" illustrative sea ribbons","live");
 }else if(feed.status==="ERROR"||feed.status==="RECONNECTING"||feed.status==="UNSUPPORTED"){
  clearVesselLayer();
  setFeedState("Feed offline — showing static/illustrative context ("+ribbonCount+" illustrative sea ribbons)","error");
 }
 syncSettingsUI();
}
function setSeaAisEnabled(enabled){
 seaAisEnabled=Boolean(enabled);
 if(!seaAisEnabled){
  stopLandingMaritime();
  syncSettingsUI();
  if(activeLayer==="sea")scheduleRender("sea",false);
  return;
 }
 syncSettingsUI();
 if(activeLayer!=="sea"||!isLandingActive())return;
 if(!window.PipeWebMaritime||typeof window.PipeWebMaritime.connect!=="function"){
  lastMaritimeSnapshot={status:"UNSUPPORTED",ships:[],count:0,source:"OpenSeaFeed"};
  setFeedState("Feed offline — showing static/illustrative context","error");
  syncSettingsUI();
  return;
 }
 landingOwnsMaritime=true;
 const ep=getEndpoints();
 window.PipeWebMaritime.connect(computeSeaBbox(),ep.vesselsApi||undefined);
}
async function fetchOverpassWays(layerName,selector,bboxArr,controller){
 if(window.PipeWebOverpass&&typeof window.PipeWebOverpass.queryLayer==="function"){
  return window.PipeWebOverpass.queryLayer({layer:layerName,selector,bbox:bboxArr,signal:controller.signal,ttlMs:OSM_CACHE_TTL_MS});
 }
 const cacheKey=layerName+":"+bboxArr.map(n=>Number(n).toFixed(2)).join(",");
 const cached=fallbackOsmCache.get(cacheKey);
 if(cached&&Date.now()-cached.ts<OSM_CACHE_TTL_MS){
  return {elements:cached.elements,cached:true,endpoint:cached.endpoint,ts:cached.ts};
 }
 const query='[out:json][timeout:20];('+selector+'('+bboxArr.join(",")+'););out geom;';
 let lastErr=null;
 for(const endpoint of OSM_ENDPOINTS){
  try{
   const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});
   if(!response.ok)throw new Error("Overpass HTTP "+response.status);
   const data=await response.json();
   const elements=Array.isArray(data.elements)?data.elements:[];
   const ts=Date.now();
   fallbackOsmCache.set(cacheKey,{elements,ts,endpoint});
   return {elements,cached:false,endpoint,ts};
  }catch(err){
   lastErr=err;
   if(controller.signal.aborted)throw err;
  }
 }
 throw lastErr||new Error("Overpass unavailable");
}
function scheduleRender(name,refreshRibbons=true){
 clearTimeout(renderTimer);
 renderTimer=setTimeout(()=>render(name,refreshRibbons),650);
}
async function render(name,refreshRibbons=true){
 if(!state.map)return;
 activeLayer=name;
 if(activeRequest){activeRequest.abort();activeRequest=null;}
 if(state.layer){state.map.removeLayer(state.layer);state.layer=null;}
 if(name!=="air")stopLandingAircraft();
 if(name!=="sea")stopLandingMaritime();
 syncSettingsUI();
 const ribbonCount=refreshRibbons?drawCorridorRibbons(name):(corridors[name]?.routes.length||0);
 if(name==="air"){
  const ep=getEndpoints();
  if(ep.aircraftApi&&window.PipeWebAircraft&&typeof window.PipeWebAircraft.start==="function"){
   if(window.PipeWebAircraft.active&&window.PipeWebAircraft.endpoint===ep.aircraftApi&&window.PipeWebAircraft.status==="LIVE"){
    handleAircraftUpdate(window.PipeWebAircraft.snapshot());
   }else{
    window.PipeWebAircraft.start(ep.aircraftApi);
   }
   return;
  }
  setFeedState((ribbonCount||0)+" illustrative AIR route examples · no verified live geographic feed connected","idle");
  return;
 }
 if(name==="sea"&&seaAisEnabled){
  if(!window.PipeWebMaritime||typeof window.PipeWebMaritime.connect!=="function"){
   setFeedState("Feed offline — showing static/illustrative context","error");
  }else if(!landingOwnsMaritime||window.PipeWebMaritime.status==="DISCONNECTED"){
   landingOwnsMaritime=true;
   window.PipeWebMaritime.connect(computeSeaBbox(),getEndpoints().vesselsApi||undefined);
  }else if(!refreshRibbons&&window.PipeWebMaritime.status==="LIVE"){
   window.PipeWebMaritime.connect(computeSeaBbox(),getEndpoints().vesselsApi||undefined);
  }
 }
 const spec=liveLayers[name];
 if(!spec){setFeedState((ribbonCount||0)+" illustrative "+name.toUpperCase()+" route examples · no verified live geographic feed connected","idle");return;}
 if(state.map.getZoom()<OSM_MIN_ZOOM){
  if(!(name==="sea"&&seaAisEnabled)){
   setFeedState((ribbonCount||0)+" illustrative "+spec.label.toLowerCase()+" ribbons · zoom to level "+OSM_MIN_ZOOM+"+ for OSM infrastructure","idle");
  }
  return;
 }
 const bounds=state.map.getBounds(),center=bounds.getCenter(),halfSpan=2;
 const south=Math.max(-85,Math.max(bounds.getSouth(),center.lat-halfSpan)),north=Math.min(85,Math.min(bounds.getNorth(),center.lat+halfSpan));
 const west=Math.max(bounds.getWest(),center.lng-halfSpan),east=Math.min(bounds.getEast(),center.lng+halfSpan);
 const bboxArr=[south,west,north,east];
 const requestId=++liveRequest;
 const controller=new AbortController();activeRequest=controller;
 const timeout=setTimeout(()=>controller.abort(),30000);
 if(!(name==="sea"&&seaAisEnabled)){
  setFeedState("Loading mapped "+spec.label.toLowerCase()+" from OpenStreetMap…","loading");
 }
 try{
  const result=await fetchOverpassWays(name,spec.selector,bboxArr,controller);
  if(requestId!==liveRequest)return;
  const group=L.layerGroup();let drawn=0;
  (result.elements||[]).forEach(element=>{
   if(element.type!=="way"||!Array.isArray(element.geometry)||element.geometry.length<2)return;
   const points=element.geometry.map(p=>[p.lat,p.lon]);
   L.polyline(points,{color:"#526b7b",weight:name==="road"?1.8:1.7,opacity:.55,lineCap:"round",lineJoin:"round",smoothFactor:2}).addTo(group);
   drawn++;
  });
  state.layer=group.addTo(state.map);
  if(name==="sea"&&seaAisEnabled&&lastMaritimeSnapshot&&lastMaritimeSnapshot.status==="LIVE")return;
  const stamp=new Date(result.ts||Date.now()).toLocaleTimeString();
  const cacheTag=result.cached?" (cached)":"";
  if(drawn){
   setFeedState(spec.label+" · "+drawn.toLocaleString()+" mapped OSM ways · "+ribbonCount+" illustrative route ribbons · queried "+stamp+cacheTag,"live");
  }else{
   setFeedState("No mapped OSM features in this view · "+ribbonCount+" illustrative route ribbons visible · pan or zoom to another region","idle");
  }
 }catch(error){
  if(requestId!==liveRequest)return;
  console.error("Pipe-Web mapped infrastructure feed failed:",error);
  if(!(name==="sea"&&seaAisEnabled)){
   setFeedState(controller.signal.aborted?"OSM request timed out or was superseded · illustrative ribbons remain visible":"OSM unavailable · "+(error.message||"network error")+" · illustrative ribbons remain visible","error");
  }
 }finally{clearTimeout(timeout);if(activeRequest===controller)activeRequest=null;}
}
function updateLegend(name){
 const swatch=$("flowRibbonSwatch"),label=$("flowRibbonLabel"),osmLegend=$("flowOsmLegend"),osmLabel=$("flowOsmLabel");
 if(swatch)swatch.style.borderColor=ribbonColors[name]||"#64748b";
 if(label)label.textContent=(corridors[name]&&corridors[name].legend)||"Illustrative corridors";
 if(osmLegend)osmLegend.classList.toggle("is-muted",!liveLayers[name]&&name!=="air");
 if(osmLabel){
  if(name==="air"){
   osmLabel.textContent=getEndpoints().aircraftApi?"Live aircraft feed (configured)":"No live aircraft endpoint configured";
  }else{
   osmLabel.textContent=liveLayers[name]?"OpenStreetMap ways (zoom "+OSM_MIN_ZOOM+"+)":"Schematic hubs only (no OSM feed)";
  }
 }
}
function closeLayerSheet(){if($("layerSheet"))$("layerSheet").hidden=true;if($("layerSheetBackdrop"))$("layerSheetBackdrop").hidden=true;}
function setLayer(name){if(!corridors[name])return;activeLayer=name;document.querySelectorAll(".layer-pill").forEach(button=>{const active=button.dataset.layer===name;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});updateLegend(name);syncSettingsUI();scheduleRender(name,true);}
function syncMobileLayers(){const source=$("layerTray"),target=$("mobileLayerButtons");if(!source||!target||target.childElementCount)return;source.querySelectorAll(".layer-pill").forEach(button=>{const clone=button.cloneNode(true);clone.addEventListener("click",()=>{setLayer(clone.dataset.layer);closeLayerSheet();});target.appendChild(clone);});}
function openMenu(open){$("landingMenu").hidden=!open;$("menuToggle").setAttribute("aria-expanded",String(open));}
function openSettings(open){$("landingSettings").hidden=!open;$("settingsToggle").setAttribute("aria-expanded",String(open));if(open)syncSettingsUI();}
function wireSettingsPopover(){
 const saveBtn=$("saveEndpointsBtn"),resetBtn=$("resetEndpointsBtn"),seaCheck=$("seaLiveToggle"),seaBtn=$("seaAisToggle");
 if(saveBtn){
  saveBtn.addEventListener("click",()=>{
   if(!window.PipeWebConfig||typeof window.PipeWebConfig.saveEndpoints!=="function"){
    setSettingsFeedback("Endpoint settings helper unavailable.",true);return;
   }
   const aircraftApi=$("aircraftApiInput")?$("aircraftApiInput").value:"";
   const vesselsApi=$("vesselsApiInput")?$("vesselsApiInput").value:"";
   const res=window.PipeWebConfig.saveEndpoints({aircraftApi,vesselsApi});
   if(!res.ok){
    setSettingsFeedback(res.error||"Invalid endpoint URL.",true);
    return;
   }
   setSettingsFeedback("Live endpoints saved.");
   toast("Live endpoints saved.");
   updateLegend(activeLayer);
   syncSettingsUI();
   if(activeLayer==="air"||activeLayer==="sea")render(activeLayer,false);
  });
 }
 if(resetBtn){
  resetBtn.addEventListener("click",()=>{
   if(window.PipeWebConfig&&typeof window.PipeWebConfig.resetEndpoints==="function"){
    window.PipeWebConfig.resetEndpoints();
   }
   stopLandingAircraft();
   if(seaAisEnabled)stopLandingMaritime();
   setSettingsFeedback("Reset to config.js defaults.");
   toast("Live endpoints reset.");
   updateLegend(activeLayer);
   syncSettingsUI();
   if(activeLayer==="air"||activeLayer==="sea")render(activeLayer,false);
  });
 }
 if(seaCheck){
  seaCheck.addEventListener("change",()=>setSeaAisEnabled(seaCheck.checked));
 }
 if(seaBtn){
  seaBtn.addEventListener("click",()=>setSeaAisEnabled(!seaAisEnabled));
 }
}
const sectionGroups={
 "worldEngine":["worldEngine"],
 "route-planner":["network-strip","route-planner","intelligence","results-section"],
 "intelligence":["network-strip","route-planner","intelligence","results-section"],
 "disruption-lab":["disruption-lab"],
 "live-flows":["live-flows"],
 "flowMetrics":["live-flows"],
 "compute-flow":["compute-flow"],
 "military-data":["military-data"],
 "route-gaps":["route-gaps"]
};
const navGroupMap={
 "worldEngine":"worldEngine",
 "route-planner":"route-planner",
 "intelligence":"route-planner",
 "disruption-lab":"disruption-lab",
 "live-flows":"live-flows",
 "flowMetrics":"live-flows",
 "compute-flow":"compute-flow",
 "military-data":"military-data",
 "route-gaps":"route-gaps"
};
function applyActiveSection(target){
 const mainEl=document.querySelector("#legacyWorkspace .main");
 if(!mainEl)return;
 const allowed=new Set(sectionGroups[target]||[target]);
 mainEl.querySelectorAll(":scope > section").forEach(sec=>{
  const isMatch=(sec.id&&allowed.has(sec.id))||(sec.classList.contains("network-strip")&&allowed.has("network-strip"))||(sec.classList.contains("results-section")&&allowed.has("results-section"));
  sec.classList.toggle("is-active-section",isMatch);
 });
 const navKey=navGroupMap[target]||target;
 document.querySelectorAll(".site-header .header-link").forEach(link=>{
  link.classList.toggle("active",link.dataset.navTarget===navKey);
 });
}
function route(){
 const hash=location.hash||"#/";
 if(hash==="#/"||hash==="#"||hash===""){
  document.body.classList.remove("legacy-route");
  $("legacyWorkspace").setAttribute("aria-hidden","true");
  openMenu(false);openSettings(false);
  window.dispatchEvent(new CustomEvent("pipeweb:workspace-hidden"));
  requestAnimationFrame(()=>state.map&&state.map.invalidateSize());
  if(activeLayer==="air"||activeLayer==="sea")scheduleRender(activeLayer,false);
  return;
 }
 const target=routes[hash];
 if(!target){toast("Unknown section. Returning to the global map.");location.hash="#/";return;}
 stopLandingAircraft();
 stopLandingMaritime();
 document.body.classList.add("legacy-route");
 $("legacyWorkspace").setAttribute("aria-hidden","false");
 applyActiveSection(target);
 openMenu(false);openSettings(false);
 requestAnimationFrame(()=>{
  window.scrollTo({top:0,behavior:"instant" in window?"instant":"auto"});
  const el=$(target);
  if(el&&target==="flowMetrics")el.scrollIntoView({behavior:"smooth",block:"start"});
  window.dispatchEvent(new Event("resize"));
  window.dispatchEvent(new CustomEvent("pipeweb:workspace-visible",{detail:{target,hash}}));
  setTimeout(()=>window.dispatchEvent(new Event("resize")),120);
 });
}
$("menuToggle").addEventListener("click",()=>openMenu($("landingMenu").hidden));
$("settingsToggle").addEventListener("click",()=>openSettings($("landingSettings").hidden));
$("screenshotBtn").addEventListener("click",()=>state.map&&state.map.setView([22,15],2,{animate:true}));
$("layerTray").addEventListener("click",event=>{const button=event.target.closest(".layer-pill");if(!button)return;if(button.dataset.strategicRoute){window.dispatchEvent(new CustomEvent("pipeweb:strategic-route",{detail:{group:button.dataset.strategicRoute,button}}));return;}if(button.dataset.layer){document.querySelectorAll("#layerTray [data-strategic-route]").forEach(b=>b.classList.remove("active"));window.dispatchEvent(new CustomEvent("pipeweb:clear-strategic-route"));setLayer(button.dataset.layer);}});
$("layerSheetBackdrop").addEventListener("click",closeLayerSheet);
$("mobileLayersToggle").addEventListener("click",()=>{$("layerSheet").hidden=false;$("layerSheetBackdrop").hidden=false;});
document.addEventListener("click",event=>{if(!event.target.closest("#landingMenu,#menuToggle"))openMenu(false);if(!event.target.closest("#landingSettings,#settingsToggle"))openSettings(false);});
window.addEventListener("hashchange",route);window.addEventListener("resize",()=>state.map&&state.map.invalidateSize());
if(window.PipeWebAircraft&&typeof window.PipeWebAircraft.subscribe==="function")window.PipeWebAircraft.subscribe(handleAircraftUpdate);
if(window.PipeWebMaritime&&typeof window.PipeWebMaritime.subscribe==="function")window.PipeWebMaritime.subscribe(handleMaritimeUpdate);
let activeResourceLens="all";
state.resourceNetwork=null;
state.hubMarkers=new Map();
const hubShortLabels={
 "us-west-gulf":"US HUB",
 "sa-andes-brazil":"CHILE / ANDES",
 "br-santos-carajas":"BRAZIL",
 "eu-rotterdam-eindhoven":"EUROPE · ASML",
 "eg-suez-eastmed":"SUEZ / EGYPT",
 "wa-guinea-nigeria":"WEST AFRICA",
 "af-katanga-south":"DRC / S.AFRICA",
 "me-gulf-hormuz":"IRAN / GULF",
 "kz-central-asia":"CENTRAL ASIA",
 "ru-arctic-ural":"ARCTIC / URAL",
 "in-west-south":"INDIA",
 "cn-baotou-shenzhen":"CHINA",
 "tw-hsinchu":"TAIWAN",
 "kr-jp-fab-belt":"S. KOREA",
 "jp-tokyo-kyushu":"JAPAN",
 "sea-penang-singapore":"SINGAPORE / MY",
 "id-jakarta-sulawesi":"INDONESIA",
 "au-pilbara":"AUSTRALIA"
};
const hubBadgeOffsets={
 "sa-andes-brazil":[-28,6],
 "br-santos-carajas":[30,-8],
 "eg-suez-eastmed":[-16,-14],
 "me-gulf-hormuz":[16,14],
 "kz-central-asia":[0,-18],
 "ru-arctic-ural":[0,-14],
 "in-west-south":[-18,22],
 "cn-baotou-shenzhen":[-34,-18],
 "kr-jp-fab-belt":[6,-30],
 "jp-tokyo-kyushu":[46,-8],
 "tw-hsinchu":[42,18],
 "sea-penang-singapore":[-20,16],
 "id-jakarta-sulawesi":[28,22]
};
function buildLocationPopupHtml(node,matchingEntries){
 const resItems=matchingEntries.slice(0,5).map(([k,v])=>"<li><b>"+esc(k.replace(/_/g," ").toUpperCase())+"</b> · "+esc(v.approx)+" <small>("+esc(v.exact_cited)+" "+esc(v.unit)+")</small></li>").join("");
 const reserves=Array.isArray(node.storage_reserves)?node.storage_reserves:[];
 const storageHtml=reserves.length
  ? '<div class="popup-section"><h5>STORAGE &amp; RESERVE AREAS</h5><ul>'+reserves.map(r=>"<li><b>"+esc(r.facility)+"</b> — "+esc(r.capacity)+" <span class=\"popup-pill\">~"+esc(r.days_cover)+"d COVER</span></li>").join("")+"</ul></div>"
  : "";
 const ld=node.loss_and_damage||null;
 const haz=node.deepmap_hazard||null;
 const dc=node.datacenter_profile||null;
 const lossHtml=ld
  ? '<div class="popup-section"><h5>LOSS, DAMAGE &amp; CRISIS PREVENTION</h5><div class="popup-meta-row"><span>EXPOSURE: <b>'+esc(ld.crisis_exposure)+'</b></span><span>TRANSIT LOSS: <b>~'+esc(ld.transit_loss_pct)+'%</b></span></div><p class="popup-risk">'+esc(ld.primary_risk)+'</p><ul class="popup-prev">'+(ld.prevention_measures||[]).slice(0,2).map(m=>"<li>"+esc(m)+"</li>").join("")+"</ul></div>"
  : "";
 const repoHtml=(haz||dc)
  ? '<div class="popup-section"><h5>LINKED REPOS (DEEPMAP · HYDRO-GLANCE · DC-PLANNER)</h5><div class="popup-meta-row">'+(haz?'<span>HAZARD: <b>'+esc(haz.hazard_index)+'/100 ('+esc(haz.seismic_risk)+')</b></span>':'')+(dc?'<span>AI GRID: <b>'+esc(dc.power_gw)+' GW</b></span>':'')+'</div><div class="popup-live-hydro" data-hydro-lat="'+esc(node.lat)+'" data-hydro-lon="'+esc(node.lon)+'">Hydro-Glance live weather/river check loading…</div></div>'
  : "";
 return '<div class="pipeweb-res-popup"><h4>'+esc(node.name)+'</h4><div class="popup-coords">'+esc(Number(node.lat).toFixed(1))+'°, '+esc(Number(node.lon).toFixed(1))+'° · '+esc(node.region.toUpperCase())+'</div>'+(resItems?'<div class="popup-section"><h5>KEY RESOURCES</h5><ul>'+resItems+'</ul></div>':"")+storageHtml+lossHtml+repoHtml+'<div class="popup-cta-row"><button type="button" class="popup-sim-btn" data-sim-node="'+esc(node.id)+'">SIMULATE FLOW &amp; LOSS →</button><button type="button" class="popup-dc-btn" data-dc-node="'+esc(node.id)+'">DATA CENTER AUDIT</button></div></div>';
}
function renderLandingResourceOverlay(lens){
 activeResourceLens=lens||"all";
 if(state.resourceOverlay&&state.map&&state.map.hasLayer(state.resourceOverlay)){
  state.map.removeLayer(state.resourceOverlay);
 }
 state.resourceOverlay=null;
 state.hubMarkers=new Map();
 if(activeResourceLens==="off"||!state.resourceNetwork||!state.map||!window.L)return;
 const data=state.resourceNetwork;
 const catalogById=new Map((data.resource_catalog||[]).map(r=>[r.id,r]));
 const group=L.layerGroup().addTo(state.map);
 (data.nodes||[]).forEach(node=>{
  if(typeof node.lat!=="number"||typeof node.lon!=="number")return;
  const allEntries=Object.entries(node.resources||{});
  const reserves=Array.isArray(node.storage_reserves)?node.storage_reserves:[];
  const haz=node.deepmap_hazard||null;
  let matching=allEntries;
  if(activeResourceLens!=="all"&&activeResourceLens!=="storage"&&activeResourceLens!=="hazards"){
   matching=allEntries.filter(([k])=>{const meta=catalogById.get(k);return meta&&meta.category===activeResourceLens;});
  }
  if(activeResourceLens==="storage"&&!reserves.length)return;
  if(activeResourceLens==="hazards"&&!haz)return;
  if(activeResourceLens!=="storage"&&activeResourceLens!=="hazards"&&!matching.length)return;
  const shortTitle=hubShortLabels[node.id]||node.region;
  let badgeSub="";
  if(activeResourceLens==="storage"){
   const minCover=Math.min(...reserves.map(r=>Number(r.days_cover||0)));
   badgeSub="~"+minCover+"d RESERVE · "+reserves.length+" SITES";
  }else if(activeResourceLens==="hazards"){
   badgeSub="HAZ "+haz.hazard_index+"/100 · "+haz.seismic_risk;
  }else{
   const lead=matching[0];
   const extraCount=matching.length>1?" +"+(matching.length-1):"";
   badgeSub=lead[1].approx+extraCount;
  }
  const offset=hubBadgeOffsets[node.id]||[0,0];
  const style=' style="--bx:'+offset[0]+'px;--by:'+offset[1]+'px"';
  const html='<div class="pipeweb-res-badge"'+style+'><strong>'+esc(shortTitle)+'</strong><span>'+esc(badgeSub)+'</span></div>';
  const icon=L.divIcon({className:"pipeweb-res-icon",html,iconSize:[0,0]});
  const popup=buildLocationPopupHtml(node,(activeResourceLens==="storage"||activeResourceLens==="hazards")?allEntries.slice(0,4):matching);
  const marker=L.marker([node.lat,node.lon],{icon,zIndexOffset:500}).bindPopup(popup,{className:"pipeweb-dark-popup",maxWidth:370,autoPanPaddingTopLeft:[16,76],autoPanPaddingBottomRight:[16,120]}).addTo(group);
  marker.on("mouseover",function(){if(!this.isPopupOpen())this.openPopup();});
  marker.on("popupopen",function(e){
   const rootEl=e.popup.getElement();
   if(!rootEl)return;
   const simBtn=rootEl.querySelector("[data-sim-node]");
   if(simBtn)simBtn.addEventListener("click",()=>window.dispatchEvent(new CustomEvent("pipeweb:open-studio",{detail:{tab:"flow",nodeId:node.id}})));
   const dcBtn=rootEl.querySelector("[data-dc-node]");
   if(dcBtn)dcBtn.addEventListener("click",()=>window.dispatchEvent(new CustomEvent("pipeweb:open-studio",{detail:{tab:"datacenter",nodeId:node.id}})));
   const hydroEl=rootEl.querySelector("[data-hydro-lat]");
   if(hydroEl)window.dispatchEvent(new CustomEvent("pipeweb:hydrate-hydro",{detail:{el:hydroEl,lat:node.lat,lon:node.lon,nodeId:node.id}}));
  });
  state.hubMarkers.set(node.id,marker);
 });
 state.resourceOverlay=group;
}
function loadLandingResourceOverlay(){
 if(!state.map||!window.L||typeof fetch!=="function")return;
 fetch("data/global-resource-network.json")
  .then(r=>r.ok?r.json():null)
  .then(data=>{
   if(!data||!Array.isArray(data.nodes)||!state.map)return;
   state.resourceNetwork=data;
   renderLandingResourceOverlay(activeResourceLens);
   window.dispatchEvent(new CustomEvent("pipeweb:network-ready",{detail:{network:data}}));
  })
  .catch(()=>{});
}
if($("landingResourceBar")){
 $("landingResourceBar").addEventListener("click",event=>{
  const btn=event.target.closest(".res-pill");
  if(!btn)return;
  $("landingResourceBar").querySelectorAll(".res-pill").forEach(b=>b.classList.toggle("active",b===btn));
  renderLandingResourceOverlay(btn.dataset.resLens);
 });
}
if($("bwToggleBtn")){
 $("bwToggleBtn").addEventListener("click",()=>{
  const enabled=document.body.classList.toggle("bw-monochrome");
  $("bwToggleBtn").setAttribute("aria-pressed",String(enabled));
  drawCorridorRibbons(activeLayer);
  toast(enabled?"Monochrome B&W Atlas enabled":"Color map mode enabled");
 });
}
window.PipeWebLanding={
 getMap:()=>state.map,
 getNetwork:()=>state.resourceNetwork,
 getCorridors:()=>corridors,
 getActiveLayer:()=>activeLayer,
 setLayer:(mode)=>{setLayer(mode);window.dispatchEvent(new CustomEvent("pipeweb:layer-changed",{detail:{layer:mode}}));},
 clearRibbons:clearRibbonLayers,
 toast,
 status:setFeedState,
 setResourceLens:(lens)=>{
  if($("landingResourceBar"))$("landingResourceBar").querySelectorAll(".res-pill").forEach(b=>b.classList.toggle("active",b.dataset.resLens===lens));
  renderLandingResourceOverlay(lens);
 },
 focusHub:(nodeId)=>{
  const data=state.resourceNetwork;
  if(!data||!state.map)return;
  const node=(data.nodes||[]).find(n=>n.id===nodeId);
  if(!node)return;
  state.map.flyTo([node.lat,node.lon],Math.max(3,state.map.getZoom()),{duration:.6});
  const m=state.hubMarkers.get(nodeId);
  if(m)setTimeout(()=>m.openPopup(),450);
 }
};
const origLayerTrayClick=$("layerTray");
if(origLayerTrayClick){
 origLayerTrayClick.addEventListener("click",event=>{
  const b=event.target.closest(".layer-pill[data-layer]");
  if(b)setTimeout(()=>window.dispatchEvent(new CustomEvent("pipeweb:layer-changed",{detail:{layer:b.dataset.layer}})),30);
 });
}
wireSettingsPopover();syncMobileLayers();if(!initMap())return;loadLandingResourceOverlay();setLayer("sea");state.map.on("moveend",()=>{const active=document.querySelector(".layer-pill.active");if(active&&active.dataset.layer)scheduleRender(active.dataset.layer,false);});route();
})();