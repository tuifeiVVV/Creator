import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {generateAsset} from './provider.mjs';
import {motions} from './habitat.mjs';
import {parseObj} from '../public/viewer.js';
const mesh=color=>({kind:'shape-dsl',name:'样本',program:{ops:[{op:'extrude',profile:[[0,0],[1,0],[0,1]],distance:1,color}]}});
const flow={type:'riverFlow',color:'#336699',speed:1};
test('daily generation reads real sources and the accepted habitat layout on revision',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'habitat-')),specDirectory=join(directory,'spec');t.after(()=>rm(directory,{recursive:true,force:true}));
 const generate=(args,request)=>generateAsset(args,{directory,specDirectory,request});
 const land=mesh('#336699'),animal=mesh('#CCFF22');
 const previous=await generate({day:3,text:'湖岸'},()=>land);
 const world=await generate({day:4,text:'水面流动，日月轮转',previous,modification:'添加动态'},ctx=>{assert.deepEqual(ctx.previous.program,land.program);return {...land,motion:[flow,{type:'dayNight'}]}});
 const creature=await generate({day:5,text:'鸟'},ctx=>{assert.equal(ctx.previous,null);return animal});
 const placements=[{translate:[2,1,0],scale:.2}];
 const habitat=await generate({day:6,text:'在岸边栖息',world,creature},ctx=>{assert.deepEqual(ctx.world.program,land.program);assert.deepEqual(ctx.creature.program,animal.program);return {kind:'habitat',name:'岸边居民',placements}});
 assert.deepEqual(habitat.motion,world.motion);
 const revised=await generate({day:6,text:'在另一边再放一只',modification:'增加分布点',world,creature,previous:habitat},ctx=>{assert.deepEqual(ctx.previous.program.placements,placements);return {kind:'habitat',name:'两岸居民',placements:[...ctx.previous.program.placements,{translate:[-2,1,0],scale:.2}]}});
 const obj=await readFile(join(directory,revised.id+'.obj'),'utf8'),visible=parseObj(obj);
 assert.equal(visible.f.length,24);assert.equal(visible.f.filter(f=>f[3][0]===204).length,16);assert.match(obj,/v -2 1 0/);assert.deepEqual(revised.motion,world.motion);
 await assert.rejects(generate({day:6,text:'栖息',world,creature:null},()=>assert.fail('missing source not rejected')),/前作规格不可用/);
 await assert.rejects(generate({day:4,text:'流水'},()=>({...land,motion:[{...flow,color:'#998877'}]})),/不支持/);
});
test('motion rules cannot execute code or name nonexistent operations',()=>{
 for(const value of [[],[{type:'eval'}],[{type:'dayNight',speed:100}],[{...flow,script:'alert(1)'}],[{...flow,color:'url()'}]])assert.throws(()=>motions(value));
});
