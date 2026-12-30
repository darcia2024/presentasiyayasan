/**
 * PERISA AZHARIYAH — Uji pengingat kata (js/game/ingatan.js).
 *
 * Yang dikunci: "hafal" butuh ingat di hari berbeda, kata yang salah selalu
 * didahulukan, dan catatan rusak tidak menjatuhkan permainan.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  JEDA_KOTAK, bersihkanIngatan, bintangLatihan, catatIngatan, hariKe, jumlahHafal, kunciIngatan,
  pilihKata, siapkanHilang, sisipkanUlang, susunLangkah,
} from '../../js/game/ingatan.js';
import { warnaTurunan } from '../../js/game/warna.js';
import { paketDasar } from '../../js/game/kosakata.js';

const kata = paketDasar();
const [buku, pena, pintu] = kata;
const hasil = (k, benar) => [{ kata: k, benar }];

test('hafal hanya setelah benar di tiga hari berbeda, bukan diulang sehari', () => {
  let i = {};
  for (let n = 0; n < 5; n++) i = catatIngatan(i, hasil(buku, true), 100);
  assert.equal(i[kunciIngatan(buku)].kotak, 1);
  assert.equal(jumlahHafal(kata, i), 0);
  i = catatIngatan(i, hasil(buku, true), 100 + JEDA_KOTAK[1]);
  i = catatIngatan(i, hasil(buku, true), 101 + JEDA_KOTAK[2]);
  assert.equal(jumlahHafal(kata, i), 1);
});

test('salah menurunkan ke kotak 0 dan langsung jatuh tempo', () => {
  let i = { [kunciIngatan(buku)]: { kotak: 4, tempo: 200 } };
  i = catatIngatan(i, hasil(buku, false), 150);
  assert.deepEqual(i[kunciIngatan(buku)], { kotak: 0, tempo: 150 });
  // Dua kali muncul dalam satu permainan, salah satunya salah: dihitung salah.
  for (const urut of [[true, false], [false, true]]) {
    const j = catatIngatan({}, urut.map((b) => ({ kata: pena, benar: b })), 5);
    assert.equal(j[kunciIngatan(pena)].kotak, 0);
  }
});

test('pilihKata: yang salah lebih dulu, kata baru dibatasi, jumlah selalu cukup', () => {
  let i = catatIngatan({}, [{ kata: buku, benar: false }, { kata: pena, benar: true }], 10);
  i = { ...i, [kunciIngatan(pintu)]: { kotak: 2, tempo: 9 } };
  for (let n = 0; n < 30; n++) {
    const p = pilihKata(kata, i, 10, 6);
    assert.deepEqual(p.slice(0, 2), [buku, pintu]);
    assert.equal(new Set(p).size, 6);
    assert.ok(p.indexOf(pena) > 1); // baru jatuh tempo besok: belum didahulukan
  }
  assert.equal(pilihKata(kata, {}, 1, 5).length, 5);
  assert.equal(pilihKata(kata.slice(0, 2), {}, 1, 5).length, 2);
});

test('langkah latihan: kenalan mendahului soalnya, tiap kata ditanya dua arah', () => {
  const lima = kata.slice(0, 5);
  const l = susunLangkah(lima, (k) => k !== pena);
  for (const k of lima) {
    const jenis = l.filter((x) => x.kata === k).map((x) => x.jenis);
    assert.deepEqual(jenis, k === pena ? ['dengar', 'tulis'] : ['kenal', 'dengar', 'tulis']);
  }
});

test('soal yang salah disisipkan lagi, juga bila sisa langkah habis', () => {
  const s = { jenis: 'tulis', kata: buku };
  assert.deepEqual(sisipkanUlang([], s), [{ ...s, ulang: true }]);
  assert.equal(sisipkanUlang([1, 2, 3], s)[2].ulang, true);
  assert.equal(sisipkanUlang([1, 2, 3], s).length, 4);
});

test('hilang: jawaban ada di pilihan, pengecohnya masih di meja', () => {
  for (const n of [3, 4, 5, 6]) {
    const h = siapkanHilang([buku], kata, n);
    assert.equal(h.meja.length, n);
    assert.equal(h.hilang, buku);
    assert.equal(h.pilihan.filter((k) => k === buku).length, 1);
    assert.equal(h.pilihan.length, 3);
    assert.ok(h.pilihan.every((k) => h.meja.includes(k)));
  }
});

test('catatan rusak dibuang, hari dihitung menurut jam setempat, bintang latihan', () => {
  assert.deepEqual(bersihkanIngatan('x'), {});
  assert.deepEqual(bersihkanIngatan({ a: null, b: { kotak: 99, tempo: 3 }, c: { kotak: 'x', tempo: 1 } }), { b: { kotak: 5, tempo: 3 } });
  assert.equal(hariKe(new Date(2026, 11, 31, 0, 1)), hariKe(new Date(2026, 11, 31, 23, 59)));
  assert.equal(hariKe(new Date(2027, 0, 1, 0, 1)) - hariKe(new Date(2026, 11, 31, 23, 59)), 1);
  assert.deepEqual([bintangLatihan(5, 5), bintangLatihan(3, 5), bintangLatihan(1, 5)], [3, 2, 1]);
});

test('kedua lagu latar tersedia', () => {
  for (const nama of ['ceria', 'lomba']) {
    assert.ok(existsSync(new URL(`../../permainan-assets/musik/${nama}.mp3`, import.meta.url)), nama);
  }
});

test('warna turunan: ada nada terang dan gelap, kuning menggelap ke jingga', () => {
  const terang = (w) => Number(w.match(/(\d+)%\)$/)[1]);
  for (const w of ['#ffd34d', '#ffffff', '#6fcb52', '#fff', '#4a90ec', '#ff6b62']) {
    const n = warnaTurunan(w);
    assert.match(n.terang, /^hsl\(\d+,\d+%,\d+%\)$/);
    assert.ok(terang(n.terang) > terang(n.gelap), w);
  }
  assert.ok(Number(warnaTurunan('#ffd34d').gelap.match(/\d+/)[0]) < 45);
});