/**
 * PERISA AZHARIYAH — Pemasang gambar kartun ke layar
 *
 * Data gambarnya di gambar-tokoh.js dan gambar-kata.js. Berkas ini mengubahnya
 * menjadi elemen <svg> (tajam di layar proyektor berapa pun) atau Image untuk
 * kanvas. Isi SVG seluruhnya tetapan dari repo ini; tidak pernah memuat teks
 * dari basis data, jadi aman diurai sebagai markup.
 */

import { GAMBAR_KATA } from './gambar-kata.js';
import { gambarTokoh } from './gambar-tokoh.js';
import { warnaTurunan } from './warna.js';

const T = '#231c17';
const BINTANG = 'M50 8 L62 36 L92 39 L69 59 L76 89 L50 73 L24 89 L31 59 L8 39 L38 36Z';
const HATI = 'M50 88 Q8 60 10 34 Q14 12 34 14 Q46 16 50 28 Q54 16 66 14 Q86 12 90 34 Q92 60 50 88Z';
const bentuk = (d, warna, garis = T) => `<path d="${d}" fill="${warna}" stroke="${garis}" stroke-width="4" stroke-linejoin="round"/>`;

const LAIN = {
  bintang: bentuk(BINTANG, '#ffd34d'),
  bintangKosong: bentuk(BINTANG, '#efe6d8', '#b3a694'),
  hati: bentuk(HATI, '#ff6b62'),
  hatiKosong: bentuk(HATI, '#efe6d8', '#b3a694'),
  kartu: `<rect x="12" y="16" width="44" height="60" rx="9" transform="rotate(-10 34 46)" fill="#4a90ec" stroke="${T}" stroke-width="3"/><rect x="42" y="24" width="44" height="60" rx="9" transform="rotate(8 64 54)" fill="#ffd34d" stroke="${T}" stroke-width="3"/><path d="M57 54 L63 61 L74 47" fill="none" stroke="${T}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  balon: `<path d="M50 74 Q42 84 52 96" fill="none" stroke="${T}" stroke-width="3" stroke-linecap="round"/><path d="M50 74 L42 82 H58Z" fill="#e0493f" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M50 6 Q82 6 82 38 Q82 64 50 76 Q18 64 18 38 Q18 6 50 6Z" fill="#ff6b62" stroke="${T}" stroke-width="3"/><path d="M32 34 Q32 22 42 18" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`,
  tanya: `<path d="M32 36 Q32 14 51 14 Q70 14 70 33 Q70 46 57 51 Q50 54 50 64" fill="none" stroke="${T}" stroke-width="17" stroke-linecap="round"/><path d="M32 36 Q32 14 51 14 Q70 14 70 33 Q70 46 57 51 Q50 54 50 64" fill="none" stroke="#ffd34d" stroke-width="11" stroke-linecap="round"/><circle cx="50" cy="84" r="8" fill="#ffd34d" stroke="${T}" stroke-width="4"/>`,
  hilang: `<g stroke="${T}" stroke-width="3"><rect x="6" y="26" width="38" height="50" rx="9" fill="#6fcb52"/><rect x="56" y="26" width="38" height="50" rx="9" fill="#fffdf8" stroke-dasharray="9 7"/></g><path d="M17 50 L23 57 L34 43" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M68 44 Q69 37 75 37 Q83 37 82 45 Q81 50 75 53 V56" fill="none" stroke="${T}" stroke-width="3" stroke-linecap="round"/><circle cx="75" cy="65" r="3.4" fill="${T}"/>`,
  sambung: `<path d="M26 28 L74 72 M26 72 L74 28" fill="none" stroke="${T}" stroke-width="9" stroke-linecap="round"/><path d="M26 28 L74 72" fill="none" stroke="#6fcb52" stroke-width="4" stroke-linecap="round"/><path d="M26 72 L74 28" fill="none" stroke="#ffd34d" stroke-width="4" stroke-linecap="round"/><g stroke="${T}" stroke-width="3"><rect x="6" y="14" width="28" height="28" rx="8" fill="#4a90ec"/><rect x="6" y="58" width="28" height="28" rx="8" fill="#ff8f6b"/><circle cx="80" cy="28" r="14" fill="#ffd34d"/><circle cx="80" cy="72" r="14" fill="#6fcb52"/></g>`,
  acak: `<g stroke="${T}" stroke-width="3"><rect x="8" y="44" width="36" height="36" rx="8" fill="#ffd34d" transform="rotate(-8 26 62)"/><rect x="56" y="44" width="36" height="36" rx="8" fill="#6fcb52" transform="rotate(8 74 62)"/></g><path d="M17 63 Q26 70 35 60 M65 60 Q74 70 83 63" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M28 32 Q50 6 72 30 M72 30 L73 18 M72 30 L60 27" fill="none" stroke="${T}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  kalimat: `<path d="M14 12 H86 Q94 12 94 20 V52 Q94 60 86 60 H44 L28 76 V60 H14 Q6 60 6 52 V20 Q6 12 14 12Z" fill="#fff" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><g stroke="${T}" stroke-width="3"><rect x="66" y="26" width="20" height="20" rx="5" fill="#4a90ec"/><rect x="40" y="26" width="20" height="20" rx="5" fill="#ffd34d"/><rect x="14" y="26" width="20" height="20" rx="5" fill="#ff8f6b"/></g>`,
  menara: `<g stroke="${T}" stroke-width="3"><rect x="12" y="56" width="36" height="34" rx="7" fill="#4a90ec"/><rect x="52" y="56" width="36" height="34" rx="7" fill="#ff8f6b"/><rect x="32" y="16" width="36" height="34" rx="7" fill="#6fcb52"/></g><path d="M41 38 Q50 44 59 34 M22 74 Q30 80 38 72 M62 74 Q70 80 78 72" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
  hujan: `<g stroke="${T}" stroke-width="3"><path d="M22 44 Q6 42 10 28 Q14 16 28 20 Q36 4 54 10 Q68 8 72 22 Q92 20 90 36 Q88 46 76 44Z" fill="#fff"/><rect x="34" y="54" width="32" height="32" rx="8" fill="#ff8f6b"/></g><path d="M20 56 V68 M80 56 V68 M20 80 V86 M80 80 V86" stroke="#4a90ec" stroke-width="6" stroke-linecap="round"/><circle cx="44" cy="68" r="3" fill="${T}"/><circle cx="56" cy="68" r="3" fill="${T}"/>`,
};

