import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVault, openVault, encryptWith, decryptWith } from '../js/crypto.js';

test('values round-trip and the ciphertext reveals nothing', async () => {
  const { key, ...meta } = await createVault('correct horse battery staple');
  const text = await encryptWith(key, { amount: 123456, name: 'Salary' });
  assert.match(text, /^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
  assert.ok(!text.includes('Salary') && !text.includes('123456'));
  assert.deepEqual(await decryptWith(key, text), { amount: 123456, name: 'Salary' });
  assert.equal(await encryptWith(key, null), null);
  const again = await openVault('correct horse battery staple', meta);
  assert.equal(await decryptWith(again, text).then(v => v.amount), 123456);
});

test('a wrong passphrase is refused', async () => {
  const { key, ...meta } = await createVault('right');
  await assert.rejects(openVault('wrong', meta), /Wrong passphrase/);
});
