import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const models = new URL('../public/models/', import.meta.url);

// Build closed polygon solids from stacked rings. Each ring is [height, radius].
function sculpt(text) {
  const seed = createHash('sha256').update(text).digest();
  const lines = ['# Genesis mock mesh · Y up'];
  let count = 0;
  const width = /宽|粗|胖|wide|broad/i.test(text) ? 1.5 : 0.9 + seed[2] / 800;
  const height = /高|细长|tall/i.test(text) ? 1.5 : 0.9 + seed[3] / 800;
  function solid(x, z, rings, sides, material, twist = 0) {
    const base = count + 1;
    lines.push('usemtl ' + material);
    rings.forEach(([y,r], j) => {
      for(let i=0;i<sides;i++) {
        const a = (i/sides)*2*Math.PI + j*twist;
        lines.push('v ' + [(x+r*Math.cos(a))*width,y*height,(z+r*Math.sin(a))*width].map(n=>n.toFixed(5)).join(' '));
        count++;
      }
    });
    const ring = (j,i) => base+j*sides+(i%sides);
    lines.push('f '+Array.from({length:sides},(_,i)=>ring(0,i)).join(' '));
    for(let j=1;j<rings.length;j++) for(let i=0;i<sides;i++) {
      const a=ring(j-1,i), b=ring(j-1,i+1), c=ring(j,i+1), d=ring(j,i);
      lines.push('f '+[a,d,c].join(' '), 'f '+[a,c,b].join(' '));
    }
    lines.push('f '+Array.from({length:sides},(_,i)=>ring(rings.length-1,sides-1-i)).join(' '));
  }
  const kind = [/树|林|松|tree|forest/i,/塔|城|建筑|tower|castle/i,/山|岩|mountain|rock/i,/瓶|罐|vase|pot/i].findIndex(re=>re.test(text));
  const n = 5+seed[0]%5, t=seed[1]/255;
  if (kind === 0) {
    solid(0,0,[[0,.21],[1.4,.14]],7,'bark');
    for(let i=0;i<3;i++) solid(0,0,[[.58+i*.53,.89-i*.17],[1.65+i*.50,.025]],n,'leaf',.15*t);
  } else if(kind === 1) {
    solid(0,0,[[0,.82],[.16,.82],[.23,.65],[1.72,.55],[1.83,.65],[1.98,.65]],4,'stone');
    solid(0,0,[[1.98,.82],[2.8,.016]],4,'copper');
  } else if(kind === 3) {
    solid(0,0,[[0,.38],[.22,.42],[.75,.8],[1.14,.78],[1.60,.32],[1.9,.32],[1.97,.39]],n+5,'jade');
  } else {
    const mountain=kind===2;
    for(let i=0;i<4;i++) {
      const a=i*2.1+t, r=i===0?0:.68;
      const h=i===0?2.45:1.1+seed[4+i]/255;
      solid(r*Math.cos(a),r*Math.sin(a),[[0,mountain?.94:.32],[h*.66,mountain?.44:.42],[h,.018]],n,mountain?'stone':'jade',t*.23);
    }
  }
  return lines.join('\n')+'\n';
}

export async function generateAsset({text, day}) {
  if (typeof text !== 'string' || !text.trim()) throw new TypeError('生成需求不能为空');
  text = text.trim();
  const id = randomUUID();
  await mkdir(models, {recursive:true});
  await writeFile(new URL(id+'.obj',models), sculpt(text), {flag:'wx'});
  return {id, name:Array.from(text).slice(0,32).join(''), day, modelUrl:'/models/'+id+'.obj', source:'mock'};
}
