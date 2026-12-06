import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
const cache=new Map();let bytes=0, active=0;
const error=(code)=>Object.assign(Error(code),{code});
export async function runDsl(program,{timeoutMs=2000}={}){
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>2000)throw RangeError('invalid DSL timeout');
  // Callers provide parsed JSON; bound it before starting a worker.
  const input=JSON.stringify(program);
  if(!input||Buffer.byteLength(input)>1_048_576)throw error('DSL_INPUT_LIMIT');
  const key=createHash('sha256').update(input).digest('hex');
  if(cache.has(key)){const hit=cache.get(key);cache.delete(key);cache.set(key,hit);return hit.obj;}
  if(active>=2)throw error('DSL_BUSY');
  active++;
  let worker;
  try{
    worker=new Worker(new URL('./dsl-worker.mjs',import.meta.url),{workerData:input,execArgv:[],resourceLimits:{maxOldGenerationSizeMb:96,maxYoungGenerationSizeMb:16,stackSizeMb:4}});
    const obj=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(error('DSL_TIMEOUT')),timeoutMs);
      const done=(fn,value)=>{clearTimeout(timer);fn(value);};
      worker.once('message',m=>m?.ok?done(resolve,m.obj):done(reject,error(m?.code==='DSL_OUTPUT_LIMIT'?m.code:'DSL_INVALID_PROGRAM')));
      worker.once('error',e=>done(reject,error(e.code==='ERR_WORKER_OUT_OF_MEMORY'?'DSL_WORKER_MEMORY':'DSL_WORKER_FAILURE')));
      worker.once('exit',()=>done(reject,error('DSL_WORKER_FAILURE')));
    });
    const size=Buffer.byteLength(obj);
    while(cache.size>=32||bytes+size>8_388_608){const k=cache.keys().next().value;bytes-=cache.get(k).size;cache.delete(k);}
    if(!cache.has(key)){cache.set(key,{obj,size});bytes+=size;}
    return obj;
  }finally{try{if(worker)await worker.terminate();}finally{active--;}}
}
