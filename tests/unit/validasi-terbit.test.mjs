import test from 'node:test';
import assert from 'node:assert/strict';
import { validasiSiapTerbit } from '../../js/core/curriculum-client.js';

const pelajaran = [{ id: 'p1', judul: 'Bab 1', tipe: 'materi' }];
const periksa = (jenjang, mufrodat) => validasiSiapTerbit({ jenjang }, pelajaran, { p1: mufrodat });

test('modul SD: audio opsional, gambar tetap wajib', async () => {
  assert.deepEqual(await periksa('sd', [{ arab: 'قلم', gambar_url: 'a.png', audio_url: null }]), []);
  const masalah = await periksa('sd', [{ arab: 'قلم', gambar_url: null, audio_url: 'a.mp3' }]);
  assert.equal(masalah.length, 1);
  assert.match(masalah[0], /belum punya gambar/);
});

test('modul tanpa pelajaran atau tanpa mufrodat tetap ditolak', async () => {
  assert.equal((await validasiSiapTerbit({ jenjang: 'sd' }, [], {})).length, 1);
  assert.equal((await periksa('sd', [])).length, 1);
});
