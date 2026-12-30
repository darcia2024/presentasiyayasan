/**
 * Mode 3 — HUJAN BLOK
 *
 * Blok bertuliskan kata Arab jatuh dari langit ke arah kampung. Pilih arti
 * yang benar sebelum blok mendarat; jawaban benar membuat tokoh melempar
 * bintang dan blok pecah berhamburan. Terinspirasi Quizlet Gravity, dengan
 * satu blok sekali jatuh dan pilihan ganda (bukan mengetik) supaya cocok
 * untuk anak SD. Kecepatan naik pelan-pelan; blok yang mendarat mengurangi
 * satu nyawa.
 */

import { warnaTurunan } from './warna.js';
import { siapkanPilihan, kecepatanJatuh, bintangDariNyawa } from './logika.js';
import { elemen, bilahMode, gambarNyawa, tombolDengar, masuk } from './umum.js';
import { citra } from './kartun.js';

const LEBAR = 360;
const TINGGI = 460;
const TANAH = 64; // tinggi lajur tanah di bawah
const UKURAN_BLOK = 86;
const JUMLAH_SOAL = 10;
/** Kanvas digambar lebih rapat dari ukuran tampilnya, supaya garis dan huruf Arab tajam. */
const TAJAM = 2;
const TINTA = '#231c17';
const WARNA = ['#ffd34d', '#8dbdf7', '#ffab90', '#a5e08d'];

