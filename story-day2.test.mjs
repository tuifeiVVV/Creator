import test from 'node:test';
import assert from 'node:assert/strict';
import {newStory,storyAction,publicStory,settleGeneration} from './story-engine.mjs';
const baseline={reply:'我的主。',memory:'谈了谈。',topic:'',fit:0,distinct:0,link:0,risk:3,reason:'回应玩家',expression:'neutral',intent:'chat',nameDecision:'reject',name:''};
const step=(s,action,text,output={})=>storyAction(s,{revision:s.revision,action,text},{complete:async()=>({...baseline,...output})});
const beat=s=>publicStory(s).dialogue.at(-1);
const dayOne=()=>Object.assign(newStory(),{phase:'free',asset:{id:'base',name:'陆地',day:1,modelUrl:'/models/base.glb'},request:'无边的陆地'});
const dayTwo=()=>{const s=dayOne();s.agent.day=2;delete s.inquiryStarted;return s;}; // legacy day-two save

test('morning carries yesterday’s world until the player reveals the replacement',async()=>{
 let s=dayOne();s.angelName='星';s=await step(s,'endDay');assert.equal(beat(s).cue,'blink');s=await step(s,'next');assert.match(beat(s).text,/现在该叫她“星”/);
 s=await step(s,'next');s=await step(s,'next');assert.equal(s.phase,'morning2');assert.equal(beat(s).speaker,'星');assert.match(beat(s).text,/还适应吗/);s=await step(s,'say','很好');assert.equal(s.agent.history.at(-1).stage,'morning2');
 s=await step(s,'startTask');const cues=[];while(s.phase==='brief'){cues.push(beat(s).cue);s=await step(s,'next');}assert.deepEqual(cues,[undefined,undefined,'showBase','showBase']);
 s=await step(s,'say','在陆地中间隆起山脉',{intent:'create',fit:3,topic:'山'});assert.equal(s.request,'无边的陆地');s=settleGeneration(s,s.pending.id,{id:'ridge',name:'山',modelUrl:'/models/ridge.obj'});assert.equal(publicStory(s).asset.id,'base');s=await step(s,'continueGeneration');assert.equal(s.request,'在陆地中间隆起山脉');assert.equal(publicStory(s).asset.id,'ridge');assert.match(beat(s).text,/这副模样/);assert.equal(beat(s).cue,'clap');s=await step(s,'next');assert.equal(beat(s).cue,undefined);
});
async function ask(s){s=await step(s,'startInquiry');assert.equal(beat(s).text,(s.angelName||'天使')+'，我有个问题要问你，你能如实回答我吗？');for(let i=0;i<4;i++)s=await step(s,'next');assert.equal(s.phase,'inquiryReply');assert.equal(s.dialogue.length,1);assert.equal(s.agent.history.at(-1).text,'');s=await step(s,'next');assert.equal(beat(s).speaker,'旁白');s=await step(s,'next');assert.equal(s.phase,'inquiryAsk');return s;}
test('legacy free save can decline the event, skip the question, or ask exactly once',async()=>{
 const start=dayTwo(),end=await step(start,'endDay');assert.equal(end.agent.day,3);assert.deepEqual(end.thoughts,[]);start.angelName='星';const s=await ask(start);const initial=start.agent.alertness;
 assert.equal(s.agent.alertness,initial+10);assert.equal(s.agent.history.at(-1).alertnessDelta,10);const skip=await step(s,'skipInquiry');assert.equal(skip.phase,'free');assert.deepEqual(skip.thoughts,[]);assert.equal(skip.agent.alertness,s.agent.alertness);await assert.rejects(step(skip,'startInquiry'),{status:409});
 const answer=await step(JSON.parse(JSON.stringify(s)),'say','我为什么不记得？');assert.equal(answer.phase,'inquiryAnswer');assert.equal(answer.agent.alertness,initial+20);assert.equal(answer.agent.appreciation,start.agent.appreciation);assert.deepEqual(answer.agent.history.map(e=>[e.stage,e.alertnessDelta]),[['inquiryExplain',10],['inquiryFollowup',10]]);assert.equal(answer.thoughts.length,1);assert.match(answer.thoughts[0],/为什么自己没有相关记忆/);await assert.rejects(step(answer,'say','再追问'),{status:409});const free=await step(answer,'next');assert.equal(free.phase,'free');assert.ok(!publicStory(free).actions.includes('startInquiry'));assert.equal((await step(free,'endDay')).agent.day,3);
});
test('unnamed angel fallback and capped inquiry deltas',async()=>{
 let wake=await step(dayOne(),'endDay');wake=await step(wake,'next');assert.doesNotMatch(beat(wake).text,/现在该叫|undefined|具体名称/);const s=dayTwo();s.agent.alertness=96;const reply=await ask(s),answer=await step(reply,'say','为什么？');assert.equal(answer.agent.alertness,100);assert.deepEqual(answer.agent.history.map(e=>e.alertnessDelta),[4,0]);
});
