import test from 'node:test';
import assert from 'node:assert/strict';
import {newStory,publicStory,storyAction,settleGeneration} from './story-engine.mjs';
const beat=s=>publicStory(s).dialogue[0];
const clue='为什么本应掌握神力的“创世主”，还得在“天使”的帮助下才能创造？';
const step=(s,action,text,complete)=>storyAction(s,{revision:s.revision,action,text},{complete});
test('day three wakes without angel, ignores silent input and keeps the returning portrait centered',async()=>{
 const old=newStory();old.agent.day=2;old.phase='free';old.angelName='星';delete old.inquiryStarted;
 old.asset={id:'old',name:'陆地',modelUrl:'/models/old.obj',day:2};old.request='陆地';
 let s=await step(old,'endDay');const wake=[];
 while(s.phase==='wake3'){wake.push(beat(s));s=await step(s,'next');}
 assert.deepEqual(wake.map(b=>b.cue),['blink',undefined,undefined,undefined,undefined,undefined,'showBase','showBase']);assert.match(wake[2].text,/星那家伙/);
 assert.equal(s.phase,'silent3');assert.deepEqual(publicStory(s).actions,['next','reset']);
 let calls=0;const forbidden=()=>{calls++;throw Error('unexpected AI call');};
 await assert.rejects(step(s,'say','添加火山',forbidden),{status:409});const before=s;
 s=await step(s,'next','添加火山',forbidden);assert.deepEqual(s.agent,before.agent);assert.deepEqual(s.asset,before.asset);assert.equal(s.request,before.request);assert.equal(s.pending,null);assert.doesNotMatch(JSON.stringify(s),/添加火山/);
 assert.equal(s.phase,'return3');assert.equal(beat(s).speaker,'旁白');assert.equal(beat(s).cue,undefined);
 for(const speaker of ['星','旁白','星','星']){s=await step(s,'next');assert.equal(beat(s).speaker,speaker);assert.equal(beat(s).cue,'angelCenter');assert.equal(beat(s).expression,'annoyed');}
 const resumed=structuredClone(s);resumed.thoughts.push(clue);assert.deepEqual((await step(resumed,'next')).thoughts,[clue]);
 s=await step(s,'next');assert.deepEqual(s.thoughts,[clue]);assert.equal(s.phase,'brief');s=await step(s,'next');assert.equal(beat(s).cue,'showBase');s=await step(s,'next');assert.equal(s.phase,'create');assert.equal(calls,0);
 const reply={reply:'我的主。',memory:'交流。',topic:'',fit:0,distinct:0,link:0,risk:0,reason:'回应',expression:'neutral',intent:'chat',nameDecision:'reject',name:''};
 s=await step(s,'say','你好',async()=>reply);assert.equal(s.pending,null);
 s=await step(s,'say','细化河道',async()=>({...reply,intent:'create',fit:3,topic:'河道'}));s=settleGeneration(s,s.pending.id,{id:'new',name:'河道',modelUrl:'/models/new.obj'});assert.equal(s.asset.id,'old');
 s=await step(s,'continueGeneration');assert.equal(s.asset.id,'new');assert.equal(beat(s).text,'您看，它又变了。这才是正确的创造方法。');s=await step(s,'next');assert.equal(beat(s).text,'我的主，您还要再继续吗？');s=await step(s,'next');assert.equal(s.phase,'revise');
 const scores=[s.agent.alertness,s.agent.appreciation];s=await step(s,'finishCreation',undefined,async()=>reply);assert.deepEqual([s.agent.alertness,s.agent.appreciation],scores);assert.equal(s.agent.history.at(-1).text,'');s=await step(s,'next');assert.equal(s.phase,'free');assert.deepEqual(publicStory(s).actions,['endDay','reset']);await assert.rejects(step(s,'say','星？',forbidden),{status:409});assert.equal((await step(s,'endDay')).phase,'wake4');
});
