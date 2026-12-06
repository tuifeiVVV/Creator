// State reads never submit an action. A stale revision only triggers a read.
export function storyClient(onState, onError, onBusy, transport=fetch){
  let state=null,busy=false,timer=null,stopped=false,epoch=0;
  const schedule=()=>{clearTimeout(timer);if(!stopped&&state?.job?.status==='pending')timer=setTimeout(read,1500)};
  async function request(url,opts){const r=await transport(url,{cache:'no-store',...opts});const obj=await r.json();if(!r.ok)throw Object.assign(Error(obj.error||'请求失败'),{status:r.status});if(!Array.isArray(obj.actions)||!Array.isArray(obj.dialogue))throw Error('剧情状态格式错误');return obj}
  function accept(next){if(stopped)return;state=next;onState(state)}
  async function read(){if(stopped||busy)return;const id=++epoch;clearTimeout(timer);try{const s=await request('/api/story/state');if(id===epoch){
      // Completion is bookkeeping, not a scene event. Stop polling and remember
      // the new revision without touching the speaking character or controls.
      if(state?.phase==='generating'&&s.phase==='generating'&&state.job?.status==='pending'&&s.job?.status==='ready'&&s.revision===state.revision+1&&JSON.stringify(s.dialogue)===JSON.stringify(state.dialogue))state=s;
      else if(!state||s.revision!==state.revision)accept(s);
    }}catch(e){if(id===epoch&&!stopped)onError(e.message)}finally{if(id===epoch)schedule()}}
  async function act(action,text){if(stopped||busy||!state||(!state.actions.includes(action)&&action!=='reset'&&!(action==='skipStage'&&Number.isInteger(state.stageIndex))))return false;busy=true;++epoch;clearTimeout(timer);onBusy(true);try{const s=await request('/api/story/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,revision:state.revision,...(text===undefined?{}:{text})})});accept(s);return true}catch(e){if(!stopped)onError(e.message);if(e.status===409&&!stopped){try{accept(await request('/api/story/state'))}catch(err){onError(err.message)}}return false}finally{busy=false;if(!stopped)onBusy(false);schedule()}}
  return {read,act,stop(){stopped=true;++epoch;clearTimeout(timer)}};
}
