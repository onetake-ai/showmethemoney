// Reading and writing the app's data. Values are encrypted on the way in and decrypted on the way out (crypto.js),
// so pages only ever handle plain values. Amounts are cents (integers).
import { query, execute, batch } from './db.js';
import { enc, dec } from './crypto.js';
import { JARS, JAR_CODES } from './logic/jars.js';
import { allocationForMonth } from './logic/glide.js';
import { netWorth } from './logic/networth.js';
import { currentMonth, isoDay } from './utils.js';

// Decrypts the listed columns of each row
async function decRows(rows, cols) {
  return Promise.all(rows.map(async r => {
    const out = { ...r };
    await Promise.all(cols.map(async c => { out[c] = await dec(r[c]); }));
    return out;
  }));
}

// Settings ---------------------------------------------------------------------------------------------------------

export const SETTING_DEFAULTS = {
  swr: 0.04,                 // safe withdrawal rate
  annual_return: 0.07,       // expected yearly return of the FFA, after inflation
  fire_goal_yearly: 0,       // cents a year, in today's euros
  active_income_monthly: 0,  // cents a month
  fire_include_all: false,   // FIRE capital = whole net worth (else the FFA only)
  relay_url: '',
};

export async function loadSettings() {
  const rows = await query('SELECT key, value FROM settings');
  const out = { ...SETTING_DEFAULTS };
  await Promise.all(rows.map(async r => {
    try { out[r.key] = await dec(r.value); } catch { /* unreadable value: keep the default */ }
  }));
  return out;
}

export async function saveSettings(fields) {
  const stmts = await Promise.all(Object.entries(fields).map(async ([k, v]) => ({
    sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', args: [k, await enc(v)],
  })));
  if (stmts.length) await batch(stmts);
}

// Jars -------------------------------------------------------------------------------------------------------------

export async function loadJars() {
  const rows = await query('SELECT * FROM jars ORDER BY sort_order');
  return JARS.map(j => {
    const r = rows.find(x => x.code === j.code) || {};
    return { ...j, wise_balance_id: r.wise_balance_id || null, current_bp: r.current_bp || 0, target_bp: r.target_bp || 0, glide_month: r.glide_month || null };
  });
}

// Saves the allocation entered on the Jars page. The current allocation is the one in force from this month.
export async function saveJars(jars) {
  const month = currentMonth();
  await batch(jars.map(j => ({
    sql: 'UPDATE jars SET current_bp = ?, target_bp = ?, wise_balance_id = ?, glide_month = ? WHERE code = ?',
    args: [j.current_bp, j.target_bp, j.wise_balance_id || null, month, j.code],
  })));
}

const toAlloc = (jars, field) => Object.fromEntries(jars.map(j => [j.code, j[field]]));

// The allocation in force during `month`, after the glide
export function allocationFor(jars, month = currentMonth()) {
  const startMonth = jars.find(j => j.glide_month)?.glide_month || month;
  return allocationForMonth(toAlloc(jars, 'current_bp'), toAlloc(jars, 'target_bp'), startMonth, month, JAR_CODES);
}
export const targetAllocation = jars => toAlloc(jars, 'target_bp');

// Balances ---------------------------------------------------------------------------------------------------------

export const BALANCE_KEYS = [...JAR_CODES.map(c => `jar:${c}`), 'holdco:main', 'ibkr:total'];

// { key: { amount, as_of, source } }
export async function loadBalances() {
  const rows = await decRows(await query('SELECT * FROM balances'), ['amount']);
  return Object.fromEntries(rows.map(r => [r.key, { amount: r.amount, as_of: r.as_of, source: r.source }]));
}
export const balanceAmounts = balances => Object.fromEntries(Object.entries(balances).map(([k, v]) => [k, v.amount || 0]));

export async function saveBalances(entries, source = 'manual') {
  const day = isoDay();
  const stmts = await Promise.all(Object.entries(entries).map(async ([k, cents]) => ({
    sql: 'INSERT OR REPLACE INTO balances (key, amount, as_of, source) VALUES (?, ?, ?, ?)',
    args: [k, await enc(cents), day, source],
  })));
  if (stmts.length) await batch(stmts);
}

