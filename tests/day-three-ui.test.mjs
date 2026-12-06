import test from 'node:test';
import assert from 'node:assert/strict';
import {claimIntro} from '../public/day-intro.js';

test('only the first day-three wake beat claims the opening',()=>{
 const s={experimentId:3131,day:3,phase:'wake3',revision:50,dialogue:[{cue:'blink'}]};
 assert.ok(claimIntro(s,null)); assert.equal(claimIntro(s,null),null);
 for(const phase of ['wake3','silent3','return3','brief'])assert.equal(claimIntro({...s,phase,revision:51,dialogue:[{}]},null),null);
});

test('day-three player: silent input stays local, return is staged, free permits inspection only',async t=>{
 // Exercise the page handlers with real client serialization and stubbed DOM/transport.
 class Element extends EventTarget {
  classes=new Set(); classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)}; style={setProperty(){}}; dataset={}; children=[]; value='';
  append(el){this.children.push(el);el.parentNode=this} replaceChildren(...els){this.children=els} setAttribute(){} closest(){return null}
  querySelectorAll(){return this.children} focus(){}
 }
 const ids=new Map(), el=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id)};
 const win=new EventTarget();
 for(const [key,value] of Object.entries({document:{getElementById:el,body:el('body'),createElement:()=>new Element(),addEventListener(){},querySelector(){return null}},addEventListener:win.addEventListener.bind(win),Image:class{},Audio:class{},matchMedia:()=>({matches:true})})){Object.defineProperty(globalThis,key,{value,configurable:true});t.after(()=>delete globalThis[key])}
 const asset={name:'天地'},posts=[],states=[['wake3','showBase'],['silent3'],['return3'],['return3','angelCenter'],['return3','angelCenter'],['brief'],['brief','showBase'],['free']].map(([phase,cue],revision)=>({phase,day:3,asset,revision,dialogue:[{cue,speaker:'旁白',text:'第'+revision+'句。'}],thoughts:[],actions:phase==='free'?['endDay']:['next']}));
 let i=0;
 t.mock.method(globalThis,'fetch',async(_,opts)=>{if(opts.method==='POST'){posts.push(JSON.parse(opts.body));++i}return {ok:true,json:async()=>states[i]}});
 const tick=()=>new Promise(r=>setImmediate(r));
 const next=async()=>{el('proceed').children[0].dispatchEvent(new Event('click'));await tick()};
 await import('../public/story-page.js'); await tick();
 assert.equal(el('angel').hidden,true);assert.ok(el('world').classes.has('has-model'));await next();
 assert.equal(el('silent-entry').hidden,false);assert.equal(el('say').hidden,true);el('silent-words').value='机密文字';
 const key=new Event('keydown');key.key='Enter';win.dispatchEvent(key);el('talk').dispatchEvent(new Event('click'));await el('say').onsubmit({preventDefault(){}});
 assert.equal(posts.length,1);await next();assert.deepEqual(posts[1],{action:'next',revision:1});assert.equal(el('silent-words').value,'');
 assert.equal(el('angel').hidden,true);await next();
 for(let j=0;j<2;++j){assert.equal(el('angel').hidden,false);assert.equal(el('angel').dataset.position,'center');assert.match(el('angel-img').src,/不悦/);await next()}
 assert.equal(el('angel').dataset.position,'right');assert.ok(!el('world').classes.has('has-model'));await next();assert.ok(el('world').classes.has('has-model'));await next();
 for(const id of ['angel','wander','talk','event'])assert.equal(el(id).hidden,true,id);
 assert.equal(el('prev').hidden,false);el('prev').onclick();el('orb').onclick();assert.equal(el('relic-caption').hidden,false);assert.equal(el('relic-name').textContent,'天地');assert.equal(posts.length,7);
});
