// The six jars of T. Harv Eker's money management system, and which Wise profile holds each one. Percentages are
// never set here: they are entered in the app (Jars page) and stored in the `jars` table.
//
// Percentages are handled in basis points (1% = 100) so sums stay exact: the current and the target allocation of
// the six jars each add up to 10 000.

export const JARS = [
  { code: 'NEC', label: 'Necessities', profile: 'personal', note: 'Main EUR balance of the personal account' },
  { code: 'LTSS', label: 'Long-term savings for spending', profile: 'personal', note: 'Jar in the personal account' },
  { code: 'PLAY', label: 'Play', profile: 'personal', note: 'Jar in the personal account' },
  { code: 'GIVE', label: 'Give', profile: 'personal', note: 'Jar in the personal account' },
  { code: 'EDU', label: 'Education', profile: 'holdco', note: 'Jar in the holding company account' },
  { code: 'FFA', label: 'Financial freedom (outbox)', profile: 'holdco', note: 'Jar in the holding company account, wired to Interactive Brokers by hand' },
];

export const JAR_CODES = JARS.map(j => j.code);
export const PERSONAL_JARS = JARS.filter(j => j.profile === 'personal').map(j => j.code);
export const HOLDCO_JARS = JARS.filter(j => j.profile === 'holdco').map(j => j.code);
export const jarLabel = code => JARS.find(j => j.code === code)?.label || code;

export const FULL = 10000; // 100% in basis points

export const pctToBp = pct => Math.round(Number(pct) * 100);
export const bpToPct = bp => bp / 100;

export const sumBp = alloc => Object.values(alloc).reduce((s, v) => s + (v || 0), 0);
