// Formatting and small helpers for the screen. Everything is in euros, shown the French way: "1 234,56 €".
import { confidential, MASK } from './confidential.js';
export { addMonths, monthDiff } from './logic/months.js';
import { monthOf } from './logic/months.js';

const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const EUR0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const NUM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

// An amount in cents. Negative amounts are in parentheses. Hidden in confidential mode.
export function formatCents(cents, { whole = false } = {}) {
  if (confidential.value) return `${MASK} €`;
  return formatCentsPlain(cents, { whole });
}

// The amount even in confidential mode: never for the screen
export function formatCentsPlain(cents, { whole = false } = {}) {
  const v = (Number(cents) || 0) / 100;
  const s = (whole ? EUR0 : EUR).format(Math.abs(v));
  return v < 0 ? `(${s})` : s;
}

// A plain number (a multiple, a share count). Hidden in confidential mode.
export const formatNumber = n => (confidential.value ? MASK : NUM.format(Number(n) || 0));

// A percentage from basis points: 5500 -> "55 %"
export const formatBp = bp => `${NUM.format((Number(bp) || 0) / 100)} %`;

// Text typed in an amount field ("1 234,56", "1234.56", "1,234.56 €") -> cents, or null when it isn't a number
export function parseAmount(text) {
  if (text === null || text === undefined) return null;
  if (typeof text === 'number') return Math.round(text * 100);
  let s = String(text).replace(/[\s  €]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
  else s = s.replace(/,/g, ''); // 1,234.56
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

// Cents -> the text shown in an amount field ("1234,56")
export const centsToInput = cents => (cents === null || cents === undefined ? '' : ((Number(cents) || 0) / 100).toFixed(2).replace('.', ','));

// A number typed with a comma or a dot ("8,5" -> 8.5), or null
export function parseNumber(text) {
  if (text === null || text === undefined || text === '') return null;
  const n = Number(String(text).replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const currentMonth = () => monthOf(new Date());
export function monthLabel(yyyymm) {
  const [y, m] = yyyymm.split('-').map(Number);
  return `${MONTHS[m - 1].slice(0, 3)} '${String(y).slice(2)}`;
}
export function monthLabelFull(yyyymm) {
  const [y, m] = yyyymm.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

const pad = n => String(n).padStart(2, '0');
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function dateLabel(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}
