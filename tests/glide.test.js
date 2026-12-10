import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glideStep, allocationForMonth, glidePath } from '../js/logic/glide.js';
import { sumBp } from '../js/logic/jars.js';

const ORDER = ['NEC', 'LTSS', 'PLAY', 'GIVE', 'EDU', 'FFA'];
const START = { NEC: 7000, LTSS: 500, PLAY: 1000, GIVE: 500, EDU: 500, FFA: 500 };
const TARGET = { NEC: 5500, LTSS: 1000, PLAY: 1000, GIVE: 500, EDU: 1000, FFA: 1000 };

test('one step moves each jar by at most 1 point and keeps 100%', () => {
  const next = glideStep(START, TARGET, ORDER);
  assert.equal(sumBp(next), 10000);
  for (const c of ORDER) assert.ok(Math.abs(next[c] - START[c]) <= 100, c);
  // Three jars need to rise but only NEC can fall, by 1 point: the furthest from target rises first (ties: list order)
  assert.deepEqual(next, { NEC: 6900, LTSS: 600, PLAY: 1000, GIVE: 500, EDU: 500, FFA: 500 });
});

test('furthest jars move first when the moves do not balance', () => {
  const cur = { NEC: 5000, LTSS: 1000, PLAY: 1000, GIVE: 1000, EDU: 1000, FFA: 1000 };
  const tgt = { NEC: 5200, LTSS: 900, PLAY: 900, GIVE: 1000, EDU: 1000, FFA: 1000 };
  const next = glideStep(cur, tgt, ORDER);
  assert.equal(next.NEC, 5100);
  assert.equal(next.LTSS + next.PLAY, 1900);
  assert.equal(sumBp(next), 10000);
});

test('the glide reaches the target and stays there', () => {
  const path = glidePath(START, TARGET, ORDER);
  const last = path[path.length - 1].alloc;
  assert.deepEqual(last, TARGET);
  path.forEach(p => assert.equal(sumBp(p.alloc), 10000));
  assert.equal(path.length - 1, 15); // NEC must fall 15 points, 1 a month
  assert.deepEqual(allocationForMonth(START, TARGET, '2026-01', '2030-01', ORDER), TARGET);
});

test('allocationForMonth counts months from the start month', () => {
  assert.deepEqual(allocationForMonth(START, TARGET, '2026-12', '2026-12', ORDER), START);
  assert.deepEqual(allocationForMonth(START, TARGET, '2026-12', '2026-11', ORDER), START);
  assert.equal(allocationForMonth(START, TARGET, '2026-12', '2027-03', ORDER).NEC, 6700);
});

test('fractional points glide to an exact target', () => {
  const cur = { NEC: 5550, LTSS: 1000, PLAY: 1000, GIVE: 450, EDU: 1000, FFA: 1000 };
  const tgt = { NEC: 5500, LTSS: 1000, PLAY: 1000, GIVE: 500, EDU: 1000, FFA: 1000 };
  assert.deepEqual(glideStep(cur, tgt, ORDER), tgt);
});
