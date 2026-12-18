"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const {arrowDescriptor,arrowSvg,addFallbackArrow}=require("../src/ui/flow-arrows.js");

test("eastbound corridor arrow points east and sits at segment midpoint",()=>{
 const arrow=arrowDescriptor([0,0],[0,10]);
 assert.ok(Math.abs(arrow.bearing-90)<1e-8);
 assert.deepEqual(arrow.position,[0,5]);
});
test("northbound corridor arrow points north",()=>{
 const arrow=arrowDescriptor([10,20],[20,20]);
 assert.ok(Math.abs(arrow.bearing)<1e-8);
});
test("invalid coordinates never produce an arrow",()=>{
 assert.equal(arrowDescriptor([100,0],[0,1]),null);
 assert.equal(arrowDescriptor([0,0],[NaN,1]),null);
});
test("SVG arrow is directional, visible and escapes untrusted colors",()=>{
 const svg=arrowSvg("url(javascript:alert(1))",90);
 assert.match(svg,/rotate\(0 12 12\)/);
 assert.match(svg,/fill="#d7a77b"/);
 assert.match(svg,/M3 4 21 12 3 20 7 12/);
});
test("fallback Leaflet renderer places an arrow marker at the calculated midpoint",()=>{
 let markerArgs;
 const mockMap={};
 const mockL={
  divIcon:options=>({kind:"icon",...options}),
  marker:(position,options)=>({addTo(map){markerArgs={position,options,map};return this;}})
 };
 const marker=addFallbackArrow(mockMap,mockL,[0,0],[0,8],"#0077b6");
 assert.ok(marker);
 assert.deepEqual(markerArgs.position,[0,4]);
 assert.equal(markerArgs.map,mockMap);
 assert.match(markerArgs.options.icon.html,/fill="#0077b6"/);
});


function renderGeoView(mode,state=null){
 const arrowMarkers=[];
 const listeners={};
 const elements=new Map();
 const makeElement=id=>{
  if(!elements.has(id))elements.set(id,{
   id,value:"air",hidden:false,textContent:"",disabled:false,
   addEventListener(type,handler){this.listeners??={};this.listeners[type]=handler;},
   classList:{toggle(){}}
  });
  return elements.get(id);
 };
 const buttons=["map","world","strategy"].map(view=>({
  dataset:{view},classList:{toggle(){}},
  addEventListener(type,handler){listeners[view]=handler;}
 }));
 const document={
  getElementById:makeElement,
  querySelectorAll(selector){return selector===".view-btn"?buttons:[];}
 };
 const map={
  setView(){return this;},on(){return this;},invalidateSize(){},
  fitBounds(){},hasLayer(){return true;},removeLayer(){}
 };
 const layer=()=>({
  addTo(){return this;},bindTooltip(){return this;},bindPopup(){return this;},
  eachLayer(){return this;}
 });
 const L={
  map(){return map;},
  tileLayer(){return layer();},
  svg(){return layer();},
  polyline(){return layer();},
  circleMarker(){return layer();},
  featureGroup(){
   return {
    getBounds(){
     return {
      isValid(){return true;},
      pad(){return {};}
     };
    }
   };
  },
  divIcon(options){return options;},
  marker(position,options){
   return {addTo(target){arrowMarkers.push({position,options,map:target});return this;}};
  }
 };
 const window={
  L,PipeWebFlowArrows:{arrowDescriptor,arrowSvg,addFallbackArrow},
  PipeWeb:{getState(){return state;}},
  matchMedia(){return {matches:true};},
  addEventListener(){}
 };
 vm.runInNewContext(fs.readFileSync("geo-view.js","utf8"),{
  window,document,navigator:{},L,console,setTimeout(){return 0;},clearTimeout(){}
 });
 listeners[mode]();
 return arrowMarkers;
}

test("world-flow fallback renders a directional arrow for every schematic connection",()=>{
 const markers=renderGeoView("world");
 assert.equal(markers.length,18);
 assert.ok(markers.every(item=>item.map));
 assert.ok(markers.every(item=>item.options.icon.html.includes("<svg")));
});

test("selected geographic route renders an arrow in origin-to-destination order",()=>{
 const state={
  network:{
   nodes:[
    ["A","Origin",0,0,17.0,78.0],
    ["B","Destination",0,0,17.1,78.1]
   ],
   edges:[["A","B"]]
  },
  paths:[{edges:[["A","B"]]}],
  selected:0,origin:"A",destination:"B"
 };
 const markers=renderGeoView("map",state);
 assert.equal(markers.length,1);
 assert.ok(Math.abs(markers[0].position[0]-17.05)<1e-9);
 assert.ok(Math.abs(markers[0].position[1]-78.05)<1e-9);
 assert.match(markers[0].options.icon.html,/fill="#168b61"/);
});

test("antimeridian route arrow uses the short eastbound arc and midpoint",()=>{
 const arrow=arrowDescriptor([10,179],[10,-179]);
 assert.ok(arrow.bearing>89&&arrow.bearing<91);
 assert.equal(Math.abs(arrow.position[1]),180);
});
