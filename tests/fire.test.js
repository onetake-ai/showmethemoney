import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fireProjection } from '../js/logic/fire.js';

test('capital needed is the goal divided by the withdrawal rate', () => {
  const r = fireProjection({ goalYearly: 4000000, swr: 0.04, capital: 0 });
  assert.equal(r.required, 100000000);
  assert.equal(r.reached, false);
});

test('already there', () => {
  const r = fireProjection({ goalYearly: 4000000, capital: 200000000 });
  assert.deepEqual(r, { required: 100000000, progress: 1, months: 0, reached: true });
});

test('contributions and returns reach the goal', () => {
  // 1 M€ needed; 500 k€ now at 7%: about 10 years and 3 months without contributions
  const r = fireProjection({ goalYearly: 4000000, capital: 50000000, annualReturn: 0.07 });
  assert.ok(r.months >= 120 && r.months <= 125, String(r.months));
  const faster = fireProjection({ goalYearly: 4000000, capital: 50000000, monthlyIncome: 1000000, ffaBpForMonth: () => 1000 });
  assert.ok(faster.months < r.months);
  assert.equal(r.progress, 0.5);
});
