/**
 * Mode — BALON KATA
 *
 * Kata Arab berbunyi, empat balon bergambar naik, anak memecahkan balon yang
 * benar sebelum terbang lewat. Melatih mengenali kata dengan cepat, setelah
 * dikenal lewat Latihan Hari Ini.
 *
 * Balonnya tombol biasa (bukan kanvas), jadi keyboard dan pembaca layar tetap
 * bisa memakainya. Bila perangkat meminta gerakan dikurangi, balon diam dan
 * tidak ada batas waktu.
 */

import { siapkanPilihanGambar, bintangDariNyawa } from './logika.js';
import { elemen, bilahMode, gambarNyawa, tombolDengar, ledakan, mukaKata } from './umum.js';
import { adaSuaraArab } from './mode-dengar.js';

const JUMLAH_SOAL = 8;
const JUMLAH_BALON = 4;
const JEDA_LANJUT = 1900;
/** Detik dari bawah sampai lewat atas: makin lama makin cepat, tetap terkejar anak kecil. */
const lamaNaik = (nomor) => Math.max(7, 11 - nomor * 0.6);

export function mulaiBalon({ kata, pilih, poin, nyawaAwal, wadah, suara, selesai, keluar }) {
  const urutan = pilih(kata, JUMLAH_SOAL);
  const diam = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let nomor = 0;
  let nyawa = nyawaAwal;
  let balon = [];
  let maju = 0;
  let kunci = true;
  let salahDiSoal = false;
  let berhenti = false;
  let suaraArab = false;
  let bingkai = 0;
  let terakhir = 0;
  let pewaktu = 0;
  const ringkas = [];

  const { bilah, info, nyawa: wadahNyawa } = bilahMode({ judul: 'Balon Kata', onKeluar: keluar, poin });
  const pesan = elemen('p', { kelas: 'pg-balon-pesan', atribut: { role: 'status' } });
  const langit = elemen('div', { kelas: 'pg-langit', atribut: { role: 'group', 'aria-label': 'Pecahkan balon yang benar' } });
  const dengar = tombolDengar(() => ucapkan(), 'Dengar lagi');
  wadah.replaceChildren(bilah, pesan, langit, elemen('div', { kelas: 'pg-aksi pg-aksi--tengah' }, [dengar]));

  function ucapkan() { if (!berhenti) suara.ucap(urutan[nomor]); }
  const tulisan = (k) => elemen('span', { kelas: 'pg-gambar-arab', teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } });

  function muatSoal() {
    const k = urutan[nomor];
    poin.mulaiSoal();
    kunci = false;
    salahDiSoal = false;
    maju = 0.12; // balon langsung terlihat, tidak menunggu dari bawah layar
    info.textContent = `Kata ${nomor + 1}/${urutan.length}`;
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
    const baca = !k.audioUrl && !suaraArab;
    pesan.replaceChildren(baca ? 'Baca, lalu pecahkan balonnya!' : 'Dengarkan, lalu pecahkan balonnya!', ...(baca ? [tulisan(k)] : []));
    balon = siapkanPilihanGambar(k, kata, JUMLAH_BALON).map((p, i) => {
      const el = elemen('button', { kelas: `pg-balon pg-balon-${(i + nomor) % 4}`, atribut: { type: 'button', 'aria-label': p.arti } },
        [elemen('span', { kelas: 'pg-balon-isi' }, [mukaKata(p)])]);
      el.style.left = `${(i + 0.5) * (100 / JUMLAH_BALON)}%`;
      const b = { el, kata: p, telat: [0, 0.1, 0.04, 0.14][(i + nomor) % 4], ayun: i * 1.7, pecah: false };
      el.addEventListener('click', () => pecahkan(b));
      return b;
    });
    langit.replaceChildren(...balon.map((b) => b.el));
    letakkan();
    ucapkan();
  }

  function letakkan() {
    const tinggi = langit.clientHeight;
    for (const b of balon) {
      if (b.pecah) continue;
      const t = diam ? 0.5 : maju - b.telat;
      const tb = b.el.offsetHeight;
      const y = tinggi - (tinggi + tb) * t;
      b.el.style.transform = `translate(-50%, ${y.toFixed(1)}px) rotate(${(diam ? 0 : Math.sin(maju * 14 + b.ayun) * 4).toFixed(2)}deg)`;
    }
  }

  function detak(kini) {
    if (berhenti) return;
    const dt = Math.min(0.05, (kini - terakhir) / 1000 || 0); // tab yang kembali dibuka tidak membuat balon melompat
    terakhir = kini;
    if (!diam) {
      // Setelah terjawab, balon yang tersisa melesat pergi, tidak membeku di tempat.
      maju += kunci ? dt * 0.55 : dt / lamaNaik(nomor);
      letakkan();
    }
    if (!kunci && !diam) {
      const target = balon.find((b) => b.kata.id === urutan[nomor].id);
      if (maju - target.telat >= 1) {
        nyawa--;
        poin.salah();
        suara.nada(180, 0.3, 0.07);
        tutupSoal(false, 'Yah, balonnya terbang!');
      }
    }
    bingkai = requestAnimationFrame(detak);
  }

  function pecahkan(b) {
    if (kunci || berhenti || b.pecah) return;
    b.pecah = true;
    b.el.disabled = true;
    ledakan(b.el, b.kata.id === urutan[nomor].id ? 14 : 5);
    if (b.kata.id === urutan[nomor].id) {
      poin.benar(b.el, !salahDiSoal);
      b.el.classList.add('is-pecah');
      suara.nada(880, 0.2, 0.08);
      tutupSoal(!salahDiSoal, salahDiSoal ? 'Nah, itu dia!' : 'Dor! Benar!');
      return;
    }
    b.el.classList.add('is-salah');
    salahDiSoal = true;
    poin.salah();
    nyawa--;
    suara.nada(250, 0.18, 0.06);
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
    if (nyawa <= 0) tutupSoal(false, 'Belum tepat.');
    else {
      pesan.replaceChildren(`Itu "${b.kata.arti}". Dengarkan lagi, ya!`);
      ucapkan();
    }
  }

  function tutupSoal(benar, teks) {
    const k = urutan[nomor];
    kunci = true;
    ringkas.push({ kata: k, benar });
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
    balon.forEach((b) => { b.el.disabled = true; });
    pesan.replaceChildren(teks, tulisan(k), elemen('span', { kelas: 'pg-gambar-arti', teks: k.arti }));
    ucapkan();
    pewaktu = setTimeout(() => {
      if (berhenti) return;
      if (nyawa > 0 && nomor < urutan.length - 1) {
        nomor++;
        muatSoal();
        return;
      }
      hentikan();
      selesai({
        bintang: bintangDariNyawa(nyawa, nyawaAwal),
        ringkas,
        catatan: nyawa <= 0 ? 'Nyawa habis. Coba lagi, ya!' : `Sisa nyawa ${nyawa} dari ${nyawaAwal}.`,
      });
    }, JEDA_LANJUT);
  }

  function hentikan() {
    berhenti = true;
    cancelAnimationFrame(bingkai);
    clearTimeout(pewaktu);
  }

  adaSuaraArab().then((ada) => {
    if (berhenti) return;
    suaraArab = ada;
    muatSoal();
    terakhir = performance.now();
    bingkai = requestAnimationFrame(detak);
  });
  return { hentikan };
}
