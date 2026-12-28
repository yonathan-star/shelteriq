import test from 'node:test';
import assert from 'node:assert/strict';
process.env.HOC_DEMO_DB_PATH = ':memory:';
process.env.HOC_DEMO_ADMIN_PASSWORD = 'Test-only-admin-password-2027';
delete process.env.HOC_DEMO_DATABASE_URL;
delete process.env.VERCEL;
import { seedShelters, demoPassword } from '../server/demo/seed.js';
import { availability, eligible, rankShelters, validateAvailability, DEMO_FRESH_MS } from '../src/demo/model.js';
import { networkLocation, networkUrl } from '../src/demo/navigation.js';
const store = await import('../server/demo/store.js');
const api = await import('../api/demo.js');
const filters = { group:'adults', service:'shelter', walkin:true };
const post = (action, input, cookie='', headers={}) => api.POST(new Request('http://localhost/api/demo?action='+action, {method:'POST',headers:{'Content-Type':'application/json', cookie,...headers},body:JSON.stringify(input)}));
const get = (action, cookie='') => api.GET(new Request('http://localhost/api/demo?action='+action,{headers:{cookie}}));
const account = async id => {
  const result = await post('login',{email:id+'@demo.shelteriq.test',password:id==='admin'?process.env.HOC_DEMO_ADMIN_PASSWORD:demoPassword});
  assert.equal(result.status,200); return result.headers.get('set-cookie').split(';')[0];
};
let sunrise, harbor, admin;
test('the fictional network has same-site deep links and never captures real app URLs',()=>{
  for(const pathname of ['/', '/demographic', '/api/demo']) assert.equal(networkLocation({pathname,search:'?view=staff'}),null);
  assert.deepEqual(networkLocation({pathname:'/demo',search:''}),{view:'intake'});
  for(const view of ['intake','results','map','staff']) {
    const url=new URL(networkUrl(view),'https://shelteriq-five.vercel.app');
    assert.equal(url.origin,'https://shelteriq-five.vercel.app');
    assert.deepEqual(networkLocation(url),{view});
  }
  assert.deepEqual(networkLocation({pathname:'/demo/',search:'?view=https://example.com'}),{view:'intake'});
  assert.equal(networkUrl('https://example.com'),'/demo');
});
test('seed is exactly ten fictional shelters, with eligibility applied before ranking',()=>{
  const list=seedShelters();assert.equal(list.length,10);
  const matches=rankShelters(list,filters,Date.now());
  assert.equal(matches[0].id,'sunrise');assert.equal(matches[1].id,'harbor');
  assert.ok(matches.every(s=>eligible(s,filters)));
  assert.ok(!matches.some(s=>['meadow','anchor','pathway','riverbend'].includes(s.id)));
  assert.ok(rankShelters(list,{...filters,group:'families'},Date.now()).every(s=>s.groups.includes('families')));
  assert.ok(rankShelters(list,{...filters,group:'veterans'},Date.now()).some(s=>s.id==='anchor'));
});
test('stale, invalid, missing, future and offline counts are unconfirmed',()=>{
  const [s]=seedShelters();
  assert.equal(availability(s,Date.now()),'available');
  assert.equal(availability({...s,availableBeds:0},Date.now()),'full');
  assert.equal(availability({...s,admissionsOpen:false},Date.now()),'full');
  for(const x of [{...s,confirmedAt:null},{...s,confirmedAt:'bad'},{...s,availableBeds:null},{...s,confirmedAt:new Date(Date.now()+60000).toISOString()}])assert.equal(availability(x,Date.now()),'unconfirmed');
  assert.equal(availability(s,Date.parse(s.confirmedAt)+DEMO_FRESH_MS),'unconfirmed');
  assert.equal(availability(s,Date.now(),false),'unconfirmed');
});
test('invalid counts cannot reach storage',()=>{
  for(const availableBeds of [-1,101,1.5,'23',NaN,null])assert.throws(()=>validateAvailability({availableBeds,admissionsOpen:true},100));
  assert.throws(()=>validateAvailability({availableBeds:1,admissionsOpen:'true'},100));
});
test('public endpoint contains only fictional records and no account/session secrets',async()=>{
  const r=await get('shelters'),body=await r.json();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(body.shelters.length,10);assert.ok(body.demo);
  assert.ok(!JSON.stringify(body).includes('password_hash'));assert.ok(body.shelters.every(s=>s.address.includes('Fictional')));
  assert.equal((await get('history')).status,401);assert.equal((await get('policies')).status,401);
});
test('real password checks issue protected expiring sessions',async()=>{
  assert.equal((await post('login',{email:'sunrise@demo.shelteriq.test',password:'wrong'})).status,401);
  assert.equal((await post('login',{email:'missing@demo.shelteriq.test',password:'wrong'})).status,401);
  const response=await post('login',{email:'sunrise@demo.shelteriq.test',password:demoPassword});
  assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Path=\/api\/demo; Max-Age=3600/);
  sunrise=response.headers.get('set-cookie').split(';')[0];harbor=await account('harbor');admin=await account('admin');
  assert.equal((await (await get('session',sunrise)).json()).staff.shelterId,'sunrise');
});
test('authorization is enforced on every write and administrator route',async()=>{
  const input={id:'sunrise',version:1,availableBeds:0,admissionsOpen:true};
  assert.equal((await post('availability',input)).status,401);
  assert.equal((await post('availability',input,harbor)).status,403);
  assert.equal((await post('reset',{confirmation:'RESET FICTIONAL NETWORK'},sunrise)).status,403);
  assert.equal((await post('expire',{},sunrise)).status,403);
  assert.equal((await get('policies',sunrise)).status,403);
});
test('bed count changes reorder a separate client response and reopen in both directions',async()=>{
  let list=(await (await get('shelters')).json()).shelters;
  let s=list.find(s=>s.id==='sunrise');
  for(const n of [-1,101,1.2])assert.equal((await post('availability',{id:s.id,version:s.version,availableBeds:n,admissionsOpen:true},sunrise)).status,400);
  let response=await post('availability',{id:s.id,version:s.version,availableBeds:0,admissionsOpen:true},sunrise);assert.equal(response.status,200);
  list=(await (await get('shelters')).json()).shelters;
  assert.equal(rankShelters(list,filters,Date.now())[0].id,'harbor');
  s=list.find(s=>s.id==='sunrise');
  response=await post('availability',{id:s.id,version:s.version,availableBeds:23,admissionsOpen:true},sunrise);assert.equal(response.status,200);
  list=(await (await get('shelters')).json()).shelters;
  assert.equal(rankShelters(list,filters,Date.now())[0].id,'sunrise');
  const log=(await (await get('history',sunrise)).json()).items;assert.equal(log.length,2);assert.ok(log.every(h=>h.actor==='sunrise'));assert.equal(log[0].record.after.availableBeds,23);
  assert.equal((await (await get('history',harbor)).json()).items.length,0);
});
test('two simultaneous edits preserve one update and reject the stale version',async()=>{
  const s=(await store.listShelters()).find(s=>s.id==='sunrise');
  const results=await Promise.all([17,19].map(availableBeds=>post('availability',{id:s.id,version:s.version,availableBeds,admissionsOpen:true},sunrise)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await store.listShelters()).find(x=>x.id===s.id).version,s.version+1);
});
test('policy edits require review and stale approvals cannot overwrite newer availability',async()=>{
  const s=(await store.listShelters()).find(s=>s.id==='sunrise');
  const input={id:s.id,version:s.version,policy:{hours:'Demo new intake hours',walkin:true,groups:['families'],services:['shelter']}};
  assert.equal((await post('policy',input,harbor)).status,403);
  assert.equal((await post('policy',{...input,policy:{...input.policy,groups:['invented']}},sunrise)).status,400);
  const receipt=await (await post('policy',input,sunrise)).json();
  assert.deepEqual((await store.listShelters()).find(x=>x.id===s.id).groups,['adults']);
  assert.equal((await post('review',{id:receipt.id,decision:'approved',reason:'Demo reviewed'},sunrise)).status,403);
  assert.equal((await post('review',{id:receipt.id,decision:'approved',reason:'Demo reviewed'},admin)).status,200);
  assert.deepEqual((await store.listShelters()).find(x=>x.id===s.id).groups,['families']);
  assert.equal((await post('review',{id:receipt.id,decision:'approved',reason:'Duplicate'},admin)).status,409);
  const next=(await store.listShelters()).find(x=>x.id===s.id);
  const second=await (await post('policy',{...input,version:next.version},sunrise)).json();
  await post('availability',{id:next.id,version:next.version,availableBeds:10,admissionsOpen:true},sunrise);
  assert.equal((await post('review',{id:second.id,decision:'approved',reason:'Outdated proposal'},admin)).status,409);
});
test('administrator can demonstrate expiry and reset all records without reusing versions',async()=>{
  assert.equal((await post('expire',{},admin)).status,200);
  let list=await store.listShelters();assert.equal(availability(list.find(s=>s.id==='sunrise'),Date.now()),'unconfirmed');
  const before=Object.fromEntries(list.map(s=>[s.id,s.version]));
  assert.equal((await post('reset',{},admin)).status,400);
  assert.equal((await post('reset',{confirmation:'RESET FICTIONAL NETWORK'},admin)).status,200);
  list=await store.listShelters();assert.equal(list.length,10);assert.equal(list.find(s=>s.id==='sunrise').availableBeds,23);assert.equal(rankShelters(list,filters,Date.now())[0].id,'sunrise');
  assert.ok(list.every(s=>s.version===before[s.id]+1));assert.equal((await (await get('policies',admin)).json()).items.length,0);
});
test('logout revokes the session and cross-origin or malformed requests are rejected',async()=>{
  assert.equal((await post('logout',{},harbor)).status,200);
  assert.equal((await (await get('session',harbor)).json()).staff,null);
  assert.equal((await post('login',{},'',{Origin:'https://other.example'})).status,403);
  assert.equal((await post('login',{},'',{'Content-Type':'text/plain'})).status,415);
  assert.equal((await post('login',{data:'x'.repeat(9000)})).status,413);
  assert.equal((await api.POST(new Request('http://localhost/api/demo?action=login',{method:'POST',headers:{'Content-Type':'application/json'},body:'broken'}))).status,400);
});
test('hosted demo fails closed without its own database and refuses the production database',async()=>{
  process.env.VERCEL='1';
  assert.equal((await get('shelters')).status,503);
  process.env.DATABASE_URL='postgresql://example:example@ep-test.example/neondb';process.env.HOC_DEMO_DATABASE_URL=process.env.DATABASE_URL;
  const response=await get('shelters');assert.equal(response.status,503);assert.match((await response.json()).error,/different database/);
  delete process.env.HOC_DEMO_DATABASE_URL;delete process.env.DATABASE_URL;delete process.env.VERCEL;
});
