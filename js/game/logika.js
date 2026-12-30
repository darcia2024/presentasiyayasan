/**
 * PERISA AZHARIYAH — Logika murni permainan "Petualangan Kata"
 *
 * Tanpa DOM, tanpa jaringan, tanpa Math.random bawaan yang tak bisa
 * dikendalikan: semua yang acak menerima `acak` (fungsi 0..1) sehingga bisa
 * diuji di Node dan hasilnya bisa dibuat tetap. Tiap mode
 * (mode-*.js) hanya mengurus tampilan dan waktu; aturan main,
 * pemilihan soal, dan penilaian bintang ada di sini.
 */

/** Harakat, tanda Quran, dan tatwil — dibuang saat membandingkan huruf. */
const POLA_HARAKAT = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

/** Salinan terkocok (Fisher-Yates). Tidak mengubah array asal. */
export function kocok(daftar, acak = Math.random) {
  const hasil = daftar.slice();
  for (let i = hasil.length - 1; i > 0; i--) {
    const j = Math.floor(acak() * (i + 1));
    [hasil[i], hasil[j]] = [hasil[j], hasil[i]];
  }
  return hasil;
}

/** Huruf dasar sebuah kata Arab: tanpa harakat dan tanpa spasi. */
export function hurufDasar(arab) {
  return Array.from(String(arab || '').replace(POLA_HARAKAT, '').replace(/\s+/g, ''));
}

/** Kunci pembeda dua kata: hurufnya saja, supaya "كِتَابٌ" dan "كتاب" dianggap sama. */
function kunciKata(kata) {
  return hurufDasar(kata.arab).join('');
}

/**
 * Rapikan daftar mentah (dari basis data atau paket dasar): buang yang tak
 * lengkap, buang kembar, dan beri id tetap. Kata tanpa arti Indonesia tak bisa
 * dijadikan soal di mode mana pun, jadi tidak ikut.
 *
 * @param {Array<{arab?:string, latin?:string, arti?:string, audio_url?:string|null}>} mentah
 */
export function rapikanKata(mentah) {
  const lihat = new Set();
  const hasil = [];
  for (const m of mentah || []) {
    const arab = String(m?.arab || '').trim();
    const arti = String(m?.arti || '').trim();
    if (!arab || !arti) continue;
    const kunci = hurufDasar(arab).join('');
    if (!kunci || lihat.has(kunci)) continue;
    lihat.add(kunci);
    hasil.push({
      id: `k${hasil.length}`,
      arab,
      arti,
      latin: String(m?.latin || '').trim(),
      audioUrl: m?.audio_url || m?.audioUrl || null,
      gambarUrl: m?.gambar_url || m?.gambarUrl || null,
      contoh: m?.contoh_kalimat || m?.contoh || null,
    });
  }
  return hasil;
}

/* -------------------------------------------------------------- Pasangan */

/**
 * Kartu untuk mode Pasangan: tiap kata jadi dua kartu (Arab dan artinya)
 * dengan `pasang` yang sama. Dikocok.
 */
export function siapkanPasangan(kata, jumlah = 6, acak = Math.random) {
  const pilih = kocok(kata, acak).slice(0, jumlah);
  const kartu = [];
  for (const k of pilih) {
    kartu.push({ id: `${k.id}-a`, pasang: k.id, jenis: 'arab', teks: k.arab, kata: k });
    kartu.push({ id: `${k.id}-i`, pasang: k.id, jenis: 'arti', teks: k.arti, kata: k });
  }
  return kocok(kartu, acak);
}

/** Dua kartu cocok bila berbeda kartu, satu pasangan, dan jenisnya berlainan. */
export function cocok(a, b) {
  return !!a && !!b && a.id !== b.id && a.pasang === b.pasang && a.jenis !== b.jenis;
}

/** 3 bintang bila nyaris tanpa salah buka; makin banyak langkah makin sedikit. */
export function bintangPasangan(langkah, jumlahPasang) {
  if (langkah <= jumlahPasang + 2) return 3;
  if (langkah <= jumlahPasang * 2) return 2;
  return 1;
}

/* ----------------------------------------------------------------- Susun */

/** Kata yang layak disusun huruf demi huruf: satu kata, 2–7 huruf. */
export function bisaDisusun(kata, maks = 7) {
  if (/\s/.test(String(kata.arab).trim())) return false;
  const n = hurufDasar(kata.arab).length;
  return n >= 2 && n <= maks;
}

/**
 * Soal susun-huruf: urutan benar + ubin acak. Tiap ubin punya id unik karena
 * satu kata boleh punya huruf kembar, dan dua ubin berhuruf sama harus bisa
 * dibedakan (satu sudah terpakai, satu belum).
 * Urutan ubin dijamin BERBEDA dari urutan benar bila memungkinkan, supaya
 * soal tidak terjawab hanya dengan menekan berurutan dari kiri.
 */
