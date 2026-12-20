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
feed.disconnect();


// Empty provider strings are missing values, not valid zero coordinates.
feed.connect([[0, 0], [1, 1]]);
const coordinateSocket = FakeWebSocket.last;
coordinateSocket.onopen();
coordinateSocket.onmessage({data:JSON.stringify({MessageType:"PositionReport",MetaData:{MMSI:111111111,latitude:"",longitude:"77.2"},Message:{PositionReport:{}}})});
coordinateSocket.onmessage({data:JSON.stringify({MessageType:"PositionReport",MetaData:{MMSI:222222222,latitude:"12.5",longitude:"   "},Message:{PositionReport:{}}})});
assert.equal(feed.ships.has("111111111"), false);
assert.equal(feed.ships.has("222222222"), false);
feed.disconnect();

// Keep untrusted live-feed growth bounded when providers send many unique MMSIs.
feed.connect([[0, 0], [1, 1]]);
const boundedSocket = FakeWebSocket.last;
boundedSocket.onopen();
for (let index = 0; index < 5001; index += 1) {
  boundedSocket.onmessage({data:JSON.stringify({
    MessageType:"PositionReport",
    MetaData:{MMSI:String(300000000 + index),latitude:1,longitude:1},
    Message:{PositionReport:{}}
  })});
}
assert.equal(feed.ships.size, 5000, "the in-memory vessel cache must stay bounded");
assert.equal(feed.ships.has("300000000"), false, "oldest vessel is evicted first");
assert.equal(feed.ships.has("300005000"), true, "newest vessel is retained");
feed.disconnect();
