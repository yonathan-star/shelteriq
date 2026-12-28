import test, { mock, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
// Exercise the real Postgres SQL offline. Only the transport is replaced.
const pg = new PGlite();
const client = { query(sql, args=[]) { return {sql,args,then(resolve,reject){return pg.query(sql,args).then(result=>result.rows).then(resolve,reject);}}; }, transaction(items) {return pg.transaction(async tx=>{const rows=[];for(const item of items)rows.push((await tx.query(item.sql,item.args)).rows);return rows;});} };
mock.module('@neondatabase/serverless',{namedExports:{neon:()=>client}});
process.env.HOC_DEMO_DATABASE_URL='postgresql://test:test@demo.example/hoc_demo';
process.env.DATABASE_URL='postgresql://test:test@production.example/public';
process.env.HOC_DEMO_ADMIN_PASSWORD='Postgres-test-only-admin-2027';
process.env.VERCEL='1';
const store = await import('../server/demo/store.js');
after(()=>pg.close());
let actor,admin;
test('Postgres migration creates only the isolated schema and persists seeds',async()=>{
  await store.migrateDemo(); assert.equal((await store.listShelters()).length,10);
  const schemas=await pg.query("SELECT schema_name FROM information_schema.schemata WHERE schema_name='shelteriq'");assert.equal(schemas.rows.length,0);
  const s=await store.login('sunrise@demo.shelteriq.test','ShelterDemo!2027');actor=await store.session(s.token);assert.equal(actor.shelterId,'sunrise');
  admin=(await store.login('admin@demo.shelteriq.test',process.env.HOC_DEMO_ADMIN_PASSWORD)).staff;
  assert.equal(await store.limited('test',1),true);assert.equal(await store.limited('test',1),false);
});
test('Postgres updates and audit insert are atomic with conflict protection',async()=>{
  let s=(await store.listShelters()).find(s=>s.id==='sunrise');
  await store.updateAvailability(actor,{id:s.id,version:s.version,availableBeds:0,admissionsOpen:true});
  const results=await Promise.allSettled([4,8].map(availableBeds=>store.updateAvailability(actor,{id:s.id,version:s.version+1,availableBeds,admissionsOpen:true})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  const log=await store.history(actor);assert.equal(log.length,2);
  s=(await store.listShelters()).find(s=>s.id==='sunrise');assert.equal(s.version,3);assert.ok([4,8].includes(s.availableBeds));
});
test('Postgres policy approval updates its state and record in the same statement',async()=>{
  const s=(await store.listShelters()).find(s=>s.id==='sunrise');
  const proposal=await store.requestPolicy(actor,{id:s.id,version:s.version,policy:{hours:'Fictional 9 am–6 pm',walkin:true,groups:['adults','families'],services:['shelter']}});
  await store.reviewPolicy(admin,{id:proposal.id,decision:'approved',reason:'Reviewed fictional policy'});
  assert.equal((await store.policyQueue(admin)).length,0);
  assert.ok((await store.listShelters()).find(s=>s.id==='sunrise').groups.includes('families'));
  await assert.rejects(store.reviewPolicy(admin,{id:proposal.id,decision:'approved',reason:'Already done'}),e=>e.status===409);
});
test('Postgres resets preserve monotonically increasing versions and history',async()=>{
  const before=await store.listShelters();
  await store.resetDemo(admin,'RESET FICTIONAL NETWORK');
  const after=await store.listShelters();assert.equal(after.find(s=>s.id==='sunrise').availableBeds,23);
  for(const s of after)assert.equal(s.version,before.find(b=>b.id===s.id).version+1);
  assert.ok((await store.history(admin)).some(h=>h.action==='reset'));
  await store.migrateDemo();assert.equal((await store.listShelters()).find(s=>s.id==='sunrise').version,after.find(s=>s.id==='sunrise').version);
});

test('Postgres rejected policy records the reason and prevents later approval',async()=>{
  const s=(await store.listShelters()).find(s=>s.id==='sunrise');
  const proposal=await store.requestPolicy(actor,{id:s.id,version:s.version,policy:{hours:'Rejected fictional hours',walkin:true,groups:['adults'],services:['shelter']}});
  await store.reviewPolicy(admin,{id:proposal.id,decision:'rejected',reason:'Fictional policy needs correction'});
  await assert.rejects(store.reviewPolicy(admin,{id:proposal.id,decision:'approved',reason:'Duplicate review'}),e=>e.status===409);
  assert.ok((await store.history(admin)).some(h=>h.action.includes('needs correction')));
  assert.notEqual((await store.listShelters()).find(s=>s.id==='sunrise').hours,'Rejected fictional hours');
});
