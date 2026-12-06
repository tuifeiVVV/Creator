// Preserve both authored meshes; the model chooses placements, not replacement geometry.
import {runDsl} from './dsl-runner.mjs';
const invalid=()=>{throw Error('不支持的建模规格')};
export function motions(value){
 if(!Array.isArray(value)||value.length<1||value.length>4)invalid();
 return value.map(m=>{
   if(!m||!['riverFlow','dayNight'].includes(m.type)||Object.keys(m).some(k=>!['type','speed',...(m.type==='riverFlow'?['color']:[])].includes(k)))invalid();
   const speed=m.speed??1;if(!Number.isFinite(speed)||speed<.2||speed>4)invalid();
   if(m.type==='riverFlow'&&!/^#[a-f0-9]{6}$/i.test(m.color))invalid();
   return m.type==='dayNight'?{type:m.type,speed}:{type:m.type,color:m.color.toUpperCase(),speed};
 });
}
export async function compileHabitat(world,creature,placements){
 if(!Array.isArray(placements)||placements.length<1||placements.length>16)invalid();
 const landscape=await runDsl(world),body=await runDsl(creature);
 const vertices=[],faces=[];
 for(const line of body.trim().split('\n')){if(line.startsWith('v '))vertices.push(line.slice(2).split(' ').map(Number));else if(line.startsWith('f '))faces.push(line.slice(2).split(' ').map(Number));else if(line.startsWith('usemtl '))faces.push(line);}
 let offset=(landscape.match(/^v /gm)||[]).length;
 if(offset+vertices.length*placements.length>24000||(landscape.match(/^f /gm)||[]).length+faces.filter(Array.isArray).length*placements.length>28000)invalid();
 const lines=[landscape.trimEnd()];
 for(const p of placements){
  if(!p||Object.keys(p).some(k=>!['translate','scale','yaw'].includes(k)))invalid();
  const {translate:t,scale=1,yaw=0}=p;
  if(!Array.isArray(t)||t.length!==3||t.some(x=>!Number.isFinite(x)||Math.abs(x)>1000)||!Number.isFinite(scale)||scale<.001||scale>100||!Number.isFinite(yaw)||Math.abs(yaw)>2*Math.PI)invalid();
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(const [x,y,z] of vertices)lines.push('v '+[(x*c+z*s)*scale+t[0],y*scale+t[1],(z*c-x*s)*scale+t[2]].join(' '));
  lines.push('usemtl rgb_B5B5B5');
  for(const f of faces)lines.push(typeof f==='string'?f:'f '+f.map(i=>i+offset).join(' '));
  offset+=vertices.length;
 }
 const obj=lines.join('\n')+'\n';if(Buffer.byteLength(obj)>4000000)invalid();return obj;
}
