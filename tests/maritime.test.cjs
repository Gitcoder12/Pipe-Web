const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("src/feeds/maritime.js", "utf8");
const sent = [];
class FakeWebSocket {
  constructor(url) { this.url=url; FakeWebSocket.last=this; }
  send(value) { sent.push(JSON.parse(value)); }
  close() { this.closed=true; }
}
const window = { WebSocket: FakeWebSocket };
vm.runInNewContext(source, { window, setInterval:()=>1, clearInterval:()=>{}, setTimeout:()=>1, clearTimeout:()=>{}, Date, Map, Set, JSON, Number, String });
const feed = window.PipeWebMaritime;
assert.ok(feed);
feed.connect([[54,-5],[72,32]]);
const ws = FakeWebSocket.last;
assert.equal(ws.url,"wss://stream.openseafeed.com/v1/stream");
ws.onopen();
assert.deepEqual(sent[0].BoundingBoxes,[[[54,-5],[72,32]]]);
assert.deepEqual(sent[0].FilterMessageTypes,["PositionReport"]);
let latest;
feed.subscribe(value=>{latest=value;});
ws.onmessage({data:JSON.stringify({MessageType:"PositionReport",MetaData:{MMSI:123456789,ShipName:"TEST VESSEL",latitude:12.5,longitude:77.2},Message:{PositionReport:{Sog:12.4,Cog:91.2}}})});
assert.equal(feed.ships.size,1);
const ship=feed.ships.get("123456789");
assert.equal(ship.name,"TEST VESSEL");
assert.equal(ship.sog,12.4);
assert.equal(ship.cog,91.2);
assert.equal(ship.lat,12.5);
ws.onmessage({data:JSON.stringify({MessageType:"ShipStaticData",MetaData:{MMSI:123456789}})});
assert.equal(feed.ships.size,1,"non-position reports must be ignored");
feed.disconnect();
assert.equal(feed.status,"DISCONNECTED");
console.log("Maritime feed tests passed.");


// Events from a replaced socket must not alter the active connection or feed.
feed.connect([[10,10],[20,20]]);
const oldSocket = FakeWebSocket.last;
const staleOpen = oldSocket.onopen;
const staleMessage = oldSocket.onmessage;
const staleClose = oldSocket.onclose;
feed.connect([[30,30],[40,40]]);
const activeSocket = FakeWebSocket.last;
staleOpen();
staleMessage({data:JSON.stringify({MessageType:"PositionReport",MetaData:{MMSI:987654321,latitude:1,longitude:2},Message:{PositionReport:{}}})});
staleClose();
assert.equal(feed.ws, activeSocket);
assert.equal(feed.status, "CONNECTING");
assert.equal(feed.ships.has("987654321"), false);
activeSocket.onopen();
assert.equal(feed.status, "LIVE");

// finiteNumber must reject null, undefined, booleans, empty/whitespace strings, NaN, Infinity.
assert.equal(feed.finiteNumber(null), null);
assert.equal(feed.finiteNumber(undefined), null);
assert.equal(feed.finiteNumber(true), null);
assert.equal(feed.finiteNumber(false), null);
assert.equal(feed.finiteNumber(""), null);
assert.equal(feed.finiteNumber("   \t\n "), null);
assert.equal(feed.finiteNumber(NaN), null);
assert.equal(feed.finiteNumber(Infinity), null);
assert.equal(feed.finiteNumber(-Infinity), null);
assert.equal(feed.finiteNumber({}), null);
assert.equal(feed.finiteNumber([]), null);
assert.equal(feed.finiteNumber(0), 0);
assert.equal(feed.finiteNumber(" 12.5 "), 12.5);

// Empty, whitespace, boolean, out-of-range, and Null Island (0, 0) AIS frames must be rejected.
const badFrames = [
  { MMSI: 111000001, latitude: "", longitude: "" },
  { MMSI: 111000002, latitude: "   ", longitude: "77.2" },
  { MMSI: 111000003, latitude: 12.5, longitude: "  " },
  { MMSI: 111000004, latitude: true, longitude: false },
  { MMSI: 111000005, latitude: 0, longitude: 0 },
  { MMSI: 111000006, latitude: 91, longitude: 10 },
  { MMSI: 111000007, latitude: -90.1, longitude: 10 },
  { MMSI: 111000008, latitude: 10, longitude: 180.5 },
  { MMSI: 111000009, latitude: 10, longitude: -181 },
  { MMSI: "   ", latitude: 10, longitude: 20 }
];
for (const meta of badFrames) {
  activeSocket.onmessage({ data: JSON.stringify({ MessageType: "PositionReport", MetaData: meta, Message: { PositionReport: {} } }) });
}
assert.equal(feed.ships.size, 0, "All invalid/empty/out-of-range/Null-Island AIS frames must be dropped");

// Valid non-(0,0) equator coordinate, fallback from empty MetaData string to PositionReport number, and empty Sog/Cog -> null.
activeSocket.onmessage({
  data: JSON.stringify({
    MessageType: "PositionReport",
    MetaData: { MMSI: 222000001, ShipName: " EQUATOR RUNNER ", latitude: "", longitude: "   " },
    Message: { PositionReport: { Latitude: 0, Longitude: 15.25, Sog: "", Cog: "  " } }
  })
});
assert.equal(feed.ships.size, 1);
const eqShip = feed.ships.get("222000001");
assert.equal(eqShip.lat, 0);
assert.equal(eqShip.lon, 15.25);
assert.equal(eqShip.sog, null, "Empty string Sog must become null, not 0");
assert.equal(eqShip.cog, null, "Whitespace Cog must become null, not 0");
assert.equal(eqShip.name, "EQUATOR RUNNER");

feed.disconnect();
console.log("Maritime coordinate validation & stale-socket tests passed.");