export function mulaiHujan({ kata, pilih, poin, nyawaAwal, wadah, karakter, suara, selesai, keluar }) {
  const urutan = pilih(kata, JUMLAH_SOAL);
  let nomor = -1;
  let nyawa = nyawaAwal;
  let berhenti = false;
  let soal = null;
  let blok = null;
  let panah = null;
  let serpih = [];
  let retak = 0;
  let terakhir = 0;
  let rAF = 0;
  const ringkas = [];
  /** Hasil pertama sebuah kata yang dihitung: salah lalu benar tetap tercatat salah. */
  const catat = (k, benar) => { if (!ringkas.some((r) => r.kata === k)) ringkas.push({ kata: k, benar }); };

  const { bilah, info, nyawa: wadahNyawa } = bilahMode({ judul: 'Hujan Blok', onKeluar: keluar, poin });
  const kanvas = elemen('canvas', { kelas: 'pg-hujan-kanvas', atribut: { width: String(LEBAR * TAJAM), height: String(TINGGI * TAJAM), 'aria-label': 'Blok kata yang sedang jatuh' } });
  const ctx = kanvas.getContext('2d');
  ctx.scale(TAJAM, TAJAM);
  const gambarTokoh = citra(karakter, 'sorak');
  const gambarBintang = citra('bintang');
  const lukis = (img, x, y, l, t) => { if (img.complete && img.naturalWidth) ctx.drawImage(img, x, y, l, t); };
  const bayangan = (x, y, rx, ry, pekat = 0.2) => {
    ctx.fillStyle = `rgba(35,28,23,${pekat})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const kotak = (x, y, l, t, r, warna) => {
    ctx.fillStyle = 'rgba(35,28,23,.2)';
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 8, l, t, r);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x, y, l, t, r);
    const nada = warnaTurunan(warna);
    const g = ctx.createRadialGradient(x + l * 0.36, y + t * 0.3, 0, x + l * 0.36, y + t * 0.3, l * 0.78);
    [[0.2, nada.terang], [0.34, warna], [0.62, warna], [0.74, nada.gelap]].forEach(([p, w]) => g.addColorStop(p, w));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
  };
  const pilihan = elemen('div', { kelas: 'pg-pilihan', atribut: { role: 'group', 'aria-label': 'Pilih arti yang benar' } });
  const dengar = tombolDengar(() => soal && suara.ucap(soal.kata), 'Dengarkan kata');
  wadah.replaceChildren(bilah, kanvas, dengar, pilihan);

  const awan = Array.from({ length: 4 }, (_, i) => ({ x: i * 110 + 20, y: 30 + (i % 2) * 42, v: 4 + i }));

  function perbaruiAtas() {
    info.textContent = `Kata ${Math.min(nomor + 1, urutan.length)}/${urutan.length}`;
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
  }

  function soalBaru() {
    nomor++;
    if (nomor >= urutan.length) {
      akhir();
      return;
    }
    poin.mulaiSoal();
    soal = siapkanPilihan(urutan[nomor], kata, 3);
    blok = {
      x: 30 + Math.random() * (LEBAR - UKURAN_BLOK - 60),
      y: -UKURAN_BLOK,
      umur: 0,
      v: kecepatanJatuh(nomor),
      kata: soal.kata,
      warna: WARNA[nomor % WARNA.length],
    };
    pilihan.replaceChildren();
    soal.pilihan.forEach((teks) => {
      const b = elemen('button', { kelas: 'pg-pilih', teks, atribut: { type: 'button' } });
      b.addEventListener('click', () => jawab(teks, b));
      pilihan.appendChild(b);
    });
    masuk(pilihan.children);
    perbaruiAtas();
  }

  function pecah(x, y, warna) {
    for (let i = 0; i < 14; i++) {
      serpih.push({
        x, y,
        vx: (Math.random() - 0.5) * 220,
        vy: -Math.random() * 200 - 40,
        t: 0.7 + Math.random() * 0.4,
        w: 6 + Math.random() * 8,
        warna,
      });
    }
  }

  function jawab(teks, tombol) {
    if (!blok || berhenti || panah) return;
    if (teks === soal.benar) {
      pilihan.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      tombol.classList.add('benar');
      poin.benar(tombol, !ringkas.some((r) => r.kata === soal.kata));
      panah = { x: 56, y: TINGGI - TANAH - 40, tujuanX: blok.x + UKURAN_BLOK / 2, tujuanY: blok.y + UKURAN_BLOK / 2 };
      suara.nada(660, 0.1, 0.07);
      catat(soal.kata, true);
      return;
    }
    tombol.disabled = true;
    tombol.classList.add('salah');
    suara.nada(250, 0.18, 0.06);
    catat(soal.kata, false);
    poin.salah();
    kehilanganNyawa();
  }

  function kehilanganNyawa() {
    nyawa--;
    perbaruiAtas();
    if (nyawa <= 0) setTimeout(akhir, 500);
  }

  function mendarat() {
    suara.nada(180, 0.25, 0.07);
    retak = 0.5;
    poin.salah();
    catat(soal.kata, false);
    pecah(blok.x + UKURAN_BLOK / 2, TINGGI - TANAH, blok.warna);
    blok = null;
    nyawa--;
    perbaruiAtas();
    if (nyawa <= 0) {
      setTimeout(akhir, 500);
      return;
    }
    setTimeout(() => !berhenti && soalBaru(), 700);
  }

  function perbarui(dt) {
    awan.forEach((a) => { a.x = (a.x + a.v * dt) % (LEBAR + 80); });
    serpih = serpih.filter((s) => (s.t -= dt) > 0);
    serpih.forEach((s) => { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 520 * dt; });
    if (retak > 0) retak -= dt;

    if (panah) {
      const dx = panah.tujuanX - panah.x;
      const dy = panah.tujuanY - panah.y;
      const jarak = Math.hypot(dx, dy);
      const langkah = 900 * dt;
      if (jarak <= langkah) {
        pecah(panah.tujuanX, panah.tujuanY, blok.warna);
        suara.nada(880, 0.18, 0.08);
        suara.ucap(blok.kata);
        panah = null;
        blok = null;
        setTimeout(() => !berhenti && soalBaru(), 900);
        return;
      }
      panah.x += (dx / jarak) * langkah;
      panah.y += (dy / jarak) * langkah;
      if (blok) blok.y += blok.v * dt * 0.2;
      return;
    }

    if (blok && nyawa > 0) {
      blok.umur += dt;
      // Masuk cepat dari atas layar, lalu melayang turun dengan kecepatan soalnya.
      blok.y += blok.y < 10 ? Math.max(blok.v, (14 - blok.y) * 5) * dt : blok.v * dt;
      if (blok.y + UKURAN_BLOK >= TINGGI - TANAH) mendarat();
    }
  }

  function gambar() {
    ctx.fillStyle = '#cfeefb';
    ctx.fillRect(0, 0, LEBAR, TINGGI);

    ctx.fillStyle = '#ffffff';
    awan.forEach((a) => {
      const x = a.x - 80;
      ctx.beginPath();
      ctx.roundRect(x, a.y, 70, 20, 10);
      ctx.roundRect(x + 14, a.y - 13, 36, 28, 14);
      ctx.fill();
    });

    // Bukit di belakang, lalu padang tempat tokoh berdiri.
    ctx.fillStyle = '#93d873';
    ctx.beginPath();
    ctx.ellipse(90, TINGGI - TANAH + 16, 150, 62, 0, 0, Math.PI * 2);
    ctx.ellipse(300, TINGGI - TANAH + 16, 130, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bdee8c';
    ctx.fillRect(0, TINGGI - TANAH, LEBAR, TANAH);
    ctx.fillStyle = TINTA;
    ctx.fillRect(0, TINGGI - TANAH, LEBAR, 4);

    lukis(gambarTokoh, 6, TINGGI - TANAH - 82, 84, 101);

    if (blok) {
      // Makin dekat ke tanah, bayangannya makin besar dan pekat.
      const dekat = Math.max(0, Math.min(1, blok.y / (TINGGI - TANAH - UKURAN_BLOK)));
      bayangan(blok.x + UKURAN_BLOK / 2, TINGGI - TANAH + 16, UKURAN_BLOK * (0.25 + dekat * 0.3), 5 + dekat * 5, 0.08 + dekat * 0.2);
      ctx.save();
      ctx.translate(blok.x + UKURAN_BLOK / 2, blok.y + UKURAN_BLOK / 2);
      ctx.rotate(Math.sin(blok.umur * 2.2) * 0.05);
      ctx.translate(-blok.x - UKURAN_BLOK / 2, -blok.y - UKURAN_BLOK / 2);
      kotak(blok.x, blok.y, UKURAN_BLOK, UKURAN_BLOK, 20, blok.warna);
      ctx.fillStyle = TINTA;
      ctx.font = '700 28px Amiri, "Traditional Arabic", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      ctx.fillText(blok.kata.arab, blok.x + UKURAN_BLOK / 2, blok.y + UKURAN_BLOK / 2 + 4, UKURAN_BLOK - 22);
      ctx.restore();
    }
    if (panah) {
      ctx.save();
      ctx.translate(panah.x, panah.y);
      ctx.rotate(panah.x / 40);
      lukis(gambarBintang, -18, -18, 36, 36);
      ctx.restore();
    }
    serpih.forEach((s) => {
      ctx.fillStyle = s.warna;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (s.w / 2) * Math.min(1, s.t * 3), 0, Math.PI * 2);
      ctx.fill();
    });
    if (retak > 0) {
      ctx.fillStyle = `rgba(239,75,75,${retak})`;
      ctx.fillRect(0, 0, LEBAR, TINGGI);
    }
  }

  function putaran(waktu) {
    if (berhenti) return;
    const dt = Math.min(0.05, (waktu - terakhir) / 1000 || 0);
    terakhir = waktu;
    perbarui(dt);
    gambar();
    rAF = requestAnimationFrame(putaran);
  }

  function akhir() {
    if (berhenti) return;
    berhenti = true;
    cancelAnimationFrame(rAF);
    const bintang = bintangDariNyawa(nyawa, nyawaAwal);
    // Kata yang belum sempat muncul tidak dihitung sebagai salah.
    selesai({
      bintang,
      ringkas,
      catatan: nyawa <= 0 ? 'Nyawa habis. Coba lagi, ya!' : `Sisa nyawa ${nyawa} dari ${nyawaAwal}.`,
    });
  }

  (document.fonts?.load ? document.fonts.load('700 30px Amiri').catch(() => {}) : Promise.resolve()).then(() => {
    if (berhenti) return;
    soalBaru();
    rAF = requestAnimationFrame(putaran);
  });

  return {
    hentikan() {
      berhenti = true;
      cancelAnimationFrame(rAF);
    },
  };
}