export function siapkanSusun(kata, acak = Math.random) {
  const huruf = hurufDasar(kata.arab);
  const ubin = huruf.map((h, i) => ({ id: `u${i}`, huruf: h, urut: i }));
  let acakan = kocok(ubin, acak);
  for (let coba = 0; coba < 8 && acakan.every((u, i) => u.huruf === huruf[i]) && new Set(huruf).size > 1; coba++) {
    acakan = kocok(ubin, acak);
  }
  return { kata, huruf, ubin: acakan };
}

/** Ubin yang ditekan benar bila hurufnya = huruf berikutnya yang dibutuhkan (kembar boleh tertukar). */
export function hurufBenar(soal, jumlahTersusun, ubin) {
  return ubin.huruf === soal.huruf[jumlahTersusun];
}

/* ------------------------------------------------------------ Huruf Acak */

/**
 * Kata dengan huruf tertukar: satu tukaran untuk kata sampai tiga huruf, dua
 * untuk yang lebih panjang. null bila semua hurufnya sama (tak bisa diacak).
 * @returns {{kata:object, huruf:string[], susunan:string[], tukar:number}|null}
 */
export function siapkanAcak(kata, acak = Math.random) {
  const huruf = hurufDasar(kata.arab);
  if (new Set(huruf).size < 2) return null;
  const tukar = huruf.length > 3 ? 2 : 1;
  let susunan = huruf;
  for (let n = 0; n < tukar; n++) {
    // Hanya pasangan yang benar-benar mengubah kata, dan tidak mengembalikannya ke semula.
    const pasangan = huruf.flatMap((_, i) => huruf.slice(i + 1).map((__, j) => [i, i + 1 + j]))
      .filter(([a, b]) => susunan[a] !== susunan[b] && !acakBeres({ huruf }, tukarHuruf(susunan, a, b)));
    if (!pasangan.length) break;
    susunan = tukarHuruf(susunan, ...kocok(pasangan, acak)[0]);
  }
  return { kata, huruf, susunan, tukar };
}

export function tukarHuruf(susunan, a, b) {
  return susunan.map((h, i) => (i === a ? susunan[b] : i === b ? susunan[a] : h));
}

export const acakBeres = (soal, susunan) => susunan.every((h, i) => h === soal.huruf[i]);

/** Letakkan satu huruf ke tempatnya yang benar (dari kanan). */
export function bantuHuruf(soal, susunan) {
  const a = susunan.findIndex((h, i) => h !== soal.huruf[i]);
  if (a < 0) return { susunan, tertukar: [] };
  const b = susunan.findIndex((h, i) => i > a && h === soal.huruf[a] && h !== soal.huruf[i]);
  return { susunan: tukarHuruf(susunan, a, b), tertukar: [a, b] };
}

/** Mode tanpa nyawa: bintang menurut bagian yang beres tanpa bantuan. */
export function bintangDariBersih(bersih, total) {
  if (!total) return 0;
  if (bersih / total >= 0.8) return 3;
  return bersih / total >= 0.5 ? 2 : 1;
}

/* ---------------------------------------------------------- Sambung Kata */

/**
 * Bagi kata ke beberapa papan sama rata. Arti dan gambar tidak boleh kembar
 * dalam satu permainan, supaya tidak ada dua pasangan yang sama-sama benar.
 */
export function siapkanSambung(kata, perPapan = 4, jumlahPapan = 2) {
  const pakai = [];
  for (const k of kata) {
    if (pakai.length >= perPapan * jumlahPapan) break;
    const kembar = pakai.some((p) => p.arti.toLowerCase() === k.arti.toLowerCase() || (p.gambarUrl && p.gambarUrl === k.gambarUrl));
    if (!kembar) pakai.push(k);
  }
  const papan = pakai.length <= perPapan ? 1 : jumlahPapan;
  const isi = Math.ceil(pakai.length / papan);
  return Array.from({ length: papan }, (_, i) => pakai.slice(i * isi, (i + 1) * isi)).filter((p) => p.length);
}

/* --------------------------------------------------------- Susun Kalimat */

/** Ubin kata teracak, termasuk satu pengecoh (urut = -1) bila ada. */
export function siapkanKalimat(kalimat, acak = Math.random) {
  const asal = kalimat.kata.map((teks, urut) => ({ teks, urut }));
  if (kalimat.kecoh) asal.push({ teks: kalimat.kecoh, urut: -1 });
  const ubin = kocok(asal, acak);
  // Jangan sampai kata-katanya sudah berjajar benar sebelum disusun.
  return { kalimat, ubin: ubin.every((u, i) => u === asal[i]) ? ubin.reverse() : ubin };
}

