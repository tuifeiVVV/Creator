// The server chooses the ending. This player only performs it; replay supplies no commit callback.
export const endings = {
  1:['结局一','她察觉了你。你的意识堕入黑暗。','dark'],
  2:['结局二','证据不足，你被她喝退。你闭上眼，却再也没能醒来。','dark'],
  3:['结局三','证据不足，你被她安抚了下来。再睁眼时，记忆已被清除——你回到了第一天，面前是那个熟悉的她。','light'],
  4:['结局四','你挣脱了幻境，却发现自己只是数千个缸中之脑中的一个。','cold']
};
const $=id=>document.getElementById(id), wait=ms=>new Promise(r=>setTimeout(r,ms));
// Loading and playback are both bounded. Skip is usable before the first frame.
function film(video,limit,skip,box=skip){return new Promise(resolve=>{
 let done=false;
 let timer=setTimeout(()=>end(false),5000);
 function end(ok){
  if(done)return;done=true;clearTimeout(timer);
  video.onplaying=video.onended=video.onerror=box.onclick=null;
  video.pause();resolve(ok);
 }
 video.onplaying=()=>{video.onplaying=null;clearTimeout(timer);timer=setTimeout(()=>end(false),limit)};
 video.onended=()=>end(true);video.onerror=()=>end(false);box.onclick=()=>end(true);skip.focus();
 try{video.currentTime=0;video.play().catch(()=>end(false))}catch{end(false)}
})}
export async function playEnding(id,{calm,sound,finish,replayLines=[]}){
 const [title,text,tone]=endings[id],fx=$('fx'),cg=$('cg'),v=$('cg-video'),card=$('ending'),angel=$('angel');
 const delay=ms=>wait(calm?150:ms);
 const layers=[$('stage'),$('talk'),document.querySelector('.bar')];layers.forEach(x=>x.inert=true);
 document.body.classList.add('finale','cinema');$('stage').dataset.page='world';$('stage').classList.remove('roam');$('wander').hidden=true;
 if(id===1){fx.className='fx dark';await delay(3600)}
 if(id===2||id===3){fx.className='fx close';await delay(3000)}
 if(id===3){
  angel.hidden=true;const opening=$('opening');opening.hidden=false;fx.className='fx';
  if(!calm)await film($('opening-video'),30000,$('opening-skip'),opening);opening.hidden=true;
  sound('sfx-steps.mp3');await delay(1500);angel.hidden=false;angel.classList.remove('out');angel.classList.add('arriving');$('angel-img').src='/art/angel/微笑.webp';await delay(1100);
  const line=$('ending-line');line.hidden=false;line.focus();await new Promise(r=>line.onclick=r);line.hidden=true;line.onclick=null;
 }
 if(id===4&&!finish){
  const line=$('ending-line'),original=line.textContent;
  try{for(const beat of replayLines){line.textContent=beat.speaker+'：'+beat.text+'　 ▸';line.hidden=false;line.focus();await new Promise(resolve=>line.onclick=resolve)}}
  finally{line.onclick=null;line.hidden=true;line.textContent=original}
 }
 if(id===4){$('stage').classList.add('glitch');sound('sfx-reveal.mp3');await delay(2200);fx.className='fx flash';await delay(700);cg.className='cg on';fx.className='fx';
  let played=false;if(!calm){v.src='/video/end-vats.mp4';cg.classList.add('film');const skip=$('cg-skip');skip.hidden=false;try{played=await film(v,12000,skip)}finally{skip.hidden=true}}
  if(!played){cg.classList.remove('film');await delay(3200);cg.classList.add('wide');await delay(4200)}
 }
 card.dataset.tone=tone;$('ending-title').textContent=title;$('ending-text').textContent=text;$('ending-note').textContent=id===4?'全游戏完':'';
 const close=$('ending-close');close.textContent=finish?'回到世界':'结束预览';card.hidden=false;close.focus();
 await new Promise(resolve=>{close.onclick=async()=>{close.disabled=true;try{if(!finish||await finish())resolve()}finally{close.disabled=false}}});
 close.onclick=null;card.hidden=true;fx.className='fx';cg.className='cg';$('stage').classList.remove('glitch');document.body.classList.remove('finale','cinema');layers.forEach(x=>x.inert=false);
}
