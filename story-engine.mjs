import {initial,turn,nextDay} from './angel/index.mjs';
import {presetPrompt,presetAsset} from './public/preset-catalog.js';
import {randomUUID} from 'node:crypto';
import {days,freeGuide} from './narrative/config.mjs';
import {FACES,endingFourLines,laterScript,boxClue,finaleEnding,beats,morningGreeting,inquiryClue,dayTwoBrief,dayTwoReveal,dayThreeBrief,dayThreeReveal,dayThreeClue,wakeThreeBeats,returnThreeBeats,wakeBeats,inquiryBeats} from './story-beats.mjs';
export const failure=(status,message)=>Object.assign(new Error(message),{status});
export function newStory(revision=0){return {format:'story-day1-v1',revision,phase:'intro',cursor:0,agent:initial(),asset:null,worldAsset:null,creatureAsset:null,alertLatched:false,pending:null,playerName:'',angelName:'',thoughts:[],dialogue:[],playerNamingDone:false,named:false,inquiryStarted:false,request:'',notice:''};}
const following={wake4:'brief',wake5:'brief',wake6:'morning6',wake7:'seek7',meet7:'chat7',rest7:'free7',explore:'free',wake3:'silent3',silent3:'return3',return3:'brief',wake2:'morning2',inquiryIntro:'inquiryReply',inquiryReply:'inquiryNarration',inquiryNarration:'inquiryAsk',inquiryAnswer:'free',intro:'questions',brief:'create',reveal:'revise',namingIntro:'playerName',namingDone:'free',review:'free'};
const line=(s,speaker,text,expression=FACES[text])=>({speaker:speaker==='天使'?(s.angelName||speaker):speaker,text,...(expression?{expression}:{})});
export const laterPhases=Object.freeze(['wake4','explore','wake5','wake6','morning6','wake7','seek7','meet7','chat7','rest7','free7','finale7','ending','postgame']);
function exploreActions(s){
 if(!s.boxChoice&&[1,2,3].includes(s.cursor))return ['walkFar','stopExplore'];
 if(!s.boxChoice&&s.cursor===laterScript(s).length-1)return ['leaveBox','takeBox'];
 return ['next'];
}
export function actions(s){if(s.phase==='namingDone')return ['next'];if(s.pending)return s.pending.status==='failed'?['retryGeneration','cancelGeneration','reset']:['say','continueGeneration','reset'];const late={wake4:['next'],wake5:['next'],wake6:['next'],morning6:['say','startTask'],wake7:['next'],seek7:['findAngel'],meet7:['next'],chat7:['say','askTask'],rest7:['next'],free7:['say','endDay'],ending:['finishEnding'],postgame:['say']};
 if(s.phase==='explore')return [...exploreActions(s),'reset'];
 if(s.phase==='finale7')return [finaleEnding(s)===4&&s.cursor===laterScript(s).length-1?'leaveWorld':'next','reset'];
 if(late[s.phase])return [...late[s.phase],'reset'];
 return [...({wake3:['next'],silent3:['next'],return3:['next'],wake2:['next'],morning2:['say','startTask'],inquiryIntro:['next'],inquiryReply:['next'],inquiryNarration:['next'],inquiryAsk:['say','skipInquiry'],inquiryAnswer:['next'],intro:['next'],questions:['say','askContinue'],brief:['next'],create:['say'],reveal:['next'],revise:['say','finishCreation'],review:['next'],free:[...([3,4].includes(s.agent.day)?[]:['say']),...(s.agent.day===1&&!s.named&&!s.angelName?['startNaming']:[]),...(s.agent.day===2&&!s.inquiryStarted?['startInquiry']:[]),...(s.agent.day===4&&!s.exploreStarted?['startExplore']:[]),'endDay'],namingIntro:['next'],playerName:['say'],angelName:['say'],complete:[]}[s.phase]||[]),'reset'];}
function script(s){
 const late=laterScript(s);if(late)return late;
 if(s.phase==='wake3')return wakeThreeBeats(s.angelName);
 if(s.phase==='return3')return returnThreeBeats(s.angelName);
 if(s.agent.day===3&&s.phase==='brief')return dayThreeBrief;
 if(s.agent.day===3&&s.phase==='reveal')return dayThreeReveal;
 if(s.phase==='wake2')return wakeBeats(s.angelName);
 if(s.phase==='inquiryIntro')return inquiryBeats(s.angelName);
 if(s.agent.day===2&&s.phase==='brief')return dayTwoBrief;
 if(s.agent.day===2&&s.phase==='reveal')return dayTwoReveal;
 if(s.agent.day>1&&s.phase==='brief'){const d=days[s.agent.day-1];return [line(s,'天使',d.opening),line(s,'天使',d.mode==='free'?freeGuide:d.guide)];}return beats[s.phase];}
