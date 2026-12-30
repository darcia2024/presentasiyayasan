/**
 * PERISA AZHARIYAH — Uji logika permainan "Petualangan Kata" (js/game/logika.js).
 *
 * Yang dikunci: soal tidak pernah punya dua jawaban benar (pengecoh dengan
 * arti sama), kata kembar tidak masuk dua kali, ubin huruf kembar tak
 * tertukar, dan simpanan yang rusak tak menjatuhkan permainan.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siapkanAcak, tukarHuruf, acakBeres, bantuHuruf, siapkanSambung, siapkanKalimat, kataKalimatBenar } from '../../js/game/logika.js';
import { pisahContoh, gabungContoh } from '../../js/core/contoh-kalimat.js';
import { daftarKalimat, kalimatPelajaran } from '../../js/game/kalimat.js';
import {
  kocok, hurufDasar, rapikanKata, siapkanPasangan, cocok, bintangPasangan,
  bisaDisusun, siapkanSusun, hurufBenar, siapkanPilihan, kecepatanJatuh,
  bintangDariNyawa, bersihkanSimpanan, catatHasil, totalBintang, simpananBaru,
  kataBergambar, siapkanPilihanGambar,
  soalEmas, tarikLomba, pemenangAdu, KARAKTER,
  lombaBaru, jawabLomba, lombaSelesai, soalLombaBerikut, pemenangLomba, urutanLomba,
} from '../../js/game/logika.js';
import { paketDasar, lengkapiSuara, FOLDER_SUARA } from '../../js/game/kosakata.js';
import { existsSync } from 'node:fs';
import { GAMBAR_KATA, gambarBawaan } from '../../js/game/gambar-kata.js';
import { gambarTokoh, POSE, NAMA_TOKOH } from '../../js/game/gambar-tokoh.js';

const mentah = [
  { arab: 'كِتَابٌ', arti: 'buku', latin: 'kitabun' },
  { arab: 'كتاب', arti: 'buku lagi' }, // kembar tanpa harakat
  { arab: 'قَلَمٌ', arti: 'pena' },
  { arab: 'بَابٌ', arti: 'pintu' },
  { arab: 'بَيْتٌ', arti: 'rumah' },
  { arab: 'مَاءٌ', arti: 'air' },
  { arab: 'شَمْسٌ', arti: 'matahari' },
  { arab: 'قَمَرٌ', arti: '' }, // tanpa arti
  { arab: '', arti: 'kosong' },
];
const kata = rapikanKata(mentah);

test('rapikanKata membuang kembar, tanpa arti, dan kosong', () => {
  assert.equal(kata.length, 6);
  assert.deepEqual(kata.map((k) => k.arti), ['buku', 'pena', 'pintu', 'rumah', 'air', 'matahari']);
  assert.equal(new Set(kata.map((k) => k.id)).size, kata.length);
});

test('hurufDasar membuang harakat dan spasi', () => {
  assert.deepEqual(hurufDasar('كِتَابٌ'), ['ك', 'ت', 'ا', 'ب']);
  assert.deepEqual(hurufDasar('بِسْمِ اللَّهِ'), ['ب', 'س', 'م', 'ا', 'ل', 'ل', 'ه']);
});

test('kocok tidak mengubah asal dan memakai pengacak yang diberikan', () => {
  const asal = [1, 2, 3, 4, 5];
  const a = kocok(asal, () => 0.5);
  assert.deepEqual(asal, [1, 2, 3, 4, 5]);
  assert.deepEqual(a, kocok(asal, () => 0.5));
  assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5]);
});

test('pasangan: tiap kata jadi dua kartu yang cocok satu sama lain saja', () => {
  const kartu = siapkanPasangan(kata, 6);
  assert.equal(kartu.length, 12);
  const a = kartu.find((k) => k.jenis === 'arab');
  const pasangan = kartu.find((k) => k.jenis === 'arti' && k.pasang === a.pasang);
  assert.equal(cocok(a, pasangan), true);
  assert.equal(cocok(a, a), false);
  const lain = kartu.find((k) => k.jenis === 'arti' && k.pasang !== a.pasang);
  assert.equal(cocok(a, lain), false);
  const sejenis = kartu.find((k) => k.jenis === 'arab' && k.id !== a.id);
  assert.equal(cocok(a, sejenis), false);
});

test('bintang pasangan menurun mengikuti langkah', () => {
  assert.equal(bintangPasangan(6, 6), 3);
  assert.equal(bintangPasangan(8, 6), 3);
  assert.equal(bintangPasangan(12, 6), 2);
  assert.equal(bintangPasangan(20, 6), 1);
});

test('bisaDisusun: satu kata 2-7 huruf saja', () => {
  assert.equal(bisaDisusun({ arab: 'كِتَابٌ' }), true);
  assert.equal(bisaDisusun({ arab: 'أَنَا بِخَيْرٍ' }), false); // lebih dari satu kata
  assert.equal(bisaDisusun({ arab: 'ب' }), false);
  assert.equal(bisaDisusun({ arab: 'مُسْتَشْفَيَاتٌ' }), false); // terlalu panjang
});

test('susun: ubin lengkap, id unik, urutan tak sama dengan jawaban, huruf kembar tak tertukar', () => {
  const soal = siapkanSusun({ id: 'x', arab: 'سَلَامٌ', arti: 'damai' });
  assert.equal(soal.huruf.length, 4);
  assert.equal(new Set(soal.ubin.map((u) => u.id)).size, 4);
  assert.notDeepEqual(soal.ubin.map((u) => u.huruf), soal.huruf);

  assert.equal(hurufBenar(soal, 0, soal.ubin.find((u) => u.huruf === 'س')), true);
  assert.equal(hurufBenar(soal, 0, soal.ubin.find((u) => u.huruf === 'م')), false);
});

test('susun: kata berhuruf kembar menerima ubin kembar mana pun', () => {
  const soal = siapkanSusun({ id: 'y', arab: 'كَلِمَة', arti: 'kata' });
  assert.deepEqual(soal.huruf, ['ك', 'ل', 'م', 'ة']);
  const soal2 = siapkanSusun({ id: 'z', arab: 'مَمْنُوع', arti: 'dilarang' });
  const dua = soal2.ubin.filter((u) => u.huruf === 'م');
  assert.equal(dua.length, 2);
  for (const u of dua) assert.equal(hurufBenar(soal2, 0, u), true);
});

test('pilihan: tepat satu jawaban benar dan pengecoh tak berarti sama', () => {
  const semua = rapikanKata([...mentah, { arab: 'جَمِيلٌ', arti: 'Buku' }]); // arti sama dengan "buku" beda huruf besar
  const target = semua.find((k) => k.arti === 'buku');
  for (let i = 0; i < 30; i++) {
    const s = siapkanPilihan(target, semua, 3);
    assert.equal(s.pilihan.length, 3);
    assert.equal(s.pilihan.filter((p) => p.toLowerCase() === 'buku').length, 1);
    assert.equal(new Set(s.pilihan.map((p) => p.toLowerCase())).size, 3);
  }
});

test('pilihan: bila kata terlalu sedikit, tidak mengarang pengecoh', () => {
  const sedikit = rapikanKata([{ arab: 'كِتَابٌ', arti: 'buku' }, { arab: 'قَلَمٌ', arti: 'pena' }]);
  const s = siapkanPilihan(sedikit[0], sedikit, 3);
  assert.deepEqual([...s.pilihan].sort(), ['buku', 'pena']);
});

test('dengar: kata tanpa gambar disaring, kekurangan dilengkapi kata contoh', () => {
  const polos = rapikanKata([{ arab: 'مِسْطَرَةٌ', arti: 'penggaris' }, { arab: 'حَقِيبَةٌ', arti: 'tas', gambar_url: 'tas.png' }]);
  const h = kataBergambar(polos, kata, 4, gambarBawaan);
  assert.equal(h.contoh, true);
  assert.equal(h.kata[0].gambarUrl, 'tas.png');
  assert.ok(h.kata.length >= 4);
  assert.ok(h.kata.every((k) => k.gambarUrl || gambarBawaan(k)));
  assert.equal(new Set(h.kata.map((k) => k.id)).size, h.kata.length);

  const cukup = kataBergambar(rapikanKata(mentah.map((m, i) => ({ ...m, gambar_url: `${i}.png` }))), kata, 4, gambarBawaan);
  assert.equal(cukup.contoh, false);
  assert.equal(cukup.kata.length, 6);
});

test('dengar: satu jawaban benar, tak ada arti atau gambar kembar', () => {
  const semua = rapikanKata([
    ...mentah.map((m, i) => ({ ...m, gambar_url: `${i}.png` })),
    { arab: 'سِفْرٌ', arti: 'Buku', gambar_url: 'lain.png' },
    { arab: 'دَفْتَرٌ', arti: 'buku tulis', gambar_url: '0.png' }, // gambar sama dengan "buku"
  ]);
  for (let i = 0; i < 40; i++) {
    const p = siapkanPilihanGambar(semua[0], semua, 4);
    assert.equal(p.length, 4);
    assert.equal(p.filter((k) => k.id === semua[0].id).length, 1);
    assert.equal(new Set(p.map((k) => k.arti.toLowerCase())).size, 4);
    assert.equal(new Set(p.map((k) => k.gambarUrl)).size, 4);
  }
});

test('gambar bawaan: semua peta 12x12 dan harakat tidak berpengaruh', () => {
  for (const [nama, svg] of Object.entries(GAMBAR_KATA)) {
    assert.doesNotMatch(svg, /undefined|NaN/, nama);
    assert.equal((svg.match(/<g[ >]/g) || []).length, (svg.match(/<\/g>/g) || []).length, nama);
  }
  for (const arab of ['مَاءٌ', 'أَسَدٌ', 'قِطَّةٌ']) assert.ok(GAMBAR_KATA[gambarBawaan({ arab })], arab);
  assert.equal(gambarBawaan({ arab: 'كِتَابٌ' }), 'k-buku');
  assert.equal(gambarBawaan({ arab: 'كتاب' }), 'k-buku');
  assert.equal(gambarBawaan({ arab: 'مدرسة' }), null);
});

test('lomba: hanya jawaban benar pertama yang dihitung', () => {
  let { lomba, hasil } = jawabLomba(lombaBaru(6), 0, true);
  assert.equal(hasil, 'benar');
  assert.deepEqual(lomba.skor, [1, 0]);
  assert.equal(lomba.tarikan, -1);
  ({ lomba, hasil } = jawabLomba(lomba, 1, true)); // terlambat
  assert.equal(hasil, 'abaikan');
  assert.deepEqual(lomba.skor, [1, 0]);
});

test('lomba: tim yang salah terkunci, lawan masih boleh, dua-duanya salah = buntu', () => {
  const awal = jawabLomba(lombaBaru(6), 0, false);
  assert.equal(awal.hasil, 'salah');
  assert.equal(jawabLomba(awal.lomba, 0, true).hasil, 'abaikan');
  assert.equal(jawabLomba(awal.lomba, 1, true).hasil, 'benar');
  const buntu = jawabLomba(awal.lomba, 1, false);
  assert.equal(buntu.hasil, 'buntu');
  assert.deepEqual(buntu.lomba.skor, [0, 0]);
  assert.deepEqual(soalLombaBerikut(buntu.lomba).terkunci, [false, false]);
});

test('lomba: berakhir saat tertarik penuh atau soal habis, dan bisa seri', () => {
  let l = lombaBaru(10, 2);
  l = jawabLomba(l, 1, true).lomba;
  assert.equal(lombaSelesai(l), false);
  l = jawabLomba(soalLombaBerikut(l), 1, true).lomba;
  assert.equal(lombaSelesai(l), true);
  assert.equal(pemenangLomba(l), 1);

  let s = jawabLomba(lombaBaru(2), 0, true).lomba;
  s = jawabLomba(soalLombaBerikut(s), 1, true).lomba;
  assert.equal(lombaSelesai(s), true);
  assert.equal(pemenangLomba(s), null);
});

test('lomba: soal emas dua tarikan, beruntun dihitung, tarikan tidak lewat batas', () => {
  assert.deepEqual([...Array(10).keys()].filter((i) => soalEmas(i, 10)), [3, 7, 9]);
  let l = jawabLomba(lombaBaru(10), 0, true, 2).lomba;
  assert.deepEqual([l.skor, l.tarikan, l.beruntun], [[2, 0], -2, [1, 0]]);
  l = jawabLomba(soalLombaBerikut(l), 0, true).lomba;
  assert.deepEqual(l.beruntun, [2, 0]);
  l = jawabLomba(soalLombaBerikut(l), 1, true).lomba;
  assert.deepEqual(l.beruntun, [0, 1]);
  assert.equal(tarikLomba({ ...l, tarikan: 4 }, 1, 2).tarikan, 5);
});

test('lomba: adu tarik dimenangkan yang terbanyak, lalu yang duluan', () => {
  assert.equal(pemenangAdu([9, 7]), 0);
  assert.equal(pemenangAdu([3, 7]), 1);
  assert.equal(pemenangAdu([5, 5], 1), 1);
  assert.equal(pemenangAdu([0, 0]), null);
});

test('setiap kata dasar punya berkas suara, dan rekaman Umi tidak diganti', () => {
  const akar = new URL('../../', import.meta.url);
  for (const k of paketDasar()) assert.ok(existsSync(new URL(`.${k.audioUrl}`, akar)), k.audioUrl);
  for (const nama of ['hayya', 'mumtaz']) assert.ok(existsSync(new URL(`.${FOLDER_SUARA}/${nama}.mp3`, akar)), nama);
  const [umi, pinjam, lain] = lengkapiSuara([
    { arab: 'كتاب', audioUrl: 'umi.mp3' }, { arab: 'كتاب', audioUrl: null }, { arab: 'طاولة', audioUrl: null },
  ]);
  assert.equal(umi.audioUrl, 'umi.mp3');
  assert.match(pinjam.audioUrl, /kitabun\.mp3$/);
  assert.equal(lain.audioUrl, null);
});

test('setiap tokoh punya semua pose', () => {
  assert.deepEqual(Object.keys(NAMA_TOKOH), KARAKTER);
  for (const t of KARAKTER) for (const p of POSE) assert.doesNotMatch(gambarTokoh(t, p).isi, /undefined|NaN/);
  assert.equal(gambarTokoh('ali'), null);
});

test('lomba: kata yang sedikit diulang tanpa kembar beruntun', () => {
  for (let i = 0; i < 40; i++) {
    const u = urutanLomba(kata.slice(0, 3), 15);
    assert.equal(u.length, 15);
    for (let j = 1; j < u.length; j++) assert.notEqual(u[j], u[j - 1]);
  }
  assert.deepEqual(urutanLomba([], 5), []);
});

test('kecepatan jatuh naik bertahap dan ada batasnya', () => {
  assert.ok(kecepatanJatuh(0) < kecepatanJatuh(5));
  assert.equal(kecepatanJatuh(1000), 90);
});

test('bintang dari nyawa', () => {
  assert.equal(bintangDariNyawa(0), 0);
  assert.equal(bintangDariNyawa(1), 1);
  assert.equal(bintangDariNyawa(2), 2);
  assert.equal(bintangDariNyawa(3), 3);
});

test('simpanan: data rusak jadi simpanan baru, bintang dibatasi, terbaik yang disimpan', () => {
  assert.deepEqual(bersihkanSimpanan(null), simpananBaru());
  assert.deepEqual(bersihkanSimpanan('xx'), simpananBaru());
  const rusak = bersihkanSimpanan({ karakter: 'naga', bintang: { pasangan: 99, susun: -4, hujan: 'x' }, main: -3 });
  assert.equal(rusak.karakter, 'domba');
  assert.equal(bersihkanSimpanan({ karakter: 'ali' }).karakter, 'domba'); // tokoh lama
  assert.deepEqual(rusak.bintang, { latihan: 0, dengar: 0, sambung: 0, acak: 0, kalimat: 0, balon: 0, hilang: 0, pasangan: 3, susun: 0, hujan: 0 });
  assert.equal(rusak.main, 0);

  let s = simpananBaru();
  s = catatHasil(s, 'hujan', 2);
  s = catatHasil(s, 'hujan', 1); // lebih buruk: tidak menimpa
  assert.equal(s.bintang.hujan, 2);
  assert.equal(s.main, 2);
  s = catatHasil(s, 'pasangan', 3);
  assert.equal(totalBintang(s), 5);
  s = catatHasil(s, 'mode-tak-dikenal', 3);
  assert.equal(totalBintang(s), 5);
});

test('huruf acak: selalu berubah, dan bantuan selalu membereskannya', () => {
  for (const k of paketDasar()) {
    for (let n = 0; n < 30; n++) {
      const s = siapkanAcak(k);
      assert.equal(acakBeres(s, s.susunan), false, k.arab);
      assert.deepEqual([...s.susunan].sort(), [...s.huruf].sort());
      let susunan = s.susunan;
      let langkah = 0;
      while (!acakBeres(s, susunan) && langkah < 10) { susunan = bantuHuruf(s, susunan).susunan; langkah++; }
      assert.ok(acakBeres(s, susunan) && langkah <= s.huruf.length);
    }
  }
  assert.equal(siapkanAcak({ arab: 'ددد' }), null);
  assert.deepEqual(tukarHuruf(['a', 'b', 'c'], 0, 2), ['c', 'b', 'a']);
});

test('sambung kata: papan sama rata dan tanpa arti kembar', () => {
  const k = (id, arti) => ({ id, arti, arab: id });
  assert.deepEqual(siapkanSambung('abcdef'.split('').map((x) => k(x, x))).map((p) => p.length), [3, 3]);
  assert.deepEqual(siapkanSambung('abcdefghij'.split('').map((x) => k(x, x))).map((p) => p.length), [4, 4]);
  assert.deepEqual(siapkanSambung([k('a', 'Buku'), k('b', 'buku'), k('c', 'pena')]).map((p) => p.map((x) => x.id)), [['a', 'c']]);
});

test('susun kalimat: tiap urutan sah diterima, pengecoh selalu ditolak', () => {
  for (const kalimat of daftarKalimat()) {
    const s = siapkanKalimat(kalimat);
    const ubin = (n) => s.ubin.find((u) => u.urut === n);
    assert.equal(s.ubin.length, kalimat.kata.length + 1);
    assert.ok(!kalimat.kata.includes(kalimat.kecoh), kalimat.arab);
    for (const urutan of kalimat.urutan) {
      assert.deepEqual([...urutan].sort(), kalimat.kata.map((_, i) => i));
      urutan.forEach((n, i) => {
        assert.ok(kataKalimatBenar(s, urutan.slice(0, i), ubin(n)));
        assert.equal(kataKalimatBenar(s, urutan.slice(0, i), ubin(-1)), false);
      });
    }
  }
});
test('kalimat dari Studio: tersimpan bolak-balik, yang tak layak dilewati', () => {
  assert.equal(gabungContoh(' هٰذَا قَلَمٌ ', 'Ini pena'), 'هٰذَا قَلَمٌ = Ini pena');
  assert.deepEqual(pisahContoh('هٰذَا قَلَمٌ = Ini pena'), { arab: 'هٰذَا قَلَمٌ', arti: 'Ini pena' });
  assert.deepEqual(pisahContoh('هٰذَا قَلَمٌ'), { arab: 'هٰذَا قَلَمٌ', arti: '' });
  assert.equal(gabungContoh('', ''), '');
  const k = (contoh) => ({ contoh });
  const satu = kalimatPelajaran([k('أَيْنَ الْبَابُ؟ = Di mana pintunya?')]);
  assert.deepEqual(satu[0].kata, ['أَيْنَ', 'الْبَابُ']);
  assert.equal(satu[0].kecoh, null);
  for (let n = 0; n < 20; n++) assert.notDeepEqual(siapkanKalimat(satu[0]).ubin.map((u) => u.urut), [0, 1]);
  const banyak = kalimatPelajaran([
    k('هٰذَا قَلَمٌ = Ini pena'), k('هٰذَا قَلَمٌ = Ini pena'), k('الْبَيْتُ كَبِيرٌ = Rumah itu besar'),
    k('بَابٌ = pintu'), k('قَلَمٌ جَدِيدٌ'), k('بَيْتٌ بَيْتٌ = rumah'), k(null),
  ]);
  assert.deepEqual(banyak.map((x) => x.arti), ['Ini pena', 'Rumah itu besar']);
  banyak.forEach((x) => assert.ok(x.kecoh && !x.kata.includes(x.kecoh)));
});