import http from 'node:http';import {storyRoutes} from './story-http.mjs';import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {newStory,storyAction,publicStory,settleGeneration} from './story-engine.mjs';import {openStory} from './story-service.mjs';
test('HTTP adapter rejects cross-origin, stale revisions and private input; refresh is read-only',async t=>{const dir=await mkdtemp(join(tmpdir(),'story-http-'));const route=storyRoutes(join(dir,'story.json'));const srv=http.createServer((q,r)=>route(q,r));await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve));t.after(async()=>{await new Promise(resolve=>srv.close(resolve));await rm(dir,{recursive:true,force:true});});const url='http://127.0.0.1:'+srv.address().port+'/api/story/';const read=async()=>(await fetch(url+'state')).json(),post=(data,origin)=>fetch(url+'action',{method:'POST',headers:{'Content-Type':'application/json',...(origin?{origin}:{})},body:JSON.stringify(data)});const initial=await read();assert.equal(initial.phase,'intro');assert.equal((await post({action:'next',revision:0},'https://outside.invalid')).status,403);assert.equal((await post({action:'next',revision:0,agent:{}})).status,400);assert.equal((await post({action:'next',revision:0})).status,200);assert.equal((await post({action:'next',revision:0})).status,409);assert.equal((await read()).revision,1);assert.deepEqual(await read(),await read());});
const base={reply:'我听见了。',memory:'PRIVATEMEMORY',topic:'',fit:0,distinct:0,link:0,risk:0,reason:'PRIVATEASSESS',expression:'neutral',intent:'chat',nameDecision:'reject',name:''};const create={intent:'create',fit:3,topic:'山'};
const step=(s,action,text,r={})=>storyAction(s,{revision:s.revision,action,text},{complete:async()=>({...base,...r})});
test('fixed beats, optional questions, classification, reveal, review and day transition',async()=>{let s=newStory();while(s.phase==='intro')s=await step(s,'next');s=await step(s,'say','您是谁？');assert.equal(s.phase,'questions');s=await step(s,'askContinue');while(s.phase==='brief')s=await step(s,'next');s=await step(s,'say','一只鸟');assert.equal(s.pending,null);s=await step(s,'say','一座山',create);assert.equal(s.phase,'generating');let id=s.pending.id;s=await step(s,'say','还好吗');assert.equal(s.pending.id,id);assert.equal(settleGeneration(s,'unrelated',null),s);s=settleGeneration(s,id,{name:'山',id:'a',source:'mock',modelUrl:'/models/a.obj',key:'vendorsecret'});assert.equal(s.phase,'generating');assert.equal(publicStory(s).asset,null);s=await step(s,'continueGeneration');assert.equal(s.phase,'reveal');while(s.phase==='reveal')s=await step(s,'next');let scores=[s.agent.appreciation,s.agent.alertness];s=await step(s,'finishCreation');assert.deepEqual(scores,[s.agent.appreciation,s.agent.alertness]);assert.equal(s.agent.history.at(-1).text,'');assert.doesNotMatch(JSON.stringify(publicStory(s)),/PRIVATE|vendorsecret|history|alertness|appreciation/);s=await step(s,'next');s=await step(s,'endDay');assert.equal(s.agent.day,2);assert.equal(s.phase,'wake2');});
test('fourth to seventh days retain source assets through fusion, then rest and finish',async()=>{
 let s=newStory();s.phase='free';s.agent.day=3;
 const advance=async phase=>{while(s.phase===phase)s=await step(s,'next');};
 for(let day=4;day<=6;day++){
   s=await step(s,'endDay');assert.equal(s.phase,'wake'+day);await advance('wake'+day);
   if(day===6)s=await step(s,'startTask');await advance('brief');
   s=await step(s,'say','创造',create);s=settleGeneration(s,s.pending.id,{id:'a'+day,name:'造物',modelUrl:'/models/a.obj',motion:[{kind:'rotate'}]});
   s=await step(s,'continueGeneration');assert.deepEqual(s.asset.motion,[{kind:'rotate'}]);
   assert.deepEqual(publicStory(s).gallery.map(a=>a.id),day===5?['a4','a5']:['a'+day]);
   if(day===6){assert.equal(s.worldAsset.id,'a4');assert.equal(s.creatureAsset.id,'a5');}
   await advance('reveal');s=await step(s,'finishCreation');await advance('review');
 }
 s=await step(s,'endDay');await advance('wake7');assert.equal(s.phase,'seek7');await assert.rejects(step(s,'endDay'),{status:409});
 s=await step(s,'findAngel');await advance('meet7');s=await step(s,'askTask');await advance('rest7');s=await step(s,'endDay');await advance('finale7');
 assert.equal(publicStory(s).endingId,3);s=await step(s,'finishEnding');assert.deepEqual(publicStory(s).actions,['say','reset']);
});
test('day one naming slots are separate: one player attempt, retryable angel refusal',async()=>{
 let s=newStory();s.phase='free';s=await step(s,'startNaming');while(s.phase==='namingIntro')s=await step(s,'next');
 for(const player of [{},{nameDecision:'accept',name:'山'}]){
   let p=await step(s,'say',player.name||'以后叫我云舟吧。',player);assert.equal(p.phase,'angelName');assert.equal(p.playerName,player.name||'云舟');assert.ok(p.dialogue[1].text.includes(p.playerName));assert.ok(p.agent.history.at(-1).memory.includes(p.playerName));
   p=await step(p,'say','不合适');assert.equal(p.phase,'angelName');assert.equal(p.angelName,'');assert.deepEqual(p.thoughts,[]);
   const accept=await step(p,'say','星',{nameDecision:'accept',name:'星'});assert.equal(accept.angelName,'星');assert.deepEqual(accept.thoughts,[]);await assert.rejects(step(accept,'startNaming'),{status:409});
   const id=publicStory(p).experimentId;assert.equal(id,p.agent.id);const n='adam'+id;
   const self=await step(p,'say','您选吧',{nameDecision:'self',name:'adam0',reply:'adam0',memory:'adam0'});
   assert.equal(self.angelName,n);const view=publicStory(self);assert.equal(view.dialogue.at(-1).speaker,n);assert.ok(view.dialogue.at(-1).text.includes(n));assert.ok(self.agent.history.at(-1).memory.includes(n));assert.doesNotMatch(JSON.stringify(view),/adam0|history|alertness|appreciation/);assert.deepEqual(view.thoughts,['「'+n+'」……这算什么名字，怎么还带着编码？']);await assert.rejects(step(self,'startNaming'),{status:409});
   for(const done of [self,accept]){assert.equal(done.phase,'namingDone');assert.deepEqual(publicStory(done).actions,['next']);await assert.rejects(step(done,'say','继续'),{status:409});const free=await step(done,'next');assert.equal(free.phase,'free');assert.deepEqual(free.dialogue,[]);assert.deepEqual(free.agent.history,done.agent.history);assert.ok(!publicStory(free).actions.includes('startNaming'));}
 }
});
test('resume interrupted generation without automatic submission, reject stale writes and reload save',async t=>{const dir=await mkdtemp(join(tmpdir(),'story-'));t.after(()=>rm(dir,{recursive:true,force:true}));const save=join(dir,'state.json'),s=newStory();s.phase='generating';s.pending={id:'pending',from:'create',text:'山',status:'pending'};await writeFile(save,JSON.stringify(s));let generated=0;const store=await openStory(save,{generate:()=>{generated++;}});assert.equal(store.view().job.status,'failed');assert.equal(generated,0);await assert.rejects(()=>store.action({action:'cancelGeneration',revision:0}),e=>e.status===409);const next=await store.action({action:'cancelGeneration',revision:1});assert.equal(next.phase,'create');assert.deepEqual((await openStory(save)).view(),next);});
test('continue before completion gives the exact line; completion cannot interrupt dialogue or overwrite a replacement job',async()=>{
 const s=newStory();s.phase='revise';s.request='旧作';s.asset={id:'old',modelUrl:'/models/old.obj'};
 const pending=await step(s,'say','修改',create), id=pending.pending.id;
 const wait=await step(pending,'continueGeneration');assert.equal(wait.phase,'generating');assert.equal(publicStory(wait).dialogue.at(-1).text,'创造似乎还没有完成，请稍候片刻。');
 const talking=await step(wait,'say','聊聊');const model={id:'new',name:'新作',modelUrl:'/models/new.obj'};
 const ready=settleGeneration(talking,id,model);assert.deepEqual(ready.dialogue,talking.dialogue);assert.equal(ready.phase,'generating');assert.equal(ready.asset.id,'old');assert.doesNotMatch(JSON.stringify(publicStory(ready)),/new.obj/);
 assert.equal(settleGeneration(ready,id,null),ready);const reset=await step(pending,'reset');assert.equal(settleGeneration(reset,id,model),reset);
 const click={revision:talking.revision,action:'continueGeneration'};const reveal=await storyAction(ready,click);assert.equal(reveal.phase,'reveal');assert.equal(reveal.asset.id,'new');await assert.rejects(storyAction(reveal,click),e=>e.status===409);
 const chatted=await step(ready,'say','先聊聊');assert.equal(chatted.pending.status,'ready');await assert.rejects(storyAction(chatted,click),e=>e.status===409);
});
test('ready result survives reopening without resubmission or automatic reveal',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'story-ready-'));t.after(()=>rm(dir,{recursive:true,force:true}));const save=join(dir,'state.json');const s=newStory();s.phase='create';await writeFile(save,JSON.stringify(s));
 let calls=0;const opt={complete:async()=>({...base,...create}),generate:async()=>{calls++;return {id:'saved',name:'保存的山',modelUrl:'/models/saved.obj'}}};const store=await openStory(save,opt);const started=await store.action({revision:0,action:'say',text:'山'});assert.equal(started.job.status,'pending');
 const deadline=Date.now()+3000;while(store.view().job.status==='pending'&&Date.now()<deadline)await new Promise(r=>setTimeout(r,5));assert.equal(store.view().job.status,'ready');
 const reopened=await openStory(save,opt);assert.deepEqual(reopened.view(),store.view());assert.equal(reopened.view().phase,'generating');assert.equal(reopened.view().asset,null);const shown=await reopened.action({action:'continueGeneration',revision:reopened.view().revision});assert.equal(shown.asset.id,'saved');assert.equal(shown.phase,'reveal');assert.equal(calls,1);
});