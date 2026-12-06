import test from 'node:test';
import assert from 'node:assert/strict';
import {presetPrompt} from '../public/preset-catalog.js';
test('only creative phases accept whitespace and show the complete server prompt',async t=>{
 class Element extends EventTarget {
  classes=new Set(); classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)}; style={setProperty(){}}; dataset={}; children=[]; value='';
  append(el){this.children.push(el);el.parentNode=this} replaceChildren(...els){this.children=els} setAttribute(){} closest(){return null}
  showModal(){} close(){} querySelectorAll(){return this.children} focus(){}
 }
 const ids=new Map(), el=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id)};
 const win=new EventTarget();
 for(const [key,value] of Object.entries({document:{getElementById:el,body:el('body'),createElement:()=>new Element(),addEventListener(){},querySelector(s){return s==='.bar'?el('bar'):null}},addEventListener:win.addEventListener.bind(win),Image:class{},Audio:class{},matchMedia:()=>({matches:true})})){Object.defineProperty(globalThis,key,{value,configurable:true});t.after(()=>delete globalThis[key])}

 const phases=['create','revise','chat7','chat7'],posts=[];
 t.mock.method(globalThis,'fetch',async(_,opts)=>{if(opts.method==='POST')posts.push(JSON.parse(opts.body));const i=posts.length;return {ok:true,json:async()=>({day:i<2?5:7,revision:i,phase:phases[i],actions:['say'],dialogue:[],thoughts:[],presetPrompt:i<2?presetPrompt(5):undefined})}});
 await import('../public/story-page.js');await new Promise(r=>setImmediate(r));
 const submit=async text=>{el('words').value=text;await el('say').onsubmit({preventDefault(){}})};
 for(const phase of ['create','revise']){assert.equal(el('world').dataset.view,'creation',phase);assert.equal(el('stage').dataset.page,'world');assert.equal(el('relic-caption').hidden,true);assert.equal(el('preset-hint').hidden,false);assert.equal(el('preset-hint').textContent,presetPrompt(5));await submit('   ')}
 assert.equal(el('world').dataset.view,'day');
 assert.deepEqual(posts.map(p=>p.text),['','']);assert.equal(el('preset-hint').hidden,true);assert.equal(el('words').placeholder,'我想说的是......');await submit('　');assert.equal(posts.length,2);await submit('聊聊天');assert.equal(posts.at(-1).text,'聊聊天');
});