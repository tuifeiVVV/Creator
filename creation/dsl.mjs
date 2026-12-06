// compileDsl({ops, output?}) => OBJ. Y up; angles in radians.
// Each op is {op, id?, ...params}. source/proto identify an earlier mesh
// or default to the previous result. output identifies a result (default last).
// loft: sections (matching 3D rings), closed=true, cap=false.
// sweep: profile (2D), path (3D polyline), closed=true, cap=closed.
// extrude: profile (XY), distance (+Z) or vector (3D), cap=true.
// subdivide: source?, levels=1, smooth=0 (fraction of Loop smoothing).
// displace: source?, noise='value'|'ridged', amp, freq=1, seed=0, axis? (default normal).
// mirror: source?, axis, offset=0 (keeps original and shares on-plane vertices).
// instance: proto?, xforms [{translate?, rotate?, scale?}] (XYZ Euler).
// taper: source?, axis='y', start=1, end (positive scales at axis extrema).
// bend: source?, axis='y', toward='x', angle (total turn from min to max).
// scatter: proto?, count, region {min,max} (3D translation bounds), seed=0.
// Rings must not repeat their first point. Caps need simple planar polygons.
const MAX = { ops: 64, points: 128, copies: 128, v: 24_000, f: 28_000, total: 240_000 };
const EPS = 1e-10;
const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const mul = (a, k) => a.map(x => x * k);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const len = a => Math.hypot(...a);
const unit = a => mul(a, 1 / len(a));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const flip = ([a, b, c]) => [a, c, b];
const bad = msg => { throw new TypeError(`Geometry DSL: ${msg}`); };
const bounded = msg => { throw new RangeError(`Geometry DSL: ${msg}`); };

