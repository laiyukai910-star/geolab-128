import assert from "node:assert/strict";
import {locationPair,imageryPlan} from "../src/imagery.js";
import {capturePlan} from "../src/terrainCapture.js";

assert.deepEqual(locationPair("31.23， 121.47"),[31.23,121.47]);
assert.deepEqual(locationPair("https://www.google.com/maps/place/ABC/@-12.5,105.25,13z"),[-12.5,105.25]);
assert.deepEqual(locationPair("https://www.google.com/maps/@?api=1&center=45%2C-110"),[45,-110]);
assert.throws(()=>locationPair("https://maps.app.goo.gl/short"));
assert.equal(locationPair("Shanghai"),null);
for(const lat of [-78,-32,0,37.8651,78]) for(const sizeKm of [4,16,74.24,128,512]){
  const {bounds}=capturePlan({lat,lon:-119.5383,sizeKm},256);
  const p=imageryPlan(bounds,"global");
  assert.ok(p.tiles.length>0 && p.tiles.length<=49);
  assert.equal(new Set(p.tiles.map(t=>t.url)).size,p.tiles.length);
  assert.ok(p.row(0)>=0 && p.row(0)<p.row(.5) && p.row(.5)<p.row(1) && p.row(1)<=p.rows*256);
  assert.ok(p.x>=0 && p.x+p.width<=p.cols*256);
  for(const t of p.tiles){
    const [,z,y,x]=t.url.match(/(\d+)\/(\d+)\/(\d+)\.jpg$/);
    const world=256*2**z;
    const tileWest=(x*256+p.x-t.x)/world*360-180;
    const tileNorth=Math.atan(Math.sinh(Math.PI*(1-2*(y*256+p.row(0)-t.y)/world)))*180/Math.PI;
    assert.ok(Math.abs(tileWest-bounds[0])<1e-8 && Math.abs(tileNorth-bounds[3])<1e-8);
  }
}
const ca=capturePlan({lat:37.86,lon:-119.53,sizeKm:4},256);
assert.match(imageryPlan(ca.bounds,"us").tiles[0].url,/USGSImageryOnly/);
assert.throws(()=>imageryPlan([121,30,122,31],"us"));
console.log("Satellite tile axes, north-up projection, coverage, input formats and tile limits passed");
