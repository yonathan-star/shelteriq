import test from 'node:test';
import assert from 'node:assert/strict';
import { relayDemoRequest, shouldRelayDemo } from '../server/demo/shared-service.js';
import * as api from '../api/demo.js';

const origin = 'https://shelteriq-five.vercel.app';
const token = 'a'.repeat(64);
const request = (action, body, headers = {}) => new Request(`${origin}/api/demo?action=${action}`, {
  method:body === undefined ? 'GET' : 'POST', headers:{Origin:origin, ...(body === undefined ? {} : {'Content-Type':'application/json'}), ...headers},
  ...(body === undefined ? {} : {body:JSON.stringify(body)}),
});

test('only the published ShelterIQ project without a direct demo connection uses the shared service', () => {
  const r=request('shelters');
  assert.equal(shouldRelayDemo(r,{}),false);
  assert.equal(shouldRelayDemo(r,{VERCEL:'1'}),true);
  assert.equal(shouldRelayDemo(r,{VERCEL:'1',HOC_DEMO_DATABASE_URL:'configured'}),false);
  assert.equal(shouldRelayDemo(new Request('https://unrelated.example/api/demo'),{VERCEL:'1'}),false);
  assert.equal(shouldRelayDemo(new Request('https://preview.vercel.app/api/demo'),{VERCEL:'1',VERCEL_PROJECT_PRODUCTION_URL:'shelteriq-five.vercel.app'}),true);
});

test('public reads use one fixed backend and are never cached', async () => {
  const r=await relayDemoRequest(request('shelters'),undefined,async (url,options) => {
    assert.equal(String(url),'https://shelteriq-house-of-code.vercel.app/api/demo?action=shelters');
    assert.equal(options.method,'GET'); assert.equal(options.cache,'no-store'); assert.equal(options.redirect,'error');
    return Response.json({demo:true,serverTime:new Date().toISOString(),shelters:[]});
  });
  assert.equal(r.status,200); assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).demo,true);
  let called=false;
  assert.equal((await relayDemoRequest(request('https://other.example'),undefined,()=>{called=true;})).status,404);
  assert.equal(called,false);
});

test('the relay transmits only the fictional session and preserves protected same-site cookies', async () => {
  const body=JSON.stringify({id:'sunrise',version:2,availableBeds:0,admissionsOpen:true});
  const input=request('availability',JSON.parse(body),{Cookie:`other_user=private; sq_hoc_session=${token}; original_session=private`,Authorization:'Bearer private','X-Unrelated':'private'});
  const r=await relayDemoRequest(input,body,async (url,options)=>{
    assert.equal(options.headers.Cookie,`sq_hoc_session=${token}`);
    assert.equal(options.headers.Origin,'https://shelteriq-house-of-code.vercel.app');
    assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers['X-Unrelated'],undefined);
    assert.equal(options.body,body);
    return Response.json({error:'You can update only your assigned shelter.'},{status:403});
  });
  assert.equal(r.status,403);
  const signedIn=await relayDemoRequest(request('login',{}),'{}',async()=>Response.json({staff:{id:'sunrise'}},{headers:{'Set-Cookie':`sq_hoc_session=${token}; Domain=backend.invalid; Path=/; HttpOnly`}}));
  assert.equal(signedIn.headers.get('set-cookie'),`sq_hoc_session=${token}; HttpOnly; SameSite=Strict; Path=/api/demo; Max-Age=3600; Secure`);
  const signedOut=await relayDemoRequest(request('logout',{}),'{}',async()=>Response.json({staff:null},{headers:{'Set-Cookie':'sq_hoc_session=; Path=/api/demo; Max-Age=0'}}));
  assert.match(signedOut.headers.get('set-cookie'),/Max-Age=0; Secure/);
});

test('cross-origin writes are rejected before contacting the shared service', async () => {
  let called=false;
  const r=await relayDemoRequest(request('login',{}, {Origin:'https://other.example'}),'{}',()=>{called=true;});
  assert.equal(r.status,403);assert.equal(called,false);
});

test('failed, redirected, non-JSON or invalid public responses stay unavailable', async () => {
  for(const fetchImpl of [async()=>{throw new Error('private upstream details');},async()=>new Response('<html>unavailable</html>'),async()=>Response.json({demo:false,shelters:[]}),async()=>new Response('broken',{headers:{'Content-Type':'application/json'}}),async()=>Response.json({private:'details'},{status:502})]) {
    const r=await relayDemoRequest(request('shelters'),undefined,fetchImpl);
    assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'Demo service unavailable. Please try again.'});
  }
  const stale=await relayDemoRequest(request('availability',{}),'{}',async()=>Response.json({error:'The record changed. Reload it.'},{status:409}));
  assert.equal(stale.status,409);
});

test('the real API validates incoming writes then delegates without opening the public directory database', async t => {
  const saved={VERCEL:process.env.VERCEL,HOC_DEMO_DATABASE_URL:process.env.HOC_DEMO_DATABASE_URL};
  process.env.VERCEL='1';delete process.env.HOC_DEMO_DATABASE_URL;
  let calls=0;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls++;assert.equal(new URL(url).hostname,'shelteriq-house-of-code.vercel.app');
    return options.method==='GET' ? Response.json({demo:true,shelters:[]}) : Response.json({staff:{id:'sunrise'}},{headers:{'Set-Cookie':`sq_hoc_session=${token}; Path=/api/demo; HttpOnly`}});
  });
  try {
    assert.equal((await api.GET(request('shelters'))).status,200);
    assert.equal((await api.POST(request('login',{email:'sunrise@demo.shelteriq.test',password:'example'}))).status,200);
    assert.equal(calls,2);
    assert.equal((await api.POST(request('login',{}, {Origin:'https://other.example'}))).status,403);
    assert.equal((await api.POST(request('login',{}, {'Content-Type':'text/plain'}))).status,415);
    assert.equal((await api.POST(request('login',{extra:'x'.repeat(9000)}))).status,413);
    assert.equal(calls,2);
  } finally {
    for(const [key,value] of Object.entries(saved)) {if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});
