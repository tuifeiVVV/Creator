import test from 'node:test';
import assert from 'node:assert/strict';
import {parseObj} from '../public/viewer.js';

const vertices = ['v 10 10 0','v 14 10 0','v 14 12 0','v 10 12 0',''].join('\n');

test('teammate RGB polygons keep their colors and relative dimensions', () => {
  const mesh = parseObj(vertices + ['usemtl rgb_ff007F','f 1 2 3 4','usemtl rgb_0033FF','f -4 -3 -2'].join('\n'));
  assert.deepEqual(mesh.v, [[-.5,-.25,0],[.5,-.25,0],[.5,.25,0],[-.5,.25,0]]);
  assert.deepEqual(mesh.f, [[0,1,2,[255,0,127]],[0,2,3,[255,0,127]],[0,1,2,[0,51,255]]]);
});

test('old named materials still work and invalid RGB tokens use stone', () => {
  for (const [name,color] of [['leaf',[93,176,125]],['rgb_123',[157,169,189]]]) {
    assert.deepEqual(parseObj(vertices + 'usemtl '+name+'\nf 1 2 3').f[0][3], color);
  }
});

test('viewer counts triangles rather than polygon records for its budget', () => {
  const full = vertices + 'f 1 2 3 4\n'.repeat(15000);
  assert.equal(parseObj(full).f.length, 30000);
  assert.throws(() => parseObj(full+'f 1 2 3'), /太复杂/);
  assert.throws(() => parseObj(' '.repeat(4000001)), /4 MB/);
  assert.throws(() => parseObj('v 0 0 0\n'.repeat(50001)), /太复杂/);
});