function record(value, keys, label) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) bad(`${label} must be a plain record`);
  const out = Object.create(null), allowed = new Set(keys.split(' '));
  for (const key of Reflect.ownKeys(value)) {
    if (!allowed.has(key)) bad(`${label} has an unknown field`);
    const prop = Object.getOwnPropertyDescriptor(value, key);
    if (!Object.hasOwn(prop, 'value')) bad(`${label} must contain data properties`);
    out[key] = prop.value;
  }
  return out;
}
function list(value, min, max, label, read) {
  if (!Array.isArray(value)) bad(`${label} must be an array`);
  const n = Object.getOwnPropertyDescriptor(value, 'length').value;
  if (n < min || n > max) bounded(`${label} length must be ${min}..${max}`);
  return Array.from({ length: n }, (_, i) => {
    const prop = Object.getOwnPropertyDescriptor(value, i);
    if (!prop || !Object.hasOwn(prop, 'value')) bad(`${label} must be a dense data array`);
    return read(prop.value);
  });
}
function number(value, label, min = -1000, max = 1000) {
  if (!Number.isFinite(value)) bad(`${label} must be a finite number`);
  if (value < min || value > max) bounded(`${label} out of range (${min}..${max})`);
  return value;
}
function integer(value, label, min, max) {
  if (!Number.isInteger(value)) bad(`${label} must be an integer`);
  return number(value, label, min, max);
}
function flag(value, label) {
  if (typeof value !== 'boolean') bad(`${label} must be a boolean`);
}
function axis(value) {
  const i = ['x', 'y', 'z'].indexOf(value);
  if (i < 0) bad('axis must be x, y, or z');
  return i;
}
function id(value) {
  if (typeof value !== 'string' || value.length > 40 || !/^[a-z][a-z0-9_-]*$/i.test(value)) bad('invalid id');
  return value;
}
const vector = (v, n, label) => list(v, n, n, label, x => number(x, label));
function budget(v, f) {
  if (v > MAX.v || f > MAX.f) bounded('mesh budget exceeded');
}
function contour(value, dim, closed, label) {
  const ring = list(value, closed ? 3 : 2, MAX.points, label, p => vector(p, dim, label));
  for (let i = 0; i < ring.length - (closed ? 0 : 1); i++) {
    if (len(sub(ring[i], ring[(i + 1) % ring.length])) <= EPS) bad(`${label} contains a zero-length edge`);
  }
  return ring;
}
function areaNormal(ring) {
  return ring.reduce((n, p, i) => add(n, cross(sub(p, ring[0]), sub(ring[(i + 1) % ring.length], ring[0]))), [0, 0, 0]);
}
// Ear clipping keeps the boundary indices and handles concave caps.
function triangulate(ring) {
  const normal = areaNormal(ring), size = len(normal);
  if (size <= EPS * EPS) bad('cap must have nonzero area');
  if (ring.some(p => Math.abs(dot(sub(p, ring[0]), normal)) / size > 1e-7)) bad('cap must be planar');
  const abs = normal.map(Math.abs), k = abs.indexOf(Math.max(...abs)), w = Math.sign(normal[k]);
  const p = ring.map(v => [v[(k + 1) % 3], v[(k + 2) % 3]]);
  const turn = ([x, y], [a, b], [c, d]) => w * ((a - x) * (d - y) - (b - y) * (c - x));
  const on = (q, a, b) => q.every((x, i) => x >= Math.min(a[i], b[i]) && x <= Math.max(a[i], b[i]));
  for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) {
    if (i === 0 && j === p.length - 1) continue;
    const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % p.length];
    const u = turn(a, b, c), v = turn(a, b, d), s = turn(c, d, a), t = turn(c, d, b);
    if ((u * v < 0 && s * t < 0) || (u === 0 && on(c, a, b)) || (v === 0 && on(d, a, b)) ||
        (s === 0 && on(a, c, d)) || (t === 0 && on(b, c, d))) bad('cap must be a simple polygon');
  }
  const rest = p.map((_, i) => i), f = [];
  while (rest.length > 3) {
    const i = rest.findIndex((b, i) => {
      const a = rest[(i + rest.length - 1) % rest.length], c = rest[(i + 1) % rest.length];
      return turn(p[a], p[b], p[c]) > 0 && !rest.some(j => j !== a && j !== b && j !== c &&
        turn(p[a], p[b], p[j]) >= 0 && turn(p[b], p[c], p[j]) >= 0 && turn(p[c], p[a], p[j]) >= 0);
    });
    if (i < 0) bad('cap cannot be triangulated');
    f.push([rest[(i + rest.length - 1) % rest.length], rest[i], rest[(i + 1) % rest.length]]);
    rest.splice(i, 1);
  }
  if (turn(...rest.map(i => p[i])) <= 0) bad('cap cannot be triangulated');
  f.push(rest);
  return f;
}
function joinRings(rings, closed, cap, reverse) {
  if (cap && !closed) bad('cap requires a closed profile');
  const n = rings[0].length, last = rings.length - 1, edges = closed ? n : n - 1;
  budget(rings.length * n, 2 * edges * last + (cap ? 2 * (n - 2) : 0));
  const f = [];
  for (let r = 0; r < last; r++) for (let i = 0; i < edges; i++) {
    const a = r * n + i, b = r * n + (i + 1) % n, c = b + n, d = a + n;
    f.push([a, b, c], [a, c, d]);
  }
  if (cap) {
    for (const face of triangulate(rings[0])) f.push(flip(face));
    for (const face of triangulate(rings[last])) f.push(face.map(i => last * n + i));
  }
  return { v: rings.flat(), f: reverse ? f.map(flip) : f };
}
function loft({ sections, closed = true, cap = false }) {
  flag(closed, 'closed'); flag(cap, 'cap');
  const rings = list(sections, 2, MAX.points, 'sections', r => contour(r, 3, closed, 'section'));
  if (!rings.every(r => r.length === rings[0].length)) bad('loft requires matching section point counts');
  const direction = sub(rings[1].reduce(add), rings[0].reduce(add));
  return joinRings(rings, closed, cap, closed && dot(areaNormal(rings[0]), direction) < 0);
}
function sweep({ profile, path, closed = true, cap = closed }) {
  flag(closed, 'closed'); flag(cap, 'cap');
  const shape = contour(profile, 2, closed, 'profile'), points = contour(path, 3, false, 'path');
  const edges = points.slice(1).map((p, i) => unit(sub(p, points[i])));
  const tangents = points.map((_, i) => {
    if (i === 0) return edges[0];
    if (i === points.length - 1) return edges.at(-1);
    const t = add(edges[i - 1], edges[i]);
    if (len(t) <= EPS) bad('sweep path reverses direction');
    return unit(t);
  });
  const t0 = tangents[0];
  const ref = basis.reduce((a, b) => Math.abs(dot(a, t0)) <= Math.abs(dot(b, t0)) ? a : b);
  let u = unit(sub(ref, mul(t0, dot(ref, t0))));
  const rings = points.map((p, i) => {
    const t = tangents[i];
    if (i > 0) {
      // Transport by the shortest rotation between tangents.
      const prev = tangents[i - 1], v = cross(prev, t), c = dot(prev, t);
      if (1 + c <= EPS) bad('sweep tangent reversal is ambiguous');
      u = add(add(u, cross(v, u)), mul(cross(v, cross(v, u)), 1 / (1 + c)));
      u = unit(sub(u, mul(t, dot(u, t))));
    }
    const w = cross(t, u);
    return shape.map(([x, y]) => add(p, add(mul(u, x), mul(w, y))));
  });
  return joinRings(rings, closed, cap, closed && dot(areaNormal(rings[0]), t0) < 0);
}
function extrude({ profile, vector: direction, distance, cap = true }) {
  flag(cap, 'cap');
  if (direction !== undefined && distance !== undefined) bad('extrude accepts either distance or vector');
  const d = direction === undefined ? [0, 0, number(distance, 'distance')] : vector(direction, 3, 'vector');
  if (Math.abs(d[2]) <= EPS) bad('extrusion must leave the XY profile plane');
  const ring = contour(profile, 2, true, 'profile').map(p => [...p, 0]);
  return joinRings([ring, ring.map(p => add(p, d))], true, cap, dot(areaNormal(ring), d) < 0);
}