/** Bayangan di lantai, supaya benda tampak berdiri dan tidak menempel di kertas. */
const ALAS = '<ellipse class="k-alas" cx="50" cy="95" rx="36" ry="6" fill="#231c17" opacity=".2"/>';

function sumber(nama, pose) {
  if (GAMBAR_KATA[nama]) return { kotak: '0 0 100 104', isi: ALAS + GAMBAR_KATA[nama] };
  return gambarTokoh(nama, pose) || { kotak: '0 0 100 100', isi: LAIN[nama] || '' };
}

/** Warna yang dibiarkan rata: tinta dan pipi. */
const RATA = new Set([T, '#f79d8f', '#ffab9c']);
let nomorGambar = 0;

/**
 * Ganti warna rata dengan tiga nada turunannya: terang di kiri atas, warna asli
 * di tengah, gelap di kanan bawah. Arah cahayanya sama dengan bayangan di CSS.
 * Nomor di id mencegah dua gambar di satu halaman berebut gradasi.
 */
function beriNada(isi) {
  const n = ++nomorGambar;
  const dipakai = new Set();
  const baru = isi.replace(/fill="(#[0-9a-f]{3,6})"/g, (asal, hex) => {
    if (RATA.has(hex)) return asal;
    dipakai.add(hex);
    return `fill="url(#w${n}-${hex.slice(1)})"`;
  });
  const gradasi = [...dipakai].map((hex) => {
    const { terang, gelap } = warnaTurunan(hex);
    return `<radialGradient id="w${n}-${hex.slice(1)}" cx=".36" cy=".3" r=".78"><stop offset=".2" stop-color="${terang}"/><stop offset=".34" stop-color="${hex}"/><stop offset=".62" stop-color="${hex}"/><stop offset=".74" stop-color="${gelap}"/></radialGradient>`;
  }).join('');
  return `<defs>${gradasi}</defs>${baru}`;
}

const markup = ({ kotak, isi }, tambahan = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${kotak}"${tambahan}>${beriNada(isi)}</svg>`;

/** Elemen <svg> hiasan. Ukurannya diatur CSS lewat `kelas`. */
export function kartun(nama, kelas = '', pose = 'diam') {
  const dok = new DOMParser().parseFromString(markup(sumber(nama, pose)), 'image/svg+xml');
  const svg = document.importNode(dok.documentElement, true);
  svg.setAttribute('class', `k-gambar ${kelas}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

/** Image untuk digambar ke kanvas; belum tentu selesai dimuat, periksa `.complete`. */
export function citra(nama, pose = 'diam') {
  const s = sumber(nama, pose);
  const [, , l, t] = s.kotak.split(' ').map(Number);
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(markup(s, ` width="${l * 3}" height="${t * 3}"`))}`;
  return img;
}
