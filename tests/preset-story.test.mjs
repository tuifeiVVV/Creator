import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {newStory,publicStory,storyAction} from '../story-engine.mjs';import {openStory} from '../story-service.mjs';
import {presetPrompt,presetAsset} from '../public/preset-catalog.js';
const creation={reply:'我记住您的构想了。',memory:'受试者提出了构想。',intent:'create',nameDecision:'reject',name:'',fit:3,distinct:1,link:0,risk:0,reason:'符合今日任务',expression:'smile',topic:'天地'};
const chat={...creation,intent:'chat',fit:0,distinct:0,topic:'',reply:'这不符合今天的任务。'};
test('six chapter prompts are canonical, ready but unrevealed, persisted without generation',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'genesis-preset-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 for(let day=1;day<=6;day++){
  const f=join(dir,'day'+day+'.json'),s=newStory();s.phase=day%2?'create':'revise';s.agent.day=day;await writeFile(f,JSON.stringify(s));
  let calls=0,models=0;const opts={complete:async messages=>{calls++;assert.equal(messages.at(-1).content,presetPrompt(day));return creation;},generate:async()=>{models++;throw Error('unexpected generation');}};
  const service=await openStory(f,opts);assert.equal(service.view().presetPrompt,presetPrompt(day));const v=await service.action({action:'say',revision:0,text:day%2?'  	 ':presetPrompt(day)});
  assert.equal(calls,1);assert.equal(v.asset,null);assert.equal(v.presetPrompt,undefined);assert.equal(v.job.status,'ready');assert.equal(v.dialogue.at(-1).text,creation.reply);
  const restored=await openStory(f,opts),revealed=await restored.action({action:'continueGeneration',revision:v.revision});assert.deepEqual(revealed.asset,presetAsset(day));assert.equal(models,0);
 }
});
test('misclassified preset is accepted once in history, while custom and non-creation text are unaffected',async()=>{
 const s=newStory();s.phase='create';const opt={complete:async()=>chat};
 const ready=await storyAction(s,{revision:0,action:'say',text:''},opt);assert.equal(ready.pending.status,'ready');assert.equal(ready.agent.history.length,1);const e=ready.agent.history[0];assert.equal(e.text,presetPrompt(1));assert.equal(e.intent,'create');assert.notEqual(e.reply,chat.reply);assert.equal(e.reply,ready.dialogue.at(-1).text);
 for(const text of [presetPrompt(2),presetPrompt(1)+'等等']) assert.equal((await storyAction(s,{revision:0,action:'say',text},opt)).pending,null);
 s.phase='free';assert.equal(publicStory(s).presetPrompt,undefined);await assert.rejects(storyAction(s,{revision:0,action:'say',text:' '},opt),{status:400});
});