function split({ v, f }, smooth) {
  const edges = new Map(), verts = v.slice();
  const edge = (a, b) => {
    const key = Math.min(a, b) * v.length + Math.max(a, b);
    if (!edges.has(key)) {
      budget(v.length + edges.size + 1, f.length * 4);
      edges.set(key, { a, b, i: v.length + edges.size, opposite: [] });
    }
    return edges.get(key);
  };
  for (const [a, b, c] of f) {
    edge(a, b).opposite.push(c); edge(b, c).opposite.push(a); edge(c, a).opposite.push(b);
  }
  const adj = smooth ? v.map(() => []) : null, boundary = smooth ? v.map(() => []) : null;
  for (const { a, b, opposite } of edges.values()) {
    const mid = mix(v[a], v[b], 0.5);
    verts.push(smooth && opposite.length === 2
      ? mix(mid, add(mul(mid, 0.75), mul(add(v[opposite[0]], v[opposite[1]]), 0.125)), smooth) : mid);
    if (smooth) {
      adj[a].push(b); adj[b].push(a);
      if (opposite.length !== 2) { boundary[a].push(b); boundary[b].push(a); }
    }
  }
  if (smooth) v.forEach((p, i) => {
    const b = boundary[i], n = adj[i].length;
    if (b.length === 2) verts[i] = mix(p, add(mul(p, 0.75), mul(add(v[b[0]], v[b[1]]), 0.125)), smooth);
    else if (!b.length && n >= 3) {
      const beta = (0.625 - (0.375 + 0.25 * Math.cos(2 * Math.PI / n)) ** 2) / n;
      const sum = adj[i].reduce((s, j) => add(s, v[j]), [0, 0, 0]);
      verts[i] = mix(p, add(mul(p, 1 - n * beta), mul(sum, beta)), smooth);
    }
  });
  const faces = [];
  for (const [a, b, c] of f) {
    const ab = edge(a, b).i, bc = edge(b, c).i, ca = edge(c, a).i;
    faces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  return { v: verts, f: faces };
}
function subdivide({ levels = 1, smooth = 0 }, mesh) {
  integer(levels, 'levels', 0, 5); number(smooth, 'smooth', 0, 1);
  budget(mesh.v.length, mesh.f.length * 4 ** levels);
  for (let i = 0; i < levels; i++) mesh = split(mesh, smooth);
  return mesh;
}
function hash(a) {
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d);
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b);
  return (a ^ (a >>> 16)) >>> 0;
}
function valueNoise(p, seed) {
  const [x, y, z] = p.map(Math.floor);
  const [u, v, w] = p.map(t => { const f = t - Math.floor(t); return f * f * (3 - 2 * f); });
  const sample = (i, j, k) => hash(seed ^ Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(k, 0xc2b2ae3d)) / 0x100000000;
  const row = (j, k) => lerp(sample(x, j, k), sample(x + 1, j, k), u);
  return 2 * lerp(lerp(row(y, z), row(y + 1, z), v), lerp(row(y, z + 1), row(y + 1, z + 1), v), w) - 1;
}
const checkSeed = seed => integer(seed, 'seed', 0, 0xffffffff);
const deform = (mesh, fn) => ({ v: mesh.v.map(fn), f: mesh.f });
function displace({ noise = 'value', amp, freq = 1, seed = 0, axis: a }, mesh) {
  if (noise !== 'value' && noise !== 'ridged') bad('noise must be value or ridged');
  number(amp, 'amp'); number(freq, 'freq', EPS); checkSeed(seed);
  const dir = a === undefined ? null : basis[axis(a)];
  const normals = dir ? null : mesh.v.map(() => [0, 0, 0]);
  if (normals) for (const [a, b, c] of mesh.f) {
    const v = mesh.v, n = cross(sub(v[b], v[a]), sub(v[c], v[a]));
    for (const i of [a, b, c]) normals[i] = add(normals[i], n);
  }
  return deform(mesh, (p, i) => {
    const n = valueNoise(mul(p, freq), seed);
    const d = dir ?? (len(normals[i]) > 0 ? unit(normals[i]) : normals[i]);
    return add(p, mul(d, amp * (noise === 'ridged' ? 1 - Math.abs(n) : n)));
  });
}
function mirror({ axis: a, offset = 0 }, mesh) {
  const k = axis(a); number(offset, 'offset');
  const on = p => p[k] === offset;
  budget(mesh.v.length + mesh.v.filter(p => !on(p)).length, mesh.f.length + mesh.f.filter(f => f.some(i => !on(mesh.v[i]))).length);
  const v = mesh.v.slice(), f = mesh.f.slice();
  const reflected = mesh.v.map((p, i) => {
    if (on(p)) return i;
    const q = p.slice(); q[k] = 2 * offset - p[k];
    return v.push(q) - 1;
  });
  for (const face of mesh.f) {
    const r = face.map(i => reflected[i]);
    if (r.some((j, i) => j !== face[i])) f.push(flip(r));
  }
  return { v, f };
}
function replicate(mesh, transforms) {
  const n = mesh.v.length;
  budget(n * transforms.length, mesh.f.length * transforms.length);
  const v = [], f = [];
  transforms.forEach(({ apply, reverse }, i) => {
    for (const p of mesh.v) v.push(apply(p));
    for (const face of mesh.f) f.push((reverse ? flip(face) : face).map(j => i * n + j));
  });
  return { v, f };
}
function instance({ xforms }, mesh) {
  const transforms = list(xforms, 1, MAX.copies, 'xforms', x => {
    const { translate = [0, 0, 0], rotate = [0, 0, 0], scale = 1 } = record(x, 'translate rotate scale', 'transform');
    const t = vector(translate, 3, 'translate'), r = vector(rotate, 3, 'rotate');
    const s = Array.isArray(scale) ? vector(scale, 3, 'scale') : Array(3).fill(number(scale, 'scale'));
    if (s.some(n => Math.abs(n) <= EPS)) bad('scale cannot be zero');
    const [cx, cy, cz] = r.map(Math.cos), [sx, sy, sz] = r.map(Math.sin);
    return { reverse: s[0] * s[1] * s[2] < 0, apply: p => {
      let [x, y, z] = p.map((n, i) => n * s[i]);
      [y, z] = [cx * y - sx * z, sx * y + cx * z];
      [z, x] = [cy * z - sy * x, sy * z + cy * x];
      [x, y] = [cz * x - sz * y, sz * x + cz * y];
      return add([x, y, z], t);
    } };
  });
  return replicate(mesh, transforms);
}
function scatter({ count, region, seed = 0 }, mesh) {
  integer(count, 'count', 1, MAX.copies); checkSeed(seed);
  const r = record(region, 'min max', 'region'), min = vector(r.min, 3, 'region.min'), max = vector(r.max, 3, 'region.max');
  if (min.some((x, i) => x > max[i])) bad('region min cannot exceed max');
  let state = seed;
  const random = () => hash(state = (state + 0x9e3779b9) >>> 0) / 0x100000000;
  const transforms = Array.from({ length: count }, () => {
    const t = min.map((x, i) => lerp(x, max[i], random()));
    return { apply: p => add(p, t) };
  });
  return replicate(mesh, transforms);
}
function extent(mesh, k) {
  let min = Infinity, max = -Infinity;
  for (const p of mesh.v) { min = Math.min(min, p[k]); max = Math.max(max, p[k]); }
  if (max - min <= EPS) bad('deformation axis has zero extent');
  return [min, max - min];
}
function taper({ axis: a = 'y', start = 1, end }, mesh) {
  const k = axis(a);
  number(start, 'start', EPS); number(end, 'end', EPS);
  const [min, span] = extent(mesh, k);
  return deform(mesh, p => {
    const scale = lerp(start, end, (p[k] - min) / span);
    return p.map((n, i) => i === k ? n : n * scale);
  });
}
function bend({ axis: a = 'y', toward = 'x', angle }, mesh) {
  const k = axis(a), j = axis(toward);
  if (k === j) bad('bend axis and toward must differ');
  number(angle, 'angle', -2 * Math.PI, 2 * Math.PI);
  if (angle === 0) return mesh;
  const [min, span] = extent(mesh, k);
  if (mesh.v.some(p => p[j] * angle / span >= 1)) bad('bend would fold through its center of curvature');
  return deform(mesh, p => {
    const q = p.slice(), s = p[k] - min, theta = angle * (s / span);
    const sin = Math.sin(theta), cos = Math.cos(theta), half = Math.sin(theta / 2);
    q[k] = min + s * (theta === 0 ? 1 : sin / theta) - p[j] * sin;
    q[j] = p[j] * cos + s * (theta === 0 ? 0 : 2 * (half / theta) * half);
    return q;
  });
}

