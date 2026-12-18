/* Deterministic direction-arrow geometry shared by the map and Node tests. */
(function(root){
"use strict";
function arrowDescriptor(from,to){
  if(!Array.isArray(from)||!Array.isArray(to)||from.length<2||to.length<2)return null;
  const [lat1,lng1]=from.map(Number),[lat2,lng2]=to.map(Number);
  if(![lat1,lng1,lat2,lng2].every(Number.isFinite)||Math.abs(lat1)>90||Math.abs(lat2)>90||Math.abs(lng1)>180||Math.abs(lng2)>180)return null;
  const radians=Math.PI/180,phi1=lat1*radians,phi2=lat2*radians;
  const deltaLng=((lng2-lng1+540)%360)-180;
  const delta=deltaLng*radians;
  const y=Math.sin(delta)*Math.cos(phi2);
  const x=Math.cos(phi1)*Math.sin(phi2)-Math.sin(phi1)*Math.cos(phi2)*Math.cos(delta);
  const bearing=(Math.atan2(y,x)*180/Math.PI+360)%360;
  const midpointLng=((lng1+deltaLng/2+540)%360)-180;
  return {position:[(lat1+lat2)/2,midpointLng],bearing};
}
function arrowSvg(color="#d7a77b",bearing=0){
  const safe=/^#[0-9a-f]{3,8}$/i.test(color)?color:"#d7a77b";
  const angle=Number.isFinite(bearing)?bearing-90:0;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 4 21 12 3 20 7 12 3 4Z" fill="'+safe+'" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round" transform="rotate('+angle+' 12 12)"/></svg>';
}
function addFallbackArrow(map,L,from,to,color){
  const descriptor=arrowDescriptor(from,to);
  if(!descriptor||!map||!L||typeof L.marker!=="function"||typeof L.divIcon!=="function")return null;
  const icon=L.divIcon({className:"pipeweb-direction-arrow",html:arrowSvg(color,descriptor.bearing),iconSize:[22,22],iconAnchor:[11,11]});
  return L.marker(descriptor.position,{icon,interactive:false,keyboard:false}).addTo(map);
}
const api={arrowDescriptor,arrowSvg,addFallbackArrow};
root.PipeWebFlowArrows=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
