/**
 * PERISA AZHARIYAH — Pengingat kata yang belum hafal (logika murni)
 *
 * Pengulangan berjarak ala kotak Leitner. Tiap kata punya kotak 0..5. Benar
 * pada waktunya: naik satu kotak dan baru ditanya lagi setelah jeda yang makin
 * panjang. Salah: turun ke kotak 0 dan ditanya lagi secepatnya.
 *
 * Mengulang kata yang belum jatuh tempo TIDAK menaikkan kotaknya. Itu sengaja:
 * "hafal" berarti ingat di tiga hari berbeda, bukan tiga kali dalam semenit.
 *
 * Tersimpan di perangkat bersama bintang; bukan nilai dan bukan rapor.
 */

import { hurufDasar, kocok, siapkanPilihanGambar } from './logika.js';

/** Hari menunggu setelah masuk kotak ke-n. */
export const JEDA_KOTAK = [0, 1, 2, 4, 8, 16];
export const KOTAK_HAFAL = 3;
const MAKS_CATATAN = 600;

/** Kata dikenali dari hurufnya, jadi catatan bertahan walau id atau urutannya berubah. */
export const kunciIngatan = (kata) => hurufDasar(kata.arab).join('');

/** Nomor hari menurut jam perangkat (bukan UTC), supaya berganti tepat tengah malam. */
export function hariKe(tanggal = new Date()) {
  return Math.floor((tanggal.getTime() - tanggal.getTimezoneOffset() * 60000) / 86400000);
}

/** Bacaan aman dari simpanan: hanya catatan yang bentuknya benar yang dipakai. */
export function bersihkanIngatan(mentah) {
  if (!mentah || typeof mentah !== 'object' || Array.isArray(mentah)) return {};
  return Object.fromEntries(Object.entries(mentah)
    .filter(([k, v]) => k && v && Number.isInteger(v.kotak) && Number.isInteger(v.tempo))
    .slice(-MAKS_CATATAN)
    .map(([k, v]) => [k, { kotak: Math.max(0, Math.min(JEDA_KOTAK.length - 1, v.kotak)), tempo: v.tempo }]));
}

/**
 * Catat hasil satu permainan. Kata yang muncul dua kali dihitung salah bila
 * salah satunya salah.
 * @param {Array<{kata:object, benar:boolean}>} ringkas
 */
export function catatIngatan(ingatan, ringkas, hari) {
  const perKata = new Map();
  for (const { kata, benar } of ringkas) {
    const k = kunciIngatan(kata);
    perKata.set(k, benar && perKata.get(k) !== false);
  }
  const baru = { ...ingatan };
  for (const [k, benar] of perKata) {
    const lama = baru[k];
    if (!benar) baru[k] = { kotak: 0, tempo: hari };
    else if (!lama || hari >= lama.tempo) {
      const kotak = Math.min(JEDA_KOTAK.length - 1, (lama?.kotak || 0) + 1);
      baru[k] = { kotak, tempo: hari + JEDA_KOTAK[kotak] };
    }
  }
  return baru;
}

/** Berapa kata dari daftar ini yang sudah hafal. */
export const jumlahHafal = (kata, ingatan) => kata.filter((k) => ingatan[kunciIngatan(k)]?.kotak >= KOTAK_HAFAL).length;

/**
 * Pilih kata untuk satu permainan, yang paling perlu lebih dulu: yang jatuh
 * tempo (paling lemah di depan), sedikit kata baru, sisanya kata yang sudah
 * pernah, lalu kata baru lain bila masih kurang.
 */
export function pilihKata(kata, ingatan, hari, jumlah, { batasBaru = 3, acak = Math.random } = {}) {
  const catatan = (k) => ingatan[kunciIngatan(k)];
  const acakan = kocok(kata, acak);
  const kotakNaik = (a, b) => catatan(a).kotak - catatan(b).kotak;
  const pernah = acakan.filter(catatan);
  const tempo = pernah.filter((k) => catatan(k).tempo <= hari).sort(kotakNaik);
  const belum = pernah.filter((k) => catatan(k).tempo > hari).sort(kotakNaik);
  const baru = acakan.filter((k) => !catatan(k));
  return [...tempo, ...baru.slice(0, batasBaru), ...belum, ...baru.slice(batasBaru)].slice(0, jumlah);
}

/* ------------------------------------------------------- Latihan Hari Ini */

/**
 * Langkah satu sesi. Dua kata sekali jalan: kenalan (bila perlu), lalu langsung
 * ditanya. Setelah semuanya, tiap kata ditanya sekali lagi dari arah sebaliknya
 * (gambar ke tulisan Arab), dalam urutan acak.
 * @returns {Array<{jenis:'kenal'|'dengar'|'tulis', kata:object}>}
 */
export function susunLangkah(kata, perluKenal, acak = Math.random) {
  const langkah = [];
  for (let i = 0; i < kata.length; i += 2) {
    const dua = kata.slice(i, i + 2);
    langkah.push(...dua.filter(perluKenal).map((k) => ({ jenis: 'kenal', kata: k })));
    langkah.push(...kocok(dua, acak).map((k) => ({ jenis: 'dengar', kata: k })));
  }
  return [...langkah, ...kocok(kata, acak).map((k) => ({ jenis: 'tulis', kata: k }))];
}

/** Soal yang salah disisipkan lagi beberapa langkah kemudian, selagi masih hangat. */
export function sisipkanUlang(sisa, langkah, jarak = 2) {
  return [...sisa.slice(0, jarak), { ...langkah, ulang: true }, ...sisa.slice(jarak)];
}

/** 3 bintang bila hampir semua kata benar sejak pertama ditanya. */
export function bintangLatihan(benar, total) {
  if (!total) return 0;
  if (benar / total >= 0.8) return 3;
  return benar / total >= 0.5 ? 2 : 1;
}

/* ------------------------------------------------------ Apa yang Hilang? */

/**
 * Satu ronde: kartu di meja, satu yang hilang, dan pilihan jawabannya. Pengecoh
 * diambil dari kartu yang MASIH di meja, jadi anak harus menghubungkan tulisan
 * Arab dengan gambarnya, bukan sekadar mengenali kata yang belum pernah tampil.
 */
export function siapkanHilang(kandidat, semua, jumlahKartu, acak = Math.random) {
  const hilang = kandidat[0];
  const meja = siapkanPilihanGambar(hilang, semua, jumlahKartu, acak);
  const lain = kocok(meja.filter((k) => k !== hilang), acak).slice(0, 2);
  return { hilang, meja, pilihan: kocok([hilang, ...lain], acak) };
}
