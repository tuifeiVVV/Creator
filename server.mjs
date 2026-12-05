import http from 'node:http';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {initial,transition,fail} from './game.mjs';
const root=fileURLToPath(new URL('./public/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.mp4':'video/mp4','.woff2':'font/woff2','.obj':'text/plain','.glb':'model/gltf-binary','.gltf':'model/gltf+json'};
async function payload(req){if(!(req.headers['content-type']||'').startsWith('application/json'))throw fail(415,'请使用 application/json。');let bytes=0,parts=[];for await(const part of req){if((bytes+=part.length)>8192)throw fail(413,'请求内容过长。');parts.push(part)}try{const o=JSON.parse(Buffer.concat(parts).toString());if(!o||typeof o!=='object'||Array.isArray(o))throw Error();return o}catch{throw fail(400,'请求不是 JSON 对象。')}}
export async function makeServer(save=fileURLToPath(new URL('./data/world.json',import.meta.url))){
 let state;try{state=JSON.parse(await readFile(save,'utf8'));if(state.version!==1||!Array.isArray(state.assets))throw Error('存档格式不兼容，请备份后移走存档再启动。')}catch(e){if(e.code!=='ENOENT')throw e;state=initial()}
 let busy=false;
 return http.createServer(async(req,res)=>{const json=(status,o)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o))};
 try{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){
 const action=u.pathname.slice(5);if(action==='state'&&req.method==='GET')return json(200,state);
 if(!['advance','reset','create','chat','clue'].includes(action))throw fail(404,'接口不存在。');if(req.method!=='POST')throw fail(405,'需要 POST。');
 const body=await payload(req);if(busy)throw fail(409,'上一个操作尚未完成，请稍后重试。');busy=true;
 try{const next=await transition(state,action,body);await mkdir(path.dirname(save),{recursive:true});await writeFile(save+'.tmp',JSON.stringify(next,null,2));await rename(save+'.tmp',save);state=next;return json(200,state)}finally{busy=false}
 }
 if(req.method!=='GET')throw fail(405,'需要 GET。');const target=path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));const rel=path.relative(root,target);if(rel.startsWith('..')||path.isAbsolute(rel))throw fail(403,'路径不可访问。');const data=await readFile(target);res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});res.end(data);
 }catch(e){const status=e.status||(['ENOENT','EISDIR'].includes(e.code)?404:500);if(status===500)console.error(e);json(status,{error:e.status?e.message:status===404?'文件不存在。':'本次操作未保存，请查看服务端日志后重试。'})}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const port=Number(process.env.PORT||4173);(await makeServer()).listen(port,'127.0.0.1',()=>console.log('创世工作台 http://127.0.0.1:'+port));}
