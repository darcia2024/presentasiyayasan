/**
 * PERISA AZHARIYAH — Aturan poin "Petualangan Kata". Murni: tanpa DOM.
 *
 * Main sendiri: benar pada percobaan pertama 10 poin, dan makin panjang
 * beruntunnya makin besar bonusnya (dibatasi, supaya satu putaran mujur tidak
 * mengalahkan anak yang rajin). Benar setelah salah tetap dapat 5: mencoba
 * lagi harus selalu lebih untung daripada menyerah.
 *
 * Lomba kelas: satu tarikan = 10 poin, tanpa bonus lain. Selisih poin jadi
 * selalu searah dengan letak tambang, sehingga pemenangnya tidak pernah
 * bertentangan dengan papan skor.
 */

export const POIN_BENAR = 10;
export const POIN_ULANG = 5;
export const POIN_TARIKAN = 10;
const BONUS_LANGKAH = 2;
const BONUS_MAKS = 10;

export const PEMAIN_MAKS = 40;
export const NAMA_MAKS = 16;

export const skorBaru = () => ({ nilai: 0, beruntun: 0 });

/** @returns {{skor:{nilai:number, beruntun:number}, dapat:number}} */
export function skorBenar(skor, pertama = true) {
  const beruntun = pertama ? skor.beruntun + 1 : 0;
  const dapat = pertama ? POIN_BENAR + Math.min(BONUS_MAKS, (beruntun - 1) * BONUS_LANGKAH) : POIN_ULANG;
  return { skor: { nilai: skor.nilai + dapat, beruntun }, dapat };
}

export const skorSalah = (skor) => ({ ...skor, beruntun: 0 });

/* --------------------------------------------------------------- Pemain */

export const rapikanNama = (nama) => Array.from(String(nama ?? '').replace(/\s+/g, ' ').trim()).slice(0, NAMA_MAKS).join('').trim();

/** Daftar anak di satu perangkat; `aktif` kosong = pemilik akun. Data rusak dibuang. */
export function bersihkanPemain(mentah) {
  const daftar = [];
  for (const p of Array.isArray(mentah?.daftar) ? mentah.daftar : []) {
    const nama = rapikanNama(p?.nama);
    if (daftar.length >= PEMAIN_MAKS || !nama || !/^p\d+$/.test(p?.id) || daftar.some((d) => d.id === p.id)) continue;
    daftar.push({ id: p.id, nama });
  }
  return { aktif: daftar.some((d) => d.id === mentah?.aktif) ? mentah.aktif : '', daftar };
}

/** Tambah anak dan langsung jadikan pemain aktif. Nama kosong, kembar, atau penuh: null. */
export function tambahPemain(pemain, nama) {
  const rapi = rapikanNama(nama);
  const kembar = pemain.daftar.some((p) => p.nama.toLowerCase() === rapi.toLowerCase());
  if (!rapi || kembar || pemain.daftar.length >= PEMAIN_MAKS) return null;
  const id = `p${Math.max(0, ...pemain.daftar.map((p) => Number(p.id.slice(1)))) + 1}`;
  return { aktif: id, daftar: [...pemain.daftar, { id, nama: rapi }] };
}

/**
 * Tambah banyak nama sekaligus (daftar kelas, atau ketikan dipisah koma). Yang
 * sudah ada dilewati, jadi aman dipanggil ulang tiap kali kelas dibuka. Dua
 * anak yang namanya jadi sama setelah dipotong diberi nomor.
 */
export function tambahBanyak(pemain, nama) {
  const unik = [];
  for (const n of nama.map(rapikanNama).filter(Boolean)) {
    let calon = n;
    for (let i = 2; unik.some((u) => u.toLowerCase() === calon.toLowerCase()); i++) calon = `${rapikanNama(n.slice(0, NAMA_MAKS - 3))} ${i}`;
    unik.push(calon);
  }
  const hasil = unik.reduce((p, n) => tambahPemain(p, n) || p, pemain);
  return { ...hasil, aktif: pemain.aktif || hasil.daftar[0]?.id || '' };
}

/** Anak sesudah yang aktif, kembali ke awal setelah yang terakhir. */
export function giliranBerikut(pemain) {
  const { daftar, aktif } = pemain;
  if (!daftar.length) return pemain;
  return { ...pemain, aktif: daftar[(daftar.findIndex((p) => p.id === aktif) + 1) % daftar.length].id };
}

export function hapusPemain(pemain, id) {
  return { aktif: pemain.aktif === id ? '' : pemain.aktif, daftar: pemain.daftar.filter((p) => p.id !== id) };
}

/** Urut poin terbanyak; poin sama mendapat peringkat sama. Tidak mengubah array asal. */
export function peringkat(daftar) {
  const urut = daftar.slice().sort((a, b) => b.poin - a.poin);
  return urut.map((p) => ({ ...p, ke: urut.findIndex((x) => x.poin === p.poin) + 1 }));
}

/* ---------------------------------------------------------------- Lomba */

/** "Ali, Aisyah" atau satu nama per baris menjadi daftar nama. */
export function bacaAnggota(teks) {
  return String(teks ?? '').split(/[,;\n]/).map(rapikanNama).filter(Boolean).slice(0, PEMAIN_MAKS);
}

/** Nama tim dan daftar anak yang tersimpan di perangkat; yang rusak kembali ke bawaan. */
export function bersihkanLomba(mentah, namaAwal) {
  const teks = (n) => (typeof n === 'string' ? n : '');
  return {
    nama: namaAwal.map((awal, i) => rapikanNama(teks(mentah?.nama?.[i])) || awal),
    anggota: namaAwal.map((_, i) => teks(mentah?.anggota?.[i]).slice(0, 700)),
  };
}

/** Nomor anak yang maju di soal ke-n (bergilir); -1 bila timnya tanpa nama. */
export const giliranKe = (jumlahAnggota, soalKe) => (jumlahAnggota ? soalKe % jumlahAnggota : -1);
