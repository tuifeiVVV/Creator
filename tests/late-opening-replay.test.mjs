import test from 'node:test';
import assert from 'node:assert/strict';
import {SCRIPTS,renderGenesis} from '../public/script.js';
import {endingFourLines} from '../story-beats.mjs';
import {playEnding} from '../public/ending-player.js';

test('day six annotates only 人 and keeps the complete opening sentence',()=>{
 const node={ownerDocument:{createElement:tag=>({tag,append(...parts){this.parts=parts}})},replaceChildren(...parts){this.parts=parts}};
 assert.equal(renderGenesis(node,6),SCRIPTS.genesis[6]);
 const [before,ruby,after]=node.parts, [base,note]=ruby.parts;
 assert.equal(ruby.tag,'ruby');assert.equal(base,'人');assert.equal(note.tag,'rt');assert.equal(note.textContent,'机器人');
 assert.equal(before+base+after,'第六天，上帝创造出野兽与牲畜，又照着自己的形象创造出人来管理一切生灵。');
 for(const day of [1,2,3,4,5,7]){node.parts=null;renderGenesis(node,day);assert.equal(node.parts,null);assert.equal(node.textContent,SCRIPTS.genesis[day])}
});

test('ending four replay opens on the decision, advances by click, then enters the cinematic', async t=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},classList:{add(){},remove(){}},focus(){}});return nodes.get(id)};
 const old=globalThis.document;globalThis.document={body:get('body'),getElementById:get,querySelector:get};t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document});
 const start='你：我明白了......这里的一切都是虚假的。我要离开这里。';
 for(const appreciation of [9,10]){
  const lines=endingFourLines({agent:{appreciation}});assert.equal(lines.length,3);assert.match(lines[1].text,appreciation<10?/挣扎/:/留在这里/);
  let started=false;const sentinel=new Error('cinematic reached');const playback=playEnding(4,{calm:true,replayLines:lines,sound(){started=true;throw sentinel}});
  const line=get('ending-line');assert.ok(line.textContent.startsWith(start));
  for(const beat of lines){assert.equal(started,false);assert.equal(line.hidden,false);assert.ok(line.textContent.startsWith(beat.speaker+'：'+beat.text));line.onclick();await Promise.resolve()}
  await assert.rejects(playback,e=>e===sentinel);assert.equal(started,true);assert.equal(line.hidden,true);
  started=false;await assert.rejects(playEnding(4,{calm:true,replayLines:lines,finish:()=>true,sound(){started=true;throw sentinel}}),e=>e===sentinel);assert.equal(started,true);assert.equal(line.hidden,true);
 }
});
