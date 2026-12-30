/**
 * PERISA AZHARIYAH — Gerak bersama untuk semua permainan.
 *
 * Hanya transform dan opacity, jadi peramban tidak menghitung ulang tata letak
 * di tiap bingkai. Memakai Web Animations, bukan kelas CSS, supaya animasi
 * masuk tidak terulang saat kelas lain (salah, benar) dilepas. Bila perangkat
 * meminta gerakan dikurangi, semuanya langsung ke keadaan akhir.
 */

import { elemen } from '../core/html.js';
import { kartun } from './kartun.js';
import { skorBaru, skorBenar, skorSalah, POIN_BENAR, POIN_ULANG } from './skor.js';

const PEGAS = 'cubic-bezier(.34, 1.56, .64, 1)';
const HALUS = 'cubic-bezier(.22, 1, .36, 1)';

export const gerakDikurangi = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Benda muncul bergiliran: naik sedikit sambil membesar. */
export function masuk(daftar, { jarak = 55, tunda = 0 } = {}) {
  if (gerakDikurangi()) return;
  [...daftar].forEach((el, i) => el.animate(
    [{ opacity: 0, transform: 'translateY(22px) scale(.88)' }, { opacity: 1, offset: 0.5 }, { opacity: 1, transform: 'none' }],
    { duration: 420, delay: tunda + Math.min(i, 10) * jarak, easing: PEGAS, fill: 'backwards' },
  ));
}

