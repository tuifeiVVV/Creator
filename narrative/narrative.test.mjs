import {test} from 'node:test';
import assert from 'node:assert/strict';
import {days, buildInput, respond} from './index.mjs';

test('assemble bounded context without exposing asset payload or modifying source', () => {
  const state = {day:2, stage:'reflect', trust:120, memories:Array(11).fill('梦'), messages:[], assets:[{name:'云', pixels:'DATA'}]};
  const before = JSON.stringify(state);
  const i = buildInput({state,text:'你好'});
  assert.deepEqual(i.assets,['云']); assert.equal(i.memories.length,8);
  assert.equal(i.trust,100); assert.equal(i.chapter.title,days[1].title);
  assert.ok(i.persona.prompt && i.stagePrompt); assert.equal(JSON.stringify(state),before);
});
test('creation remembers asset name, recalls it later and caps trust', async () => {
  const state = {day:1,stage:'create',trust:99,assets:[{name:'小夜灯'}]};
  const r = await respond({text:'一盏金色的灯',state,event:'created'});
  assert.match(r.reply,/小夜灯/); assert.match(r.memory,/小夜灯/); assert.equal(r.trustDelta,1);
  const chat = await respond({state:{...state,day:2,memories:[r.memory]},text:'还记得吗？'});
  assert.ok(chat.reply.includes(r.memory)); assert.equal(chat.memory,null);
});
test('finite authored calendar has free guidance but no infinite days', () => {
  const freeDay = days.findIndex(d => d.mode === 'free') + 1;
  assert.ok(freeDay); assert.notEqual(buildInput({state:{day:freeDay}}).guidance,days[freeDay-1].guide);
  assert.equal(buildInput({state:{day:days.length+1}}).stage,'complete');
});
