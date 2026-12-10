// Encryption at rest. Every financial value is encrypted in the browser before it is sent to the database, so the
// database (and its host) only ever holds ciphertext.
//
// - The key is derived from a passphrase typed at unlock (PBKDF2-SHA256, 600 000 iterations, random salt) and used
//   with AES-GCM-256. It lives in this page's memory only: reloading the page asks for the passphrase again.
// - The salt, the iteration count and a "verifier" (a known text encrypted with the key) are stored in `_meta`, so
//   a wrong passphrase is caught at unlock instead of producing garbage.
// - A value is stored as "v1:<iv base64>:<ciphertext base64>", the encryption of its JSON. null stays null.
// - Without the passphrase the data can't be read by anyone, including us: there is no recovery.
//
// Uses only WebCrypto, so it runs in browsers and in Node (tests).

const subtle = globalThis.crypto.subtle;
export const ITERATIONS = 600000;
const VERIFIER_TEXT = 'show-me-the-money';
const PREFIX = 'v1:';

let key = null;

const toB64 = bytes => {
  let s = '';
  bytes.forEach(b => { s += String.fromCharCode(b); });
  return btoa(s);
};
const fromB64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

export async function deriveKey(passphrase, saltB64, iterations = ITERATIONS) {
  const material = await subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(saltB64), iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptWith(k, value) {
  if (value === null || value === undefined) return null;
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, data));
  return `${PREFIX}${toB64(iv)}:${toB64(ct)}`;
}

export async function decryptWith(k, text) {
  if (text === null || text === undefined || text === '') return null;
  if (typeof text !== 'string' || !text.startsWith(PREFIX)) throw new Error('Not an encrypted value');
  const [ivB64, ctB64] = text.slice(PREFIX.length).split(':');
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, k, fromB64(ctB64));
  return JSON.parse(new TextDecoder().decode(plain));
}

// A new vault for a first passphrase: { salt, iterations, verifier }, to store in _meta
export async function createVault(passphrase) {
  const salt = toB64(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  const k = await deriveKey(passphrase, salt, ITERATIONS);
  return { salt, iterations: ITERATIONS, verifier: await encryptWith(k, VERIFIER_TEXT), key: k };
}

// The key for `passphrase`, or an error when it is wrong
export async function openVault(passphrase, { salt, iterations, verifier }) {
  const k = await deriveKey(passphrase, salt, Number(iterations) || ITERATIONS);
  let ok = false;
  try { ok = (await decryptWith(k, verifier)) === VERIFIER_TEXT; } catch { ok = false; }
  if (!ok) throw new Error('Wrong passphrase');
  return k;
}

// The key of this page (set at unlock)
export const setKey = k => { key = k; };
export const clearKey = () => { key = null; };
export const isUnlocked = () => !!key;

export function enc(value) {
  if (!key) throw new Error('Locked: enter your passphrase first');
  return encryptWith(key, value);
}
export function dec(text) {
  if (!key) throw new Error('Locked: enter your passphrase first');
  return decryptWith(key, text);
}
