// Planned expenses paid from the LTSS jar (long-term savings for spending), and the alert shown when the jar can pay
// for the next one.
//
// Order: items with a priority number first (1 is the most important), cheapest first within a priority; items
// without a priority come after, cheapest first. The "next" expense is the first in that order: the cheapest of the
// top-priority items. The alert is on when the LTSS balance covers it; `covers` lists the items, in order, that
// the balance could pay one after the other.
//
//   ltssStatus(items, balance) -> { ordered, next, alert, covers, shortfall }
export function orderPlanned(items) {
  const open = items.filter(i => !i.done);
  const ranked = i => (i.priority === null || i.priority === undefined || i.priority === '' ? Infinity : Number(i.priority));
  return [...open].sort((a, b) => ranked(a) - ranked(b) || (a.amount || 0) - (b.amount || 0));
}

export function ltssStatus(items, balance) {
  const ordered = orderPlanned(items);
  const next = ordered[0] || null;
  const covers = [];
  let left = balance;
  for (const item of ordered) {
    if ((item.amount || 0) > left) break;
    covers.push(item);
    left -= item.amount || 0;
  }
  return {
    ordered,
    next,
    alert: !!next && balance >= (next.amount || 0),
    covers,
    shortfall: next ? Math.max(0, (next.amount || 0) - balance) : 0,
  };
}
