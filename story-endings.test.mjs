import test from 'node:test';
import assert from 'node:assert/strict';
import {newStory,publicStory,storyAction,migrateStory} from './story-engine.mjs';
import {inquiryClue,dayThreeClue,boxClue} from './story-beats.mjs';
const chat=risk=>({reply:'回答',memory:'记忆',topic:'',fit:0,distinct:0,link:0,risk,reason:'闲谈',expression:'neutral',intent:'chat',nameDecision:'reject',name:''});
const step=(s,action,risk=0)=>storyAction(s,{action,text:'聊聊',revision:s.revision},{complete:async()=>chat(risk)});
const setup=(day,phase)=>{const s=newStory();s.phase=phase;s.agent.day=day;return s;};
test('alertness at 100 survives later decreases and serialization until end of day',async()=>{
 let s=setup(5,'free');s.agent.alertness=92;s=await step(s,'say',3);assert.equal(s.agent.alertness,100);assert.equal(s.phase,'free');
 s=await step(s,'say');assert.equal(s.agent.alertness,99);s=await step(JSON.parse(JSON.stringify(s)),'endDay');assert.equal(s.endingId,1);assert.equal(s.agent.day,5);
});
test('exploration allows retreat at each distance, box clue only on taking',async()=>{
 let s=setup(4,'free');s.agent.alertness=91;s=await step(s,'startExplore');s=await step(s,'next');
 for(let i=0;i<3;i++){assert.deepEqual(publicStory(s).actions,['walkFar','stopExplore','reset']);assert.equal((await step(s,'stopExplore')).phase,'free');s=await step(s,'walkFar');}
 while(publicStory(s).actions.includes('next'))s=await step(s,'next');const left=await step(await step(s,'leaveBox'),'next');assert.deepEqual(left.thoughts,[]);assert.equal(left.phase,'free');
 s=await step(await step(s,'takeBox'),'next');assert.deepEqual(s.thoughts,[boxClue]);assert.equal(s.agent.alertness,100);assert.equal((await step(s,'endDay')).endingId,1);
});
test('confrontation stops at first missing clue (2→3→4→1); boundary is exactly ten',async()=>{
 const clues=[inquiryClue,dayThreeClue,boxClue,'「星」……这算什么名字，怎么还带着编码？'];const markers=['灭亡的理由','本身创造世界','“受试者”是谁','我知道，是“Adam”'];
 for(let missing=0;missing<=4;missing++)for(const score of [9,10]){let s=setup(7,'free7');s.angelName='星';s.thoughts=clues.filter((_,i)=>i!==missing);s.agent.appreciation=score;s=await step(s,'endDay');const lines=[];
  while(s.phase==='finale7'){const v=publicStory(s);lines.push(v.dialogue[0].text);s=await step(s,v.actions[0]);}
  assert.deepEqual(markers.map(text=>lines.some(l=>l.includes(text))),markers.map((_,i)=>i<missing));assert.equal(s.endingId,missing===4?4:score===9?2:3);
  if(missing===4)assert.ok(lines.some(l=>l.includes(score===9?'挣扎':'绝望')));}
});
test('legacy completed third day resumes day four once with name, thoughts and world intact',()=>{
 const s=setup(3,'complete');s.asset={id:'sky'};s.angelName='星';s.thoughts=[inquiryClue];const v=migrateStory(s);assert.equal(v.agent.day,4);assert.equal(v.phase,'wake4');assert.deepEqual(v.worldAsset,s.asset);assert.equal(v.angelName,'星');assert.deepEqual(v.thoughts,s.thoughts);assert.equal(migrateStory(v),v);
});
