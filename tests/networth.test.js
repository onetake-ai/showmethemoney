import { test } from 'node:test';
import assert from 'node:assert/strict';
import { netWorth, companyValue, fireCapital } from '../js/logic/networth.js';
import { declarationOfTheDay, DECLARATIONS } from '../js/logic/mantra.js';

test('company value is EBITDA × multiple × share held', () => {
  assert.equal(companyValue({ ebitda: 100000000, multiple: 8, shares_held: 250, total_shares: 1000 }), 200000000);
  assert.equal(companyValue({ ebitda: 1, multiple: 1, shares_held: 1, total_shares: 0 }), 0);
});

test('net worth adds everything and takes off liabilities', () => {
  const nw = netWorth({
    balances: { 'jar:NEC': 100, 'jar:PLAY': 50, 'jar:FFA': 30, 'holdco:main': 1000, 'ibkr:total': 5000 },
    companies: [{ ebitda: 1000, multiple: 2, shares_held: 1, total_shares: 2 }],
    others: [{ kind: 'asset', amount: 700 }, { kind: 'liability', amount: 200 }],
  });
  assert.deepEqual(nw, { personal: 150, holdco: 1030, ibkr: 5000, shares: 1000, assets: 700, liabilities: 200, total: 7680 });
  assert.equal(fireCapital({ balances: { 'ibkr:total': 5000, 'jar:FFA': 30 } }), 5030);
  assert.equal(fireCapital({ includeAll: true, total: 7680 }), 7680);
});

test('one declaration a day, all of them in turn', () => {
  assert.equal(DECLARATIONS.length, 17);
  const seen = new Set();
  for (let i = 0; i < 17; i++) seen.add(declarationOfTheDay(new Date(2026, 0, 1 + i)));
  assert.equal(seen.size, 17);
  assert.equal(declarationOfTheDay(new Date(2026, 5, 3, 0, 5)), declarationOfTheDay(new Date(2026, 5, 3, 23, 55)));
});
