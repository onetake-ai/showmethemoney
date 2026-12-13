import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ltssStatus } from '../js/logic/ltss.js';

const ITEMS = [
  { id: 1, name: 'Car', amount: 2000000, priority: 1 },
  { id: 2, name: 'Bike', amount: 150000, priority: 1 },
  { id: 3, name: 'Sofa', amount: 100000, priority: 2 },
  { id: 4, name: 'Watch', amount: 50000, priority: null },
  { id: 5, name: 'Done', amount: 10, priority: 1, done: true },
];

test('the next expense is the cheapest of the top priority', () => {
  const s = ltssStatus(ITEMS, 0);
  assert.equal(s.next.name, 'Bike');
  assert.equal(s.alert, false);
  assert.equal(s.shortfall, 150000);
  assert.deepEqual(s.ordered.map(i => i.name), ['Bike', 'Car', 'Sofa', 'Watch']);
});

test('alert when the balance covers it, and what else it covers in order', () => {
  const s = ltssStatus(ITEMS, 200000);
  assert.equal(s.alert, true);
  assert.deepEqual(s.covers.map(i => i.name), ['Bike']);
});
