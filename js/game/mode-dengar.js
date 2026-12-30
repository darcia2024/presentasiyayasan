/**
 * Mode 4 — DENGAR & PILIH GAMBAR
 *
 * Kata Arab diperdengarkan, anak memilih gambarnya. Tidak perlu bisa membaca,
 * jadi cocok untuk anak yang belum lancar huruf Arab maupun Latin.
 *
 * GAMBAR: unggahan Umi lebih dulu, lalu gambar bawaan. Gambar yang
 * gagal dimuat tidak pernah jadi soal.
 * SUARA: rekaman Umi lebih dulu, lalu rekaman bawaan, lalu suara mesin. Perangkat tanpa suara Arab
 * tidak bisa mengucapkan kata tanpa rekaman; di situ tulisan Arabnya langsung
 * ditampilkan supaya soal tetap bisa dijawab.
 */

import { kocok, kataBergambar, siapkanPilihanGambar, bintangDariNyawa } from './logika.js';
import { elemen, bilahMode, gambarNyawa, tombolDengar, ledakan, mainkan, masuk } from './umum.js';
import { kartun } from './kartun.js';
import { gambarBawaan } from './gambar-kata.js';
import { paketDasar } from './kosakata.js';

const JUMLAH_SOAL = 8;
const JUMLAH_PILIHAN = 4;
const MAKS_GAMBAR_DIMUAT = 16;
const BATAS_MUAT_MS = 8000;

/** true bila gambar bisa dimuat sebelum batas waktu. */
function bisaDimuat(url) {
  return new Promise((selesai) => {
    const img = new Image();
    const batas = setTimeout(() => selesai(false), BATAS_MUAT_MS);
    img.onload = () => { clearTimeout(batas); selesai(true); };
    img.onerror = () => { clearTimeout(batas); selesai(false); };
    img.src = url;
  });
}

/** Daftar suara perangkat sering baru terisi beberapa saat setelah halaman dibuka. */
export function adaSuaraArab() {
  const mesin = window.speechSynthesis;
  if (!mesin) return Promise.resolve(false);
  const cek = () => mesin.getVoices().some((v) => v.lang.toLowerCase().startsWith('ar'));
  if (mesin.getVoices().length) return Promise.resolve(cek());
  return new Promise((selesai) => {
    const batas = setTimeout(() => selesai(cek()), 1000);
    mesin.addEventListener('voiceschanged', () => { clearTimeout(batas); selesai(cek()); }, { once: true });
  });
}

export async function siapkanKata(kata) {
  const calon = kocok(kata.filter((k) => k.gambarUrl)).slice(0, MAKS_GAMBAR_DIMUAT);
  const hasil = await Promise.all(calon.map((k) => bisaDimuat(k.gambarUrl)));
  const termuat = new Set(calon.filter((_, i) => hasil[i]).map((k) => k.id));
  const siap = kata.map((k) => (termuat.has(k.id) ? k : { ...k, gambarUrl: null }));
  return kataBergambar(siap, paketDasar(), JUMLAH_PILIHAN, gambarBawaan);
}

export function gambarUntuk(k) {
  if (k.gambarUrl) return elemen('img', { kelas: 'pg-gambar-isi', atribut: { src: k.gambarUrl, alt: '' } });
  return kartun(gambarBawaan(k), 'pg-gambar-isi');
}

