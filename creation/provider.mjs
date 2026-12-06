import {randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {runDsl} from './dsl-runner.mjs';
import {compileHabitat,motions} from './habitat.mjs';
import {presetContext} from './preset-specs.mjs';
import {requestShape} from './model.mjs';

const models=fileURLToPath(new URL('../public/models/',import.meta.url));
const specs=fileURLToPath(new URL('../data/creation-specs/',import.meta.url));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validText=(s,n)=>typeof s==='string'&&s.trim()&&[...s].length<=n;

async function priorContext(previous,specDirectory){
  if(!previous)return null;
  if(previous.source==='preset')return presetContext(previous.presetDay);
  // Old mock assets have no editable geometry. Pass only their descriptive context.
  if(!['generated','shape-dsl'].includes(previous.source))return {name:previous.name,description:previous.description};
  if(!uuid.test(previous.id))throw Error('前作标识无效');
  const prior=JSON.parse(await readFile(join(specDirectory,previous.id+'.json'),'utf8'));
  if(prior.version!==1||(!Array.isArray(prior.program?.ops)&&prior.program?.kind!=='habitat'))throw Error('前作规格不可用');
  return {name:previous.name,description:previous.description,program:prior.program,...(prior.motion?{motion:prior.motion}:{})};
}

export async function generateAsset({text,day,generationPrompt=text,previous=null,modification=null,world=null,creature=null},
  {directory=models,specDirectory=specs,request=requestShape}={}){
  if(!validText(text,1200)||!validText(generationPrompt,4096)||(modification!=null&&!validText(modification,1200)))throw TypeError('生成需求无效或过长');
  const prior=modification?await priorContext(previous,specDirectory):null;
  // An accepted habitat (including the fixed sixth-day turntable) is the visible
  // starting point for edits. Do not silently replace its meshes with older inputs.
  const base=prior?.program?.kind==='habitat'?prior.program:null;
  const pair=day!==6?null:base?{world:{program:base.world,motion:prior.motion},creature:{program:base.creature}}:{world:await priorContext(world,specDirectory),creature:await priorContext(creature,specDirectory)};
  if(pair&&(!pair.world?.program?.ops||!pair.creature?.program?.ops))throw Error('前作规格不可用');
  const result=await request({day,text:text.trim(),generationPrompt,modification,previous:prior,...pair});
  const allowed=['kind','name','description',...(pair?['placements']:['program']),...(day===4?['motion']:[])];
  if(result?.kind!==(pair?'habitat':'shape-dsl')||!validText(result.name,48)||Object.keys(result).some(k=>!allowed.includes(k))||
     (result.description!==undefined&&!validText(result.description,240)))throw Error('不支持的建模规格');
  const program=pair?{kind:'habitat',world:pair.world.program,creature:pair.creature.program,placements:result.placements}:result.program;
  const obj=pair?await compileHabitat(program.world,program.creature,program.placements):await runDsl(program);
  const motion=day===4?motions(result.motion):pair?(prior?.motion??pair.world.motion):null;
  if(motion?.some(m=>m.type==='riverFlow'&&!obj.includes('usemtl rgb_'+m.color.slice(1)+'\n')))throw Error('不支持的建模规格');
  const triangles=(obj.match(/^f /gm)||[]).length;
  if(!triangles)throw Error('空网格');
  const description=(result.description?.trim()||result.name.trim())+'（'+triangles+' 个三角面）';
  const name=Array.from(text.trim()).slice(0,32).join(''),id=randomUUID();
  await mkdir(directory,{recursive:true});await mkdir(specDirectory,{recursive:true,mode:0o700});
  const modelPath=join(directory,id+'.obj'),privatePath=join(specDirectory,id+'.json');
  await writeFile(privatePath,JSON.stringify({version:1,program,...(motion?{motion}:{})}),{flag:'wx',mode:0o600});
  try {await writeFile(modelPath,obj,{flag:'wx'});}catch(e){await rm(privatePath,{force:true});if(e.code!=='EEXIST')await rm(modelPath,{force:true});throw e;}
  return {id,description,name,day,modelUrl:'/models/'+id+'.obj',source:'shape-dsl',...(motion?{motion}:{})};
}
