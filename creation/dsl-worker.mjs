import {parentPort,workerData} from 'node:worker_threads';
import {compileDsl} from './dsl.mjs';
try {
  const obj=compileDsl(JSON.parse(workerData));
  if(Buffer.byteLength(obj)>4_194_304)parentPort.postMessage({ok:false,code:'DSL_OUTPUT_LIMIT'});
  else parentPort.postMessage({ok:true,obj});
} catch(e){parentPort.postMessage({ok:false,code:'DSL_INVALID_PROGRAM',detail:typeof e?.message==='string'&&e.message.startsWith('Geometry DSL:')?e.message.slice(0,160):undefined});}