// Companies --------------------------------------------------------------------------------------------------------

const COMPANY_COLS = ['name', 'ebitda', 'multiple', 'shares_held', 'total_shares'];

export async function loadCompanies() {
  return decRows(await query('SELECT * FROM companies ORDER BY id'), COMPANY_COLS);
}

export async function saveCompany(c) {
  const vals = await Promise.all(COMPANY_COLS.map(k => enc(c[k] ?? null)));
  if (c.id) await execute(`UPDATE companies SET ${COMPANY_COLS.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, [...vals, c.id]);
  else await execute(`INSERT INTO companies (${COMPANY_COLS.join(', ')}) VALUES (?, ?, ?, ?, ?)`, vals);
}

export const deleteCompany = id => execute('DELETE FROM companies WHERE id = ?', [id]);

// Other assets and liabilities ---------------------------------------------------------------------------------------

export async function loadOtherItems() {
  return decRows(await query('SELECT * FROM other_items ORDER BY kind, id'), ['name', 'amount']);
}

export async function saveOtherItem(o) {
  const [name, amount] = await Promise.all([enc(o.name), enc(o.amount)]);
  if (o.id) await execute('UPDATE other_items SET kind = ?, name = ?, amount = ? WHERE id = ?', [o.kind, name, amount, o.id]);
  else await execute('INSERT INTO other_items (kind, name, amount) VALUES (?, ?, ?)', [o.kind, name, amount]);
}

export const deleteOtherItem = id => execute('DELETE FROM other_items WHERE id = ?', [id]);

// Net worth --------------------------------------------------------------------------------------------------------

// Everything the net worth needs, loaded at once, and its breakdown
export async function loadNetWorth() {
  const [balances, companies, others] = await Promise.all([loadBalances(), loadCompanies(), loadOtherItems()]);
  const amounts = balanceAmounts(balances);
  return { balances, amounts, companies, others, breakdown: netWorth({ balances: amounts, companies, others }) };
}

// Records today's net worth. Each month keeps only its last snapshot, which becomes its month-end figure.
export async function recordNetWorth(breakdown, day = isoDay()) {
  const data = await enc(breakdown);
  await batch([
    { sql: 'DELETE FROM networth_history WHERE day LIKE ? AND day <> ?', args: [`${day.slice(0, 7)}-%`, day] },
    { sql: 'INSERT OR REPLACE INTO networth_history (day, data) VALUES (?, ?)', args: [day, data] },
  ]);
}

// [{ day, ...breakdown }], oldest first
export async function loadNetWorthHistory() {
  const rows = await decRows(await query('SELECT day, data FROM networth_history ORDER BY day'), ['data']);
  return rows.filter(r => r.data).map(r => ({ day: r.day, ...r.data }));
}

// Payables ---------------------------------------------------------------------------------------------------------

const PAYABLE_COLS = ['payee', 'amount', 'reference', 'notes'];

export async function loadPayables({ unpaid = false } = {}) {
  const rows = await query(`SELECT * FROM payables${unpaid ? ' WHERE paid_date IS NULL' : ''} ORDER BY due_date, id`);
  return decRows(rows, PAYABLE_COLS);
}

export async function savePayable(p) {
  const vals = await Promise.all(PAYABLE_COLS.map(k => enc(p[k] ?? null)));
  const plain = [p.jar || 'NEC', p.due_date, p.paid_date || null];
  if (p.id) {
    await execute(`UPDATE payables SET ${PAYABLE_COLS.map(k => `${k} = ?`).join(', ')}, jar = ?, due_date = ?, paid_date = ? WHERE id = ?`, [...vals, ...plain, p.id]);
  } else {
    await execute(`INSERT INTO payables (${PAYABLE_COLS.join(', ')}, jar, due_date, paid_date) VALUES (?, ?, ?, ?, ?, ?, ?)`, [...vals, ...plain]);
  }
}

export const setPayablePaid = (id, paidDate) => execute('UPDATE payables SET paid_date = ? WHERE id = ?', [paidDate, id]);
export const deletePayable = id => execute('DELETE FROM payables WHERE id = ?', [id]);
