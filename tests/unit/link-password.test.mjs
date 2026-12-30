import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bacaTokenPassword } from '../../js/core/link-password.js';

const { susunLink } = createRequire(import.meta.url)('../../tools/buat-link-password.js');
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

test('link dari alat pengurus terbaca kembali oleh aplikasi', () => {
  const link = new URL(susunLink('https://contoh.test/', TOKEN));
  assert.equal(link.pathname, '/');
  assert.equal(link.search, '', 'token tidak boleh ikut terkirim ke server');
  assert.equal(bacaTokenPassword(link.hash), TOKEN);
});

test('hash lain tidak dianggap link ganti password', () => {
  for (const hash of ['', null, '#', '#atur-password=', '#atur-password=pendek',
    `#x&atur-password=${TOKEN}`, `#atur-password=${TOKEN}<b>`, '#access_token=abc&type=recovery']) {
    assert.equal(bacaTokenPassword(hash), '');
  }
});
