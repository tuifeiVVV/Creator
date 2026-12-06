import {days,respond} from './narrative/index.mjs';
import {generateAsset} from './creation/provider.mjs';
export const fail=(status,message)=>Object.assign(new Error(message),{status});
function enter(s,day){const {title,goal,opening}=days[day-1]; Object.assign(s,{day,totalDays:days.length,title,goal,opening,stage:'dawn'});s.messages.push({day,role:'angel',text:opening});return s;}
export function initial(){return enter({version:1,trust:50,messages:[],assets:[],memories:[]},1)}
export async function transition(previous,action,body,providers={generateAsset,respond}){
 if(action==='reset') return initial();
 const s=structuredClone(previous);
 if(action==='advance'){
  if(s.stage==='dawn') s.stage='create';
  else if(s.stage==='reflect' && s.day<s.totalDays) enter(s,s.day+1);
  else if(s.stage==='reflect') s.stage='complete';
  else throw fail(409,'当前阶段不能推进；请先完成当天的创造。');
  return s;
 }
 if(s.stage==='complete'||(action==='create'&&s.stage!=='create')) throw fail(409,'当前剧情阶段不接受该操作。');
 const text=typeof body?.text==='string'?body.text.trim():'';
 if(!text||text.length>1200)throw fail(400,'请输入 1–1200 个字符。');
 const day=s.day;
 if(action==='create'){
  const asset=await providers.generateAsset({text,day});
  if(!asset?.id||!asset.name||typeof asset.modelUrl!=='string'||!asset.modelUrl.startsWith('/models/'))throw Error('素材适配器返回无效模型');
  s.assets.push(asset);s.stage='reflect';
 }
 const out=await providers.respond({text,state:structuredClone(s),event:action==='create'?'created':'chat'});
 if(typeof out?.reply!=='string'||!out.reply.trim()||!Number.isFinite(out.trustDelta)||!(out.memory==null||typeof out.memory==='string')) throw Error('天使适配器返回无效答复');
 s.messages.push({day,role:'user',text},{day,role:'angel',text:out.reply,...(typeof out.mood==='string'&&{mood:out.mood})}); // mood：天使此刻的表情，网页据此换立绘差分
 s.trust=Math.max(0,Math.min(100,s.trust+out.trustDelta));
 if(out.memory&&!s.memories.includes(out.memory))s.memories.push(out.memory);
 return s;
}
