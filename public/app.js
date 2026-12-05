// 223：阶段名称和按钮文案在这里；两幅插画可直接替换 public/art 下的 SVG。
const phases = {dawn:['晨启','开启今日造物　→'],create:['造物','✦　生成造物'],reflect:['回望','迎接下一日　→'],complete:['终章','七日创世已完成']};
const $ = id => document.getElementById(id);
const node = (tag,text,cls) => {const el=document.createElement(tag); if(text!=null) el.textContent=text; if(cls) el.className=cls; return el};
const pad=n=>String(n).padStart(2,'0');
let state,busy=false,selected=null,shown=null,dispose;
function notice(text=''){ $('notice').textContent=text; $('notice').hidden=!text; }
function locks(){const complete=state?.stage==='complete'; $('action').disabled=busy||complete; $('reset').disabled=busy||!state; $('words').disabled=$('chat').querySelector('button').disabled=busy||!state||complete; $('wish').disabled=busy;}
async function request(endpoint,data){
 if(busy)return;busy=true;locks();notice();if(endpoint==='create')$('action').textContent='正在为造物赋形…';
 try{const res=await fetch('/api/'+endpoint,data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const next=await res.json();if(!res.ok||next.error)throw Error(next.error||'请求失败（'+res.status+'）');if(!phases[next.stage])throw Error('手记状态无效');
 if(endpoint==='reset'||endpoint==='advance')selected=null;
 if(endpoint==='create'||(!state&&['reflect','complete'].includes(next.stage)))selected=next.assets.at(-1)?.id??null;
 if(endpoint==='chat'||endpoint==='reset')$('words').value='';if(endpoint==='create'||endpoint==='reset')$('wish').value='';state=next;render();
 }catch(e){notice('未能完成操作：'+e.message);if(!state)$('action').textContent='重新载入手记';else actionLabel();}finally{busy=false;locks();}
}
function actionLabel(){ $('action').textContent=state.day===state.totalDays&&state.stage==='reflect'?'完成七日创世　✦':phases[state.stage][1]; }
function render(){const {day,totalDays,stage,title,goal,opening,trust,messages,memories}=state;
 $('days').replaceChildren(node('small','创世历程　/　DAYS'));for(let i=1;i<=totalDays;i++){const el=node('span',pad(i),i===day?'current':i<day?'done':'');if(i===day)el.setAttribute('aria-current','step');$('days').append(el)}
 $('fig').textContent=pad(day);$('chapter').textContent='DAY '+pad(day)+'　/　'+phases[stage][0]+'　·　'+stage.toUpperCase();$('title').textContent=title;$('goal').textContent=goal;$('creation').hidden=stage!=='create';actionLabel();
 $('trust').textContent=trust+' / 100';$('bar').style.width=Math.max(0,Math.min(100,trust))+'%';
 const log=$('messages');log.replaceChildren();const entries=[...messages];if(opening&&!entries.some(m=>m.day===day&&m.text===opening)){const pos=entries.findIndex(m=>m.day===day);entries.splice(pos<0?entries.length:pos,0,{role:'angel',day,text:opening})}for(const m of entries){const el=node('div',null,'speech '+(m.role==='user'?'user':'angel'));el.append(node('small',(m.role==='user'?'你':'引路天使')+'　·　第 '+m.day+' 日'),document.createTextNode(m.text));log.append(el)}log.scrollTop=log.scrollHeight;
 $('memories').replaceChildren(...(memories.length?memories:['尚未留下记忆。']).map(m=>node('li',m)));archive();
}
function archive(){const {assets}=state;const list=$('assets');list.replaceChildren();$('count').textContent=pad(assets.length);if(!assets.length){const empty=node('div',null,'empty');empty.append(node('i','◇'),node('b','等待第一件造物'),node('div','造物完成后，可在此回看 3D 形态。'));list.append(empty)}else{for(const a of [...assets].reverse()){const btn=node('button','◇　'+a.name+'　·　第 '+a.day+' 日','asset');btn.setAttribute('aria-pressed',a.id===selected);btn.onclick=()=>{selected=a.id===selected?null:a.id;archive()};list.append(btn)}}
 view(assets.find(a=>a.id===selected));}
async function view(asset){const key=asset?.id??null;if(key===shown)return;shown=key;if(typeof dispose==='function')dispose();dispose=undefined;const root=$('viewer');root.replaceChildren();$('mode').textContent=asset?'◇　3D 造物':'◎　世界全景';$('caption').hidden=!!asset;if(!asset)return;
 const mount=node('div');root.append(mount);try{const {renderAsset}=await import('/viewer.js');if(!mount.isConnected)return;const cleanup=await renderAsset(mount,asset);if(!mount.isConnected){if(typeof cleanup==='function')cleanup()}else dispose=cleanup;}catch(e){if(mount.isConnected)mount.replaceChildren(node('p','无法展示模型：'+e.message,'empty'));}}
function submitWish(){const text=$('wish').value.trim();if(!text){notice('请先描述想创造的事物。');$('wish').focus();return}request('create',{text})}
$('action').onclick=()=>!state?request('state'):state.stage==='create'?submitWish():state.stage!=='complete'&&request('advance',{});
$('creation').onsubmit=e=>{e.preventDefault();submitWish()};$('chat').onsubmit=e=>{e.preventDefault();const text=$('words').value.trim();if(text&&state?.stage!=='complete')request('chat',{text})};
$('reset').onclick=()=>{if(confirm('重新开始会清除这次旅程的对话、造物与记忆。确定吗？'))request('reset',{})};
const storageKey='genesis.atlas.layout.v1';function layout(save){$('grid').dataset.order=$('order').value;$('grid').style.setProperty('--world',Number($('width').value)/10+'fr');if(save)try{localStorage.setItem(storageKey,JSON.stringify([$('order').value,$('width').value]))}catch{}}
try{const [order,width]=JSON.parse(localStorage.getItem(storageKey));if(['archive','world','default'].includes(order))$('order').value=order;if(Number.isFinite(+width))$('width').value=width}catch{}layout(false);$('layout').onclick=()=>$('settings').showModal();$('order').onchange=$('width').oninput=()=>layout(true);
request('state');