import earcut,{deviation} from './vendor/earcut-3.0.2/src/earcut.js';
function perforated({profile,holes,distance}){
  const depth=number(distance,'distance',.001,100);
  const rings=[contour(profile,2,true,'profile'),...list(holes,1,8,'holes',h=>contour(h,2,true,'hole'))];
  const signed=r=>r.reduce((s,[x,y],i)=>{const q=r[(i+1)%r.length];return s+x*q[1]-y*q[0]},0);
  const coords=[],starts=[],sides=[];
  for(let j=0;j<rings.length;j++){
    const r=rings[j];if((signed(r)>0)!==(j===0))r.reverse();
    const base=coords.length/2;if(j)starts.push(base);
    for(let i=0;i<r.length;i++){coords.push(...r[i]);sides.push([base+i,base+(i+1)%r.length]);}
  }
  const tri=earcut(coords,starts,2),delta=deviation(coords,starts,2,tri);
  if(!tri.length||!Number.isFinite(delta)||delta>1e-7)bad('invalid hole or intersecting loops');
  const front=rings.flat().map(p=>[...p,0]),n=front.length,v=[...front,...front.map(([x,y])=>[x,y,depth])],f=[];
  for(let i=0;i<tri.length;i+=3){const [a,b,c]=tri.slice(i,i+3);f.push([c,b,a],[a+n,b+n,c+n]);}
  for(const [a,b] of sides)f.push([a,b,b+n],[a,b+n,a+n]);return {v,f};
}
const OPS = new Map([
  ['perforated',[perforated,'profile holes distance']],
  ['group', [({sources}, resolve) => {
    const meshes=list(sources,2,MAX.ops-1,'sources',key=>resolve(key,'group source'));
    budget(meshes.reduce((n,m)=>n+m.v.length,0),meshes.reduce((n,m)=>n+m.f.length,0));
    const v=[],f=[],colors=[];
    for(const m of meshes){const offset=v.length;for(const p of m.v)v.push(p);for(const [i,face] of m.f.entries()){f.push(face.map(j=>j+offset));colors.push(m.colors?.[i]);}}
    return {v,f,colors};
  }, 'sources']],
  ['loft', [loft, 'sections closed cap']], ['sweep', [sweep, 'profile path closed cap']],
  ['extrude', [extrude, 'profile vector distance cap']], ['subdivide', [subdivide, 'levels smooth', 'source']],
  ['displace', [displace, 'noise amp freq seed axis', 'source']], ['mirror', [mirror, 'axis offset', 'source']],
  ['instance', [instance, 'xforms', 'proto']], ['taper', [taper, 'axis start end', 'source']],
  ['bend', [bend, 'axis toward angle', 'source']], ['scatter', [scatter, 'count region seed', 'proto']],
]);
/** Compile declarative mesh data. Throws TypeError for invalid data, RangeError for exceeded bounds. */
export function compileDsl(program) {
  const { ops, output } = record(program, 'ops output', 'program');
  const definitions = new Map();
  let mesh, total = 0;
  const resolve = (key, label) => {
    const found = definitions.get(id(key));
    if (!found) bad(`${label} must reference an earlier operation id`);
    return found;
  };
  list(ops, 1, MAX.ops, 'ops', entry => {
    const tag = entry && Object.getOwnPropertyDescriptor(entry, 'op');
    const op = tag && Object.hasOwn(tag, 'value') && OPS.get(tag.value);
    if (!op) bad('unknown operation');
    const [run, fields, ref] = op;
    const params = record(entry, `op id color ${fields}${ref ? ` ${ref}` : ''}`, 'operation');
    if(params.color!==undefined&&(typeof params.color!=='string'||!/^#[0-9a-f]{6}$/i.test(params.color)))bad('color must be #RRGGBB');
    const name = params.id === undefined ? undefined : id(params.id);
    if (definitions.has(name)) bad('duplicate operation id');
    const source = ref && (params[ref] === undefined ? mesh : resolve(params[ref], ref));
    if (ref && !source) bad(`${ref} requires an earlier mesh`);
    mesh = run(params, tag.value==='group'?resolve:source);
    budget(mesh.v.length, mesh.f.length);
    if(params.color!==undefined)mesh={...mesh,colors:Array(mesh.f.length).fill(params.color.slice(1).toUpperCase())};
    total += mesh.v.length + mesh.f.length;
    if (total > MAX.total) bounded('program mesh budget exceeded');
    if (mesh.v.some(p => p.some(x => !Number.isFinite(x) || Math.abs(x) > 1e6))) bounded('mesh coordinate limit exceeded');
    if (mesh.f.some(([a, b, c]) => len(cross(sub(mesh.v[b], mesh.v[a]), sub(mesh.v[c], mesh.v[a]))) === 0)) bad('operation produced a zero-area triangle');
    if (name !== undefined) definitions.set(name, mesh);
  });
  if (output !== undefined) mesh = resolve(output, 'output');
  const lines = ['# Genesis geometry DSL | Y up'];
  for (const p of mesh.v) lines.push(`v ${p.join(' ')}`);
  let previous=null;
  for(const [i,[a,b,c]] of mesh.f.entries()){
    const color=mesh.colors?.[i]??null;
    if(color!==previous){lines.push('usemtl rgb_'+(color??'B5B5B5'));previous=color;}
    lines.push(`f ${a+1} ${b+1} ${c+1}`);
  }
  return lines.join('\n') + '\n';
}