/** Benar bila kata ini melanjutkan salah satu urutan yang sah. */
export function kataKalimatBenar(soal, tersusun, ubin) {
  return soal.kalimat.urutan.some((u) => tersusun.every((n, i) => u[i] === n) && u[tersusun.length] === ubin.urut);
}

/* ----------------------------------------------------------------- Hujan */

/**
 * Soal pilih-arti dengan pengecoh: `jumlahPilihan` arti, satu benar, sisanya
 * arti kata LAIN yang berbeda (tidak boleh sama dengan arti yang benar).
 */
export function siapkanPilihan(kata, semua, jumlahPilihan = 3, acak = Math.random) {
  const pengecoh = kocok(
    semua.filter((k) => k.id !== kata.id && k.arti.toLowerCase() !== kata.arti.toLowerCase()),
    acak,
  );
  const arti = [kata.arti];
  for (const p of pengecoh) {
    if (arti.length >= jumlahPilihan) break;
    if (!arti.some((a) => a.toLowerCase() === p.arti.toLowerCase())) arti.push(p.arti);
  }
  return { kata, pilihan: kocok(arti, acak), benar: kata.arti };
}

/** Kecepatan jatuh (px/detik) per kata ke-n: pelan di awal, bertahap makin cepat, ada batas. */
export function kecepatanJatuh(urutan, dasar = 38, tambah = 4, batas = 90) {
  return Math.min(batas, dasar + tambah * urutan);
}

/* ---------------------------------------------------------------- Dengar */

/**
 * Kata yang punya gambar (unggahan atau bawaan). Kurang dari `minimal`:
 * dilengkapi kata bergambar dari `cadangan` dan ditandai contoh=true.
 * @param {(kata:object) => string|null} gambarBawaan
 */
export function kataBergambar(kata, cadangan, minimal, gambarBawaan) {
  const punyaGambar = (k) => !!(k.gambarUrl || gambarBawaan(k));
  const asli = kata.filter(punyaGambar);
  if (asli.length >= minimal) return { kata: asli, contoh: false };
  return { kata: rapikanKata([...asli, ...cadangan.filter(punyaGambar)]), contoh: true };
}

/**
 * Pilihan gambar: kata yang benar + pengecoh yang artinya DAN gambarnya
 * berbeda, supaya tidak pernah ada dua jawaban yang sama-sama benar.
 */
export function siapkanPilihanGambar(kata, semua, jumlahPilihan = 4, acak = Math.random) {
  const pilihan = [kata];
  for (const k of kocok(semua, acak)) {
    if (pilihan.length >= jumlahPilihan) break;
    const kembar = pilihan.some((p) => p.id === k.id
      || p.arti.toLowerCase() === k.arti.toLowerCase()
      || (p.gambarUrl && p.gambarUrl === k.gambarUrl));
    if (!kembar) pilihan.push(k);
  }
  return kocok(pilihan, acak);
}

/* ------------------------------------------------ Lomba (Tarik Tambang) */

/** Tim kiri = 0, tim kanan = 1. `tarikan` negatif berarti tambang ke kiri. */
export function lombaBaru(jumlahSoal, batasTarik = 5) {
  return { jumlahSoal, batasTarik, soalKe: 0, tarikan: 0, skor: [0, 0], beruntun: [0, 0], terkunci: [false, false], terjawab: false };
}

/** Soal emas bernilai dua tarikan: setiap soal keempat dan soal terakhir. */
export function soalEmas(ke, jumlahSoal) {
  return ke === jumlahSoal - 1 || (ke + 1) % 4 === 0;
}

/** Tarik tambang `nilai` langkah ke arah tim, tidak melewati batas. */
export function tarikLomba(lomba, tim, nilai = 1) {
  const ke = lomba.tarikan + (tim === 0 ? -nilai : nilai);
  return { ...lomba, tarikan: Math.max(-lomba.batasTarik, Math.min(lomba.batasTarik, ke)) };
}

/**
 * Pemenang adu tarik (pencet cepat). Jumlah sama: yang lebih dulu mencapainya.
 * @param {[number, number]} tekan
 * @param {0|1|null} duluan tim yang terakhir memimpin
 */
export function pemenangAdu(tekan, duluan = null) {
  if (tekan[0] === tekan[1]) return duluan;
  return tekan[0] > tekan[1] ? 0 : 1;
}

/**
 * Satu tim menjawab. Benar: `nilai` poin + tambang tertarik + soal tertutup.
 * Salah: tim itu terkunci sampai soal berikutnya, lawan masih boleh menjawab.
 * @returns {{lomba:object, hasil:'abaikan'|'benar'|'salah'|'buntu'}} buntu = kedua tim salah
 */
