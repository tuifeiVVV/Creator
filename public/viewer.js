// Small, dependency-free OBJ previewer. The canvas projects the actual mesh,
// not a sprite; painter sorting is intended for modest, opaque low-poly assets.
const active = new WeakMap();
const palette = new Map(Object.entries({leaf:[93,176,125], bark:[159,113,76], jade:[76,195,172], stone:[157,169,189], copper:[214,146,95]}));
function parseObj(text) {
  const v=[], f=[], low=[Infinity,Infinity,Infinity], high=low.map(n=>-n);
  let color=palette.get('jade');
  for(const line of text.split('\n')) {
    const [tag,...p]=line.split('#')[0].trim().split(/\s+/);
    if(tag==='v') {
      const point=p.slice(0,3).map(Number);
      if(point.length!==3 || point.some(n=>!Number.isFinite(n)||Math.abs(n)>1e15)) throw Error('无效的 OBJ 顶点');
      point.forEach((n,i)=>{low[i]=Math.min(low[i],n);high[i]=Math.max(high[i],n)});
      v.push(point);
    } else if(tag==='usemtl') color=palette.get(p[0])||palette.get('stone');
    else if(tag==='f') {
      const idx=p.map(s=>{const n=Number(s.split('/')[0]);return n<0?v.length+n:n-1});
      if(idx.length<3 || idx.some(n=>!Number.isInteger(n)||n<0||n>=v.length)) throw Error('无效的 OBJ 面索引');
      for(let i=2;i<idx.length;i++) f.push([idx[0],idx[i-1],idx[i],color]);
    }
    if(v.length>50000 || f.length>30000) throw Error('模型太复杂，请先简化网格');
  }
  if(!f.length) throw Error('OBJ 不含可展示的多边形');
  const mid=low.map((n,i)=>(n+high[i])/2), span=Math.max(...low.map((n,i)=>high[i]-n))||1;
  return {v:v.map(p=>p.map((n,i)=>(n-mid[i])/span)),f};
}

export function renderAsset(container,asset) {
  active.get(container)?.();
  const abort=new AbortController(), opt={signal:abort.signal};
  const canvas=document.createElement('canvas'), note=document.createElement('small');
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label',(asset.name||'模型')+'，使用方向键旋转');
  canvas.style.cssText='display:block;width:100%;height:clamp(180px,32vh,320px);touch-action:none;cursor:grab';
  note.setAttribute('role','status'); note.textContent='正在读取三维网格…';
  container.replaceChildren(canvas,note);
  const ctx=canvas.getContext('2d');
  let mesh,yaw=.55,pitch=.22,drag=null,frame=0;
  function draw() {
    frame=0;
    if(!mesh||!ctx) return;
    const ratio=Math.min(devicePixelRatio||1,2), w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
    if(w!==canvas.width) canvas.width=w;
    if(h!==canvas.height) canvas.height=h;
    ctx.clearRect(0,0,w,h);
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch), scale=Math.min(w,h)*.81;
    const points=mesh.v.map(([x,y,z])=>{
      const xx=x*cy+z*sy, zz=z*cy-x*sy, yy=y*cp-zz*sp, depth=y*sp+zz*cp, k=scale/(1-depth/3.6);
      return [xx,yy,depth,w/2+xx*k,h/2-yy*k];
    });
    const faces=mesh.f.map(([i,j,k,color])=>[points[i],points[j],points[k],color,points[i][2]+points[j][2]+points[k][2]]).sort((a,b)=>a[4]-b[4]);
    for(const [a,b,c,color] of faces) {
      const u=b.slice(0,3).map((n,i)=>n-a[i]),v=c.slice(0,3).map((n,i)=>n-a[i]);
      const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
      const light=.63+.38*(-.44*nx+.72*ny+.53*nz)/(Math.hypot(nx,ny,nz)||1);
      ctx.fillStyle=ctx.strokeStyle='rgb('+color.map(n=>Math.round(n*light)).join(',')+')';
      ctx.beginPath();ctx.moveTo(a[3],a[4]);ctx.lineTo(b[3],b[4]);ctx.lineTo(c[3],c[4]);ctx.closePath();ctx.fill();ctx.lineWidth=.5*ratio;ctx.stroke();
    }
  }
  function schedule(){if(!frame) frame=requestAnimationFrame(draw)}
  function rotate(x,y){yaw+=x;pitch=Math.max(-1.55,Math.min(1.55,pitch+y));schedule()}
  canvas.addEventListener('pointerdown',e=>{if(!drag){drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'}},opt);
  canvas.addEventListener('pointermove',e=>{if(drag?.[0]===e.pointerId){rotate((e.clientX-drag[1])*.012,(e.clientY-drag[2])*.012);drag=[e.pointerId,e.clientX,e.clientY]}},opt);
  canvas.addEventListener('lostpointercapture',()=>{drag=null;canvas.style.cursor='grab'},opt);
  canvas.addEventListener('keydown',e=>{const delta={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,-.14],ArrowDown:[0,.14]}[e.key];if(Array.isArray(delta)){e.preventDefault();rotate(...delta)}},opt);
  const observer=new ResizeObserver(schedule);observer.observe(canvas);
  (async()=>{
    if(!ctx) throw Error('浏览器无法创建画布');
    const url=new URL(asset.modelUrl,location.origin);
    if(url.origin!==location.origin || !/^\/models\/.+\.obj$/i.test(url.pathname)) throw Error('仅支持同源 /models/ 下的 OBJ 网格');
    const response=await fetch(url,{...opt,mode:'same-origin',redirect:'error'});
    if(!response.ok) throw Error('模型读取失败（HTTP '+response.status+'）');
    if(Number(response.headers.get('content-length'))>4000000) throw Error('模型文件超过 4 MB');
    const text=await response.text(); if(abort.signal.aborted) return;
    if(text.length>4000000) throw Error('模型文件超过 4 MB');
    mesh=parseObj(text);note.textContent='拖动旋转 · 方向键微调';schedule();
  })().catch(e=>{if(!abort.signal.aborted) note.textContent='无法展示：'+e.message});
  function dispose(){if(abort.signal.aborted)return;abort.abort();observer.disconnect();cancelAnimationFrame(frame);canvas.remove();note.remove();active.delete(container)}
  active.set(container,dispose);return dispose;
}
