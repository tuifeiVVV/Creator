import test from 'node:test';
import assert from 'node:assert/strict';
import {claimIntro} from '../public/day-intro.js';

test('each late day opens once on its first wake line, not the briefing',()=>{
 for(const day of [4,5,6,7]){const s={experimentId:4141,day,phase:'wake'+day,revision:day*10,dialogue:[{cue:'blink'}]};assert.ok(claimIntro(s,null));assert.equal(claimIntro(s,null),null);assert.equal(claimIntro({...s,phase:'brief'},null),null)}
});
test('late scenes route exploration, gallery, search, formal ending and replay separately',async t=>{
 class Element extends EventTarget {
  classes=new Set(); classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)}; style={setProperty(){}}; dataset={}; children=[]; value='';
  append(el){this.children.push(el);el.parentNode=this} replaceChildren(...els){this.children=els} setAttribute(){} closest(){return null}
  showModal(){} close(){} querySelectorAll(){return this.children} focus(){}
 }
 const ids=new Map(), el=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id)};
 const win=new EventTarget();
 for(const [key,value] of Object.entries({document:{getElementById:el,body:el('body'),createElement:()=>new Element(),addEventListener(){},querySelector(s){return s==='.bar'?el('bar'):null}},addEventListener:win.addEventListener.bind(win),Image:class{},Audio:class{},matchMedia:()=>({matches:true})})){Object.defineProperty(globalThis,key,{value,configurable:true});t.after(()=>delete globalThis[key])}

 const world={name:'世界'},life={name:'生灵'},posts=[];
 const states=[
 [4,'free',['startExplore','endDay']], [4,'explore',['walkFar','stopExplore']], [5,'free',['say','endDay']],
 [6,'brief',['next'],'showBoth'],[7,'seek7',['findAngel']], [7,'meet7',['next']], [7,'chat7',['say','askTask']],
 [7,'free7',['say','endDay']], [7,'ending',['finishEnding']], [7,'postgame',['say','reset']]
 ].map(([day,phase,actions,cue],revision)=>({day,phase,actions,revision,cursor:2,asset:world,gallery:[world,life],endingId:2,thoughts:[],dialogue:[{speaker:'旁白',text:'测试',cue}]}));
 let i=0;t.mock.method(globalThis,'fetch',async(_,opts)=>{if(opts.method==='POST'){const action=JSON.parse(opts.body).action;posts.push(action);++i;
 // Another tab already finished; the conflict read returns postgame and must close the card.
 if(action==='finishEnding')return {ok:false,status:409,json:async()=>({error:'进度已更新'})}}return {ok:true,json:async()=>states[i]}});
 const tick=()=>new Promise(r=>setImmediate(r)),button=(action)=>el('proceed').children.find(b=>b.dataset.action===action),act=async a=>{button(a).dispatchEvent(new Event('click'));await tick()};
 await import('../public/story-page.js');await tick();assert.equal(el('wander').hidden,true);assert.equal(el('event').hidden,false);el('event').onclick();el('event-confirm').returnValue='go';el('event-confirm').onclose();await tick();assert.equal(button('walkFar').textContent,'再向远处走');await act('stopExplore');
 el('prev').onclick();el('orb').onclick();assert.equal(el('relic-nav').hidden,false);el('relic-next').onclick();assert.equal(el('relic-name').textContent,'生灵');el('next-day').onclick();await tick();assert.equal(el('world').children.at(-1).children.length,2);await act('next');
 assert.equal(el('next-day').disabled,true);assert.equal(el('forge-angel').hidden,true);el('forge-angel').onclick();assert.equal(posts.length,4);el('prev').onclick();assert.equal(el('forge-angel').hidden,false);el('forge-angel').onclick();await tick();await act('next');await act('askTask');assert.equal(el('next-day').textContent,'创世的终结');el('next-day').onclick();await tick();
 await new Promise(r=>setTimeout(r,200));await el('ending-close').onclick();await tick();assert.equal(el('ending-library').hidden,false);const count=posts.length;
 el('ending-library').onclick({target:{closest:()=>({dataset:{ending:'1'}})}});await new Promise(r=>setTimeout(r,200));await el('ending-close').onclick();await tick();assert.equal(posts.length,count);assert.equal(posts.at(-1),'finishEnding');assert.equal(el('ending').hidden,true);
});