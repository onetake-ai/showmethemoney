// The allocation glide: on the 1st of each month, the jar allocation moves 1 percentage point (absolute) closer to
// its target. Allocations are { CODE: basis points } and always add up to 100% (10 000).
//
// Each month every jar off target may move by up to 1 point. Points taken from jars above target go to jars below
// it, so the total stays at 100%: the amount moved is the smaller of what the rising jars can take and what the
// falling jars can give, and it goes to the jars furthest from their target first.
//
// The relay (edge-scripts) holds a copy of this function for the automatic split; tests/glide.test.js checks that
// the two copies stay identical.
import { monthDiff } from './months.js';

export const STEP_BP = 100; // 1 percentage point

// One month of glide. `order` breaks ties between jars equally far from target (the order of the jars list).
export function glideStep(current, target, order = Object.keys(current)) {
  const next = { ...current };
  const gap = c => (target[c] || 0) - (current[c] || 0);
  const rank = c => order.indexOf(c);
  const furthest = (a, b) => Math.abs(gap(b)) - Math.abs(gap(a)) || rank(a) - rank(b);
  const up = order.filter(c => gap(c) > 0).sort(furthest);
  const down = order.filter(c => gap(c) < 0).sort(furthest);
  const room = list => list.reduce((s, c) => s + Math.min(STEP_BP, Math.abs(gap(c))), 0);
  const move = Math.min(room(up), room(down));
  let left = move;
  for (const c of up) { const d = Math.min(STEP_BP, gap(c), left); next[c] += d; left -= d; }
  left = move;
  for (const c of down) { const d = Math.min(STEP_BP, -gap(c), left); next[c] -= d; left -= d; }
  return next;
}

// The allocation in force during `month`, given the allocation `start` in force during `startMonth`. Months before
// `startMonth` get `start`.
export function allocationForMonth(start, target, startMonth, month, order = Object.keys(start)) {
  let alloc = { ...start };
  const steps = Math.max(0, monthDiff(startMonth, month));
  for (let i = 0; i < steps; i++) {
    const next = glideStep(alloc, target, order);
    if (order.every(c => next[c] === alloc[c])) break; // reached the target
    alloc = next;
  }
  return alloc;
}

// The allocation month by month from `startMonth` until it reaches the target (or `maxMonths`), for the preview:
// [{ month offset, alloc }]
export function glidePath(start, target, order = Object.keys(start), maxMonths = 120) {
  const out = [{ offset: 0, alloc: { ...start } }];
  let alloc = { ...start };
  for (let i = 1; i <= maxMonths; i++) {
    const next = glideStep(alloc, target, order);
    if (order.every(c => next[c] === alloc[c])) break;
    alloc = next;
    out.push({ offset: i, alloc });
  }
  return out;
}
