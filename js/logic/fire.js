// Progress towards financial independence (FIRE). Amounts are in cents, in today's euros.
//
// - Capital needed = yearly income goal ÷ safe withdrawal rate (4% by default).
// - Each month the capital grows at the expected yearly return (7% by default, compounded monthly), and receives
//   the month's contribution: the monthly active income × that month's FFA percentage (which follows the glide).
// - The projection stops when the capital reaches the goal, or after `maxMonths` (100 years).
//
//   fireProjection({ goalYearly, swr, annualReturn, capital, monthlyIncome, ffaBpForMonth, maxMonths })
//   -> { required, progress (0..1), months (null when not reached), reached }
export function fireProjection({
  goalYearly, swr = 0.04, annualReturn = 0.07, capital = 0, monthlyIncome = 0,
  ffaBpForMonth = () => 0, maxMonths = 1200,
}) {
  const required = swr > 0 ? Math.round(goalYearly / swr) : Infinity;
  const progress = required > 0 && Number.isFinite(required) ? Math.min(1, capital / required) : 0;
  if (capital >= required) return { required, progress: 1, months: 0, reached: true };
  const monthly = Math.pow(1 + annualReturn, 1 / 12) - 1;
  let c = capital;
  for (let m = 1; m <= maxMonths; m++) {
    c = c * (1 + monthly) + monthlyIncome * ffaBpForMonth(m) / 10000;
    if (c >= required) return { required, progress, months: m, reached: true };
  }
  return { required, progress, months: null, reached: false };
}

// The date `months` months after `from`, on the 1st
export function dateAfterMonths(months, from = new Date()) {
  return new Date(from.getFullYear(), from.getMonth() + months, 1);
}
