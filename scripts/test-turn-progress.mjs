import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackTurn } from '../src/lib/turnProgress.js';

const at = metres => ({ lat: 26 + metres/111200, lng: -80 });
const route = { steps: [0, 3.5, 7.8, 97].map(m => ({maneuver:{location:[-80,at(m).lat]}})) };
const start = trackTurn(null,route,at(0),3,0);
test('initial fix and repeated fixes cannot skip nearby turns',()=>{
 assert.equal(start.advance,false);
 assert.equal(trackTurn(start.fix,route,at(0),3,0).advance,false);
 assert.equal(trackTurn(start.fix,route,at(1),3,0).advance,false);
});
test('approach advances once, repeated fix or manual back stays put',()=>{
 const step=trackTurn(start.fix,route,at(3.5),3,0);
 assert.equal(step.advance,true);
 for(const i of [0,1]) assert.equal(trackTurn(step.fix,route,at(3.5),3,i).advance,false);
 assert.equal(trackTurn(step.fix,route,at(7.8),3,1).advance,true);
});
test('mode change, missing or poor fix, moving away and last step do not advance',()=>{
 for(const args of [[{...route},at(4),3,0],[route,null,3,0],[route,at(4),90,0],[route,at(-5),3,0],[route,at(100),3,3],[route,at(5),3,2]])
   assert.equal(trackTurn(start.fix,...args).advance,false);
});
test('a short first step can finish before the usual movement threshold',()=>{
 const first=trackTurn(null,route,at(0),10,0);
 assert.equal(trackTurn(first.fix,route,at(3.5),10,0).advance,true);
});
