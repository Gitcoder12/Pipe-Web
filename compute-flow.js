/* Pipe-Web Compute & Resource Flow Intelligence. Company tiers describe operating scale, not measured market share. */
(() => {
"use strict";
const root=document.getElementById("computeFlow");
if(!root)return;
const resources=[
{id:"gpu",name:"GPU compute",unit:"GPU-hours",desc:"Accelerator capacity for AI training and inference"},
{id:"cpu",name:"CPU compute",unit:"vCPU-hours",desc:"General-purpose and high-performance processing"},
{id:"memory",name:"Memory",unit:"GB-hours",desc:"RAM and high-bandwidth memory capacity"},
{id:"storage",name:"Storage",unit:"TB-month / IOPS",desc:"Object, block, file and high-performance storage"},
{id:"network",name:"Network",unit:"Gbps / TB transferred",desc:"Backbone, edge, peering and data transfer"},
{id:"energy",name:"Energy",unit:"MW / MWh",desc:"Generation, grid connection and contracted power"},
{id:"chips",name:"Semiconductors",unit:"units / wafer capacity",desc:"Accelerators, memory and foundry production"},
{id:"datacenter",name:"Data centres",unit:"MW IT load / racks",desc:"Colocation, hyperscale and wholesale facilities"},
{id:"cooling",name:"Cooling",unit:"MW thermal",desc:"Liquid cooling, chillers and heat rejection"},
{id:"connectivity",name:"Fibre & subsea",unit:"Tbps capacity",desc:"Submarine cables, terrestrial fibre and landing stations"}
];
/* These are candidate organizations by known business role. No market-share or capacity ranking is implied. */
const companies=[
["gpu","NVIDIA","Accelerator ecosystem","high","Chip/platform supplier; not a cloud capacity operator","global"],
["gpu","AMD","Accelerator ecosystem","high","GPU supplier","global"],
["gpu","AWS","Hyperscale cloud","high","GPU instances and managed compute","global"],
["gpu","Microsoft Azure","Hyperscale cloud","high","GPU instances and AI infrastructure","global"],
["gpu","Google Cloud","Hyperscale cloud","high","GPU and TPU cloud capacity","global"],
["gpu","Oracle Cloud Infrastructure","Hyperscale cloud","high","GPU cloud capacity","global"],
["gpu","CoreWeave","Specialist GPU cloud","high","Dedicated GPU cloud capacity","global"],
["gpu","Nebius","Specialist GPU cloud","high","AI cloud infrastructure","global"],
["gpu","Lambda","Specialist GPU cloud","low","GPU cloud and workstations; scale requires verification","global"],
["gpu","RunPod","GPU marketplace","low","Distributed GPU rental marketplace","global"],
["gpu","Vast.ai","GPU marketplace","low","Aggregated independent GPU supply","global"],
["gpu","Fluidstack","Specialist GPU cloud","low","AI infrastructure provider; capacity varies by region","global"],
["cpu","AWS","Hyperscale cloud","high","Elastic CPU instances","global"],
["cpu","Microsoft Azure","Hyperscale cloud","high","Elastic CPU instances","global"],
["cpu","Google Cloud","Hyperscale cloud","high","Compute Engine CPU capacity","global"],
["cpu","OVHcloud","Cloud provider","low","Regional and dedicated server capacity","global"],
["cpu","Hetzner","Cloud and dedicated servers","low","Cost-focused server capacity","global"],
["cpu","Vultr","Cloud provider","low","Distributed cloud compute","global"],
["memory","AWS","Hyperscale cloud","high","RAM attached to compute instances","global"],
["memory","Google Cloud","Hyperscale cloud","high","Memory-optimized instances","global"],
["memory","Microsoft Azure","Hyperscale cloud","high","Memory-optimized instances","global"],
["memory","SK hynix","Memory semiconductor","high","DRAM and HBM manufacturing","global"],
["memory","Micron","Memory semiconductor","high","DRAM and HBM manufacturing","global"],
["memory","Samsung Electronics","Memory semiconductor","high","DRAM and HBM manufacturing","global"],
["storage","AWS","Hyperscale cloud","high","Object, block and file storage","global"],
["storage","Microsoft Azure","Hyperscale cloud","high","Object, block and managed storage","global"],
["storage","Google Cloud","Hyperscale cloud","high","Object and block storage","global"],
["storage","Backblaze","Specialist storage","low","Cloud object storage","global"],
["storage","Wasabi","Specialist storage","low","Cloud object storage","global"],
["storage","Pure Storage","Enterprise storage","low","Flash storage systems","global"],
["network","Cloudflare","Edge network","high","Global edge network and connectivity services","global"],
["network","Akamai","Edge network","high","Global content delivery and edge","global"],
["network","Arelion","IP backbone","high","Global backbone connectivity","global"],
["network","Lumen","Telecom backbone","high","Enterprise fibre and backbone","global"],
["network","Gcore","Edge cloud","low","Distributed edge and network services","global"],
["network","Hivelocity","Hosting network","low","Dedicated infrastructure and network","global"],
["energy","NextEra Energy","Power generation","high","Utility-scale generation portfolio","US"],
["energy","Constellation Energy","Power generation","high","Large generation and power contracts","US"],
["energy","Brookfield Renewable","Power generation","high","Renewable generation portfolio","global"],
["energy","Enel","Utility","high","Generation and grid operations","global"],
["energy","NTPC","Power generation","high","Large generation portfolio","India"],
["energy","Adani Green Energy","Renewable generation","high","Utility-scale renewable generation","India"],
["energy","Bloom Energy","Distributed power","low","On-site fuel-cell power systems","global"],
["energy","Aggreko","Temporary power","low","Mobile and temporary power capacity","global"],
["chips","TSMC","Foundry","high","Leading-edge contract chip manufacturing","Taiwan"],
["chips","Samsung Electronics","Foundry and memory","high","Logic foundry and memory manufacturing","global"],
["chips","Intel","Integrated semiconductor","high","Chip design and manufacturing","global"],
["chips","GlobalFoundries","Foundry","low","Specialty and mature-node foundry capacity","global"],
["chips","UMC","Foundry","low","Foundry manufacturing capacity","Taiwan"],
["chips","ASE Technology","Packaging and testing","high","Semiconductor assembly and test","global"],
["datacenter","Equinix","Colocation","high","Global data-centre and interconnection footprint","global"],
["datacenter","Digital Realty","Colocation","high","Global data-centre platform","global"],
["datacenter","NTT DATA / NTT GDC","Data-centre operator","high","Global and regional data-centre capacity","global"],
["datacenter","QTS","Data-centre operator","high","Large-scale data-centre campuses","US"],
["datacenter","CyrusOne","Data-centre operator","high","Enterprise and hyperscale facilities","global"],
["datacenter","STT GDC","Data-centre operator","low","Regional data-centre platform","Asia"],
["datacenter","CtrlS","Data-centre operator","low","India-focused data-centre capacity","India"],
["datacenter","Yotta","Data-centre operator","low","India data-centre and AI infrastructure","India"],
["cooling","Vertiv","Critical infrastructure","high","Data-centre thermal management","global"],
["cooling","Schneider Electric","Critical infrastructure","high","Power and cooling systems","global"],
["cooling","Johnson Controls","Building systems","high","Chillers and thermal systems","global"],
["cooling","Trane Technologies","Thermal systems","high","Industrial and data-centre cooling","global"],
["cooling","LiquidStack","Liquid cooling specialist","low","Direct-to-chip and immersion cooling","global"],
["cooling","CoolIT Systems","Liquid cooling specialist","low","Direct liquid cooling systems","global"],
["connectivity","SubCom","Subsea cable systems","high","Submarine cable systems and deployment","global"],
["connectivity","Alcatel Submarine Networks","Subsea cable systems","high","Submarine cable systems","global"],
["connectivity","NEC","Subsea cable systems","high","Submarine cable systems","global"],
["connectivity","Ciena","Optical networking","high","Optical transport equipment","global"],
["connectivity","Infinera","Optical networking","low","Optical transport systems","global"],
["connectivity","Sterlite Technologies","Fibre infrastructure","low","Optical fibre and network solutions","India"]
];
const $=id=>root.querySelector("#"+id);
let active="gpu",tier="all";
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function render(){
const r=resources.find(x=>x.id===active);
const rows=companies.filter(x=>x[0]===active&&(tier==="all"||x[3]===tier));
$("computeResource").innerHTML=resources.map(x=>'<option value="'+x.id+'" '+(x.id===active?"selected":"")+'>'+esc(x.name)+'</option>').join("");
$("computeDescription").textContent=r.desc+" · Unit: "+r.unit;
$("computeCompanies").innerHTML=rows.map((x,i)=>'<article class="compute-company"><div class="compute-company-rank">'+String(i+1).padStart(2,"0")+'</div><div class="compute-company-main"><strong>'+esc(x[1])+'</strong><span>'+esc(x[2])+' · '+esc(x[5])+'</span><small>'+esc(x[4])+'</small></div><span class="compute-tier '+x[3]+'">'+(x[3]==="high"?"HIGH-SCALE":"SPECIALIST / REGIONAL")+'</span></article>').join("")||'<p class="compute-empty">No candidate organizations are listed for this resource yet.</p>';
$("computeCount").textContent=rows.length+" candidate organizations";
$("computeMetric").textContent="NOT MEASURED";
$("computeMetricNote").textContent="No verified provider telemetry connected";
$("computeWinner").textContent="Awaiting comparable capacity data";
$("computeWinnerNote").textContent="Company lists are a discovery index, not a consumption ranking.";
}
$("computeResource").addEventListener("change",e=>{active=e.target.value;render()});
$("computeTier").addEventListener("click",e=>{const b=e.target.closest("button[data-tier]");if(!b)return;tier=b.dataset.tier;root.querySelectorAll("[data-tier]").forEach(x=>x.classList.toggle("active",x===b));render()});
render();
})();