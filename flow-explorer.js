(() => {
"use strict";
const $=id=>document.getElementById(id);if(!$("flowMap")||!window.L)return;
const map=L.map("flowMap",{worldCopyJump:true,zoomControl:true,minZoom:2}).setView([22,12],2);
L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",{maxZoom:8,attribution:'&copy; OpenStreetMap contributors &copy; CARTO'}).addTo(map);
const reporters={"356":{name:"India",lat:20.59,lng:78.96},"156":{name:"China",lat:35.86,lng:104.19},"842":{name:"United States",lat:37.09,lng:-95.71},"276":{name:"Germany",lat:51.16,lng:10.45},"392":{name:"Japan",lat:36.2,lng:138.25}};
const coords={"156":[35.86,104.19],"842":[37.09,-95.71],"784":[23.42,53.85],"702":[1.35,103.82],"682":[23.89,45.08],"410":[35.91,127.77],"392":[36.2,138.25],"276":[51.16,10.45],"528":[52.13,5.29],"826":[55.37,-3.43],"250":[46.23,2.21],"380":[41.87,12.56],"724":[40.46,-3.75],"356":[20.59,78.96],"360":[-0.79,113.92],"458":[4.21,101.98],"764":[15.87,100.99],"704":[14.05,108.27],"36":[-25.27,133.77],"76":[-14.23,-51.92],"124":[56.13,-106.35],"484":[23.63,-102.55],"710":[-30.56,22.94],"566":[9.08,8.67],"818":[26.82,30.8],"12":[28.03,1.66],"504":[31.79,-7.09],"364":[32.43,53.69],"634":[25.35,51.18],"414":[29.31,47.48],"512":[21.47,55.98],"792":[38.96,35.24],"643":[61.52,105.32],"616":[51.92,19.15],"203":[49.82,15.47],"208":[56.26,9.5],"752":[60.12,18.64],"578":[60.47,8.47],"032":[-38.42,-63.62]};
const goods=[["2709","Crude oil"],["2701","Coal"],["271111","Liquefied natural gas"],["2710","Refined petroleum"],["all","All goods"]];
const services=[["200","Transport services"],["236","Travel services"],["266","Telecommunications & IT"],["268","Other business services"],["280","Personal & cultural services"]];
let kind="goods",network="ships",aisEnabled=true,layers=[],vesselLayer=L.layerGroup().addTo(map);
const num=n=>Number(n||0).toLocaleString("en-US",{maximumFractionDigits:0});
const money=n=>{let v=Number(n||0);return v>=1e12?"$"+(v/1e12).toFixed(2)+"T":v>=1e9?"$"+(v/1e9).toFixed(2)+"B":v>=1e6?"$"+(v/1e6).toFixed(1)+"M":"$"+num(v)};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function status(s,ok=false){$("flowFeedStatus").textContent=s;$("flowFeedStatus").style.color=ok?"#9fe0c7":"#d9b17b";}
function label(){return $("flowCommodity").selectedOptions[0]?.text||"Goods";}
function setOptions(){let arr=kind==="goods"?goods:services;$("flowCommodity").innerHTML=arr.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join("");}
function syncAisToggle(){
 const btn=$("flowAisToggle");if(!btn)return;
 btn.hidden=network!=="ships";
 btn.setAttribute("aria-pressed",String(aisEnabled));
 btn.textContent=aisEnabled?"LIVE AIS: ON":"LIVE AIS: OFF";
}
function drawVessels(feed){
 vesselLayer.clearLayers();
 if(network!=="ships"||!aisEnabled)return;
 (feed.ships||[]).forEach(ship=>{
  const speed=ship.sog==null?0:ship.sog,color=speed>15?"#e7b96c":speed>5?"#65d5b0":"#70b9ee";
  const marker=L.circleMarker([ship.lat,ship.lon],{radius:4,color,weight:1,fillColor:color,fillOpacity:.9}).addTo(vesselLayer);
  marker.bindTooltip(esc(ship.name||"Vessel "+ship.mmsi)+"<br>"+(ship.sog==null?"Speed unavailable":ship.sog.toFixed(1)+" kn")+" · "+(ship.cog==null?"Heading unavailable":ship.cog.toFixed(0)+"°"));
 });
}
function isWorkspaceVisible(){
 const ws=$("legacyWorkspace");
 return Boolean(document.body&&document.body.classList.contains("legacy-route")&&(!ws||ws.getAttribute("aria-hidden")!=="true"));
}
function applyMaritimeState(feed){
 if(!isWorkspaceVisible()||network!=="ships")return;
 const src=feed&&feed.source?feed.source:"OpenSeaFeed";
 if(!aisEnabled){
  vesselLayer.clearLayers();
  $("flowVesselCount").textContent="PAUSED";
  $("flowVesselNote").textContent="Toggle LIVE AIS to reconnect";
  status("Live AIS paused — showing static/illustrative context",false);
  return;
 }
 drawVessels(feed||{ships:[]});
 const st=feed?feed.status:"UNSUPPORTED";
 if(st==="LIVE"){
  const count=Number(feed.count||0);
  $("flowVesselCount").textContent=count.toLocaleString();
  $("flowVesselNote").textContent="Live AIS positions · "+src+" · 5-second display updates";
  status("Live: "+count.toLocaleString()+" vessels · "+src,true);
 }else if(st==="CONNECTING"){
  $("flowVesselCount").textContent="Connecting…";
  $("flowVesselNote").textContent="Connecting to "+src+" AIS stream";
  status("Connecting… · "+src,false);
 }else if(st==="ERROR"||st==="RECONNECTING"||st==="UNSUPPORTED"){
  $("flowVesselCount").textContent="Offline";
  $("flowVesselNote").textContent="Feed offline — reported trade statistics remain usable";
  status("Feed offline — showing static/illustrative context",false);
 }else{
  $("flowVesselCount").textContent="Paused";
  $("flowVesselNote").textContent="Live AIS disconnected";
  status("Feed offline — showing static/illustrative context",false);
 }
}
function connectMaritime(){
 if(!isWorkspaceVisible()||!aisEnabled)return;
 if(!window.PipeWebMaritime||typeof window.PipeWebMaritime.connect!=="function"){
  applyMaritimeState({status:"UNSUPPORTED",ships:[],count:0,source:"OpenSeaFeed"});
  return;
 }
 const b=map.getBounds(),south=b.getSouth(),north=b.getNorth(),west=b.getWest(),east=b.getEast(),spanLat=north-south,spanLng=east-west,area=spanLat*spanLng;
 if(!Number.isFinite(area)||spanLat<=0||spanLng<=0)return;
 let box=[south,west,north,east];
 if(area>30000){const ratio=spanLng/spanLat,w=Math.sqrt(30000*ratio),h=Math.sqrt(30000/ratio),lat=(south+north)/2,lng=(west+east)/2;box=[lat-h/2,lng-w/2,lat+h/2,lng+w/2];}
 const customUrl=window.PipeWebConfig&&typeof window.PipeWebConfig.getEndpoints==="function"?window.PipeWebConfig.getEndpoints().vesselsApi:"";
 window.PipeWebMaritime.connect([[box[0],box[1]],[box[2],box[3]]],customUrl||undefined);
}
function chooseNetwork(n){
 network=n;document.querySelectorAll(".network-card").forEach(b=>b.classList.toggle("active",b.dataset.network===n));vesselLayer.clearLayers();syncAisToggle();
 if(n==="ships"){
  if(isWorkspaceVisible()){
   if(aisEnabled){applyMaritimeState({status:"CONNECTING",ships:[],count:0,source:"OpenSeaFeed"});connectMaritime();}
   else{applyMaritimeState({status:"DISCONNECTED",ships:[],count:0,source:"OpenSeaFeed"});}
  }else{status("SELECT A NETWORK TO EXPLORE");$("flowVesselCount").textContent="READY";$("flowVesselNote").textContent="Connects when Trade Flow Map is opened";}
 }else{if(isWorkspaceVisible()&&window.PipeWebMaritime)window.PipeWebMaritime.disconnect();status(n.toUpperCase()+" FEED NOT CONNECTED");$("flowVesselCount").textContent="—";$("flowVesselNote").textContent="Verified provider integration pending";}
 $("flowMapTitle").textContent=n.toUpperCase()+" · "+label().toUpperCase();
}
function clear(){layers.forEach(l=>map.removeLayer(l));layers=[];}
function plot(rows,reporter){clear();let origin=reporters[reporter]||reporters["356"],valid=rows.filter(r=>coords[String(r.partnerCode)]&&Number(r.primaryValue)>0).sort((a,b)=>Number(b.primaryValue)-Number(a.primaryValue)).slice(0,35);let arcs=[];
valid.forEach(r=>{let dest=coords[String(r.partnerCode)],partnerName=esc(r.partnerDesc||"Partner");let l=L.polyline([[origin.lat,origin.lng],dest],{color:"#65d5b0",weight:Math.max(1.5,Math.min(6,1.4+Math.log10(Number(r.primaryValue)+1)*.38)),opacity:.78,className:"flow-map-line"}).addTo(map);l.bindTooltip(esc(origin.name)+" → "+partnerName+"<br>"+esc(money(r.primaryValue))+" reported value");layers.push(l);arcs.push(l);let m=L.circleMarker(dest,{radius:3.5,color:"#c9f2e1",weight:1,fillColor:"#65d5b0",fillOpacity:.9}).addTo(map);m.bindTooltip(esc(r.partnerDesc||"Trade partner"));layers.push(m);});
let m=L.circleMarker([origin.lat,origin.lng],{radius:7,color:"#fff0d5",weight:2,fillColor:"#d7a77b",fillOpacity:1}).addTo(map);m.bindTooltip("Reporting economy: "+esc(origin.name));layers.push(m);if(arcs.length)map.fitBounds(L.featureGroup(arcs).getBounds().pad(.25),{maxZoom:3});else map.setView([origin.lat,origin.lng],2);return valid;}
function table(rows,period){let html=rows.slice(0,15).map((r,i)=>'<tr><td>'+String(i+1).padStart(2,"0")+'</td><td>'+esc(r.partnerDesc||"Partner")+'</td><td>'+ (r.netWgt?num(r.netWgt)+" kg":"—")+'</td><td>'+money(r.primaryValue)+'</td></tr>').join("");$("flowTable").innerHTML=html?'<table class="flow-table"><thead><tr><th>RANK</th><th>TRADE PARTNER</th><th>NET WEIGHT</th><th>REPORTED VALUE (USD)</th></tr></thead><tbody>'+html+'</tbody></table>':'<div class="flow-empty">No mapped partner records were returned. Try another reporter or period.</div>';$("flowTableNote").textContent=rows.length+" reported partner records";$("flowTotalValue").textContent=money(rows.reduce((s,r)=>s+Number(r.primaryValue||0),0));$("flowPartnerCount").textContent=num(rows.length);$("flowDataPeriod").textContent=period;$("flowFreshness").textContent="Official reported data · not live telemetry";$("flowMapPeriod").textContent="REPORTED PERIOD: "+period;$("flowMapSource").textContent="SOURCE: UN COMTRADE · "+kind.toUpperCase()+" · REPORTED VALUE";}
async function load(){if(network!=="ships"){status("NO VERIFIED FEED CONNECTED");$("flowTable").innerHTML='<div class="flow-empty">This network has no verified live provider connected yet. We will not show simulated activity as live.</div>';return;}let reporter=$("flowReporter").value,period=$("flowPeriod").value,code=$("flowCommodity").value,endpoint=kind==="goods"?"C/M/HS":"S/A/EBOPS";let url="https://comtradeapi.un.org/public/v1/preview/"+endpoint+"?reporterCode="+reporter+"&period="+period+"&flowCode=X"+(code==="all"?"":"&cmdCode="+code);let btn=$("loadTradeFlows");btn.disabled=true;btn.textContent="FETCHING DATA…";status("REQUESTING UN COMTRADE");$("flowTable").innerHTML='<div class="flow-empty">Requesting official trade records…</div>';try{let res=await fetch(url,{headers:{Accept:"application/json"},cache:"no-store"});if(!res.ok)throw Error("UN Comtrade returned HTTP "+res.status);let payload=await res.json();if(payload.error)throw Error(payload.error);let rows=Array.isArray(payload.data)?payload.data:[];if(!rows.length)throw Error("No records for this selection. Try another period or reporter.");let mapped=plot(rows,reporter);table(rows,period);$("flowMapTitle").textContent=network.toUpperCase()+" · "+label().toUpperCase();status("SOURCE RESPONDING · "+rows.length+" RECORDS",true);if(!(window.PipeWebMaritime&&window.PipeWebMaritime.status==="LIVE"&&aisEnabled)){$("flowVesselCount").textContent="NOT AVAILABLE";$("flowVesselNote").textContent="Trade records do not identify live vessels";}if(!mapped.length)$("flowMapTitle").textContent+=" · TABLE DATA ONLY";}catch(e){status("TRADE FEED UNAVAILABLE");$("flowTable").innerHTML='<div class="flow-empty">'+esc(e.message||"Data request failed")+'<br><br>UN Comtrade public preview may not have this reporter, commodity or period available.</div>';$("flowTotalValue").textContent="—";$("flowPartnerCount").textContent="—";$("flowDataPeriod").textContent="—";$("flowFreshness").textContent="No source response";}finally{btn.disabled=false;btn.innerHTML='LOAD TRADE FLOWS <span>↗</span>';}}
document.querySelectorAll(".network-card").forEach(b=>b.addEventListener("click",()=>chooseNetwork(b.dataset.network)));
document.querySelectorAll(".flow-toggle button").forEach(b=>b.addEventListener("click",()=>{kind=b.dataset.kind;document.querySelectorAll(".flow-toggle button").forEach(x=>x.classList.toggle("active",x===b));setOptions();$("flowMapTitle").textContent=network.toUpperCase()+" · "+label().toUpperCase();}));
$("flowCommodity").addEventListener("change",()=>$("flowMapTitle").textContent=network.toUpperCase()+" · "+label().toUpperCase());
$("loadTradeFlows").addEventListener("click",load);
if($("flowAisToggle"))$("flowAisToggle").addEventListener("click",()=>{
 aisEnabled=!aisEnabled;syncAisToggle();
 if(!aisEnabled){if(window.PipeWebMaritime)window.PipeWebMaritime.disconnect();applyMaritimeState({status:"DISCONNECTED",ships:[],count:0});}
 else{applyMaritimeState({status:"CONNECTING",ships:[],count:0,source:"OpenSeaFeed"});connectMaritime();}
});
if(window.PipeWebMaritime)window.PipeWebMaritime.subscribe(feed=>{if(network==="ships"&&isWorkspaceVisible())applyMaritimeState(feed);});
window.addEventListener("resize",()=>map.invalidateSize());
window.addEventListener("pipeweb:workspace-visible",()=>{
 setTimeout(()=>{
  map.invalidateSize();
  if(network==="ships"&&aisEnabled&&window.PipeWebMaritime&&window.PipeWebMaritime.status!=="LIVE"&&window.PipeWebMaritime.status!=="CONNECTING"){
   applyMaritimeState({status:"CONNECTING",ships:[],count:0,source:"OpenSeaFeed"});
   connectMaritime();
  }else if(network==="ships"&&!window.PipeWebMaritime){
   applyMaritimeState({status:"UNSUPPORTED",ships:[],count:0,source:"OpenSeaFeed"});
  }
 },60);
});
window.addEventListener("pipeweb:workspace-hidden",()=>{if(window.PipeWebMaritime&&!isWorkspaceVisible())window.PipeWebMaritime.disconnect();});
map.on("moveend",()=>{if(network==="ships"&&aisEnabled&&isWorkspaceVisible()&&window.PipeWebMaritime&&window.PipeWebMaritime.status==="LIVE")connectMaritime();});
chooseNetwork("ships");status("SELECT A NETWORK TO EXPLORE");
$("flowTable").innerHTML='<div class="flow-empty">Choose coal, crude oil, LNG or another category, then load official trade statistics. These are reported trade values—not live cargo telemetry.</div>';
})();