// Top-level navigation is independent of the local scene's dialogue/choice buttons.
const stages=[
 new Set('intro questions wake2 morning2 wake3 silent3 return3 wake4 wake5 wake6 morning6 wake7 seek7 meet7 chat7'.split(' ')),
 new Set('brief create generating reveal revise rest7'.split(' ')),
 new Set('review free namingIntro playerName angelName inquiryIntro inquiryReply inquiryNarration inquiryAsk inquiryAnswer explore free7'.split(' ')),
];
function stageIndex(s){const i=stages.findIndex(phases=>phases.has(s.phase));return i<0?null:i;}
function offeredPreset(s){return !s.pending&&['create','revise'].includes(s.phase)&&s.agent.day>=1&&s.agent.day<=6?presetPrompt(s.agent.day):null;}
export function publicStory(s){const beat=script(s)?.[s.cursor];return {revision:s.revision,experimentId:s.agent.id,day:s.agent.day,totalDays:days.length,title:s.agent.day===1?'苏醒':days[s.agent.day-1].title,phase:s.phase,...(offeredPreset(s)?{presetPrompt:offeredPreset(s)}:{}),actions:actions(s),stageIndex:stageIndex(s),cursor:s.cursor,endingId:s.endingId??null,...(s.phase==='postgame'?{endingFourReplay:endingFourLines(s)}:{}),gallery:s.creatureAsset&&s.asset?.day!==6?[s.worldAsset,s.creatureAsset].filter(Boolean):[s.asset].filter(Boolean),dialogue:beat?[{...beat,speaker:beat.speaker==='天使'?(s.angelName||'天使'):beat.speaker}]:s.dialogue,angelName:s.angelName,playerName:s.playerName,thoughts:[...s.thoughts],asset:s.asset,job:s.pending?{status:s.pending.status}:null,notice:s.pending?.status==='ready'?'造物已就绪，点击继续查看。':s.notice};}
export function migrateStory(s){
 if(s.phase!=='complete'||s.agent.day!==3)return s;
 const next=structuredClone(s);next.worldAsset=next.asset;next.agent=nextDay(next.agent);next.revision++;move(next,'wake4');return next;
}
function latch(s){if(s.agent.day<=6&&s.agent.alertness>=100)s.alertLatched=true;}
function ending(s,id){s.endingId=id;move(s,'ending');}
function move(s,phase){s.phase=phase;s.cursor=0;s.dialogue=[];}
export async function storyAction(prev,body,opt={}){// Only the passive completion of this same job may intervene between viewing and clicking.
 const settledSinceView=prev.pending?.status==='ready'&&prev.pending.readyAfterRevision===body.revision&&prev.revision===body.revision+1&&['continueGeneration','say','skipStage'].includes(body.action);
 if(body.revision!==prev.revision&&!settledSinceView)throw failure(409,'场景已更新，请刷新。');if(body.action==='skipStage'?stageIndex(prev)===null:!actions(prev).includes(body.action))throw failure(409,'当前场景不支持该操作。');if(body.action==='reset')return newStory(prev.revision+1);
 const s=structuredClone(prev);let a=body.action;s.revision++;s.notice='';latch(s);
 if(a==='skipStage'){
   const stage=stageIndex(s);s.pending=null; // Late completions must match an active job id.
   if(stage===2)a='endDay'; // Preserve the latched early ending and the seventh-day finale.
   else{
     if(stage===1&&s.agent.day===6&&s.asset?.day===6){s.worldAsset=s.asset;s.creatureAsset=null;}
     move(s,stage===0?(s.agent.day===7?'rest7':'create'):(s.agent.day===7?'free7':'free'));return s;
   }
 }
 async function converse(scene,text,confirmedCreation=false){const result=await turn(s.agent,{scene,text,confirmedCreation,world:{day:s.agent.day,chapter:s.agent.day>1?days[s.agent.day-1]:undefined,playerName:s.playerName,angelName:s.angelName,request:s.request,asset:s.asset?{name:s.asset.name,description:s.asset.description}:null,generationPending:!!s.pending}},opt);s.agent=result.agent;latch(s);s.dialogue=[...(text?[line(s,'你',text)]:[]),line(s,'天使',result.reply,result.expression)];return result;}
 async function inquiryTurn(scene,text){
   const before=s.agent.alertness;
   await converse(scene,text);
   s.agent.alertness=Math.min(100,before+10);
   latch(s);s.agent.history.at(-1).alertnessDelta=s.agent.alertness-before;
 }
 if(a==='next'){
   if(s.cursor+1<(script(s)?.length||1))s.cursor++;
   else {
     if(s.phase==='return3'&&!s.thoughts.includes(dayThreeClue))s.thoughts.push(dayThreeClue);
     if(s.phase==='finale7')ending(s,finaleEnding(s));else move(s,following[s.phase]);
     if(s.phase==='morning6')s.dialogue=[line(s,'天使','既然你主动来找我，说明您准备就绪了？')];
     if(s.phase==='morning2')s.dialogue=[line(s,'天使',morningGreeting)];
     if(s.phase==='inquiryReply')await inquiryTurn('inquiryExplain','');
   }
 }
 else if(a==='startExplore'){s.exploreStarted=true;move(s,'explore');}
 else if(a==='walkFar')s.cursor++;
 else if(a==='stopExplore')move(s,'free');
 else if(a==='leaveBox'||a==='takeBox'){
   s.boxChoice=a==='takeBox'?'taken':'left';s.cursor=0;
   if(a==='takeBox'){s.agent.alertness=Math.min(100,s.agent.alertness+10);latch(s);s.thoughts.push(boxClue);}
 }
 else if(a==='findAngel')move(s,'meet7');
 else if(a==='askTask')move(s,'rest7');
 else if(a==='leaveWorld')ending(s,4);
 else if(a==='finishEnding')move(s,'postgame');
 else if(a==='startTask')move(s,'brief');
 else if(a==='startInquiry'){s.inquiryStarted=true;move(s,'inquiryIntro');}
 else if(a==='skipInquiry')move(s,'free');
 else if(a==='askContinue')move(s,'brief');else if(a==='startNaming')move(s,s.playerNamingDone||s.playerName?'angelName':'namingIntro');
 else if(a==='endDay'){if(s.agent.day===7)move(s,'finale7');else if(s.alertLatched)ending(s,1);else{s.agent=nextDay(s.agent);move(s,'wake'+s.agent.day);}}
 else if(a==='finishCreation'){if(s.agent.day===6){s.worldAsset=s.asset;s.creatureAsset=null;}move(s,'review');await converse('review','');}
 else if(a==='continueGeneration'){
   if(s.pending.status==='ready'){if(s.agent.day===5){if(s.asset?.day<5)s.worldAsset??=s.asset;s.creatureAsset=s.pending.asset;}
     else if(s.agent.day<5)s.worldAsset=s.pending.asset;
     s.asset=s.pending.asset;s.request=s.pending.text;s.pending=null;move(s,'reveal');}
   else s.dialogue=[line(s,'天使','创造似乎还没有完成，请稍候片刻。')];
 }
 else if(a==='retryGeneration'){s.pending.status='pending';s.pending.id=randomUUID();}
 else if(a==='cancelGeneration'){const p=s.pending;s.pending=null;move(s,p.from);}
 else if(a==='say'){const input=body.text;const offered=offeredPreset(s);
 const usePreset=typeof input==='string'&&!!offered&&(!input.trim()||input.trim()===offered);
 const text=usePreset?offered:input?.trim?.();if(!text||text.length>4000)throw failure(400,'请输入 1～4000 字。');const scene=s.pending?'waiting':s.phase==='questions'?'intro':s.phase;
 if(scene==='inquiryAsk'){
   move(s,'inquiryAnswer');await inquiryTurn('inquiryFollowup',text);s.thoughts.push(inquiryClue);return s;
 }
 const r=await converse(scene,text,usePreset);
 if(['create','revise'].includes(scene)&&r.intent==='create'){s.pending={id:randomUUID(),text,from:scene,status:'pending'};s.phase='generating';
   // A local, trusted asset is ready immediately but never revealed until the player continues.
   if(usePreset){s.pending.status='ready';s.pending.asset={...presetAsset(s.agent.day),day:s.agent.day};}
 }
 else if(scene==='playerName'){s.playerNamingDone=true;s.playerName=r.name;s.phase='angelName';s.dialogue.push(line(s,'你','接下来是你......'));}
 else if(scene==='angelName'&&r.nameDecision!=='reject'){s.angelName=r.name;s.named=true;s.phase='namingDone';s.cursor=0;s.dialogue.at(-1).speaker=r.name;if(r.nameDecision==='self')s.thoughts.push('「'+r.name+'」……这算什么名字，怎么还带着编码？');}
 }return s;}
export function settleGeneration(prev,id,asset){if(prev.pending?.status!=='pending'||prev.pending.id!==id)return prev;const s=structuredClone(prev);s.revision++;if(!asset){s.pending.status='failed';s.notice='生成未完成。可以重试，或返回修改要求。';return s;}
 // Store only display fields, never vendor responses, credentials or signed download URLs.
 if(!/^\/models\/[a-zA-Z0-9_.-]+\.(?:obj|glb|gltf)$/i.test(asset.modelUrl||''))return settleGeneration(prev,id,null);
 s.pending.asset={id:String(asset.id),name:String(asset.name),modelUrl:asset.modelUrl,...(asset.motion!=null?{motion:structuredClone(asset.motion)}:{}),day:s.agent.day,source:asset.source==='mock'?'mock':asset.source==='shape-dsl'?'shape-dsl':'generated',...(typeof asset.description==='string'?{description:asset.description.slice(0,500)}:{})};s.pending.status='ready';s.pending.readyAfterRevision=prev.revision;return s;}
