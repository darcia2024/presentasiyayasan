/**
 * PERISA AZHARIYAH — Gambar bawaan untuk kosakata dasar (data SVG murni)
 *
 * Dipakai bila sebuah kata belum punya gambar unggahan dari Studio. Gambar Umi
 * selalu didahulukan; ini hanya cadangan supaya permainan sudah bisa dimainkan
 * sebelum mufrodat bergambar terisi.
 *
 * Semua digambar sendiri pada kotak 100x100, dengan garis tipis yang sama
 * seperti tokohnya (gambar-tokoh.js).
 */

import { hurufDasar } from './logika.js';

const T = '#231c17';
const G = `stroke="${T}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
const garis = (d, warna = T, tebal = 3.5) => `<path d="${d}" fill="none" stroke="${warna}" stroke-width="${tebal}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bentuk = (d, warna) => `<path d="${d}" fill="${warna}" ${G}/>`;

/** Wajah orang: mata, pipi, senyum. */
const wajah = `<circle cx="40" cy="50" r="4" fill="${T}"/><circle cx="60" cy="50" r="4" fill="${T}"/><circle cx="33" cy="59" r="4.5" fill="#ffab9c"/><circle cx="67" cy="59" r="4.5" fill="#ffab9c"/>${garis('M43 60 Q50 67 57 60', T, 3)}`;
const kulit = '#ffdcb5';
const kepala = `<circle cx="50" cy="50" r="25" fill="${kulit}" ${G}/>`;
const kerudung = (warna) => `${bentuk('M50 8 Q84 10 84 48 Q84 72 94 94 H6 Q16 72 16 48 Q16 10 50 8Z', warna)}<ellipse cx="50" cy="51" rx="24" ry="25" fill="${kulit}" ${G}/>`;
const peci = (warna) => bentuk('M26 36 L30 13 Q50 7 70 13 L74 36 Q50 28 26 36Z', warna);

