import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitHoldcoIncome, splitPersonal } from '../js/logic/split.js';

const ALLOC = { NEC: 5500, LTSS: 1000, PLAY: 1000, GIVE: 500, EDU: 1000, FFA: 1000 };

test('holdco income keeps EDU and FFA and pays the rest to personal', () => {
  assert.deepEqual(splitHoldcoIncome(1000000, ALLOC), { edu: 100000, ffa: 100000, toPersonal: 800000 });
});

test('the personal share is split in proportion and adds up to the cent', () => {
  const s = splitPersonal(800000, ALLOC);
  assert.deepEqual(s, { nec: 550000, ltss: 100000, play: 100000, give: 50000 });
  const odd = splitPersonal(1001, ALLOC);
  assert.equal(odd.nec + odd.ltss + odd.play + odd.give, 1001);
  const h = splitHoldcoIncome(333, ALLOC);
  assert.equal(h.edu + h.ffa + h.toPersonal, 333);
});

test('no personal jars: everything stays in NEC', () => {
  assert.deepEqual(splitPersonal(500, { EDU: 5000, FFA: 5000 }), { nec: 500, ltss: 0, play: 0, give: 0 });
});
