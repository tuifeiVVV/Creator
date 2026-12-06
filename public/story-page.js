import {playEnding,endings} from './ending-player.js';
import {claimIntro, showIntro, dayName} from './day-intro.js';
import {storyClient} from './story-client.js';
import {actionButtons} from './story-actions.js';
import {portraitLabel} from './expressions.js';
import {resolveMood, MOODS} from './moods.js';
const $=id=>document.getElementById(id),show=(id,v)=>$(id).hidden=!v,txt=(id,v)=>$(id).textContent=v;
const titles={wake4:'等候天使',wake5:'晨间相见',wake6:'远处的天使',morning6:'晨间交谈',wake7:'最后的清晨',seek7:'寻找天使',meet7:'光点旁的天使',chat7:'最后的交谈',rest7:'第七日安息',free7:'自由活动',finale7:'创世的终结',ending:'结局',postgame:'结局回望',explore:'向远处探索',wake3:'独自醒来',silent3:'心中默念',return3:'天使归来',wake2:'再次醒来',morning2:'晨间交谈',inquiryIntro:'心中疑问',inquiryReply:'心中疑问',inquiryNarration:'心中疑问',inquiryAsk:'心中疑问',inquiryAnswer:'心中疑问',intro:'苏醒',questions:'初次相识',brief:'创造之初',create:'创造天地',generating:'造物显影中',reveal:'造物显现',revise:'审视造物',review:'天使的评价',free:'自由活动',namingIntro:'今日之事',playerName:'您的称呼',angelName:'天使的名字',namingDone:'命名结束',complete:'七日已尽'};
const prompt={inquiryAsk:'你还想问些什么？',morning2:'感觉如何？还适应吗？',questions:'您还有什么疑问？',create:'说出您的创造设想。',revise:'还想改动什么？',playerName:'您希望我如何称呼您？',angelName:'您想如何称呼我？',free:'我在这里。',generating:'天地正在成形……',complete:'这次创造已经结束。'};
let galleryIndex=0,playingEnding=false;
async function ending(id,official){if(playingEnding||!endings[id])return;playingEnding=true;
 try{await playEnding(Number(id),{calm:reduced()||prefs.instant,sound:play,replayLines:official?[]:state.endingFourReplay,// A stale-revision response may already have moved another tab past this ending.
 finish:official?async()=>await client.act('finishEnding')||state.phase!=='ending'||state.endingId!==id:null})}
 finally{playingEnding=false;draw(state)}}
