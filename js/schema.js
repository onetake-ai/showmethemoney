// The database tables. Every financial value (amounts, names, descriptions) is stored encrypted (see crypto.js):
// those columns are TEXT holding "v1:..." ciphertext. Left in plain text, for sorting and for the relay: ids,
// dates, jar codes, kinds, priority numbers, and the jar percentages.
//
// Changes only add tables and columns (with IF NOT EXISTS / ADDED_COLUMNS); existing data is never changed.
import { batch, query } from './db.js';
import { JARS } from './logic/jars.js';

const DDL = [
  `CREATE TABLE IF NOT EXISTS _meta (
    key   TEXT PRIMARY KEY,
    value TEXT
  )`,
  // App settings: key -> encrypted JSON value
  `CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT
  )`,
  // The six jars. Percentages in basis points (1% = 100), plain text: the relay needs them to split income.
  // current_bp is the allocation in force during glide_month; it then moves 1 point a month towards target_bp.
  `CREATE TABLE IF NOT EXISTS jars (
    code            TEXT PRIMARY KEY,
    profile         TEXT NOT NULL,
    wise_balance_id TEXT,
    current_bp      INTEGER NOT NULL DEFAULT 0,
    target_bp       INTEGER NOT NULL DEFAULT 0,
    glide_month     TEXT,
    sort_order      INTEGER NOT NULL DEFAULT 0
  )`,
  // Latest known balances: 'jar:NEC' ... 'jar:FFA', 'holdco:main', 'ibkr:total'. amount: encrypted cents.
  `CREATE TABLE IF NOT EXISTS balances (
    key     TEXT PRIMARY KEY,
    amount  TEXT,
    as_of   TEXT,
    source  TEXT NOT NULL DEFAULT 'manual'
  )`,
  // Companies held by the holding company. Every figure encrypted.
  `CREATE TABLE IF NOT EXISTS companies (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT,
    ebitda       TEXT,
    multiple     TEXT,
    shares_held  TEXT,
    total_shares TEXT,
    created_at   TEXT DEFAULT (datetime('now'))
  )`,
  // Other assets (property, car...) and liabilities (loans, mortgage), entered by hand
  `CREATE TABLE IF NOT EXISTS other_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    kind       TEXT NOT NULL,
    name       TEXT,
    amount     TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  // Net worth over time: the last snapshot of each month (its month-end figure) and today's. data: encrypted JSON.
  `CREATE TABLE IF NOT EXISTS networth_history (
    day  TEXT PRIMARY KEY,
    data TEXT
  )`,
  // Bills to pay once, from a jar
  `CREATE TABLE IF NOT EXISTS payables (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    payee      TEXT,
    amount     TEXT,
    reference  TEXT,
    notes      TEXT,
    jar        TEXT NOT NULL DEFAULT 'NEC',
    due_date   TEXT NOT NULL,
    paid_date  TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
];

// Columns added to existing tables later: { table: { column: 'TYPE ...' } }
const ADDED_COLUMNS = {};

export const TABLES = ['payables', 'networth_history', 'other_items', 'companies', 'balances', 'jars', 'settings', '_meta'];

// Creates what is missing. Cheap enough to run on every load (one round trip).
export async function ensureSchema() {
  await batch(DDL);
  const tables = Object.entries(ADDED_COLUMNS);
  if (tables.length) {
    const infos = await batch(tables.map(([t]) => `PRAGMA table_info(${t})`));
    const alters = [];
    tables.forEach(([t, cols], i) => {
      const nameCol = infos[i].cols.indexOf('name');
      const have = new Set(infos[i].rows.map(r => r[nameCol]));
      Object.keys(cols).filter(c => !have.has(c)).forEach(c => alters.push(`ALTER TABLE ${t} ADD COLUMN ${c} ${cols[c]}`));
    });
    if (alters.length) await batch(alters);
  }
  // The six jars always exist; their percentages start at 0 until set on the Jars page
  await batch(JARS.map((j, i) => ({
    sql: 'INSERT OR IGNORE INTO jars (code, profile, sort_order) VALUES (?, ?, ?)',
    args: [j.code, j.profile, i + 1],
  })));
}

// The passphrase vault (salt, iterations, verifier), or null before a passphrase is set
export async function getVault() {
  const rows = await query("SELECT key, value FROM _meta WHERE key IN ('crypto_salt', 'crypto_iterations', 'crypto_verifier')");
  const m = Object.fromEntries(rows.map(r => [r.key, r.value]));
  if (!m.crypto_salt || !m.crypto_verifier) return null;
  return { salt: m.crypto_salt, iterations: Number(m.crypto_iterations), verifier: m.crypto_verifier };
}

export async function saveVault({ salt, iterations, verifier }) {
  await batch([
    { sql: "INSERT OR REPLACE INTO _meta (key, value) VALUES ('crypto_salt', ?)", args: [salt] },
    { sql: "INSERT OR REPLACE INTO _meta (key, value) VALUES ('crypto_iterations', ?)", args: [String(iterations)] },
    { sql: "INSERT OR REPLACE INTO _meta (key, value) VALUES ('crypto_verifier', ?)", args: [verifier] },
  ]);
}

// Deletes everything, the passphrase included
export async function resetAllData() {
  await batch(TABLES.map(t => `DROP TABLE IF EXISTS ${t}`));
  await ensureSchema();
}
