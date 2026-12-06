// Loop normally; while interacting, treat the video as a cyclic strip of yaw angles.
export function renderTurntable(container,asset){
 const day=asset.presetDay,root='/presets/day'+day;
 if(!Number.isInteger(day)||day<1||day>6||asset.modelUrl!==root+'.mp4'||asset.posterUrl!==root+'.webp')throw Error('预设素材路径不符');
 const box=document.createElement('div'),video=document.createElement('video'),poster=document.createElement('img'),note=document.createElement('small');
 box.className='turntable';box.tabIndex=0;box.setAttribute('role','group');box.setAttribute('aria-label',(asset.name||'造物')+'，左右拖动或按左右方向键旋转');
 poster.alt=(asset.name||'造物')+'预览';poster.draggable=false;poster.src=asset.posterUrl;video.hidden=true;video.loop=true;video.muted=true;video.playsInline=true;video.preload='auto';video.disablePictureInPicture=true;
 note.textContent='左右拖动旋转';box.append(poster,video,note);container.replaceChildren(box);
 let yaw=0,drag=null,frame=0,failed=false,dead=false,timer;
 const controller=new AbortController(),opt={signal:controller.signal};
 const calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');let dirty=false;
 function resume(){if(!dead&&!failed&&!drag&&!dirty&&!calm?.matches&&video.paused)video.play()?.catch(()=>{});}
 function syncYaw(){if(!dirty&&video.duration>0)yaw=video.currentTime/video.duration}
 function fallback(){failed=true;video.pause();clearTimeout(timer);poster.hidden=false;video.hidden=true;note.textContent='静态预览';}
 function watchdog(){clearTimeout(timer);timer=setTimeout(fallback,8000)}
 function seek(){frame=0;if(dead||failed||!dirty||video.seeking||!(video.readyState>=2))return;
  const duration=video.duration;if(!Number.isFinite(duration)||duration<=0)return fallback();
  const time=Math.min(yaw*duration,Math.max(0,duration-0.001));
  dirty=false;
  if(Math.abs(video.currentTime-time)>0.001){try{video.currentTime=time;watchdog()}catch{fallback()}}else resume();
 }
 function draw(){if(!frame&&!dead&&!failed)frame=requestAnimationFrame(seek)}
 function rotate(delta){dirty=true;yaw=((yaw+delta)%1+1)%1;draw()}
 function ready(){if(failed||dead)return;clearTimeout(timer);poster.hidden=true;video.hidden=false;if(dirty)draw();else resume()}
 video.addEventListener('loadeddata',ready,opt);video.addEventListener('seeked',ready,opt);video.addEventListener('error',fallback,opt);
 box.addEventListener('pointerdown',e=>{if(drag||failed||e.button!==0)return;video.pause();syncYaw();drag={id:e.pointerId,x:e.clientX};box.setPointerCapture(e.pointerId)},opt);
 box.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;rotate((e.clientX-drag.x)/Math.max(120,box.clientWidth));drag.x=e.clientX},opt);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])box.addEventListener(type,e=>{if(drag?.id===e.pointerId){drag=null;resume()}},opt);
 box.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();video.pause();syncYaw();rotate((e.key==='ArrowLeft'?-1:1)/72)}},opt);
 calm?.addEventListener?.('change',()=>{if(calm.matches)video.pause();else resume()},opt);
 watchdog();video.src=asset.modelUrl;
 return ()=>{if(dead)return;dead=true;controller.abort();clearTimeout(timer);cancelAnimationFrame(frame);video.pause();video.removeAttribute('src');video.load();box.remove()};
}
