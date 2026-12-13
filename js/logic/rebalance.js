// Buy-only rebalancing of the FFA portfolio (Interactive Brokers). Nothing is ever sold: the cash available is spent
// on the assets furthest below their target weight. Amounts are in cents (EUR).
//
//   buyList({ assets: [{ symbol, value, price, targetBp }], cash })
//
// 1. Each asset's shortfall = target weight × (portfolio + cash) − its value (0 when it is at or above target).
// 2. If the shortfalls add up to more than the cash, they are scaled down to fit.
// 3. Each buy is rounded UP to whole shares.
// 4. If the rounded-up buys cost more than the cash, one share at a time is taken off the asset that would end up
//    furthest above its target, until the total fits.
// Returns { buys: [{ symbol, shares, cost }], spent, left }.
import { FULL } from './jars.js';

export function buyList({ assets, cash }) {
  const usable = assets.filter(a => a.price > 0);
  const total = usable.reduce((s, a) => s + (a.value || 0), 0) + Math.max(0, cash);
  const goal = a => total * (a.targetBp || 0) / FULL;
  const shortfall = usable.map(a => Math.max(0, goal(a) - (a.value || 0)));
  const need = shortfall.reduce((s, v) => s + v, 0);
  const scale = need > cash ? Math.max(0, cash) / need : 1;
  const shares = usable.map((a, i) => (shortfall[i] > 0 ? Math.ceil((shortfall[i] * scale) / a.price - 1e-9) : 0));
  const cost = () => usable.reduce((s, a, i) => s + shares[i] * a.price, 0);
  while (cost() > cash) {
    let worst = -1;
    let worstOver = -Infinity;
    usable.forEach((a, i) => {
      if (!shares[i]) return;
      const over = ((a.value || 0) + shares[i] * a.price - goal(a)) / (goal(a) || 1);
      if (over > worstOver) { worstOver = over; worst = i; }
    });
    if (worst < 0) break;
    shares[worst]--;
  }
  const buys = usable
    .map((a, i) => ({ symbol: a.symbol, shares: shares[i], cost: shares[i] * a.price }))
    .filter(b => b.shares > 0);
  const spent = buys.reduce((s, b) => s + b.cost, 0);
  return { buys, spent, left: cash - spent };
}
