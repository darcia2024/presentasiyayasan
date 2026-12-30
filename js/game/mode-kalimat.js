/**
 * Mode SUSUN KALIMAT
 *
 * Arti kalimat tampil; anak menyusun kata-kata Arab jadi kalimat utuh, dari
 * kanan ke kiri. Ada satu kata pengecoh. Semua urutan yang sah diterima
 * (lihat kalimat.js). Kalimat utuh diucapkan setelah tersusun, supaya
 * jawabannya tidak terdengar lebih dulu.
 */

import { siapkanKalimat, kataKalimatBenar, bintangDariNyawa } from './logika.js';
import { daftarKalimat, kalimatPelajaran } from './kalimat.js';
import { elemen, bilahMode, gambarNyawa, tombolDengar, ledakan, mainkan, masuk } from './umum.js';
import { kartun } from './kartun.js';

const JUMLAH_SOAL = 5;
const MINIMAL_SOAL = 3;

/** Kalimat dari Studio dulu; contoh bawaan hanya menambal bila belum sampai tiga. */
function pilihSoal(kata, pilih) {
  const umi = pilih(kalimatPelajaran(kata), JUMLAH_SOAL).slice(0, JUMLAH_SOAL);
  if (umi.length >= MINIMAL_SOAL) return umi;
  return [...umi, ...pilih(daftarKalimat(), JUMLAH_SOAL - umi.length).slice(0, JUMLAH_SOAL - umi.length)];
}

export function mulaiKalimat({ kata, pilih, poin, nyawaAwal, wadah, karakter, suara, selesai, keluar }) {
  const soalSemua = pilihSoal(kata, pilih).map((k) => siapkanKalimat(k));
  let nomor = 0;
  let nyawa = nyawaAwal;
  let tersusun = [];
  let salahDiSoal = false;
  let kunci = false;
  let berhenti = false;
  const ringkas = [];

  const { bilah, info, nyawa: wadahNyawa } = bilahMode({ judul: 'Susun Kalimat', onKeluar: keluar, poin });
  const tokoh = kartun(karakter, 'pg-tokoh');
  const arti = elemen('p', { kelas: 'pg-arti' });
  const petunjuk = elemen('p', { kelas: 'pg-petunjuk', atribut: { role: 'status' } });
  const jalur = elemen('div', { kelas: 'pg-kalimat-jalur', atribut: { dir: 'rtl', lang: 'ar', 'aria-label': 'Kalimat yang sedang disusun' } });
  const ubin = elemen('div', { kelas: 'pg-ubin-wadah', atribut: { dir: 'rtl' } });
  const dengar = tombolDengar(() => suara.ucap(soalSemua[nomor].kalimat), 'Dengar kalimatnya');
  const lanjut = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } }, ['Lanjut']);
  const catatan = elemen('p', { kelas: 'pg-catatan is-dasar', teks: 'Kalimat contoh dari kosakata dasar, bukan dari pelajaranmu.' });
  wadah.replaceChildren(
    bilah,
    elemen('div', { kelas: 'pg-susun-atas' }, [tokoh, elemen('div', {}, [elemen('p', { kelas: 'pg-petunjuk', teks: 'Susun kalimat Arabnya:' }), arti])]),
    jalur, petunjuk, ubin,
    elemen('div', { kelas: 'pg-aksi pg-aksi--tengah' }, [dengar, lanjut]),
    catatan,
  );

  function perbarui() {
    info.textContent = `Kalimat ${nomor + 1}/${soalSemua.length}`;
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
  }

  function muatSoal() {
    const s = soalSemua[nomor];
    poin.mulaiSoal();
    tersusun = [];
    salahDiSoal = false;
    kunci = false;
    arti.textContent = s.kalimat.arti;
    petunjuk.textContent = s.kalimat.kecoh ? 'Mulai dari kanan. Satu kata tidak dipakai!' : 'Mulai dari kanan.';
    catatan.hidden = !s.kalimat.contohBawaan;
    jalur.classList.remove('selesai');
    jalur.replaceChildren(...s.kalimat.kata.map(() => elemen('span', { kelas: 'pg-kalimat-slot' })));
    ubin.replaceChildren(...s.ubin.map((u) => {
      const b = elemen('button', { kelas: 'pg-ubin pg-ubin--kata', teks: u.teks, atribut: { type: 'button', lang: 'ar' } });
      b.addEventListener('click', () => tekan(u, b));
      return b;
    }));
    dengar.hidden = true;
    lanjut.hidden = true;
    masuk(ubin.children);
    perbarui();
  }

  function tekan(u, b) {
    if (kunci || berhenti || b.disabled) return;
    const s = soalSemua[nomor];
    if (!kataKalimatBenar(s, tersusun, u)) {
      mainkan(b, 'salah');
      setTimeout(() => b.classList.remove('salah'), 400);
      salahDiSoal = true;
      poin.salah();
      nyawa--;
      suara.nada(250, 0.18, 0.06);
      petunjuk.textContent = 'Bukan yang itu. Coba kata lain!';
      perbarui();
      if (nyawa <= 0) { kunci = true; setTimeout(akhir, 700); }
      return;
    }
    b.disabled = true;
    b.classList.add('terpakai');
    const slot = jalur.children[tersusun.length];
    slot.textContent = u.teks;
    slot.classList.add('isi');
    tersusun.push(u.urut);
    suara.nada(520 + tersusun.length * 90, 0.1, 0.06);
    if (tersusun.length < s.kalimat.kata.length) { petunjuk.textContent = 'Bagus! Lanjut kata berikutnya.'; return; }
    kunci = true;
    ringkas.push({ kata: s.kalimat, benar: !salahDiSoal });
    jalur.classList.add('selesai');
    petunjuk.textContent = s.kalimat.latin || 'Benar! Ayo baca bersama.';
    ubin.querySelectorAll('button').forEach((x) => { x.disabled = true; x.classList.add('terpakai'); });
    ledakan(jalur);
    poin.benar(jalur, !salahDiSoal);
    mainkan(tokoh, 'is-lompat');
    suara.ucap(s.kalimat);
    dengar.hidden = false;
    lanjut.textContent = nomor === soalSemua.length - 1 ? 'Selesai' : 'Lanjut';
    lanjut.hidden = false;
    lanjut.focus({ preventScroll: true });
  }

  lanjut.addEventListener('click', () => {
    if (berhenti) return;
    if (nomor >= soalSemua.length - 1) akhir();
    else { nomor++; muatSoal(); }
  });

  function akhir() {
    if (berhenti) return;
    berhenti = true;
    if (nyawa <= 0) ringkas.push({ kata: soalSemua[nomor].kalimat, benar: false });
    selesai({
      bintang: bintangDariNyawa(nyawa, nyawaAwal),
      ringkas,
      catatan: nyawa <= 0 ? 'Nyawa habis. Coba lagi, ya!' : `Sisa nyawa ${nyawa} dari ${nyawaAwal}.`,
    });
  }

  muatSoal();
  return { hentikan() { berhenti = true; } };
}