/** Layar baru: tiap bagian naik lembut, berurutan. */
export function masukLayar(daftar) {
  if (gerakDikurangi()) return;
  [...daftar].forEach((el, i) => el.animate(
    [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
    { duration: 460, delay: Math.min(i, 5) * 70, easing: HALUS, fill: 'backwards' },
  ));
}

/** Angka bergulir dari nilai lama ke nilai baru. Panggilan terbaru menang. */
const giliranAngka = new WeakMap();
export function hitungNaik(el, dari, ke, lama = 600) {
  const tiket = (giliranAngka.get(el) || 0) + 1;
  giliranAngka.set(el, tiket);
  if (gerakDikurangi() || dari === ke) { el.textContent = String(ke); return; }
  el.textContent = String(dari);
  const awal = performance.now();
  const langkah = (kini) => {
    if (giliranAngka.get(el) !== tiket) return;
    const t = Math.max(0, Math.min(1, (kini - awal) / lama));
    el.textContent = String(Math.round(dari + (ke - dari) * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(langkah);
  };
  requestAnimationFrame(langkah);
}

export function denyut(el) {
  if (!gerakDikurangi()) el.animate([{ transform: 'none' }, { transform: 'scale(1.16)', offset: 0.35 }, { transform: 'none' }], { duration: 420, easing: HALUS });
}

/** "+10" muncul di jawaban, berhenti sejenak supaya terbaca, lalu terbang ke papan skor. */
export function terbangkan(asal, tujuan, teks, sampai, kelas = '') {
  if (gerakDikurangi() || !asal.isConnected || !tujuan.isConnected) { sampai(); return; }
  const a = asal.getBoundingClientRect();
  const b = tujuan.getBoundingClientRect();
  const el = elemen('span', { kelas: `pg-terbang ${kelas}`, teks, atribut: { 'aria-hidden': 'true' } });
  el.style.left = `${a.left + a.width / 2}px`;
  el.style.top = `${a.top + Math.min(a.height / 2, 90)}px`;
  document.body.appendChild(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + Math.min(a.height / 2, 90));
  const pusat = 'translate(-50%, -50%)';
  const gerak = el.animate([
    { transform: `${pusat} scale(.2)`, opacity: 0, easing: PEGAS },
    { transform: `${pusat} translateY(-34px) scale(1.15)`, opacity: 1, offset: 0.3, easing: 'linear' },
    { transform: `${pusat} translateY(-38px) scale(1.1)`, opacity: 1, offset: 0.5, easing: 'cubic-bezier(.5, 0, .75, .4)' },
    { transform: `${pusat} translate(${dx}px, ${dy}px) scale(.55)`, opacity: 0.9 },
  ], { duration: 950 });
  const tutup = () => { el.remove(); sampai(); };
  gerak.onfinish = tutup;
  gerak.oncancel = tutup;
}

/**
 * Penghitung poin mode kelas: tiap soal milik satu anak, bergiliran. Guru yang
 * menekan, anak yang menjawab. Poinnya rata tanpa bonus beruntun, supaya
 * urutan giliran tidak menguntungkan siapa pun.
 * @param {{kini:()=>{id:string,nama:string,karakter:string,poin:number}, lanjut:()=>void, tambah:(id:string,n:number)=>void}} giliran
 */
export function buatPoinKelas(giliran) {
  let mulai = false;
  let bersama = false;
  let total = 0;
  const dapat = new Map();
  const muka = elemen('span', { kelas: 'pg-giliran-muka' });
  const nama = elemen('span', { kelas: 'pg-giliran-nama', atribut: { role: 'status' } });
  const angka = elemen('span', { kelas: 'pg-poin-angka' });
  const papan = elemen('span', { kelas: 'pg-poin', atribut: { 'aria-live': 'off' } }, [angka, ' poin']);
  const lewati = elemen('button', { kelas: 'pg-btn pg-btn--kecil', atribut: { type: 'button' } }, ['Lewati anak ini']);
  lewati.addEventListener('click', () => { giliran.lanjut(); gambar(); });
  const el = elemen('div', { kelas: 'pg-giliran' }, [muka, nama, papan, lewati]);

  function gambar() {
    const a = giliran.kini();
    muka.replaceChildren(kartun(a.karakter, '', 'intip'));
    nama.textContent = bersama ? 'Semua menirukan!' : `Giliran ${a.nama}`;
    hitungNaik(angka, a.poin, a.poin);
    muka.hidden = bersama;
    papan.hidden = bersama;
    lewati.hidden = bersama;
    masuk([muka, nama]);
  }
  gambar();
  return {
    el,
    bergilir: true,
    nilai: () => total,
    dapat: () => dapat,
    mulaiSoal() {
      if (mulai) giliran.lanjut();
      mulai = true;
      bersama = false;
      lewati.disabled = false;
      gambar();
    },
    /** Saat kenalan kata baru tidak ada giliran: sekelas menirukan. */
    bersama() { bersama = true; gambar(); },
    benar(asal, pertama = true) {
      const n = pertama ? POIN_BENAR : POIN_ULANG;
      const a = giliran.kini();
      const lama = a.poin;
      giliran.tambah(a.id, n);
      dapat.set(a.id, (dapat.get(a.id) || 0) + n);
      total += n;
      lewati.disabled = true;
      terbangkan(asal, papan, `+${n}`, () => {
        if (giliran.kini().id !== a.id) return; // guru sudah lanjut ke anak berikutnya
        hitungNaik(angka, lama, lama + n, 450);
        denyut(papan);
      });
    },
    salah() {},
  };
}

/** Penghitung poin satu putaran: dipasang di bilah mode, dipanggil saat anak menjawab. */
export function buatPoin() {
  let skor = skorBaru();
  let tampil = 0;
  const angka = elemen('span', { kelas: 'pg-poin-angka', teks: '0' });
  const beruntun = elemen('span', { kelas: 'pg-beruntun' });
  beruntun.hidden = true;
  const papan = elemen('span', { kelas: 'pg-poin' }, [angka, ' poin']);
  // aria-live mati: angka yang bergulir tidak perlu dibacakan satu per satu.
  const el = elemen('span', { kelas: 'pg-poin-wadah', atribut: { 'aria-live': 'off' } }, [beruntun, papan]);
  const gambarBeruntun = () => {
    beruntun.hidden = skor.beruntun < 2;
    beruntun.textContent = `${skor.beruntun}x beruntun`;
  };
  return {
    el,
    bergilir: false,
    nilai: () => skor.nilai,
    dapat: () => new Map(),
    mulaiSoal() {},
    bersama() {},
    benar(asal, pertama = true) {
      const hasil = skorBenar(skor, pertama);
      skor = hasil.skor;
      const ke = skor.nilai;
      gambarBeruntun();
      if (skor.beruntun >= 2) denyut(beruntun);
      terbangkan(asal, papan, `+${hasil.dapat}`, () => {
        if (ke <= tampil) return;
        hitungNaik(angka, tampil, ke, 450);
        tampil = ke;
        denyut(papan);
      });
    },
    salah() {
      skor = skorSalah(skor);
      gambarBeruntun();
    },
  };
}
