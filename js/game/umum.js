/**
 * PERISA AZHARIYAH — Penolong tampilan bersama untuk semua mode permainan.
 * Semua simpul dibangun lewat elemen(): kata datang dari basis data.
 */

import { elemen } from '../core/html.js';
import { kartun } from './kartun.js';
import { gambarBawaan } from './gambar-kata.js';
import { masuk } from './gerak.js';

export { elemen, masuk };

/** Wajah sebuah kata: gambar Umi, kalau tidak ada gambar bawaan, kalau tidak ada artinya. */
export function mukaKata(k) {
  const cadangan = () => {
    const nama = gambarBawaan(k);
    return nama ? kartun(nama, 'pg-gambar-isi') : elemen('span', { kelas: 'pg-muka-teks', teks: k.arti });
  };
  if (!k.gambarUrl) return cadangan();
  const img = elemen('img', { kelas: 'pg-gambar-isi', atribut: { src: k.gambarUrl, alt: '' } });
  img.addEventListener('error', () => img.replaceWith(cadangan()), { once: true });
  return img;
}

/** Baris nyawa: `awal` hati, `sisa` penuh. Diganti isinya setiap berubah. */
export function gambarNyawa(wadah, sisa, awal = 3) {
  const sebelum = Number(wadah.dataset.sisa ?? sisa);
  wadah.dataset.sisa = String(sisa);
  if (sebelum === sisa && wadah.childElementCount) return;
  wadah.replaceChildren();
  wadah.setAttribute('role', 'img');
  wadah.setAttribute('aria-label', `Nyawa tersisa ${sisa} dari ${awal}`);
  for (let i = 0; i < awal; i++) {
    const hilang = i >= sisa && i < sebelum;
    wadah.appendChild(kartun(i < sisa ? 'hati' : 'hatiKosong', `pg-hati${hilang ? ' is-lepas' : ''}`));
  }
}

/** Baris bintang n dari 3 (gambar sendiri, bukan emoji, supaya serupa di semua perangkat). */
export function gambarBintang(wadah, n) {
  wadah.replaceChildren();
  wadah.setAttribute('role', 'img');
  wadah.setAttribute('aria-label', `${n} dari 3 bintang`);
  for (let i = 0; i < 3; i++) {
    wadah.appendChild(kartun(i < n ? 'bintang' : 'bintangKosong', 'pg-bintang'));
  }
}

/** Bilah atas sebuah mode: tombol keluar, judul, penghitung, poin, nyawa. */
export function bilahMode({ judul, onKeluar, poin, denganNyawa = true }) {
  const keluar = elemen('button', { kelas: 'pg-btn pg-btn--kecil', atribut: { type: 'button' } }, ['Keluar']);
  keluar.addEventListener('click', onKeluar);
  const info = elemen('span', { kelas: 'pg-info', atribut: { 'aria-live': 'polite' } });
  const nyawa = elemen('span', { kelas: 'pg-nyawa' });
  const bilah = elemen('div', { kelas: 'pg-bilah' }, [
    keluar,
    elemen('h2', { kelas: 'pg-judul-mode', teks: judul }),
    info,
    poin.el,
    ...(denganNyawa ? [nyawa] : []),
  ]);
  return { bilah, info, nyawa };
}

/** Bintang kecil berhamburan dari tengah sebuah elemen. Murni hiasan. */
export function ledakan(asal, jumlah = 12) {
  const r = asal.getBoundingClientRect();
  const w = elemen('div', { kelas: 'pg-ledakan', atribut: { 'aria-hidden': 'true' } });
  w.style.left = `${r.left + r.width / 2}px`;
  w.style.top = `${r.top + r.height / 2}px`;
  for (let i = 0; i < jumlah; i++) {
    const sudut = (i / jumlah) * Math.PI * 2 + Math.random() * 0.4;
    const jauh = 70 + Math.random() * 110;
    const b = kartun('bintang');
    b.style.setProperty('--x', `${Math.cos(sudut) * jauh}px`);
    b.style.setProperty('--y', `${Math.sin(sudut) * jauh}px`);
    w.appendChild(b);
  }
  document.body.appendChild(w);
  setTimeout(() => w.remove(), 900);
}

/** Hujan kertas warna untuk layar kemenangan. */
export function konfeti(jumlah = 40) {
  return elemen('div', { kelas: 'pg-konfeti', atribut: { 'aria-hidden': 'true' } }, Array.from({ length: jumlah }, (_, i) => {
    const s = elemen('span', { kelas: `pg-kertas pg-kertas-${i % 5}` });
    s.style.left = `${Math.random() * 100}%`;
    s.style.animationDelay = `${Math.random() * 2.5}s`;
    s.style.animationDuration = `${2.5 + Math.random() * 2}s`;
    return s;
  }));
}

/** Ulangi animasi sebuah kelas CSS walau kelasnya masih terpasang. */
export function mainkan(el, kelas) {
  el.classList.remove(kelas);
  void el.getBoundingClientRect();
  el.classList.add(kelas);
}

/** Tombol pengeras suara kecil untuk memutar kata. */
export function tombolDengar(onKlik, label = 'Dengarkan') {
  const b = elemen('button', { kelas: 'pg-btn pg-btn--kecil pg-dengar', atribut: { type: 'button', 'aria-label': label } },
    [elemen('i', { kelas: 'ph ph-speaker-high', atribut: { 'aria-hidden': 'true' } }), ` ${label}`]);
  b.addEventListener('click', onKlik);
  return b;
}