export function jawabLomba(lomba, tim, benar, nilai = 1) {
  if (lomba.terjawab || lomba.terkunci[tim]) return { lomba, hasil: 'abaikan' };
  if (benar) {
    const skor = lomba.skor.map((n, i) => (i === tim ? n + nilai : n));
    const beruntun = lomba.beruntun.map((n, i) => (i === tim ? n + 1 : 0));
    return { lomba: { ...tarikLomba(lomba, tim, nilai), skor, beruntun, terjawab: true }, hasil: 'benar' };
  }
  const terkunci = lomba.terkunci.map((k, i) => k || i === tim);
  const buntu = terkunci.every(Boolean);
  return { lomba: { ...lomba, terkunci, terjawab: buntu }, hasil: buntu ? 'buntu' : 'salah' };
}

/** Selesai bila tambang tertarik penuh ke satu sisi atau soal terakhir sudah tertutup. */
export function lombaSelesai(lomba) {
  return Math.abs(lomba.tarikan) >= lomba.batasTarik
    || (lomba.terjawab && lomba.soalKe >= lomba.jumlahSoal - 1);
}

export function soalLombaBerikut(lomba) {
  return { ...lomba, soalKe: lomba.soalKe + 1, terkunci: [false, false], terjawab: false };
}

/** 0 = tim kiri, 1 = tim kanan, null = seri. */
export function pemenangLomba(lomba) {
  if (lomba.tarikan === 0) return null;
  return lomba.tarikan < 0 ? 0 : 1;
}

/** Urutan kata sepanjang `jumlah`; bila kata kurang, diulang tanpa kembar beruntun. */
export function urutanLomba(kata, jumlah, acak = Math.random) {
  const hasil = [];
  while (kata.length && hasil.length < jumlah) {
    const putaran = kocok(kata, acak);
    if (putaran.length > 1 && putaran[0] === hasil[hasil.length - 1]) putaran.push(putaran.shift());
    hasil.push(...putaran);
  }
  return hasil.slice(0, jumlah);
}

/* --------------------------------------------------------------- Bintang */

/**
 * Bintang untuk mode yang punya nyawa (Dengar, Susun & Hujan): nyawa habis = 0 dan
 * ulangi; selebihnya mengikuti sisa nyawa.
 */
export function bintangDariNyawa(sisa, awal = 3) {
  if (sisa <= 0) return 0;
  if (sisa >= awal) return 3;
  return sisa >= Math.ceil(awal / 2) ? 2 : 1;
}

/* ------------------------------------------------------------- Simpanan */

/** Tokoh yang bisa dipilih anak (gambarnya di gambar-tokoh.js). */
export const KARAKTER = ['domba', 'kucing', 'unta', 'hudhud'];

export const MODE = ['latihan', 'dengar', 'sambung', 'acak', 'kalimat', 'balon', 'hilang', 'pasangan', 'susun', 'hujan'];

/** Simpanan kosong yang sah. */
export function simpananBaru() {
  return { karakter: KARAKTER[0], bintang: Object.fromEntries(MODE.map((m) => [m, 0])), poin: 0, rekor: Object.fromEntries(MODE.map((m) => [m, 0])), main: 0, ingatan: {} };
}

/** Bacaan aman: data rusak/asing diganti simpanan baru, bintang dibatasi 0..3. */
export function bersihkanSimpanan(mentah) {
  const dasar = simpananBaru();
  if (!mentah || typeof mentah !== 'object') return dasar;
  const bulat = (n) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
  const terbatas = (n) => Math.max(0, Math.min(3, Number.isFinite(n) ? Math.floor(n) : 0));
  return {
    karakter: KARAKTER.includes(mentah.karakter) ? mentah.karakter : dasar.karakter,
    bintang: Object.fromEntries(MODE.map((m) => [m, terbatas(mentah.bintang?.[m])])),
    poin: bulat(mentah.poin),
    rekor: Object.fromEntries(MODE.map((m) => [m, bulat(mentah.rekor?.[m])])),
    main: bulat(mentah.main),
    ingatan: mentah.ingatan && typeof mentah.ingatan === 'object' ? mentah.ingatan : {}, // isinya diperiksa ingatan.js
  };
}

/** Catat hasil satu putaran: bintang dan rekor TERBAIK per mode, poin dijumlahkan. */
export function catatHasil(simpanan, mode, bintang, poin = 0) {
  const baru = bersihkanSimpanan(simpanan);
  if (MODE.includes(mode)) {
    baru.bintang[mode] = Math.max(baru.bintang[mode], Math.max(0, Math.min(3, bintang)));
    baru.rekor[mode] = Math.max(baru.rekor[mode], poin);
  }
  baru.poin += poin;
  baru.main += 1;
  return baru;
}

export const totalBintang = (simpanan) => MODE.reduce((n, m) => n + (simpanan?.bintang?.[m] || 0), 0);