export const GAMBAR_KATA = {
  'k-ibu': `${kerudung('#9b7be0')}${wajah}`,
  'k-anak-perempuan': `${kerudung('#ff8fb8')}${wajah}${bentuk('M66 18 L80 10 V28Z M66 18 L54 10 V28Z', '#ffd34d')}`,
  'k-ayah': `${bentuk('M10 95 Q14 74 50 74 Q86 74 90 95Z', '#4a90ec')}${kepala}${bentuk('M27 56 Q32 84 50 84 Q68 84 73 56 Q66 66 58 60 Q50 55 42 60 Q34 66 27 56Z', '#5b4234')}${peci('#3a3f58')}<circle cx="40" cy="46" r="4" fill="${T}"/><circle cx="60" cy="46" r="4" fill="${T}"/>${garis('M44 68 Q50 73 56 68', '#ffffff', 4)}`,
  'k-anak-laki': `${bentuk('M16 95 Q20 76 50 76 Q80 76 84 95Z', '#6fcb52')}${kepala}${peci('#ffffff')}${wajah}`,
  'k-anjing': `${bentuk('M22 30 Q26 14 50 14 Q74 14 78 30 L82 60 Q78 90 50 90 Q22 90 18 60Z', '#d99a5b')}${bentuk('M26 20 Q6 18 6 44 Q6 66 18 64 Q28 58 26 20Z M74 20 Q94 18 94 44 Q94 66 82 64 Q72 58 74 20Z', '#8a5a33')}<ellipse cx="50" cy="68" rx="20" ry="16" fill="#fff1dc" ${G}/><circle cx="38" cy="44" r="4.5" fill="${T}"/><circle cx="62" cy="44" r="4.5" fill="${T}"/><ellipse cx="50" cy="60" rx="7" ry="5" fill="${T}"/>${garis('M50 64 V70 M42 71 Q46 76 50 70 Q54 76 58 71', T, 3)}`,
  'k-buku': `${bentuk('M18 16 Q18 10 26 10 H80 V78 H26 Q18 78 18 84Z', '#2f8fe0')}${bentuk('M18 84 Q18 78 26 78 H80 V90 H26 Q18 90 18 84Z', '#ffffff')}<rect x="36" y="26" width="30" height="20" rx="4" fill="#ffd34d" ${G}/>`,
  'k-pena': `<g transform="rotate(45 50 50)">${bentuk('M40 14 H60 V70 L50 92 L40 70Z', '#ffd34d')}${bentuk('M40 6 Q50 0 60 6 V20 H40Z', '#ff7d6b')}${bentuk('M40 70 H60 L50 92Z', '#ffe2bf')}<path d="M46 84 L50 93 L54 84Z" fill="${T}"/>${garis('M50 26 V66', '#e0a21b', 4)}</g>`,
  'k-pintu': `${bentuk('M22 92 V34 Q22 8 50 8 Q78 8 78 34 V92Z', '#c27a3e')}${bentuk('M34 50 V36 Q34 20 50 20 Q66 20 66 36 V50Z', '#8ed3f7')}<rect x="34" y="60" width="32" height="22" rx="3" fill="#a5622c" ${G}/><circle cx="70" cy="56" r="4.5" fill="#ffd34d" stroke="${T}" stroke-width="2.2"/>${garis('M12 92 H88')}`,
  'k-rumah': `${bentuk('M20 46 H80 V90 H20Z', '#fff1c9')}${bentuk('M50 10 L92 48 H8Z', '#ff7d6b')}${bentuk('M42 90 V68 Q42 60 50 60 Q58 60 58 68 V90Z', '#c27a3e')}<rect x="26" y="56" width="11" height="13" fill="#8ed3f7" stroke="${T}" stroke-width="2.6"/><rect x="63" y="56" width="11" height="13" fill="#8ed3f7" stroke="${T}" stroke-width="2.6"/>`,
  'k-matahari': `${[0, 45, 90, 135, 180, 225, 270, 315].map((d) => `<path transform="rotate(${d} 50 50)" d="M42 20 L50 4 L58 20Z" fill="#ff9f43" ${G}/>`).join('')}<circle cx="50" cy="50" r="27" fill="#ffd34d" ${G}/><circle cx="41" cy="48" r="3.5" fill="${T}"/><circle cx="59" cy="48" r="3.5" fill="${T}"/>${garis('M42 57 Q50 65 58 57', T, 3)}`,
  'k-bulan': `${bentuk('M60 8 Q18 14 18 52 Q20 92 62 92 Q78 91 86 78 Q50 80 48 48 Q46 24 60 8Z', '#ffd34d')}${garis('M27 50 Q31 54 35 50', T, 3)}${garis('M30 64 Q36 70 42 65', T, 3)}${bentuk('M76 22 L80 32 L90 33 L82 40 L85 50 L76 44 L67 50 L70 40 L62 33 L72 32Z', '#fff1c9')}`,
  'k-ikan': `${bentuk('M30 50 L6 28 Q12 50 6 72Z', '#ff9f43')}${bentuk('M46 28 Q58 10 72 26Z', '#ff9f43')}${bentuk('M24 50 Q44 20 70 24 Q94 32 96 50 Q94 68 70 76 Q44 80 24 50Z', '#5bc0f0')}${garis('M62 32 Q54 50 62 68', '#2b86bd')}<circle cx="78" cy="44" r="5" fill="${T}"/>${garis('M82 58 Q86 60 90 57', T, 3)}`,
  'k-apel': `${garis('M50 30 Q50 16 58 8', '#7a4a25', 7)}${bentuk('M54 20 Q64 4 84 12 Q76 28 54 20Z', '#6fcb52')}${bentuk('M50 32 Q30 18 16 36 Q8 60 30 86 Q40 96 50 88 Q60 96 70 86 Q92 60 84 36 Q70 18 50 32Z', '#ff5f57')}${garis('M27 44 Q22 54 27 64', '#ffc2bd', 6)}`,
  'k-masjid': `${bentuk('M8 92 V34 L15 22 L22 34 V92Z M78 92 V34 L85 22 L92 34 V92Z', '#fff1c9')}${bentuk('M22 58 H78 V92 H22Z', '#fff8e6')}${bentuk('M26 58 Q24 38 50 24 Q76 38 74 58Z', '#35b39a')}${garis('M50 24 V14')}<circle cx="50" cy="10" r="4" fill="#ffd34d" stroke="${T}" stroke-width="2.2"/>${bentuk('M40 92 V76 Q40 66 50 64 Q60 66 60 76 V92Z', '#c27a3e')}`,
  'k-pohon': `${bentuk('M42 58 H58 V92 H42Z', '#c27a3e')}${bentuk('M24 66 Q6 62 12 44 Q8 28 26 26 Q34 6 52 10 Q72 6 76 26 Q94 30 88 46 Q92 64 72 66 Q48 72 24 66Z', '#6fcb52')}${garis('M32 42 Q38 36 44 42 M58 30 Q64 26 69 32', '#3f9b2e')}`,
  'k-bunga': `${garis('M50 52 V92', '#3f9b2e', 8)}${bentuk('M50 82 Q30 84 26 66 Q46 64 50 82Z M50 78 Q70 80 74 62 Q54 60 50 78Z', '#6fcb52')}${[0, 72, 144, 216, 288].map((d) => `<ellipse transform="rotate(${d} 50 36)" cx="50" cy="18" rx="11" ry="14" fill="#ff8fb3" ${G}/>`).join('')}<circle cx="50" cy="36" r="10" fill="#ffd34d" ${G}/>`,
  'k-kursi': `${bentuk('M26 8 H40 V56 H26Z', '#ffb35c')}${bentuk('M26 62 H36 V92 H26Z M66 62 H76 V92 H66Z', '#c27a3e')}${bentuk('M22 50 H80 V64 H22Z', '#ffb35c')}${garis('M33 18 V40', '#c27a3e', 4)}`,
  'k-air': `${bentuk('M22 12 H78 L70 90 H30Z', '#eaf7ff')}<path d="M27 38 Q38 30 50 38 Q62 46 73 38 L68 87 H32Z" fill="#5bc0f0"/>${garis('M27 38 Q38 30 50 38 Q62 46 73 38', '#2b86bd', 4)}${garis('M22 12 H78 L70 90 H30Z')}${garis('M39 52 L41 72', '#ffffff', 5)}`,
  'k-kucing': `${bentuk('M14 10 Q24 16 34 26 Q50 21 66 26 Q76 16 86 10 Q94 30 90 54 Q88 90 50 90 Q12 90 10 54 Q6 30 14 10Z', '#ffa552')}${garis('M50 26 V38 M40 28 V36 M60 28 V36', '#c9641b')}<ellipse cx="50" cy="70" rx="20" ry="14" fill="#fff4e6"/><circle cx="32" cy="54" r="5" fill="${T}"/><circle cx="68" cy="54" r="5" fill="${T}"/><path d="M45 62 H55 L50 68Z" fill="${T}"/>${garis('M50 68 Q48 77 40 74 M50 68 Q52 77 60 74 M4 64 L18 66 M96 64 L82 66', T, 3.5)}`,
  'k-singa': `${[0, 40, 80, 120, 160, 200, 240, 280, 320].map((d) => `<circle transform="rotate(${d} 50 50)" cx="50" cy="19" r="15" fill="#c9641b" ${G}/>`).join('')}<circle cx="50" cy="50" r="31" fill="#c9641b"/><circle cx="50" cy="52" r="27" fill="#ffc861" ${G}/><circle cx="40" cy="47" r="4.5" fill="${T}"/><circle cx="60" cy="47" r="4.5" fill="${T}"/><path d="M43 56 H57 L50 64Z" fill="${T}"/>${garis('M50 63 Q48 71 41 69 M50 63 Q52 71 59 69', T, 3.5)}`,
};

/** Huruf dasar kata (tanpa harakat) -> nama gambar. */
const UNTUK_KATA = {
  كتاب: 'k-buku',
  قلم: 'k-pena',
  باب: 'k-pintu',
  بيت: 'k-rumah',
  ماء: 'k-air',
  شمس: 'k-matahari',
  قمر: 'k-bulan',
  أسد: 'k-singa',
  قطة: 'k-kucing',
  سمك: 'k-ikan',
  تفاح: 'k-apel',
  مسجد: 'k-masjid',
  شجرة: 'k-pohon',
  وردة: 'k-bunga',
  كرسي: 'k-kursi',
  كلب: 'k-anjing',
  ولد: 'k-anak-laki',
  بنت: 'k-anak-perempuan',
  أم: 'k-ibu',
  أب: 'k-ayah',
};

/** Kunci dilewatkan hurufDasar juga, supaya penyatuan alif/hamzah selalu sama. */
const PETA = new Map(Object.entries(UNTUK_KATA).map(([arab, nama]) => [hurufDasar(arab).join(''), nama]));

/** Nama gambar bawaan untuk sebuah kata, atau null bila tidak ada. */
export function gambarBawaan(kata) {
  return PETA.get(hurufDasar(kata?.arab).join('')) || null;
}
