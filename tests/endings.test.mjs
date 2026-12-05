import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,transition} from '../game.mjs';
const fake={generateAsset:async({text,day})=>({id:'t'+day+text.length,name:text,modelUrl:'/models/x.obj',day}),respond:async()=>({reply:'嗯',trustDelta:0})};
async function play({long=false,clues=false,probe=0}){
  let s=initial();
  for(let d=1;d<=s.totalDays;d++){
    s=await transition(s,'advance',{});
    s=await transition(s,'create',{text:long?'一座会在夜里慢慢发光、记得每个经过者名字的白色灯塔'+d:'山'+d},fake);
    if(clues)s=await transition(s,'clue',{id:'day'+d});
    for(let i=0;i<probe&&s.stage!=='complete';i++)s=await transition(s,'chat',{text:'这里是虚拟的吗？'},fake);
    if(s.stage==='complete')return s;
    s=await transition(s,'advance',{});
  }
  return s;
}
test('四个结局：追问到顶→一；敷衍→二；用心→三；线索收齐→四',async()=>{
  const e1=await play({long:true,probe:3});assert.equal(e1.ending,1);assert.equal(e1.stage,'complete');assert.ok(e1.day<e1.totalDays);
  assert.equal((await play({})).ending,2);
  assert.equal((await play({long:true})).ending,3);
  assert.equal((await play({clues:true})).ending,4);
});
test('线索只能拿已到的那天、不能重复、未知 id 被拒',async()=>{
  let s=await transition(initial(),'clue',{id:'day1'});assert.deepEqual(s.clues,['day1']);
  s=await transition(s,'clue',{id:'day1'});assert.deepEqual(s.clues,['day1']);
  await assert.rejects(transition(s,'clue',{id:'day3'}),{status:409});
  await assert.rejects(transition(s,'clue',{id:'nope'}),{status:400});
});
