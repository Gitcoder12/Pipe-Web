/* Public strategic-level defence economy directory; excludes operational military tracking. */
(() => {
"use strict";
const root=document.getElementById("militaryData"); if(!root)return;
const sectors=[["aerospace","Aerospace & aviation"],["naval","Naval shipbuilding"],["land","Land systems"],["sensors","Sensors & electronics"],["space","Space & communications"],["cyber","Cyber & software"],["logistics","Logistics & support"]];
const firms=[
["aerospace","Lockheed Martin","United States","Large-scale","Aerospace and defence systems"],["aerospace","RTX","United States","Large-scale","Aerospace and defence systems"],["aerospace","Northrop Grumman","United States","Large-scale","Aerospace and space systems"],["aerospace","Boeing Defense, Space & Security","United States","Large-scale","Military aviation and space systems"],["aerospace","BAE Systems","United Kingdom","Large-scale","Aerospace and defence technology"],["aerospace","Saab","Sweden","Specialist / regional","Aerospace and defence technology"],["aerospace","Embraer Defense & Security","Brazil","Specialist / regional","Military aviation and aerospace"],
["naval","General Dynamics","United States","Large-scale","Naval shipbuilding and marine systems"],["naval","Huntington Ingalls Industries","United States","Large-scale","Military shipbuilding and fleet support"],["naval","BAE Systems Maritime","United Kingdom","Large-scale","Naval shipbuilding and support"],["naval","Navantia","Spain","Specialist / regional","Naval shipbuilding"],["naval","Mazagon Dock Shipbuilders","India","Specialist / regional","Shipbuilding and submarine construction"],["naval","Cochin Shipyard","India","Specialist / regional","Shipbuilding and repair"],
["land","Rheinmetall","Germany","Large-scale","Land platforms and defence manufacturing"],["land","KNDS","Europe","Large-scale","Land systems and defence manufacturing"],["land","Oshkosh Defense","United States","Specialist / regional","Military vehicles and mobility"],["land","Tata Advanced Systems","India","Specialist / regional","Aerospace and land-system manufacturing"],["land","Larsen & Toubro Defence","India","Specialist / regional","Defence engineering and platforms"],
["sensors","Thales","France","Large-scale","Defence electronics and sensing"],["sensors","Leonardo","Italy","Large-scale","Aerospace, electronics and defence systems"],["sensors","Hensoldt","Germany","Specialist / regional","Sensors and defence electronics"],["sensors","Elbit Systems","Israel","Specialist / regional","Defence electronics and systems"],["sensors","Bharat Electronics Limited","India","Specialist / regional","Defence electronics"],
["space","Airbus Defence and Space","Europe","Large-scale","Space, satellite and secure communications"],["space","SpaceX","United States","Large-scale","Launch and satellite communications infrastructure"],["space","MDA Space","Canada","Specialist / regional","Space robotics and satellite systems"],["space","Ananth Technologies","India","Specialist / regional","Space and aerospace systems"],
["cyber","Leidos","United States","Large-scale","Technology, cyber and mission support"],["cyber","Booz Allen Hamilton","United States","Large-scale","Cybersecurity and government technology"],["cyber","Anduril Industries","United States","Specialist / regional","Defence software and autonomous systems"],["cyber","Persistent Systems","India","Specialist / regional","Software engineering and cyber services"],
["logistics","KBR","United States","Large-scale","Engineering and government logistics support"],["logistics","Amentum","United States","Large-scale","Engineering and mission support"],["logistics","Dynamatic Technologies","India","Specialist / regional","Aerospace manufacturing and engineering"]];
const sources=[
["SIPRI Military Expenditure Database","Country-level military spending, annual series.","https://www.sipri.org/databases/milex","Spending"],
["SIPRI Arms Transfers Database","International transfers of major arms; trend-indicator values are not sale prices.","https://www.sipri.org/databases/armstransfers","Transfers"],
["SIPRI Arms Industry Database","Arms-industry revenue and company-level historical reporting.","https://www.sipri.org/databases/armsindustry","Industry"],
["World Bank Open Data","GDP and military expenditure share denominators for comparable country indicators.","https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS","Economic context"]];
const $=id=>root.querySelector("#"+id), esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let sector="all",scale="all";
function render(){
const rows=firms.filter(x=>(sector==="all"||x[0]===sector)&&(scale==="all"||x[3]===scale));
$("militarySector").innerHTML='<option value="all">All sectors</option>'+sectors.map(x=>'<option value="'+x[0]+'" '+(sector===x[0]?"selected":"")+'>'+esc(x[1])+'</option>').join("");
$("militaryFirms").innerHTML=rows.map((x,i)=>'<article class="military-firm"><span class="military-rank">'+String(i+1).padStart(2,"0")+'</span><div><strong>'+esc(x[1])+'</strong><span>'+esc(x[2])+' · '+esc(sectors.find(s=>s[0]===x[0])[1])+'</span><small>'+esc(x[4])+'</small></div><b class="'+(x[3]==="Large-scale"?"large":"specialist")+'">'+esc(x[3])+'</b></article>').join("");
$("militaryCount").textContent=rows.length+" organizations";
$("militarySources").innerHTML=sources.map(x=>'<a class="military-source" href="'+x[2]+'" target="_blank" rel="noopener noreferrer"><span>'+esc(x[3])+'</span><strong>'+esc(x[0])+'</strong><small>'+esc(x[1])+'</small><i>OPEN SOURCE ↗</i></a>').join("");
}
$("militarySector").addEventListener("change",e=>{sector=e.target.value;render()});
$("militaryScale").addEventListener("click",e=>{const b=e.target.closest("button[data-scale]");if(!b)return;scale=b.dataset.scale;root.querySelectorAll("[data-scale]").forEach(x=>x.classList.toggle("active",x===b));render()});
render();
})();