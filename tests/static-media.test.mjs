import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';

test('opening movie supports metadata probes, byte-range playback and seeking', async t => {
 const media=await readFile(new URL('../public/video/opening.mp4',import.meta.url));
 const server=await makeServer();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port+'/video/opening.mp4';
 const head=await fetch(url,{method:'HEAD'});
 assert.equal(head.status,200);
 assert.equal(head.headers.get('content-type'),'video/mp4');
 assert.equal(head.headers.get('accept-ranges'),'bytes');
 assert.equal(head.headers.get('content-length'),String(media.length));
 assert.equal((await head.arrayBuffer()).byteLength,0);
 for(const [range,start,end] of [['bytes=0-1',0,1],['bytes=-12',media.length-12,media.length-1],['bytes='+(media.length-20)+'-',media.length-20,media.length-1]]){
  const res=await fetch(url,{headers:{range}});
  assert.equal(res.status,206);
  assert.equal(res.headers.get('content-type'),'video/mp4');
  assert.equal(res.headers.get('content-range'),'bytes '+start+'-'+end+'/'+media.length);
  assert.equal(res.headers.get('content-length'),String(end-start+1));
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),media.subarray(start,end+1));
 }
 const outside=await fetch(url,{headers:{range:'bytes='+media.length+'-'}});
 assert.equal(outside.status,416);
 assert.equal(outside.headers.get('content-range'),'bytes */'+media.length);
 const full=await fetch(url);
 assert.equal(full.status,200);
 assert.deepEqual(Buffer.from(await full.arrayBuffer()),media);
});
