import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {newStory,publicStory,settleGeneration,storyAction} from './story-engine.mjs';
import {openStory} from './story-service.mjs';
const forbidden=()=>assert.fail('skip must not call providers');
const act=(s,action='skipStage',revision=s.revision)=>storyAction(s,{action,revision},{complete:forbidden});
const shape={id:'fixture',name:'fixture',modelUrl:'/models/fixture.obj'};
test('skip all seven days without inventing assets, memories or clues',async()=>{
 let s=newStory();for(let day=1;day<=7;day++){
  assert.equal(s.agent.day,day);assert.equal(publicStory(s).stageIndex,0);
  s=await act(s);assert.equal(s.phase,day===7?'rest7':'create');assert.equal(publicStory(s).stageIndex,1);
  s=await act(s);assert.equal(s.phase,day===7?'free7':'free');assert.equal(publicStory(s).stageIndex,2);
  s=await act(s);assert.deepEqual(s.agent.history,[]);assert.deepEqual(s.thoughts,[]);assert.equal(s.agent.appreciation,40);assert.deepEqual(publicStory(s).gallery,[]);
 }assert.equal(s.phase,'finale7');assert.equal(publicStory(s).stageIndex,null);await assert.rejects(act(s),{status:409});
 while(s.phase==='finale7')s=await act(s,'next');assert.equal(s.endingId,3);s=await act(s,'finishEnding');await assert.rejects(act(s),{status:409});
});
test('skip partial scenes preserves earned clues and memories, and respects alert ending',async()=>{
 const s=newStory();s.phase='return3';s.agent.day=3;s.agent.history=[{day:1,memory:'既有记忆'}];s.thoughts=['既有线索'];s.asset=shape;
 let n=await act(s);assert.equal(n.phase,'create');assert.deepEqual(n.agent,s.agent);assert.deepEqual(n.thoughts,s.thoughts);assert.deepEqual(n.asset,s.asset);
 n.phase='explore';n.agent.day=4;n.alertLatched=true;n=await act(n);assert.equal(n.endingId,1);assert.deepEqual(n.thoughts,s.thoughts);
});
test('pending, failed and unpublished ready work can be abandoned without stale writes',async()=>{
 const s=newStory(9);s.phase='generating';s.pending={id:'old',status:'pending',from:'create'};
 for(const input of [s,settleGeneration(s,'old',null),settleGeneration(s,'old',shape)]){
  const next=await act(input,'skipStage',input.pending.status==='ready'?9:input.revision);assert.equal(next.phase,'free');assert.equal(next.pending,null);assert.equal(next.asset,null);assert.equal(settleGeneration(next,'old',shape),next);
  await assert.rejects(act(next,'skipStage',input.revision),{status:409});
 }
});
test('concurrent navigation advances once, reload resumes, day six uses private fallback inputs',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'story-skip-'));t.after(()=>rm(dir,{recursive:true,force:true}));const save=join(dir,'fixture.json');
 let input;const providers={complete:async()=>({reply:'收到',memory:'记下真实输入',topic:'栖息',fit:3,distinct:1,link:1,risk:0,reason:'合题',expression:'neutral',intent:'create',nameDecision:'reject',name:''}),generate:args=>{input=args;return new Promise(()=>{});}};
 let svc=await openStory(save,providers);const click=()=>svc.action({revision:svc.view().revision,action:'skipStage'});
 const pair=await Promise.allSettled([click(),click()]);assert.equal(pair.filter(r=>r.status==='fulfilled').length,1);assert.equal(pair.find(r=>r.status==='rejected').reason.status,409);assert.equal(svc.view().phase,'create');
 svc=await openStory(save,providers);assert.equal(svc.view().phase,'create');while(svc.view().day<6)await click();await click();
 await svc.action({revision:svc.view().revision,action:'say',text:'我想让生物住在山上'});assert.equal(input.world.presetDay,4);assert.equal(input.creature.presetDay,5);assert.deepEqual(svc.view().gallery,[]);await click();assert.equal(svc.view().phase,'free');assert.equal((await openStory(save,providers)).view().job,null);
});
