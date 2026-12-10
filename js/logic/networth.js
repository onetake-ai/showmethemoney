// Net worth, in cents (EUR):
//   personal Wise (main balance + jars) + holdco Wise (main balance + jars) + Interactive Brokers (owned by the
//   holdco) + company shares (held by the holdco) + other assets − liabilities.
// A company's value = EBITDA × valuation multiple × shares held ÷ total shares.
import { PERSONAL_JARS, HOLDCO_JARS } from './jars.js';

export function companyValue(c) {
  const total = Number(c.total_shares) || 0;
  if (total <= 0) return 0;
  return Math.round((Number(c.ebitda) || 0) * (Number(c.multiple) || 0) * (Number(c.shares_held) || 0) / total);
}

// balances: { 'jar:NEC': cents, ..., 'holdco:main': cents, 'ibkr:total': cents }
export function netWorth({ balances = {}, companies = [], others = [] }) {
  const b = k => Number(balances[k]) || 0;
  const personal = PERSONAL_JARS.reduce((s, c) => s + b(`jar:${c}`), 0);
  const holdcoJars = HOLDCO_JARS.reduce((s, c) => s + b(`jar:${c}`), 0);
  const holdco = b('holdco:main') + holdcoJars;
  const ibkr = b('ibkr:total');
  const shares = companies.reduce((s, c) => s + companyValue(c), 0);
  const assets = others.filter(o => o.kind === 'asset').reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const liabilities = others.filter(o => o.kind === 'liability').reduce((s, o) => s + (Number(o.amount) || 0), 0);
  return {
    personal, holdco, ibkr, shares, assets, liabilities,
    total: personal + holdco + ibkr + shares + assets - liabilities,
  };
}

// The capital that counts towards FIRE: the FFA (Interactive Brokers + the FFA outbox jar waiting to be wired), or
// the whole net worth when `includeAll` is on
export function fireCapital({ balances = {}, includeAll = false, total = 0 }) {
  if (includeAll) return total;
  return (Number(balances['ibkr:total']) || 0) + (Number(balances['jar:FFA']) || 0);
}
