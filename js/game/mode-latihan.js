/**
 * Mode — LATIHAN HARI INI
 *
 * Bagian yang membuat kata menempel. Sesi pendek (lima kata, sekitar tiga
 * menit): kenalan dan tirukan, langsung ditanya, lalu ditanya lagi dari arah
 * sebaliknya. Yang salah muncul lagi beberapa langkah kemudian sampai benar.
 *
 * Tidak ada nyawa dan tidak ada waktu: salah di sini adalah bagian dari
 * belajar, bukan alasan permainan berhenti. Kata mana yang keluar dan kapan
 * diulang ditentukan ingatan.js.
 */

import { siapkanPilihanGambar } from './logika.js';
import { kunciIngatan, susunLangkah, sisipkanUlang, bintangLatihan } from './ingatan.js';
import { elemen, bilahMode, tombolDengar, ledakan, mainkan, masuk, mukaKata } from './umum.js';
import { kartun } from './kartun.js';
import { adaSuaraArab } from './mode-dengar.js';

const JUMLAH_KATA = 5;
const PUJIAN = ['Benar! Hebat!', 'Tepat sekali!', 'Mantap!', 'Kamu ingat!'];

export function mulaiLatihan({ kata, pilih, poin, ingatan, wadah, karakter, suara, selesai, keluar }) {
  const dipilih = pilih(kata, JUMLAH_KATA);
  let sisa = susunLangkah(dipilih, (k) => !(ingatan[kunciIngatan(k)]?.kotak > 0));
  let kini = null;
  let selesaiLangkah = 0;
  let suaraArab = false;
  let kunci = true;
  let berhenti = false;
  const pernahSalah = new Set();

  const { bilah, info } = bilahMode({ judul: 'Latihan Hari Ini', onKeluar: keluar, poin, denganNyawa: false });
  const isi = elemen('span', { kelas: 'pg-maju-isi' });
  const maju = elemen('div', { kelas: 'pg-maju', atribut: { 'aria-hidden': 'true' } }, [isi]);
  const tokoh = kartun(karakter, 'pg-tokoh');
  const pesan = elemen('p', { atribut: { role: 'status' } });
  const jawaban = elemen('p', { kelas: 'pg-gambar-jawaban' });
  const sapa = elemen('div', { kelas: 'pg-sapa pg-gambar-sapa' }, [tokoh, elemen('div', { kelas: 'pg-gelembung' }, [pesan, jawaban])]);
  const panggung = elemen('div', { kelas: 'pg-latih' });
  const dengar = tombolDengar(() => ucapkan(), 'Dengar lagi');
  const lanjut = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } }, ['Lanjut']);
  lanjut.addEventListener('click', () => { if (kunci && !berhenti) berikut(); });
  wadah.replaceChildren(bilah, maju, sapa, panggung, elemen('div', { kelas: 'pg-aksi pg-aksi--tengah' }, [dengar, lanjut]));

  const arab = (k, kelas) => elemen('span', { kelas, teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } });
  function ucapkan() { if (!berhenti && kini) suara.ucap(kini.kata); }

  function berikut() {
    if (!sisa.length) { tutup(); return; }
    [kini, ...sisa] = sisa;
    info.textContent = kini.jenis === 'kenal' ? 'Kata baru' : (kini.ulang ? 'Coba lagi' : 'Tebak');
    isi.style.transform = `scaleX(${selesaiLangkah / (selesaiLangkah + sisa.length + 1)})`;
    jawaban.replaceChildren();
    if (kini.jenis === 'kenal') kenalan(); else tanya();
  }

  function kenalan() {
    const k = kini.kata;
    poin.bersama();
    kunci = true;
    pesan.textContent = 'Kata baru! Dengarkan, lalu tirukan keras-keras.';
    panggung.className = 'pg-latih pg-latih--kenal';
    panggung.replaceChildren(
      elemen('div', { kelas: 'pg-latih-muka' }, [mukaKata(k)]),
      elemen('div', { kelas: 'pg-latih-teks' }, [
        arab(k, 'pg-latih-arab'),
        k.latin ? elemen('span', { kelas: 'pg-latih-latin', teks: k.latin }) : null,
        elemen('span', { kelas: 'pg-latih-arti', teks: k.arti }),
      ].filter(Boolean)),
    );
    dengar.hidden = false;
    lanjut.textContent = poin.bergilir ? 'Sudah ditirukan' : 'Sudah kutirukan';
    lanjut.hidden = false;
    ucapkan();
  }

  function tanya() {
    const k = kini.kata;
    const tulis = kini.jenis === 'tulis';
    poin.mulaiSoal();
    kunci = false;
    lanjut.hidden = true;
    // Gambar ke tulisan: tombol dengar disembunyikan, karena bunyinya adalah jawabannya.
    dengar.hidden = tulis;
    pesan.textContent = tulis ? 'Mana tulisan Arabnya?' : 'Dengarkan! Yang mana?';
    if (!tulis && !k.audioUrl && !suaraArab) {
      pesan.textContent = 'Baca katanya! Yang mana?';
      jawaban.replaceChildren(arab(k, 'pg-gambar-arab'));
    }
    const opsi = siapkanPilihanGambar(k, kata, tulis ? 3 : 4).map((p) => {
      const b = elemen('button', { kelas: tulis ? 'pg-pilih pg-pilih--arab' : 'pg-gambar', atribut: { type: 'button' } },
        [tulis ? arab(p, '') : mukaKata(p)]);
      if (!tulis) b.setAttribute('aria-label', p.arti);
      b.dataset.benar = p.id === k.id ? '1' : '';
      b.addEventListener('click', () => jawab(p, b));
      return b;
    });
    panggung.className = 'pg-latih';
    panggung.replaceChildren(...(tulis
      ? [elemen('div', { kelas: 'pg-latih-muka' }, [mukaKata(k)]), elemen('div', { kelas: 'pg-pilihan' }, opsi)]
      : [elemen('div', { kelas: 'pg-gambar-grid' }, opsi)]));
    masuk(opsi);
    if (!tulis) ucapkan();
  }

  function jawab(p, b) {
    if (kunci || berhenti) return;
    kunci = true;
    const k = kini.kata;
    const benar = p.id === k.id;
    panggung.querySelectorAll('button').forEach((x) => {
      x.disabled = true;
      if (x.dataset.benar) x.classList.add('benar');
    });
    jawaban.replaceChildren(arab(k, 'pg-gambar-arab'), elemen('span', { kelas: 'pg-gambar-arti', teks: k.arti }));
    selesaiLangkah++;
    if (benar) {
      pesan.textContent = PUJIAN[selesaiLangkah % PUJIAN.length];
      suara.nada(880, 0.2, 0.08);
      ledakan(b);
      // Bergiliran: yang mengulang kata ini anak lain, jadi baginya ini percobaan pertama.
      poin.benar(b, poin.bergilir || !pernahSalah.has(k.id));
      mainkan(tokoh, 'is-lompat');
    } else {
      b.classList.add('salah');
      pernahSalah.add(k.id);
      poin.salah();
      pesan.textContent = 'Belum tepat. Ini jawabannya, tirukan, ya!';
      suara.nada(250, 0.18, 0.06);
      sisa = sisipkanUlang(sisa, kini);
    }
    dengar.hidden = false;
    lanjut.textContent = sisa.length ? 'Lanjut' : 'Selesai';
    lanjut.hidden = false;
    lanjut.focus({ preventScroll: true });
    ucapkan();
  }

  function tutup() {
    berhenti = true;
    const ringkas = dipilih.map((k) => ({ kata: k, benar: !pernahSalah.has(k.id) }));
    const benar = ringkas.filter((r) => r.benar).length;
    selesai({
      bintang: bintangLatihan(benar, dipilih.length),
      ringkas,
      catatan: pernahSalah.size
        ? `${benar} dari ${dipilih.length} kata langsung benar. Yang belum akan muncul lagi di latihan berikutnya.`
        : 'Semua kata langsung benar. Kembali lagi besok supaya makin hafal!',
    });
  }

  adaSuaraArab().then((ada) => {
    if (berhenti) return;
    suaraArab = ada;
    berikut();
  });
  return { hentikan() { berhenti = true; } };
}
