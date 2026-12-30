/**
 * Mode HURUF ACAK
 *
 * Sebuah kata tampil dengan hurufnya tertukar tempat; anak membetulkannya
 * dengan menukar dua huruf. Kata di atasnya ikut berubah dalam bentuk
 * BERSAMBUNG, jadi anak melihat huruf Arab berubah rupa menurut tempatnya.
 *
 * Tidak ada nyawa: menukar huruf adalah cara mencoba, bukan kesalahan. Poin
 * penuh diberikan bila tukarannya tidak lebih banyak dari yang diperlukan
 * (ditambah satu) dan tidak memakai bantuan.
 */

import { bisaDisusun, hurufDasar, siapkanAcak, tukarHuruf, acakBeres, bantuHuruf, bintangDariBersih } from './logika.js';
import { elemen, bilahMode, tombolDengar, ledakan, mainkan, masuk, mukaKata } from './umum.js';

const JUMLAH_SOAL = 6;

export function mulaiAcak({ kata, pilih, poin, wadah, suara, selesai, keluar }) {
  // Kata dua huruf terjawab dengan sekali tukar; dipakai hanya bila kata lain kurang.
  const bisa = kata.filter((k) => bisaDisusun(k));
  const panjang = bisa.filter((k) => hurufDasar(k.arab).length > 2);
  const layak = panjang.length >= 3 ? panjang : bisa;
  const soalSemua = pilih(layak, layak.length).map((k) => siapkanAcak(k)).filter(Boolean).slice(0, JUMLAH_SOAL);
  let nomor = 0;
  let susunan = [];
  let tukaran = 0;
  let dibantu = false;
  let dipilih = null;
  let kunci = false;
  let berhenti = false;
  const ringkas = [];

  const { bilah, info } = bilahMode({ judul: 'Huruf Acak', onKeluar: keluar, poin, denganNyawa: false });
  const muka = elemen('div', { kelas: 'pg-acak-muka' });
  const arti = elemen('p', { kelas: 'pg-arti' });
  const perintah = elemen('p', { kelas: 'pg-petunjuk', atribut: { role: 'status' } });
  const sambungan = elemen('p', { kelas: 'pg-acak-kata', atribut: { lang: 'ar', dir: 'rtl' } });
  const ubin = elemen('div', { kelas: 'pg-ubin-wadah pg-acak-ubin', atribut: { dir: 'rtl' } });
  const dengar = tombolDengar(() => suara.ucap(soalSemua[nomor].kata), 'Dengarkan kata');
  const bantu = elemen('button', { kelas: 'pg-btn pg-btn--kecil', atribut: { type: 'button' } }, ['Bantu satu huruf']);
  const lanjut = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } }, ['Lanjut']);
  wadah.replaceChildren(
    bilah,
    elemen('div', { kelas: 'pg-susun-atas' }, [muka, elemen('div', {}, [arti, perintah])]),
    sambungan, ubin,
    elemen('div', { kelas: 'pg-aksi pg-aksi--tengah' }, [dengar, bantu, lanjut]),
  );

  function gambar(baru = []) {
    const s = soalSemua[nomor];
    const beres = acakBeres(s, susunan);
    sambungan.textContent = beres ? s.kata.arab : susunan.join('');
    sambungan.classList.toggle('is-benar', beres);
    ubin.replaceChildren(...susunan.map((h, i) => {
      const b = elemen('button', {
        kelas: `pg-ubin${beres ? ' is-benar' : ''}`,
        teks: h,
        atribut: { type: 'button', lang: 'ar', 'aria-label': `Huruf ke-${i + 1}: ${h}`, 'aria-pressed': String(dipilih === i) },
      });
      b.disabled = kunci;
      b.addEventListener('click', () => tekan(i));
      return b;
    }));
    if (baru.length) masuk(baru.map((i) => ubin.children[i]), { jarak: 0 });
  }

  function tekan(i) {
    if (kunci || berhenti) return;
    if (dipilih === null || dipilih === i) {
      dipilih = dipilih === i ? null : i;
      suara.nada(520, 0.07, 0.05);
      gambar();
      ubin.children[i].focus({ preventScroll: true });
      return;
    }
    const pasangan = [dipilih, i];
    susunan = tukarHuruf(susunan, ...pasangan);
    dipilih = null;
    tukaran++;
    suara.nada(620, 0.1, 0.06);
    periksa(pasangan);
  }

  bantu.addEventListener('click', () => {
    if (kunci || berhenti) return;
    const hasil = bantuHuruf(soalSemua[nomor], susunan);
    susunan = hasil.susunan;
    dibantu = true;
    dipilih = null;
    periksa(hasil.tertukar);
  });

  function periksa(baru) {
    const s = soalSemua[nomor];
    if (!acakBeres(s, susunan)) {
      perintah.textContent = 'Belum pas. Tukar lagi dua huruf!';
      gambar(baru);
      return;
    }
    kunci = true;
    const bersih = !dibantu && tukaran <= s.tukar + 1;
    ringkas.push({ kata: s.kata, benar: bersih });
    perintah.textContent = 'Nah, sudah benar!';
    gambar(baru);
    mainkan(sambungan, 'pg-acak-lompat');
    ledakan(sambungan);
    poin.benar(sambungan, bersih);
    suara.nada(880, 0.2, 0.08);
    suara.ucap(s.kata);
    bantu.hidden = true;
    lanjut.textContent = nomor === soalSemua.length - 1 ? 'Selesai' : 'Lanjut';
    lanjut.hidden = false;
    lanjut.focus({ preventScroll: true });
  }

  function muatSoal() {
    const s = soalSemua[nomor];
    poin.mulaiSoal();
    susunan = s.susunan;
    tukaran = 0;
    dibantu = false;
    dipilih = null;
    kunci = false;
    info.textContent = `Kata ${nomor + 1}/${soalSemua.length}`;
    muka.replaceChildren(mukaKata(s.kata));
    arti.textContent = s.kata.arti;
    perintah.textContent = 'Hurufnya tertukar! Tekan dua huruf untuk menukarnya.';
    bantu.hidden = false;
    lanjut.hidden = true;
    gambar();
    masuk(ubin.children);
    suara.ucap(s.kata);
  }

  lanjut.addEventListener('click', () => {
    if (berhenti) return;
    if (nomor < soalSemua.length - 1) { nomor++; muatSoal(); return; }
    berhenti = true;
    const bersih = ringkas.filter((r) => r.benar).length;
    selesai({
      bintang: bintangDariBersih(bersih, ringkas.length),
      ringkas,
      catatan: `${bersih} dari ${ringkas.length} kata dibetulkan tanpa bantuan.`,
    });
  });

  muatSoal();
  return { hentikan() { berhenti = true; } };
}
