import test from 'node:test';
import assert from 'node:assert/strict';
import {newStory,storyAction,publicStory,settleGeneration} from '../story-engine.mjs';
test('a fresh game with every stage skipped reaches ending three without creations or clues',async()=>{
 let s=newStory();const noModel={complete:async()=>assert.fail('skip-only route called model')};
 for(let i=0;i<80 && s.phase!=='ending';i++){
  const v=publicStory(s),action=Number.isInteger(v.stageIndex)?'skipStage':'next';if(action==='next')assert.ok(v.actions.includes(action),s.phase);
  s=await storyAction(s,{action,revision:v.revision},noModel);
 }
 assert.equal(s.phase,'ending');assert.equal(s.endingId,3);assert.equal(s.asset,null);assert.deepEqual(s.thoughts,[]);
 s=await storyAction(s,{action:'finishEnding',revision:s.revision},noModel);assert.equal(s.phase,'postgame');
});
// Do not seed clues, scores, gallery, or chapter numbers: reach the true ending by playing.
test('all four thoughts and the true ending are reachable in one fresh game',async()=>{
 let s=newStory(), days=new Set(), creations=[];
 for(let i=0;i<360 && s.phase!=='postgame';i++){
  const v=publicStory(s); days.add(v.day);
  if(s.pending?.status==='pending'){
    creations.push(v.day);s=settleGeneration(s,s.pending.id,{id:'d'+v.day,name:'第'+v.day+'日作品',modelUrl:'/models/day'+v.day+'.obj'});continue;
  }
  const choices=['continueGeneration','startNaming','startInquiry','startExplore','takeBox','walkFar','askContinue','startTask','finishCreation','findAngel','askTask','leaveWorld','finishEnding','next','endDay','say'];
  const action=choices.find(a=>v.actions.includes(a));assert.ok(action,'no route at '+s.phase);
  const creating=s.phase==='create',name=s.phase==='playerName'?'星':s.phase==='angelName'?'adam'+s.agent.id:'';
  const response={reply:'我的主。'+name,memory:'记住今天的谈话。',topic:creating?'主题':'',fit:creating?3:0,distinct:0,link:0,risk:0,reason:'回应玩家',expression:'neutral',intent:creating?'create':'chat',nameDecision:s.phase==='angelName'?'self':s.phase==='playerName'?'accept':'reject',name};
  s=await storyAction(s,{revision:v.revision,action,text:'请继续。'},{complete:async()=>response});
 }
 assert.equal(s.phase,'postgame');assert.equal(s.endingId,4);assert.equal(s.thoughts.length,4);
 assert.deepEqual([...days],[1,2,3,4,5,6,7]);assert.deepEqual(creations,[1,2,3,4,5,6]);
});