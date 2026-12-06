import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {generateAsset} from './provider.mjs';
import {modelConfig,requestShape} from './model.mjs';

const answer={kind:'shape-dsl',name:'高地',description:'三棱形岩台',program:{ops:[{op:'extrude',profile:[[-1,0],[1,0],[0,1]],distance:1,color:'#668844'}]}};
async function scratch(t){const root=await mkdtemp(join(tmpdir(),'genesis-dsl-'));t.after(()=>rm(root,{recursive:true,force:true}));return {root,directory:join(root,'public','models'),specDirectory:join(root,'private')};}

test('publishes actual OBJ but not its editable spec; each revision receives the last accepted program',async t=>{
  const dirs=await scratch(t);let prior=null;
  for(const day of [1,2,3]){
    const text='本轮修改'+day, result=structuredClone(answer);result.program.ops[0].distance=day;
    const asset=await generateAsset({day,text,modification:prior?text:null,previous:prior,generationPrompt:'整合的描述'}, {...dirs,request:async ctx=>{
      assert.equal(ctx.text,text);assert.equal(ctx.generationPrompt,'整合的描述');assert.equal(ctx.previous?.program.ops[0].distance??0,day-1);return result;
    }});
    assert.equal(asset.name,text);assert.match(asset.description,/三棱形岩台（8 个三角面）/);assert.equal(asset.source,'shape-dsl');assert.equal(asset.program,undefined);
    assert.match(await readFile(join(dirs.directory,asset.id+'.obj'),'utf8'),/^usemtl rgb_668844$/m);
    assert.deepEqual(JSON.parse(await readFile(join(dirs.specDirectory,asset.id+'.json'))).program,result.program);
    prior={...asset,source:'generated'};
  }
  assert.equal((await readdir(dirs.directory)).filter(f=>!f.endsWith('.obj')).length,0);
});

test('rejects unsupported data, degenerate geometry, huge specs and upstream failure without publishing',async t=>{
  const dirs=await scratch(t);
  for(const result of ['return 2', {...answer,code:'unused'}, {...answer,program:{ops:[{op:'eval'}]}}, {...answer,program:{ops:Array(65).fill(answer.program.ops[0])}}, {...answer,program:{ops:[{op:'extrude',profile:[[0,0],[0,0],[0,0]],distance:1}]}}]){
    await assert.rejects(generateAsset({text:'一座山',day:1},{...dirs,request:async()=>result}));
  }
  await assert.rejects(generateAsset({text:'山峰',day:1},{...dirs,request:async()=>{throw Error('upstream failure')}}),/upstream failure/);
  assert.deepEqual(await readdir(dirs.root),[]);
});

test('no spec path traversal and no silent restart when a previous real spec is lost',async t=>{
  const dirs=await scratch(t);let calls=0;
  for(const id of ['../secret','00000000-0000-4000-8000-000000000000'])await assert.rejects(generateAsset({text:'改色',modification:'改色',previous:{id,source:'generated'}},{...dirs,request:async()=>{calls++;return answer}}));
  assert.equal(calls,0);
});

test('sends only server-configured requests and rejects upstream errors, malformed and oversized bodies',async t=>{
  const {root}=await scratch(t);let mode='success',seen;
  const server=createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    seen={path:req.url,auth:req.headers.authorization,payload:JSON.parse(body)};
    if(mode==='denied')res.writeHead(401);
    res.end(mode==='success'?JSON.stringify({choices:[{message:{content:JSON.stringify(answer)}}]}):mode==='huge'?'a'.repeat(525000):'not json');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const config={file:join(root,'absent'),env:{CREATION_API_KEY:'test',CREATION_MODEL:'geometry-test',CREATION_BASE_URL:'http://127.0.0.1:'+server.address().port+'/v1'}};
  const context={text:'高地',previous:null};assert.deepEqual(await requestShape(context,config),answer);
  assert.equal(seen.path,'/v1/chat/completions');assert.equal(seen.auth,'Bearer test');assert.equal(seen.payload.model,'geometry-test');assert.deepEqual(JSON.parse(seen.payload.messages[1].content),context);
  for(const [value,pattern] of [['denied',/401/],['bad',/有效 JSON/],['huge',/过大/]]){mode=value;await assert.rejects(requestShape(context,config),pattern);}
});

test('reads shared configuration, overrides components, keeps keys on their own origins',async t=>{
  const {root}=await scratch(t),file=join(root,'config');
  await writeFile(file,'OPENAI_MODEL="shared-model"\nOPENAI_BASE_URL=https://example.test/v1/\nOPENAI_API_KEY=unit-test-only\n');
  const cfg=await modelConfig({file,env:{CREATION_MODEL:'test-model'}});assert.equal(cfg.key,'unit-test-only');assert.equal(cfg.model,'test-model');assert.equal(cfg.url.href,'https://example.test/v1/chat/completions');
  await assert.rejects(modelConfig({file,env:{CREATION_BASE_URL:'https://other.test'}}),/CREATION_API_KEY/);
  await assert.rejects(modelConfig({file,env:{CREATION_BASE_URL:'http://other.test'}}),/HTTPS/);
  const own=await modelConfig({file,env:{CREATION_BASE_URL:'http://127.0.0.1:12345',CREATION_API_KEY:'local-only'}});assert.equal(own.key,'local-only');
});
