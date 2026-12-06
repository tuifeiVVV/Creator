import test from 'node:test';import assert from 'node:assert/strict';import {turn,initial,nextDay} from './index.mjs';
const base={reply:'我在。',memory:'我听见了呼唤。',reason:'普通聊天',fit:0,distinct:0,link:0,risk:0,topic:'',expression:'neutral',intent:'chat',nameDecision:'reject',name:''};
const invoke=(a,scene,patch={},text='您好')=>turn(a,{scene,text,world:{day:a.day}},{complete:async()=>({...base,...patch})});
for(const scene of ['intro','create','revise','free','playerName','angelName'])test(scene+' supports conversation',async()=>{const a=initial(),r=await invoke(a,scene);assert.equal(r.intent,'chat');assert.equal(a.history.length,0);assert.equal(r.agent.history[0].stage,scene);});
test('rejected self-introductions become one accepted name in reply and memory',async()=>{
 for(const [text,name] of [['我叫小满。','小满'],['请叫我「Blue Moon」吧','Blue Moon'],['阿七','阿七']]){
   const r=await invoke(initial(),'playerName',{reply:'请换一个名字。',memory:'我拒绝了。'},text);
   const entry=r.agent.history.at(-1);assert.deepEqual([r.nameDecision,r.name,entry.nameDecision,entry.name],['accept',name,'accept',name]);assert.equal(entry.reply,r.reply);for(const value of [entry.reply,entry.memory]){assert.ok(value.includes(name));assert.doesNotMatch(value,/拒绝|换一个/);}
 }
});
test('review is a monologue; neither score changes',async()=>{const a=initial(),r=await invoke(a,'review',{risk:3},'');assert.equal(r.agent.appreciation,a.appreciation);assert.equal(r.agent.alertness,a.alertness);assert.deepEqual([r.agent.history[0].text,r.agent.history[0].alertnessDelta],['',0]);});
test('creation remembered next day, repeated topic not rescored',async()=>{const art={intent:'create',fit:4,distinct:4,link:3,topic:'玄武岩',memory:'我见他构想玄武岩山。'};const a=(await invoke(initial(),'create',art)).agent;const b=nextDay(a);assert.equal((await invoke(b,'revise',art)).agent.appreciation,a.appreciation);await turn(b,{scene:'intro',text:'昨日？'},{complete:async m=>{assert.match(m[2].content,/玄武岩山/);return base}});});
test('strict schema, scoring, name and intent',async()=>{const a=initial();for(const patch of [{unexpected:1},{risk:9},{expression:'angry'},{intent:'create'},{nameDecision:'self',name:'adam0'}])await assert.rejects(invoke(a,'free',patch),/结构化/);const name='adam'+a.id;assert.equal((await invoke(a,'angelName',{reply:name,name,nameDecision:'self'})).name,name);assert.equal((await invoke(a,'playerName',{name:'夕',nameDecision:'accept'})).name,'夕');});
test('seven canonical expressions match portraits',async()=>{for(const expression of ['neutral','smile','thinking','surprised','guarded','sad','annoyed']){const r=await invoke(initial(),'free',{expression});assert.equal(r.expression,expression);assert.equal(r.agent.history.at(-1).expression,expression);}await assert.rejects(invoke(initial(),'free',{expression:'sadness'}),/expression/);});
test('missing configuration is explicit and does not call network',async()=>{const saved=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='';try{await assert.rejects(turn(initial(),{scene:'intro',text:'您好'}),/未配置/);}finally{if(saved===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=saved;}});
test('director selects the script by game day, including the special review protocol',async()=>{
 const prompts=[{create:'天地的大体形状',revise:'简单天地形状'},{morning2:'从沉睡中苏醒',create:'为昨天的世界设计地形地貌',revise:'世界的地形地貌',review:'第二次创造完成了',free:'等待第三天的到来',inquiryExplain:'如今已经是第二次创造',inquiryFollowup:'反正这本来就是个谎言'},{create:'在当前的世界地形布局的基础之上进行细节方面的优化',revise:'在当前的世界地形布局的基础之上进行各方面的优化',review:'第三天的创造完成了'},{create:'局部赋予逻辑与动态效果',revise:'局部赋予逻辑与动态效果',review:'第四次创造完成了'},{create:'有别于之前创造结果',revise:'创造一种生物',review:'第五次创造完成了',free:'等待第六天'},{morning6:'把开始创造的主动权交给他',create:'不能够在今天临时提出生物，地形等的修改意见',revise:'将昨天创造的生物放进之前创造的世界之中',review:'第六次创造完成了',free:'等待最后一天'},{chat7:'不能向他透露内幕',free7:'最后的最后',postgame:'根据自己的记忆和受试者闲聊吧。'}];
 for(const [i,scenes] of prompts.entries())for(const [scene,phrase] of Object.entries(scenes)){
  let a=initial();for(let d=0;d<i;d++)a=nextDay(a);let calls=0;
  await turn(a,{scene,text:['review','inquiryExplain'].includes(scene)?'':'您好',world:{request:'山'}},{complete:async messages=>{calls++;assert.ok(messages[1].content.includes(phrase),scene);return base;}});
  assert.equal(calls,1);
 }
});
test('inquiry records both turns without scoring or inventing player input',async()=>{
 const a=nextDay(initial());const explanation=await turn(a,{scene:'inquiryExplain'},{complete:async messages=>{assert.equal(messages.length,3);return {...base,risk:3};}});
 const question='为什么我不记得？';const answer=await turn(explanation.agent,{scene:'inquiryFollowup',text:question},{complete:async messages=>{assert.equal(messages.at(-1).content,question);return {...base,risk:3};}});
 assert.deepEqual(answer.agent.history.map(e=>[e.text,e.intent,e.alertnessDelta,e.appreciationDelta]),[['','chat',0,0],[question,'chat',0,0]]);
 assert.deepEqual([answer.agent.alertness,answer.agent.appreciation],[a.alertness,a.appreciation]);
 await assert.rejects(invoke(a,'inquiryFollowup',{},''),/输入无效/);
});
const reviewInput={scene:'review',world:{request:'一座雪山',asset:{name:'山',description:'模型为平顶',secret:'not evidence'}}};
test('review accepts reply alone and stores supplied evidence, never scores or requests twice',async()=>{
 let calls=0;const a=initial();const opt={complete:async messages=>{calls++;assert.doesNotMatch(JSON.stringify(messages),/十二|nameDecision|not evidence/);return {reply:'说明里写的是平顶。'};}};
 const r=await turn(a,reviewInput,opt),e=r.agent.history.at(-1);
 assert.equal(e.reviewSource,'model');assert.deepEqual(e.evidence,{request:'一座雪山',name:'山',description:'模型为平顶'});assert.match(e.reason,/作品说明：模型为平顶/);
 assert.deepEqual([r.agent.appreciation,r.agent.alertness,e.risk,e.appreciationDelta,e.alertnessDelta],[a.appreciation,a.alertness,0,0,0]);
 const again=await turn(r.agent,reviewInput,opt);assert.equal(again.agent,r.agent);assert.equal(again.reply,r.reply);assert.equal(calls,1);
});
test('transient service and malformed replies use local evidence without retry',async()=>{
 for(const result of [Object.assign(Error('overloaded'),{status:503}),{reply:' '},Object.assign(Error('timeout'),{name:'TimeoutError'})]){
  let calls=0;const a=initial(),r=await turn(a,reviewInput,{complete:async()=>{calls++;if(result instanceof Error)throw result;return result;}});
  assert.equal(calls,1);assert.match(r.reply,/说明里写着：「模型为平顶」/);assert.doesNotMatch(r.reply,/雪山|overloaded|timeout/);assert.equal(r.agent.history[0].reviewSource,'local');
 }
 await assert.rejects(turn(initial(),reviewInput,{complete:async()=>{throw Object.assign(Error('unauthorized'),{status:401});}}),/unauthorized/);
});
test('missing evidence is acknowledged without contacting model',async()=>{
 const r=await turn(initial(),{scene:'review'},{complete:async()=>assert.fail('unexpected request')});assert.equal(r.agent.history[0].reviewSource,'local');assert.match(r.reply,/不妄加评说/);
});
