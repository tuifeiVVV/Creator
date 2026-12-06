import path from 'node:path';
import {openStory} from './story-service.mjs';
// Mount before the existing /api/* dispatcher. Legacy state stays untouched.
export function storyRoutes(save,providers={}){let loading;
return async function route(req,res){const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith('/api/story/'))return false;
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));return true;};
 try{if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host&&req.headers.origin!=='https://'+req.headers.host||req.headers['sec-fetch-site']==='cross-site')return json(403,{error:'仅限同源调用。'});
 const isState=u.pathname==='/api/story/state',isAction=u.pathname==='/api/story/action';if(!isState&&!isAction)return json(404,{error:'未知剧情接口。'});if(req.method!==(isState?'GET':'POST'))return json(405,{error:'请求方法不符。'});
 const store=await (loading??=openStory(path.resolve(save),providers).catch(e=>{loading=undefined;throw e;}));if(isState)return json(200,store.view());
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return json(415,{error:'请发送 application/json。'});let bytes=0,parts=[];for await (const chunk of req){if((bytes+=chunk.length)>32768)return json(413,{error:'请求太长。'});parts.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return json(400,{error:'请求不是有效 JSON。'});}return json(200,await store.action(body));
 }catch(e){const status=e.status||502;return json(status,{error:e.status?e.message:'未能完成本轮操作。请检查本机模型配置、网络或存档后重试。'});}
};}
