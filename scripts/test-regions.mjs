import test from 'node:test';
import assert from 'node:assert/strict';
import { regionAt, dcServices, communityPlaces } from '../src/lib/regions.js';

test('unknown locations do not default to Broward',()=>{
 for(const [lat,lng,id] of [[38.9,-77.03,'dc'],[19.43,-99.13,'cdmx'],[26.12,-80.14,'broward'],[25.76,-80.19,'local'],[21.16,-86.85,'local'],[0,0,'local']])
  assert.equal(regionAt({lat,lng},'here').id,id);
});
test('DC separates adult shelters, family intake and food',()=>{
 const family=dcServices('shelter',true), adult=dcServices('shelter',false);
 assert.equal(family.length,1);
 assert.match(family[0].name,/Virginia Williams/);
 assert.equal(adult.length,4);
 assert.ok(adult.every(s=>s.group && s.address.endsWith('Washington, DC')));
 assert.match(dcServices('food',true)[0].name,/Miriam/);
});
test('community data excludes remote, malformed, unrelated and empty responses',()=>{
 const center={lat:38.9,lng:-77.03};
 const place=(name,lat=38.91,lng=-77.04)=>({properties:{osm_type:'N',osm_id:1,osm_value:'social_facility',name},geometry:{coordinates:[lng,lat]}});
 const features=[place('Local Shelter'),place('Florida Shelter',26.12,-80.14),place('Animal Shelter'),place('Food Bank'),place('Shelter',null),{}];
 assert.deepEqual(communityPlaces(features,center,'shelter').map(x=>x.name),['Local Shelter']);
 assert.deepEqual(communityPlaces(features,center,'food').map(x=>x.name),['Food Bank']);
 assert.deepEqual(communityPlaces([],center,'shelter'),[]);
});
