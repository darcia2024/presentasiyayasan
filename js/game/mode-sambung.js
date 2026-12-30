/**
 * Mode SAMBUNG KATA
 *
 * Kata Arab di satu sisi, gambar atau artinya di sisi lain. Anak menarik garis
 * dari kata ke pasangannya, atau menekan keduanya satu per satu (cara yang
 * dipakai guru di papan tulis, dan satu-satunya cara lewat papan ketik).
 *
 * Garis digambar dalam koordinat 0..1000 relatif terhadap papan, jadi tetap
 * menempel saat jendela diubah ukurannya atau papan diperbesar di proyektor.
 */

import { kocok, bintangDariNyawa, siapkanSambung } from './logika.js';
import { elemen, bilahMode, gambarNyawa, ledakan, mainkan, masuk, mukaKata } from './umum.js';
import { kartun } from './kartun.js';

const PER_PAPAN = 4;
const JUMLAH_PAPAN = 2;
const SVG = 'http://www.w3.org/2000/svg';

export function mulaiSambung({ kata, pilih, poin, nyawaAwal, wadah, karakter, suara, selesai, keluar }) {
  const papanSemua = siapkanSambung(pilih(kata, kata.length), PER_PAPAN, JUMLAH_PAPAN);
  const total = papanSemua.reduce((n, p) => n + p.length, 0);
  let nomor = 0;
  let nyawa = nyawaAwal;
  let tersambung = 0;
  let salahDiSoal = false;
  let kunci = false;
  let berhenti = false;
  let dipilih = null;
  let tarik = null;
  const salah = new Set();
  const beres = [];

  const { bilah, info, nyawa: wadahNyawa } = bilahMode({ judul: 'Sambung Kata', onKeluar: keluar, poin });
  const tokoh = kartun(karakter, 'pg-tokoh');
  const pesan = elemen('div', { kelas: 'pg-gelembung', atribut: { role: 'status' } });
  const garis = document.createElementNS(SVG, 'svg');
  garis.setAttribute('viewBox', '0 0 1000 1000');
  garis.setAttribute('preserveAspectRatio', 'none');
  garis.setAttribute('class', 'pg-sambung-garis');
  garis.setAttribute('aria-hidden', 'true');
  const kiri = elemen('div', { kelas: 'pg-sambung-kolom' });
  const kanan = elemen('div', { kelas: 'pg-sambung-kolom' });
  const papan = elemen('div', { kelas: 'pg-sambung' }, [garis, kiri, kanan]);
  wadah.replaceChildren(bilah, elemen('div', { kelas: 'pg-sapa' }, [tokoh, pesan]), papan);

  const semua = () => [...papan.querySelectorAll('.pg-sambung-kartu')];

  function perbarui() {
    info.textContent = `${tersambung}/${total} tersambung`;
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
  }

  function titik(x, y) {
    const r = papan.getBoundingClientRect();
    return [((x - r.left) / r.width) * 1000, ((y - r.top) / r.height) * 1000];
  }
  /** Ujung garis: sisi kartu yang menghadap ke tengah. */
  function ujung(b) {
    const r = b.getBoundingClientRect();
    return titik(b.dataset.sisi === 'arab' ? r.right : r.left, r.top + r.height / 2);
  }
  function buatGaris(a, b, kelas) {
    const l = document.createElementNS(SVG, 'line');
    l.setAttribute('class', kelas);
    aturGaris(l, a, b);
    garis.appendChild(l);
    return l;
  }
  function aturGaris(l, a, b) {
    [['x1', a[0]], ['y1', a[1]], ['x2', b[0]], ['y2', b[1]]].forEach(([k, v]) => l.setAttribute(k, v.toFixed(1)));
  }

  function pilihKartu(b) {
    dipilih = b;
    semua().forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (b?.dataset.sisi === 'arab') suara.ucap(b.kata);
  }

  function kartu(k, sisi) {
    const b = elemen('button', {
      kelas: `pg-sambung-kartu pg-sambung-kartu--${sisi}`,
      atribut: { type: 'button', 'data-sisi': sisi, 'aria-pressed': 'false', 'aria-label': sisi === 'arab' ? k.arab : k.arti },
    }, [sisi === 'arab' ? elemen('span', { teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } }) : mukaKata(k)]);
    b.kata = k;
    // Klik dari papan ketik tidak didahului pointerdown (detail = 0).
    b.addEventListener('click', (e) => { if (e.detail === 0) tekan(b); });
    b.addEventListener('pointerdown', (e) => {
      if (kunci || berhenti || b.disabled || tarik) return;
      e.preventDefault();
      b.focus({ preventScroll: true });
      if (dipilih && dipilih.dataset.sisi !== sisi) { tekan(b); return; }
      pilihKartu(b);
      tarik = { id: e.pointerId, dari: b, garis: buatGaris(ujung(b), titik(e.clientX, e.clientY), 'is-tarik') };
      papan.setPointerCapture(e.pointerId);
    });
    return b;
  }

  papan.addEventListener('pointermove', (e) => {
    if (tarik?.id === e.pointerId) aturGaris(tarik.garis, ujung(tarik.dari), titik(e.clientX, e.clientY));
  });
  function lepas(e) {
    if (tarik?.id !== e.pointerId) return;
    const { dari } = tarik;
    tarik.garis.remove();
    tarik = null;
    if (e.type === 'pointercancel') { pilihKartu(null); return; }
    const tuju = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pg-sambung-kartu');
    // Dilepas di tempat kosong atau di kartu yang sama: kartunya tetap terpilih.
    if (tuju && !tuju.disabled && tuju.dataset.sisi !== dari.dataset.sisi) sambung(dari, tuju);
  }
  papan.addEventListener('pointerup', lepas);
  papan.addEventListener('pointercancel', lepas);

  function tekan(b) {
    if (kunci || berhenti || b.disabled) return;
    if (!dipilih || dipilih.dataset.sisi === b.dataset.sisi) pilihKartu(b);
    else sambung(dipilih, b);
  }

  function sambung(a, b) {
    const arab = a.dataset.sisi === 'arab' ? a : b;
    const arti = arab === a ? b : a;
    const k = arab.kata;
    pilihKartu(null);
    if (k.id !== arti.kata.id) {
      kunci = true;
      salahDiSoal = true;
      salah.add(k.id);
      poin.salah();
      nyawa--;
      suara.nada(250, 0.18, 0.06);
      const l = buatGaris(ujung(arab), ujung(arti), 'is-salah');
      [arab, arti].forEach((x) => mainkan(x, 'is-salah'));
      pesan.textContent = 'Belum cocok. Coba lagi!';
      perbarui();
      setTimeout(() => {
        l.remove();
        if (berhenti) return;
        if (nyawa <= 0) akhir();
        else kunci = false;
      }, 700);
      return;
    }
    buatGaris(ujung(arab), ujung(arti), 'is-benar');
    [arab, arti].forEach((x) => { x.disabled = true; x.classList.add('is-benar'); });
    beres.push(k);
    tersambung++;
    poin.benar(arti, !salahDiSoal);
    ledakan(arti);
    mainkan(tokoh, 'is-lompat');
    suara.nada(740, 0.14, 0.07);
    suara.ucap(k);
    pesan.replaceChildren(elemen('span', { kelas: 'pg-gambar-arab', teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } }), ` ${k.arti}`);
    perbarui();
    const papanHabis = beres.length === papanSemua.slice(0, nomor + 1).reduce((n, p) => n + p.length, 0);
    if (!papanHabis && !poin.bergilir) { salahDiSoal = false; return; }
    kunci = true;
    setTimeout(() => {
      if (berhenti) return;
      if (tersambung === total) akhir();
      else if (papanHabis) { nomor++; muatPapan(); } else soalBaru();
    }, papanHabis ? 1900 : 1500);
  }

  function soalBaru() {
    salahDiSoal = false;
    kunci = false;
    poin.mulaiSoal();
  }

  function muatPapan() {
    const isi = papanSemua[nomor];
    garis.replaceChildren();
    kiri.replaceChildren(...isi.map((k) => kartu(k, 'arab')));
    kanan.replaceChildren(...kocok(isi).map((k) => kartu(k, 'arti')));
    pesan.textContent = 'Tarik garis dari kata Arab ke pasangannya!';
    pilihKartu(null);
    masuk(kiri.children);
    masuk(kanan.children, { tunda: 80 });
    perbarui();
    soalBaru();
  }

  function akhir() {
    if (berhenti) return;
    berhenti = true;
    const belum = papanSemua.flat().filter((k) => salah.has(k.id) && !beres.includes(k));
    selesai({
      bintang: bintangDariNyawa(nyawa, nyawaAwal),
      ringkas: [...beres, ...belum].map((k) => ({ kata: k, benar: !salah.has(k.id) })),
      catatan: nyawa <= 0 ? 'Nyawa habis. Coba lagi, ya!' : `${total} kata tersambung semua.`,
    });
  }

  muatPapan();
  return { hentikan() { berhenti = true; } };
}
