import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyList } from '../js/logic/rebalance.js';

test('buys the assets below target, never sells, stays within cash', () => {
  const r = buyList({
    cash: 100000, // 1 000 €
    assets: [
      { symbol: 'VWCE', value: 600000, price: 12000, targetBp: 6000 },
      { symbol: 'AGGH', value: 200000, price: 500, targetBp: 3000 },
      { symbol: 'GOLD', value: 200000, price: 4000, targetBp: 1000 },
    ],
  });
  assert.ok(r.spent <= 100000);
  assert.equal(r.left, 100000 - r.spent);
  assert.ok(!r.buys.some(b => b.symbol === 'GOLD')); // above target
  r.buys.forEach(b => assert.ok(b.shares > 0 && Number.isInteger(b.shares)));
});

test('rounds up to whole shares when the cash allows', () => {
  const r = buyList({ cash: 10000, assets: [
    { symbol: 'A', value: 0, price: 3000, targetBp: 5000 },
    { symbol: 'B', value: 10000, price: 3000, targetBp: 5000 },
  ] });
  // A is 100 € short of its target (half of 200 €): 3.33 shares, rounded up to 4 would cost 120 €; over the cash,
  // so one share comes off
  assert.deepEqual(r.buys, [{ symbol: 'A', shares: 3, cost: 9000 }]);
});

test('no cash, no buys', () => {
  assert.deepEqual(buyList({ cash: 0, assets: [{ symbol: 'A', value: 0, price: 100, targetBp: 10000 }] }).buys, []);
});
