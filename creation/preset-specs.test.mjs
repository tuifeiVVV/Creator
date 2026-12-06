import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {presetAsset} from '../public/preset-catalog.js';import {generateAsset} from './provider.mjs';import {presetContext} from './preset-specs.mjs';
const p=[{translate:[0,1,0],scale:.4}];
async function fixture(t){const directory=await mkdtemp(join(tmpdir(),'preset-inherit-')),specDirectory=join(directory,'spec');t.after(()=>rm(directory,{force:true,recursive:true}));return {make:(args,request)=>generateAsset({text:'修改',...args},{directory,specDirectory,request}),obj:a=>readFile(join(directory,a.id+'.obj'),'utf8')};}
test('five turntable stand-ins survive custom shape revision and real OBJ compilation',async t=>{
 const {make,obj}=await fixture(t);for(let day=1;day<=5;day++){
 const a=await make({day,previous:presetAsset(day),modification:'微调'},({previous})=>{assert.deepEqual(previous,presetContext(day));return {kind:'shape-dsl',name:'微调',program:previous.program,...(previous.motion?{motion:previous.motion}:{})}});
 assert.match(await obj(a),/^f /m);assert.equal(a.source,'shape-dsl');}
});
test('real world + preset animal, preset world + real animal, and revising a sixth-day turntable use correct geometry',async t=>{
 const {make,obj}=await fixture(t),simple={ops:[{op:'extrude',color:'#AE12CC',profile:[[0,0],[1,0],[0,1]],distance:1}]};
 const real=await make({day:5},()=>({kind:'shape-dsl',name:'实物',program:simple}));
 for(const worldIsReal of [true,false]){const a=await make({day:6,world:worldIsReal?real:presetAsset(4),creature:worldIsReal?presetAsset(5):real},({world,creature})=>{assert.deepEqual(world.program,worldIsReal?simple:presetContext(4).program);assert.deepEqual(creature.program,worldIsReal?presetContext(5).program:simple);return {kind:'habitat',name:'混合',placements:p}});assert.match(await obj(a),/rgb_AE12CC/);assert.match(await obj(a),worldIsReal?/rgb_D0C3A6/:/rgb_F0EEE3/);}
 const a=await make({day:6,previous:presetAsset(6),modification:'追加个体',world:real,creature:real},({previous,world,creature})=>{assert.deepEqual(previous,presetContext(6));assert.deepEqual(world.program,previous.program.world);assert.deepEqual(creature.program,previous.program.creature);return {kind:'habitat',name:'六只',placements:[...previous.program.placements,...p]}});assert.match(await obj(a),/rgb_D0C3A6/);assert.doesNotMatch(await obj(a),/rgb_AE12CC/);assert.deepEqual(a.motion,presetContext(4).motion);
});