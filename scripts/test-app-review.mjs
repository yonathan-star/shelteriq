import test from 'node:test';
import assert from 'node:assert/strict';
import { readOutreachState } from '../src/lib/outreachState.js';
import { hub, refreshServices } from '../src/lib/serviceRepository.js';
import { services } from '../src/data/services.js';
import { preventionPrograms } from '../src/data/prevention.js';

test('outreach restores the filters and completed results together after navigation', () => {
  const state={activeTab:'intelligence',requestedNeed:'food',broadArea:'north',query:'Food in north Broward',results:[services[0]],hasSearched:true,notice:'Directory matches'};
  assert.deepEqual(readOutreachState(JSON.stringify(state)),state);
});

test('outreach does not reuse results whose original filters are unknown or invalid', () => {
  for(const extra of [{},{requestedNeed:'invalid',broadArea:'north'},{requestedNeed:'food',broadArea:'invalid'}]) {
    const restored=readOutreachState(JSON.stringify({query:'food',results:[services[0]],hasSearched:true,...extra}));
    assert.deepEqual(restored.results,[]);assert.equal(restored.hasSearched,false);assert.equal(restored.query,'food');
  }
});

test('unsubmitted outreach input and malformed stored data cannot masquerade as completed results', () => {
  const pending=readOutreachState(JSON.stringify({requestedNeed:'food',broadArea:'north',query:'food',results:[services[0]],hasSearched:false}));
  assert.deepEqual(pending.results,[]);assert.equal(pending.hasSearched,false);
  for(const raw of ['broken', 'null', '[]', JSON.stringify({query:'x'.repeat(3001)})])assert.equal(readOutreachState(raw).query,'');
  assert.deepEqual(readOutreachState(JSON.stringify({query:'food',requestedNeed:'food',broadArea:'north',results:[{}],hasSearched:true})).results,[]);
});

test('directory requests abort a stalled connection and still surface normal API errors', async t => {
  const keepAlive=setTimeout(()=>{},1000);
  t.mock.method(globalThis,'fetch',async(url,options)=>new Promise((resolve,reject)=>{
    options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
  }));
  try {await assert.rejects(hub('services',undefined,{timeoutMs:15}),{name:'TimeoutError'});}
  finally {clearTimeout(keepAlive);}
  t.mock.restoreAll();
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'Sign in required'},{status:401}));
  await assert.rejects(hub('metrics'),error=>error.status===401&&error.message==='Sign in required');
});

test('a directory timeout keeps the saved directory available for matching', async t => {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const originalServices=[...services], originalPrograms=[...preventionPrograms];
  const cached={items:[{...services[0],name:'Saved test directory'}],programs:[...preventionPrograms]};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>key==='sq_directory'?JSON.stringify(cached):null}});
  t.mock.method(globalThis,'fetch',async()=>{throw new DOMException('Timed out','TimeoutError');});
  try {
    const result=await refreshServices();assert.equal(result.offline,true);assert.equal(services[0].name,'Saved test directory');assert.equal(services.length,1);
  } finally {
    services.splice(0,services.length,...originalServices);preventionPrograms.splice(0,preventionPrograms.length,...originalPrograms);
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;
  }
});
