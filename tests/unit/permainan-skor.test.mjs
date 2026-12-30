/**
 * PERISA AZHARIYAH — Uji aturan poin dan daftar pemain (js/game/skor.js).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  skorBaru, skorBenar, skorSalah, bersihkanPemain, tambahPemain, hapusPemain, peringkat,
  bacaAnggota, bersihkanLomba, giliranKe, giliranBerikut, tambahBanyak, NAMA_MAKS, PEMAIN_MAKS, POIN_TARIKAN,
} from '../../js/game/skor.js';
import { bersihkanSimpanan, catatHasil, lombaBaru, jawabLomba, lombaSelesai, soalLombaBerikut, pemenangLomba } from '../../js/game/logika.js';

test('poin: beruntun menambah bonus sampai batas, salah memutusnya, mengulang tetap dapat', () => {
  let skor = skorBaru();
  const dapat = [];
  for (let i = 0; i < 8; i++) { const h = skorBenar(skor); skor = h.skor; dapat.push(h.dapat); }
  assert.deepEqual(dapat, [10, 12, 14, 16, 18, 20, 20, 20]);
  assert.equal(skor.nilai, 130);
  skor = skorSalah(skor);
  assert.equal(skor.nilai, 130); // salah tidak mengurangi poin
  const ulang = skorBenar(skor, false);
  assert.equal(ulang.dapat, 5);
  assert.equal(skorBenar(ulang.skor).dapat, 10);
});

test('kelas: daftar ditambah sekaligus, aman diulang, dan nama yang jadi kembar diberi nomor', () => {
  const nama = ['Muhammad Abdurrahman Ali', 'Muhammad Abdurrahman Umar', 'Aisyah', ' '];
  const p = tambahBanyak(bersihkanPemain(null), nama);
  assert.equal(p.daftar.length, 3);
  assert.equal(p.aktif, p.daftar[0].id);
  assert.equal(new Set(p.daftar.map((x) => x.nama)).size, 3);
  assert.ok(p.daftar.every((x) => x.nama.length <= NAMA_MAKS));
  const maju = giliranBerikut(p);
  assert.deepEqual(tambahBanyak(maju, nama), maju); // dibuka lagi: tidak dobel, giliran tidak bergeser
});

test('kelas: giliran urut lalu kembali ke anak pertama', () => {
  let p = tambahBanyak(bersihkanPemain(null), ['Ali', 'Umar', 'Hasan']);
  const urut = [];
  for (let i = 0; i < 4; i++) { urut.push(p.daftar.find((x) => x.id === p.aktif).nama); p = giliranBerikut(p); }
  assert.deepEqual(urut, ['Ali', 'Umar', 'Hasan', 'Ali']);
  assert.deepEqual(giliranBerikut(bersihkanPemain(null)), bersihkanPemain(null));
});

test('pemain: nama dirapikan, kembar dan kosong ditolak, id tidak bentrok', () => {
  let p = tambahPemain(bersihkanPemain(null), '  Ali   Hasan ');
  assert.deepEqual(p, { aktif: 'p1', daftar: [{ id: 'p1', nama: 'Ali Hasan' }] });
  assert.equal(tambahPemain(p, 'ali hasan'), null);
  assert.equal(tambahPemain(p, '   '), null);
  p = tambahPemain(p, 'Umar');
  p = tambahPemain(hapusPemain(p, 'p1'), 'Aisyah');
  assert.deepEqual(p.daftar.map((x) => x.id), ['p2', 'p3']);
  assert.equal(hapusPemain(p, 'p3').aktif, '');
  assert.equal(tambahPemain(p, 'x'.repeat(50)).daftar.at(-1).nama.length, NAMA_MAKS);
});

test('pemain: simpanan rusak tidak menjatuhkan permainan', () => {
  for (const rusak of [null, 5, 'x', { daftar: 'x' }, { daftar: [null, { id: 'z', nama: 'A' }, { id: 'p1' }] }]) {
    assert.deepEqual(bersihkanPemain(rusak), { aktif: '', daftar: [] });
  }
  const banyak = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, nama: `Anak ${i}` }));
  assert.equal(bersihkanPemain({ aktif: 'p59', daftar: banyak }).daftar.length, PEMAIN_MAKS);
  assert.equal(bersihkanPemain({ aktif: 'p59', daftar: banyak }).aktif, '');
});

test('peringkat: poin terbanyak dulu, poin sama peringkatnya sama', () => {
  const asal = [{ nama: 'A', poin: 5 }, { nama: 'B', poin: 20 }, { nama: 'C', poin: 20 }];
  assert.deepEqual(peringkat(asal).map((p) => [p.nama, p.ke]), [['B', 1], ['C', 1], ['A', 3]]);
  assert.equal(asal[0].nama, 'A');
});

test('simpanan: poin dijumlahkan, rekor yang terbaik, simpanan lama tetap terbaca', () => {
  const lama = bersihkanSimpanan({ karakter: 'unta', bintang: { dengar: 2 }, main: 3 });
  assert.equal(lama.poin, 0);
  assert.equal(lama.bintang.dengar, 2);
  const s = catatHasil(catatHasil(lama, 'dengar', 3, 90), 'dengar', 1, 40);
  assert.equal(s.poin, 130);
  assert.equal(s.rekor.dengar, 90);
  assert.equal(bersihkanSimpanan({ poin: 'x', rekor: { dengar: -4 } }).rekor.dengar, 0);
});

test('lomba: anak maju bergilir, dan pemenang tambang selalu unggul poin', () => {
  assert.deepEqual(bacaAnggota('Ali, Aisyah\nUmar;; '), ['Ali', 'Aisyah', 'Umar']);
  assert.deepEqual([0, 1, 2, 3].map((n) => giliranKe(3, n)), [0, 1, 2, 0]);
  assert.equal(giliranKe(0, 4), -1);
  assert.deepEqual(bersihkanLomba({ nama: ['', 7], anggota: 5 }, ['A', 'B']), { nama: ['A', 'B'], anggota: ['', ''] });

  for (let coba = 0; coba < 300; coba++) {
    let l = lombaBaru(10);
    for (;;) {
      l = jawabLomba(l, Math.random() < 0.5 ? 0 : 1, true, Math.random() < 0.25 ? 2 : 1).lomba;
      if (lombaSelesai(l)) break;
      l = soalLombaBerikut(l);
    }
    const selisih = (l.skor[1] - l.skor[0]) * POIN_TARIKAN;
    const juara = pemenangLomba(l);
    if (juara === null) assert.equal(selisih, 0);
    else assert.ok(juara === 1 ? selisih > 0 : selisih < 0);
  }
});
