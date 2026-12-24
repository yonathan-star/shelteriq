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

import { localResources } from '../server/local-resources.js';
import { globalDirectories } from '../src/lib/globalDirectories.js';
import { GET } from '../api/places.js';

test('local data survives online provider failure without sending distant matches',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw new Error('unavailable');});
 for(const [lat,lng,country,need,provider] of [[19.43,-99.13,'MX','shelter','INEGI'],[21.16,-86.85,'MX','food','INEGI'],[40.71,-74.01,'US','shelter','HomelessHelp.net'],[43.65,-79.38,'CA','shelter','HomelessHelp.net']]) {
  const data=await localResources({lat,lng},need);
  assert.equal(data.country,country);
  assert.equal(data.partial,true);
  assert.ok(data.items.length);
  assert.ok(data.items.every(s=>s.provider===provider&&s.distance<=12));
 }
 assert.deepEqual((await localResources({lat:0,lng:0},'food')).items,[]);
});
test('UK food locations are bounded and exclude organisation offices',async t=>{
 const record={id:'local',name:'Community Centre',type:'location',address:'London',lat_lng:'51.51,-0.12',urls:{html:'https://www.givefood.org.uk/needs/at/example/'}};
 t.mock.method(globalThis,'fetch',async url=>url.includes('givefood.org.uk')?Response.json([record,{...record,id:'org',type:'organisation'},{...record,id:'remote',lat_lng:'55,-1'}]):Response.json({features:[]}));
 const data=await localResources({lat:51.51,lng:-0.12},'food');
 assert.equal(data.country,'GB');
 assert.deepEqual(data.items.map(x=>x.id),['gf-local']);
});
test('search uses local language and excludes nearby entries across a border',async t=>{
 const urls=[];
 t.mock.method(globalThis,'fetch',async url=>{
  urls.push(url);
  return Response.json({features:['DE','PL'].map((countrycode,i)=>({properties:{countrycode,name:'Tafel Berlin',osm_type:'W',osm_id:i,osm_value:'social_facility'},geometry:{coordinates:[13.4,52.52]}}))});
 });
 const result=await GET(new Request('https://example.org/api/places?lat=52.520123&lng=13.401123&term=food&sources=1'));
 const data=await result.json();
 assert.equal(data.items.length,1);
 assert.equal(data.items[0].id,'way/0');
 assert.equal(new URL(urls[0]).searchParams.get('q'),'Tafel');
 assert.ok(!urls[0].includes('520123'));
});
test('national food networks link to the selected country',()=>{
 for(const [country,slug] of [['JP','japan'],['MX','mexico'],['KE','kenya'],['BR','brazil'],['AU','australia']]){
  assert.ok(globalDirectories(country,'food').some(([,url])=>url.endsWith('/'+slug+'/')));
 }
 assert.ok(!globalDirectories('FR','shelter').some(([,url])=>url.includes('211.org')));
});
test('French residential care facilities are not emergency shelters',()=>{
 const names=["Établissement d'hébergement pour personnes âgées dépendantes","Foyer d'Hébergement et de vie",'Centre d’hébergement d’urgence Parmentier'];
 const places=names.map((name,osm_id)=>({properties:{name,osm_type:'W',osm_id,osm_value:'social_facility'},geometry:{coordinates:[2.35,48.86]}}));
 assert.deepEqual(communityPlaces(places,{lat:48.86,lng:2.35},'shelter').map(s=>s.name),[names[2]]);
});

import { localReferral } from '../src/lib/globalDirectories.js';
test('referrals apply only to the local area and selected need',()=>{
 const tokyo={lat:35.68,lng:139.76},sydney={lat:-33.87,lng:151.21};
 assert.match(localReferral(tokyo,'food').name,/Second Harvest/);
 assert.equal(localReferral(tokyo,'shelter'),null);
 assert.equal(localReferral(sydney,'shelter').phone,'1800 152 152');
 assert.equal(localReferral(sydney,'food'),null);
 assert.equal(localReferral({lat:-37.81,lng:144.96},'shelter'),null);
});
