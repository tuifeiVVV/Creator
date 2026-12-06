import test from 'node:test';
import assert from 'node:assert/strict';
import {claimIntro} from '../public/day-intro.js';

test('day two opening belongs to its first wake beat, never the briefing or a follow-up',()=>{
 const wake={experimentId:2424,day:2,phase:'wake2',revision:31,dialogue:[{cue:'blink'}]};
 const first={...wake,day:1,phase:'intro',revision:0};
 const code=claimIntro(first,null);
 assert.equal(code,2424);
 assert.equal(claimIntro(wake,{...first,phase:'free'}),code);
 assert.equal(claimIntro(wake,null),null);
 assert.equal(claimIntro({...wake,revision:32,dialogue:[{}]},null),null);
 assert.equal(claimIntro({...wake,phase:'brief',dialogue:[{}]},null),null);
 const restarted=claimIntro({...first,experimentId:4242,revision:40},wake);
 assert.equal(restarted,4242);
 assert.equal(claimIntro({...wake,experimentId:4242,revision:77},null),restarted);
});