export function mulaiDengar({ kata, pilih, poin, nyawaAwal, wadah, karakter, suara, selesai, keluar }) {
  let urutan = [];
  let semua = [];
  let suaraArab = false;
  let nomor = 0;
  let nyawa = nyawaAwal;
  let berhenti = false;
  let kunci = true;
  let salahDiSoal = false;
  const ringkas = [];

  const { bilah, info, nyawa: wadahNyawa } = bilahMode({ judul: 'Dengar & Pilih Gambar', onKeluar: keluar, poin });
  const petunjuk = elemen('p', { teks: 'Menyiapkan gambar…' });
  const tulisan = elemen('span', { kelas: 'pg-gambar-arab', atribut: { lang: 'ar', dir: 'rtl' } });
  const arti = elemen('span', { kelas: 'pg-gambar-arti' });
  const tokoh = kartun(karakter, 'pg-tokoh');
  const sapa = elemen('div', { kelas: 'pg-sapa pg-gambar-sapa' }, [
    tokoh,
    elemen('div', { kelas: 'pg-gelembung' }, [petunjuk, elemen('p', { kelas: 'pg-gambar-jawaban' }, [tulisan, arti])]),
  ]);
  const dengar = tombolDengar(() => ucapkan(), 'Dengar lagi');
  const lihat = elemen('button', { kelas: 'pg-btn pg-btn--kecil', atribut: { type: 'button' } }, ['Lihat tulisan']);
  // Menggantikan "Lihat tulisan" setelah terjawab: selalu terlihat, tanpa menggulir.
  const lanjut = elemen('button', { kelas: 'pg-btn pg-btn--kecil pg-btn--utama', atribut: { type: 'button' } }, ['Lanjut']);
  const aksi = elemen('div', { kelas: 'pg-aksi pg-aksi--tengah pg-gambar-aksi' }, [dengar, lihat, lanjut]);
  const pilihan = elemen('div', { kelas: 'pg-gambar-grid', atribut: { role: 'group', 'aria-label': 'Pilih gambar yang benar' } });
  const contoh = elemen('p', { kelas: 'pg-catatan is-dasar', teks: 'Sebagian kata adalah kata contoh, karena mufrodat bergambar di pelajaran ini belum cukup.' });
  [aksi, lanjut, contoh].forEach((e) => { e.hidden = true; });
  wadah.replaceChildren(bilah, sapa, aksi, pilihan, contoh);

  const soalKini = () => urutan[nomor];
  function ucapkan() {
    if (!berhenti && soalKini()) suara.ucap(soalKini());
  }

  function tampilkanTulisan() {
    tulisan.textContent = soalKini().arab;
    lihat.disabled = true;
  }
  lihat.addEventListener('click', tampilkanTulisan);

  function perbaruiAtas() {
    info.textContent = `Kata ${nomor + 1}/${urutan.length}`;
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
  }

  function muatSoal() {
    const k = soalKini();
    poin.mulaiSoal();
    kunci = false;
    salahDiSoal = false;
    tulisan.textContent = '';
    arti.textContent = '';
    lihat.disabled = false;
    lihat.hidden = false;
    lanjut.hidden = true;
    petunjuk.textContent = 'Dengarkan, lalu pilih gambarnya!';
    if (!k.audioUrl && !suaraArab) {
      petunjuk.textContent = 'Baca katanya, lalu pilih gambarnya!';
      tampilkanTulisan();
    }
    pilihan.replaceChildren(...siapkanPilihanGambar(k, semua, JUMLAH_PILIHAN).map((p) => {
      const b = elemen('button', { kelas: 'pg-gambar', atribut: { type: 'button', 'aria-label': p.arti } }, [gambarUntuk(p)]);
      b.addEventListener('click', () => jawab(p, b));
      return b;
    }));
    masuk(pilihan.children);
    perbaruiAtas();
    ucapkan();
  }

  function tutupSoal(benar) {
    const k = soalKini();
    kunci = true;
    ringkas.push({ kata: k, benar });
    pilihan.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (b.getAttribute('aria-label') === k.arti) b.classList.add('benar');
    });
    tampilkanTulisan();
    arti.textContent = k.arti;
    lanjut.textContent = nyawa <= 0 || nomor === urutan.length - 1 ? 'Selesai' : 'Lanjut';
    lihat.hidden = true;
    lanjut.hidden = false;
    lanjut.focus({ preventScroll: true });
  }

  function jawab(p, b) {
    if (kunci || berhenti) return;
    if (p.id === soalKini().id) {
      petunjuk.textContent = salahDiSoal ? 'Nah, ini dia!' : 'Benar! Hebat!';
      suara.nada(880, 0.2, 0.08);
      ledakan(b);
      poin.benar(b, !salahDiSoal);
      mainkan(tokoh, 'is-lompat');
      tutupSoal(!salahDiSoal);
      ucapkan();
      return;
    }
    b.disabled = true;
    b.classList.add('salah');
    salahDiSoal = true;
    poin.salah();
    nyawa--;
    suara.nada(250, 0.18, 0.06);
    perbaruiAtas();
    if (nyawa <= 0) {
      petunjuk.textContent = 'Ini gambar yang benar.';
      tutupSoal(false);
      return;
    }
    petunjuk.textContent = 'Belum tepat. Dengarkan lagi, ya!';
    ucapkan();
  }

  lanjut.addEventListener('click', () => {
    if (berhenti) return;
    if (nyawa > 0 && nomor < urutan.length - 1) {
      nomor++;
      muatSoal();
      return;
    }
    berhenti = true;
    selesai({
      bintang: bintangDariNyawa(nyawa, nyawaAwal),
      ringkas,
      catatan: nyawa <= 0 ? 'Nyawa habis. Coba lagi, ya!' : `Sisa nyawa ${nyawa} dari ${nyawaAwal}.`,
    });
  });

  Promise.all([siapkanKata(kata), adaSuaraArab()]).then(([hasil, ada]) => {
    if (berhenti) return;
    semua = hasil.kata;
    suaraArab = ada;
    urutan = pilih(semua, JUMLAH_SOAL);
    aksi.hidden = false;
    contoh.hidden = !hasil.contoh;
    muatSoal();
  });

  return { hentikan() { berhenti = true; } };
}