let forge=false, spot=0, clearedAt=-1, shownLine=null, opening=false;
let face='neutral',state,busy=false,chat=false,inspect=false,revision=-1,visual='',dispose=null,token=0,lastDay=0,log=[],lastLogged=-1,audioCtx=null;
const model=document.createElement('div');model.className='story-model';$('world').append(model);
function load(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
const prefs=load('genesis.storyPreferences',{sound:true,instant:false,grain:true,glass:88});const save=()=>{try{localStorage.setItem('genesis.storyPreferences',JSON.stringify(prefs))}catch{}};
for(const x of ['sound','instant','grain']){$('pref-'+x).checked=prefs[x];$('pref-'+x).onchange=e=>{prefs[x]=e.target.checked;save();document.body.classList.toggle('no-grain',!prefs.grain);if(x==='sound')music()}}document.body.classList.toggle('no-grain',!prefs.grain);
// 223：天地与造物空间各一段循环音乐，切换空间时交叉淡入淡出（约 1.2 秒）。
// 223：对话框透明度。0 接近原来的雾面（白 82%），100 几乎全透（白 2%），默认 88 即现在的玻璃。
function glass(){const v=Math.max(0,Math.min(100,Number(prefs.glass??88)));prefs.glass=v;document.documentElement?.style?.setProperty('--talk-a',(.82-.8*v/100).toFixed(3));const el=$('pref-glass');if(el){el.value=v;txt('pref-glass-value',v+'%')}}
glass();if($('pref-glass'))$('pref-glass').oninput=e=>{prefs.glass=Number(e.target.value);glass();save()};
const tracks={world:new Audio('/audio/bgm-world.mp3'),forge:new Audio('/audio/bgm-forge.mp3')},LOUD=.28;let room='world',unlocked=false;
for(const t of Object.values(tracks)){t.loop=true;t.preload='auto';t.volume=0}
function fade(t,to){clearTimeout(t.fading);if(to===0&&t.paused!==false)return;if(to>0&&t.paused){t.volume=0;t.play()?.catch?.(()=>{})}const from=t.volume,start=Date.now();const step=()=>{const k=Math.min(1,(Date.now()-start)/1200);t.volume=from+(to-from)*k;if(k<1)t.fading=setTimeout(step,40);else if(to===0)t.pause()};step()}
function music(){for(const [k,t] of Object.entries(tracks))fade(t,unlocked&&prefs.sound&&k===room?LOUD:0)}
function unlock(){unlocked=true;music();try{audioCtx=new AudioContext();audioCtx.resume().catch(()=>{})}catch{}}document.addEventListener('pointerdown',unlock,{once:true});
function play(src){if(prefs.sound&&unlocked)new Audio('/audio/'+src).play().catch(()=>{})}function clap(){if(audioCtx&&prefs.sound){const n=Math.floor(audioCtx.sampleRate*.12),buf=audioCtx.createBuffer(1,n,audioCtx.sampleRate),ch=buf.getChannelData(0);for(let i=0;i<n;i++)ch[i]=(Math.random()*2-1)*Math.exp(-i/(n*.13))*.48;let a=audioCtx.createBufferSource();a.buffer=buf;a.connect(audioCtx.destination);a.start()}play('sfx-reveal.mp3')}
function note(message){txt('notice',message);show('notice',!!message)}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function startIntro(s,code){
 opening=true;
 showIntro(s.day,code,prefs.instant||reduced(),()=>play('sfx-day.mp3')).finally(()=>{opening=false;draw(state)});
}
async function asset(assets,appear){
 const items=assets.filter(Boolean),key=items.map(a=>a.modelUrl||a.name).join('|');if(key===visual)return;
 visual=key;const seq=++token;dispose?.();const clean=[];dispose=()=>clean.forEach(fn=>fn?.());model.replaceChildren();model.hidden=!items.length;model.classList.toggle('pair',items.length>1);model.classList.toggle('appear',!!appear);
 for(const a of items){const mount=document.createElement('div');mount.style.height='100%';model.append(mount);try{const {renderAsset}=await import('./viewer.js');if(seq!==token)return;const fn=await renderAsset(mount,a);if(seq!==token)fn?.();else clean.push(fn)}catch{mount.textContent=(a.name||'造物')+' · 预览不可用'}}
}
let developEnd=0;
function setLine(text){
 if(shownLine===text)return;shownLine=text;const node=$('line');node.classList.remove('settled');node.scrollTop=0;
 if(!text||prefs.instant||reduced()){node.textContent=text;developEnd=0;return}
 const chars=[...text],step=Math.min(34,2600/chars.length);developEnd=performance.now()+chars.length*step+700;
 node.replaceChildren(...chars.map((c,i)=>{const span=document.createElement('span');span.textContent=c;span.style.animationDelay=Math.round(i*step)+'ms';return span}));
}
function settle(){if(performance.now()>=developEnd)return false;$('line').classList.add('settled');developEnd=0;return true}
function draw(s){if(playingEnding){state=s;return}const fresh=s.revision!==revision,previous=state;state=s;revision=s.revision;if(fresh&&previous?.phase!==s.phase){$('words').value='';$('silent-words').value='';if((!['free','free7','postgame'].includes(s.phase))){$('talk').classList.remove('folded');$('fold').setAttribute('aria-expanded','true');txt('fold','收起')}chat=false;forge=inspect=false;galleryIndex=0;clearedAt=-1}if(fresh&&s.phase==='intro'&&s.dialogue[0]?.cue==='blink'){log=[];lastLogged=-1}const passive=fresh&&previous?.phase===s.phase&&previous.job?.status!==s.job?.status&&JSON.stringify(previous.dialogue)===JSON.stringify(s.dialogue);
 const lines=s.dialogue,l=lines.at(-1)||{},cue=l.cue,free=['free','seek7','free7','postgame'].includes(s.phase),seek=s.phase==='seek7',alone=(s.phase==='free'&&[3,4].includes(s.day))||seek,idle=free&&(!chat||alone),silent=s.phase==='silent3',canSay=s.actions.includes('say')&&!idle&&!silent;
 if(fresh&&!passive){const code=claimIntro(s,previous);if(code!==null)startIntro(s,code);if(cue==='footsteps'||(cue==='angelArrival'&&s.phase==='wake4'))play('sfx-steps.mp3');if(cue==='clap')clap();if(lastLogged!==s.revision){log.push(...lines);lastLogged=s.revision}}
 const center=s.phase==='return3'&&cue==='angelCenter';
 const absent=(s.phase==='wake4'&&cue!=='angelArrival'&&l.speaker==='旁白')||['explore','wake7'].includes(s.phase)||alone||silent||s.phase==='wake3'||(s.phase==='return3'&&!center);
 $('angel').classList.toggle('arriving',cue==='angelArrival'||(s.phase==='finale7'&&previous?.phase!=='finale7'));$('angel').hidden=absent;$('angel').dataset.position=center?'center':s.phase==='wake6'&&s.cursor<2?'distant':s.day===3?'right':'';
 // Only the scenery changes: scripted dialogue and the free gallery keep their own controls.
 $('world').dataset.view=['create','generating','reveal','revise','review'].includes(s.phase)?'creation':'day';
 const day=Math.min(s.day,3);if(lastDay!==day){lastDay=day;$('backdrop').style.setProperty('--scene','url(/art/day'+day+'.jpg)');$('scene-video').src='/video/day'+day+'.mp4'}
 document.body.classList.add('story-ready');txt('day',dayName(s.day));txt('theme',titles[s.phase]||s.phase);txt('trust',titles[s.phase]||s.phase);txt('code',s.playerName||'尚未命名');// 223：当前句标了表情就用；天使自己说话没标时回到平静；玩家和旁白的台词没标时保持上一句的表情，换场景时复位。
 if(fresh&&previous?.phase!==s.phase)face='neutral';{const said=[...lines].reverse().find(x=>x.expression||![ '你','旁白'].includes(x.speaker));if(said)face=said.expression||'neutral'}$('angel-img').src=resolveMood(portraitLabel(center?'annoyed':face)).file;
 // Focus the portrait on the current dialogue line, not the earlier chat history.
 const angelSpeaking=!l.speaker||l.speaker==='天使'||l.speaker===s.angelName||(s.phase==='intro'&&l.speaker==='？？？');
 $('angel').classList.toggle('listening',!idle&&!opening&&!angelSpeaking);
 const before=s.phase==='intro'&&['这里是......？','头好痛......','我的主啊，您终于苏醒了。'].includes(l.text);$('angel').classList.toggle('out',before||idle);$('stage').dataset.page=forge?'forge':'world';if(room!==$('stage').dataset.page){room=$('stage').dataset.page;music()}$('stage').classList.toggle('roam',idle);$('forge').dataset.view=inspect?'down':'orb';
 const pos=[['26%','19vh','31vh'],['71%','23vh','26vh'],['45%','16vh','36vh']][spot];Object.assign($('wander').style,{left:pos[0],bottom:pos[1],height:pos[2]});
 const seventh=s.day===7&&s.phase!=='postgame';show('forge-angel',idle&&forge&&seventh);show('wander',idle&&!forge&&!alone&&!seventh);show('talk',!idle&&!opening);show('prev',idle&&(seek||!!s.asset)&&!forge);show('next',forge);show('orb',forge&&!inspect);show('step-back',inspect);show('relic-caption',inspect);const gallery=s.gallery?.length?s.gallery:[s.asset].filter(Boolean);galleryIndex=Math.min(galleryIndex,Math.max(0,gallery.length-1));const selected=gallery[galleryIndex];show('relic-nav',inspect&&gallery.length>1);txt('relic-count',(galleryIndex+1)+' / '+gallery.length);txt('relic-name',selected?.name||'');
 const target=inspect?$('viewer'):$('world');if(model.parentNode!==target)target.append(model);const event=s.actions.find(a=>['startNaming','startInquiry','startExplore'].includes(a));show('event',!!event);
 txt('event-name',event==='startInquiry'?'心中疑问':event==='startExplore'?'探索四周':'今日之事');$('event').disabled=busy;$('next-day').disabled=busy||!s.actions.includes('endDay');[...$('steps').children].forEach((li,i)=>{const active=i===s.stageIndex;li.classList.toggle('now',active);li.classList.toggle('done',Number.isInteger(s.stageIndex)&&i<s.stageIndex);if(active)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')});show('skip-stage',Number.isInteger(s.stageIndex));$('skip-stage').disabled=busy;
 txt('next-day',s.phase==='free7'||s.phase==='finale7'?'创世的终结':'结束这一天');show('next-day',s.phase!=='postgame');show('ending-library',s.phase==='postgame');
 const base=[2,3,4].includes(s.day)&&(cue==='showBase'||silent||(s.phase==='return3'&&!center)||['create','generating','reveal'].includes(s.phase));
 const display=inspect?[selected]:cue==='showBoth'?[s.worldAsset||gallery[0],s.creatureAsset||gallery[1]]:cue==='showCreature'?[s.creatureAsset||gallery[1]||s.asset]:cue==='showBase'?[s.worldAsset||gallery[0]||s.asset]:base||s.phase==='revise'||s.phase==='review'||(s.phase==='reveal'&&cue==='clap')?[s.asset]:[];
 $('world').classList.toggle('has-model',display.some(Boolean));asset(display,cue==='clap');
 const blank=free&&s.revision===clearedAt;const earlier=blank?[]:lines.slice(0,-1);txt('you',earlier.map(x=>x.speaker+'：'+x.text).join('　'));show('you',!!earlier.length);txt('speaker',l.speaker||(silent?'你':'')||s.angelName||'天使');setLine(opening||blank||cue==='choice'?'':l.text||prompt[s.phase]||'');txt('status',s.phase==='generating'&&['pending','ready'].includes(s.job?.status)?'您可以继续交谈，或点击「继续」查看造物。':s.notice);show('status',!!$('status').textContent);
 const hint=canSay&&['create','revise'].includes(s.phase)?s.presetPrompt||'':'';txt('preset-hint',hint);show('preset-hint',!!hint);$('words').placeholder=hint?' ':'我想说的是......';
 show('silent-entry',silent);show('say',canSay);$('words').disabled=$('send').disabled=!canSay||busy;
 actionButtons($('proceed'),s.actions.filter(a=>!['say','reset','startNaming','startInquiry','startExplore','endDay','findAngel','finishEnding','skipStage'].includes(a)),a=>{if(s.phase!=='namingDone'&&!silent&&(a==='next'||a==='continueGeneration')&&cue!=='choice'&&settle())return;client.act(a)});$('choices').replaceChildren();if(cue==='choice'){$('line').hidden=true;const btn=$('proceed').querySelector('[data-action=next]');if(btn){btn.textContent=l.text;btn.disabled=busy;$('choices').append(btn)}}else $('line').hidden=false;
 for(const b of $('proceed').querySelectorAll('button')){b.disabled=busy;if(b.dataset.action==='walkFar')b.textContent=({1:'向远处走',2:'再向远处走',3:'难道我漏掉了什么……'})[s.cursor]||'向远处走'}show('mode',free&&chat&&!alone);$('mode').disabled=busy;txt('mode','结束交谈');show('hint',idle&&!inspect&&(!alone||!!s.asset));txt('hint',forge?(seventh?'点击天使交谈，或走近光点查看造物':'点击那团光，走近看看'):seventh?'点左侧箭头，前往造物空间':alone?'点左侧箭头，去看你的造物':'点击天使，与她交谈'+(s.asset?'　·　点左侧箭头，去看你的造物':''));$('clues').replaceChildren(...(s.thoughts.length?s.thoughts:['尚无线索。']).map(t=>{let e=document.createElement('li');e.textContent=t;return e}));if(s.phase==='ending')ending(s.endingId,true);}
function cycle(n){const total=state?.gallery?.length;if(inspect&&total){galleryIndex=(galleryIndex+n+total)%total;draw(state)}}
$('relic-prev').onclick=()=>cycle(-1);$('relic-next').onclick=()=>cycle(1);
$('forge-angel').onclick=()=>{if(!forge||busy)return;if(state.actions.includes('findAngel'))client.act('findAngel');else{forge=inspect=false;startChat()}};
$('ending-library').onclick=e=>{const id=e.target.closest('[data-ending]')?.dataset.ending;if(!busy&&state?.phase==='postgame'&&id){$('settings').close();ending(id,false)}};
let waitTimer;
const client=storyClient(draw,note,b=>{busy=b;clearTimeout(waitTimer);txt('dialogue-wait','');if(b){note('');waitTimer=setTimeout(()=>txt('dialogue-wait','请稍候……'),350)}if(state)draw(state)});$('say').onsubmit=async e=>{e.preventDefault();if(state?.phase==='silent3')return;const t=$('words').value.trim();if((t||(['create','revise'].includes(state?.phase)&&state.presetPrompt))&&await client.act('say',t))$('words').value=''};$('wander').onclick=startChat;function startChat(){if(!state?.actions.includes('say'))return;chat=true;clearedAt=state.revision;$('words').value='';note('');$('talk').classList.remove('folded');$('fold').setAttribute('aria-expanded','true');txt('fold','收起');draw(state);$('words').focus()};$('mode').onclick=()=>{chat=false;draw(state)};$('prev').onclick=()=>{forge=true;draw(state)};$('orb').onclick=()=>{inspect=true;draw(state)};$('step-back').onclick=()=>{inspect=false;draw(state)};$('next').onclick=()=>{forge=inspect=false;spot=(spot+1)%3;draw(state)};
$('talk').addEventListener('click',e=>{if(state?.phase!=='silent3'&&!e.target.closest('button,textarea')&&!settle()&&state?.actions.includes('next')&&state.dialogue.at(-1)?.cue!=='choice'&&!busy)client.act('next')});
addEventListener('keydown',e=>{if(!playingEnding&&state?.phase!=='silent3'&&!opening&&!busy&&!e.repeat&&!document.querySelector('dialog[open]')&&!e.target.closest('button,input,textarea')&&[' ','Enter'].includes(e.key)&&state?.actions.includes('next')&&state.dialogue.at(-1)?.cue!=='choice'){e.preventDefault();if(!settle())client.act('next')}});
let pendingEvent=null;
$('event').onclick=()=>{const action=state.actions.find(a=>['startInquiry','startNaming','startExplore'].includes(a));if(!action||busy)return;
 pendingEvent={action,revision:state.revision};txt('event-title',$('event-name').textContent);txt('event-message',action==='startInquiry'?'你有些在意的事。现在去问问她吗？':'似乎发生了什么。要去看看吗？');$('event-confirm').showModal()};
$('event-confirm').onclose=()=>{const yes=$('event-confirm').returnValue==='go';$('event-confirm').returnValue='';const event=pendingEvent;pendingEvent=null;if(yes&&event?.revision===state.revision)client.act(event.action)};$('skip-stage').onclick=()=>client.act('skipStage');$('next-day').onclick=()=>client.act('endDay');$('reset').onclick=async()=>{if(!confirm('清空这局进度并回到封面？'))return;$('settings').close();client.stop();try{const r=await fetch('/api/story/action',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset',revision:state.revision})});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'重新开始失败')}catch(e){note(e.message);location.reload();return}location.href='/'};
for(const id of ['ponder','log','settings'])$(id+'-open').onclick=()=>{if(id==='log')$('log-body').replaceChildren(...log.map(x=>{const row=document.createElement('p');row.textContent=x.speaker+'：'+x.text;return row}));$(id).showModal()};$('fold').onclick=()=>{const folded=$('talk').classList.toggle('folded');txt('fold',folded?'展开':'收起');$('fold').setAttribute('aria-expanded',String(!folded))};MOODS.forEach(x=>new Image().src=x.file);client.read();