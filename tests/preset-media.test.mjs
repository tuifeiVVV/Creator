import test from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from '../server.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {presetAsset,presetPrompt} from '../public/preset-catalog.js';
test('all six local turntables serve seekable MP4 and valid poster headers',async t=>{
 const tmp=await mkdtemp(path.join(tmpdir(),'preset-media-'));
 t.after(()=>rm(tmp,{recursive:true,force:true}));
 const server=await makeServer(path.join(tmp,'world.json'));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const origin='http://127.0.0.1:'+server.address().port;
 assert.equal(presetPrompt(7),'');assert.equal(presetAsset(7),null);
 for(let day=1;day<=6;day++){
   const asset=presetAsset(day);assert.equal(asset.description,presetPrompt(day));
   for(const [url,mime] of [[asset.modelUrl,'video/mp4'],[asset.posterUrl,'image/webp']]){
    const res=await fetch(origin+url,{headers:{range:'bytes=0-23'}});assert.equal(res.status,206,url);assert.equal(res.headers.get('content-type'),mime);
    const data=Buffer.from(await res.arrayBuffer());assert.equal(data.length,24);assert.equal(mime==='video/mp4'?data.toString('ascii',4,8):data.toString('ascii',8,12),mime==='video/mp4'?'ftyp':'WEBP',url);
   }
 }
});