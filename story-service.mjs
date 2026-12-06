import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {presetAsset} from './public/preset-catalog.js';
import {generateAsset} from './creation/provider.mjs';
import {newStory,publicStory,storyAction,settleGeneration,migrateStory,failure} from './story-engine.mjs';
// A ready job already contains its saved result; only interrupted pending work fails on restart.
// Never resubmit a possibly paid generation automatically.
export async function openStory(save,{generate=generateAsset,complete}={}){
 let state,tail=Promise.resolve(),busy=false;
 const serial=fn=>{const pending=tail.then(fn);tail=pending.catch(()=>{});return pending;};
 async function commit(s){await mkdir(dirname(save),{recursive:true});const tmp=save+'.'+randomUUID()+'.tmp';await writeFile(tmp,JSON.stringify(s),{mode:0o600});await rename(tmp,save);state=s;}
 try{state=JSON.parse(await readFile(save,'utf8'));if(state.format!=='story-day1-v1'||!Array.isArray(state.agent?.history))throw Error('剧情存档格式错误');// Older mock saves used the truncated generation prompt as the display name.
 for(const [asset,request] of [[state.asset,state.request],[state.pending?.asset,state.pending?.text]]){
   if(asset?.source==='mock'&&asset.name?.startsWith('原作品：')&&request)asset.name=Array.from(request).slice(0,32).join('');
 }const migrated=migrateStory(state);if(migrated!==state)await commit(migrated);if(state.pending?.status==='pending')await commit(settleGeneration(state,state.pending.id,null));}catch(e){if(e.code!=='ENOENT')throw e;await commit(newStory());}
 function launch(s){const p=s.pending;const day=s.agent.day,previous=p.from==='revise'?s.asset:day>=2&&day<=4?s.asset:null;const modifies=!!previous;const generationPrompt=modifies?'原作品：'+s.request+'。本轮修改：'+p.text:p.text;
 Promise.resolve().then(()=>generate({text:p.text,generationPrompt,day,previous,...(day===6?{world:s.worldAsset??presetAsset(4),creature:s.creatureAsset??presetAsset(5)}:{}),modification:modifies?p.text:null})).catch(e=>{const reason=/^DSL_[A-Z_]+$/.test(e?.code)?e.code:/^建模接口返回 HTTP \d{3}$/.test(e?.message)?e.message:['TimeoutError','AbortError'].includes(e?.name)?'建模请求超时':e?.message==='fetch failed'?'建模网络连接失败':['建模接口未返回有效 JSON','不支持的建模规格','前作规格不可用','建模响应过大','空网格'].includes(e?.message)?e.message:e?.code==='ENOENT'?'缺少本地文件':'请检查模型配置或文件读写';console.warn('[建模失败] 第'+s.agent.day+'日 '+p.id+'：'+reason);return null}).then(asset=>serial(async()=>{const next=settleGeneration(state,p.id,asset);if(next!==state)await commit(next);})).catch(()=>console.error('生成结果存档失败，请重启后重试。'));}
 return {view:()=>publicStory(state),async action(body){if(!body||typeof body!=='object'||!Number.isSafeInteger(body.revision)||typeof body.action!=='string'||Object.keys(body).some(k=>!['action','revision','text'].includes(k))||('text' in body&&typeof body.text!=='string'))throw failure(400,'剧情请求格式错误。');if(busy)throw failure(409,'上一个操作尚未完成。');busy=true;
 try{return await serial(async()=>{const oldId=state.pending?.id;const next=await storyAction(state,body,{complete});await commit(next);if(next.pending?.status==='pending'&&oldId!==next.pending.id)launch(next);return publicStory(next);});}finally{busy=false;}}};}
