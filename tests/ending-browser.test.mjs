import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer} from 'node:http';

const browser=process.env.CHROME_BIN||[process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),'/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&existsSync(p));
const root=new URL('../public/',import.meta.url);
// Runs in Chromium with the production HTML, stylesheets and player. Simulate
// only media outcomes and elapsed time; always click the actual hit target.
async function exercise(playEnding){
 const el=id=>document.getElementById(id),sleep=window.setTimeout.bind(window),tick=()=>new Promise(r=>sleep(r,10));
 const expect=(yes,message)=>{if(!yes)throw Error(message)};
 async function until(predicate,label){for(let i=0;i<200;i++){if(predicate())return;await tick()}throw Error('Timed out: '+label)}
 function click(id){
  const button=el(id);for(const a of document.getAnimations())if(a.effect.getComputedTiming().iterations===1)a.finish();
  expect(button.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}),id+' invisible');
  const r=button.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  expect(hit===button,id+' covered by '+hit?.id);expect(!button.closest('[inert]'),id+' inert');
  hit.dispatchEvent(new MouseEvent('click',{bubbles:true}));
 }
 document.body.classList.add('story-ready');window.setTimeout=(cb,ms)=>sleep(cb,ms===5000?100:5);
 for(const [id,mode] of [[1,'normal'],[2,'normal'],[3,'skip'],[3,'reject'],[3,'stall'],[3,'end'],[4,'error'],[4,'skip']]){
  let commits=0,started=false;const media=el(id===4?'cg-video':'opening-video');
  media.play=()=>{started=true;if(mode==='reject')return Promise.reject(Error('unavailable'));
   if(mode==='error')sleep(()=>media.dispatchEvent(new Event('error')),5);
   if(mode==='end')sleep(()=>{media.dispatchEvent(new Event('playing'));media.dispatchEvent(new Event('ended'))},5);
   return new Promise(()=>{})};
  const replay=id===4&&mode==='skip';
  const playback=playEnding(id,{calm:false,sound(){},finish:replay?null:()=>++commits,replayLines:[{speaker:'你',text:'离开'}]});
  if(replay){await until(()=>!el('ending-line').hidden,'replay dialogue');click('ending-line')}
  if(id<=2){const fx=getComputedStyle(el('fx'));expect(fx.position==='fixed'&&fx.pointerEvents==='none','missing ending overlay styles')}
  if(id>=3)await until(()=>started,'media start');
  if(mode==='skip')click(id===3?'opening-skip':'cg-skip');
  if(id===3){await until(()=>!el('ending-line').hidden,'awakening');expect(el('ending-line').textContent.includes('苏醒'),'missing dialogue');click('ending-line')}
  await until(()=>!el('ending').hidden,'ending card '+id+' '+mode);click('ending-close');await playback;
  expect(commits===(replay?0:1)&&!el('stage').inert&&!document.body.classList.contains('finale'),'cleanup '+id);
 }
}

test('ending controls are visible and hittable with real page styles; media cannot trap the player',{skip:!browser&&'Set CHROME_BIN to a Chromium executable'},async t=>{
 const html=await readFile(new URL('index.html',root),'utf8');
 // No application server, story API, real save, or personal browser profile.
 const server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html.replace('src="/story-page.js"','src="/fixture.js"'))}
  if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');return res.end("import {playEnding} from '/ending-player.js';("+exercise+")(playEnding).then(()=>document.body.dataset.result='passed',e=>document.body.dataset.result=e.message)")}
  if(!/^\/[a-z-]+\.(css|js)$/.test(path)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL(path.slice(1),root)));
 }catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const profile=await mkdtemp(join(tmpdir(),'genesis-ending-'));t.after(()=>rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}));
 const {stdout}=await promisify(execFile)(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+profile,'--virtual-time-budget=15000','--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:30000,maxBuffer:1024*1024});
 assert.equal(stdout.match(/data-result="([^"]*)"/)?.[1],'passed');
});
