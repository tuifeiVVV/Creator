// Editable stand-ins for the authored turntables, not meshes extracted from the videos.
import {presetAsset} from '../public/preset-catalog.js';
const round=x=>Math.round(x*100)/100;
function ring(x,y,z,rx,rz,n=6){return Array.from({length:n},(_,i)=>{const a=-2*Math.PI*i/n;return [round(x+rx*Math.cos(a)),round(y),round(z+rz*Math.sin(a))]})}
const loft=(id,color,...sections)=>({id,color,op:'loft',sections,cap:true});
const group=ops=>({ops:[...ops,{op:'group',sources:ops.map(o=>o.id)}]});
const water='#4E9EAF';
function land(day){
 const ops=[loft('island',day===4?'#799352':'#AD9D85',ring(0,-.8,0,4.5,3.5,12),ring(0,0,0,5,4,12))];
 [[-2.7,-1.1,1.8],[-1.6,.2,2.7],[-2.4,1.7,1.7]].forEach(([x,z,h],i)=>{
  h*=day===1?.49:1;const shoulder=ring(x,h*.76,z,.45,.38),peak=ring(x,h,z,.08,.08);
  ops.push(loft('ridge'+i,day===4?'#66784C':'#8B8074',ring(x,0,z,1.55,1.28),shoulder,...(day===4?[]:[peak])));
  if(day===4)ops.push(loft('snow'+i,'#F0EEE3',shoulder,peak));
 });
 if(day>=2){const path=day===2?[[1.3,.07,-3.5],[2,.07,-1],[1.1,.07,.8],[2,.07,3.1]]:[[-1.5,1.8,.05],[-.55,.65,.2],[.02,.08,-.1],[.9,.08,-.8],[1.6,.08,-.35],[1.72,.08,.55],[.94,.08,1.5],[1.17,.08,2.45],[2,.08,3.35]];
 ops.push(loft('stream',water,...path.map(([x,y,z])=>[[x-.14,y,z],[x+.14,y,z],[x+.14,y-.04,z+.03],[x-.14,y-.04,z+.03]])));
 }
 if(day===4)for(const [i,[x,z]] of [[2,-2],[3,.5],[.2,1.9],[2.6,1.7]].entries())ops.push(loft('grass'+i,'#54834A',ring(x,0,z,.23,.15),ring(x,.32,z,.03,.025)));
 return group(ops);
}
function beast(){
 const mass=(id,color,x,y,z,w,h,d)=>loft(id,color,ring(x,y,z,w*.55,d*.55),ring(x,y+h*.55,z,w,d),ring(x,y+h,z,w*.45,d*.5));
 const ops=[mass('body','#9D9179',0,.4,0,1.1,.95,.57),mass('head','#B6A48D',1.05,.87,0,.48,.68,.4)];
 for(const x of [-.72,.7])for(const z of [-.34,.34])ops.push(mass('leg'+ops.length,'#695E53',x,0,z,.24,.67,.18));
 for(const side of [-1,1]){
  ops.push(loft('wing'+ops.length,'#D0C3A6',ring(.27,1.15,side*.31,.55,.13),ring(-.28,1.47,side*.68,.76,.17),ring(-.84,1.17,side*.91,.13,.08)));
  ops.push(loft('fang'+ops.length,'#F1E7CF',ring(1.35,.96,side*.22,.035,.025),ring(1.35,1.14,side*.22,.085,.065)));
 }
 ops.push({op:'sweep',id:'tail',color:'#817262',profile:[[0,.07],[.07,0],[0,-.07],[-.07,0]],path:[[-.95,.8,0],[-1.55,.63,.13],[-2.1,.43,.34],[-2.5,.65,.55]]});return group(ops);
}
export function presetContext(day){
 const a=presetAsset(day);if(!a)throw Error('前作规格不可用');
 const motion=[{type:'riverFlow',color:water,speed:1}];
 const placements=[[-3.3,.39,-1.7],[-2.3,.6,-.4],[-1.4,.74,1.12],[-3.2,.45,1.66],[-.65,.61,-.24]].map((translate,i)=>({translate,scale:.2,yaw:i*1.15}));
 return {name:a.name,description:a.description,program:day===6?{kind:'habitat',world:land(4),creature:beast(),placements}:day===5?beast():land(day),...([4,6].includes(day)?{motion}:{})};
}
