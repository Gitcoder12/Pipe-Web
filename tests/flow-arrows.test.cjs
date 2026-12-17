"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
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
 assert.match(svg,/rotate\(90 12 12\)/);
 assert.match(svg,/fill="#d7a77b"/);
 assert.match(svg,/M3 12 21 4 16 12 21 20/);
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
