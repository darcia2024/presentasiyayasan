/**
 * PERISA AZHARIYAH — Kalimat contoh untuk permainan Susun Kalimat
 *
 * Kalimat dari Studio (kolom contoh kalimat beserta artinya) didahulukan,
 * lihat kalimatPelajaran(). Daftar di sini hanya pelengkap: ditulis sendiri
 * dari kosakata dasar, dan layar menyebutnya "kalimat contoh". Perlu dibaca
 * Umi atau guru sebelum dipakai mengajar.
 *
 * URUTAN LAIN YANG JUGA BENAR. Dalam bahasa Arab "الولد يقرأ الكتاب" dan
 * "يقرأ الولد الكتاب" sama-sama benar, begitu pula "في البيت الأم". Anak tidak
 * boleh disalahkan karena urutan yang sah, jadi semuanya terdaftar di `urutan`
 * (nomor kata menurut `kata`).
 *
 * `kecoh` = satu kata tambahan yang tidak dipakai; dipilih supaya tidak bisa
 * membentuk kalimat yang artinya sama.
 */

import { hurufDasar } from './logika.js';
import { pisahContoh } from '../core/contoh-kalimat.js';

export const FOLDER_KALIMAT = '/permainan-assets/kalimat';

const FIIL = [[0, 1, 2], [1, 0, 2]]; // pelaku-kerja-objek, kerja-pelaku-objek
const TEMPAT = [[0, 1, 2], [1, 2, 0]]; // benda-di-tempat, di-tempat-benda
const TETAP = [[0, 1, 2]];

const DAFTAR = [
  ['kitab-jadid', 'هٰذَا كِتَابٌ جَدِيدٌ', 'hādzā kitābun jadīdun', 'Ini buku baru', 'قَلَمٌ', TETAP],
  ['wardah-jamilah', 'هٰذِهِ وَرْدَةٌ جَمِيلَةٌ', 'hādzihi wardatun jamīlatun', 'Ini bunga yang indah', 'شَجَرَةٌ', TETAP],
  ['bait-kabir', 'هٰذَا بَيْتٌ كَبِيرٌ', 'hādzā baitun kabīrun', 'Ini rumah besar', 'مَسْجِدٌ', TETAP],
  ['umm-bait', 'الْأُمُّ فِي الْبَيْتِ', 'al-ummu fil-baiti', 'Ibu ada di rumah', 'الْمَاءِ', TEMPAT],
  ['ab-masjid', 'الْأَبُ فِي الْمَسْجِدِ', 'al-abu fil-masjidi', 'Ayah ada di masjid', 'الْبَيْتِ', TEMPAT],
  ['samak-ma', 'السَّمَكُ فِي الْمَاءِ', 'as-samaku fil-mā\'i', 'Ikan ada di air', 'الْقَمَرُ', TEMPAT],
  ['qittah-kursi', 'الْقِطَّةُ تَحْتَ الْكُرْسِيِّ', 'al-qiththatu tahtal-kursiyyi', 'Kucing ada di bawah kursi', 'فِي', TEMPAT],
  ['walad-bab', 'الْوَلَدُ أَمَامَ الْبَابِ', 'al-waladu amāmal-bābi', 'Anak laki-laki ada di depan pintu', 'تَحْتَ', TEMPAT],
  ['walad-kitab', 'الْوَلَدُ يَقْرَأُ الْكِتَابَ', 'al-waladu yaqra\'ul-kitāba', 'Anak laki-laki membaca buku', 'يَأْكُلُ', FIIL],
  ['bint-ma', 'الْبِنْتُ تَشْرَبُ الْمَاءَ', 'al-bintu tasyrabul-mā\'a', 'Anak perempuan minum air', 'تَقْرَأُ', FIIL],
  ['umm-bab', 'الْأُمُّ تَفْتَحُ الْبَابَ', 'al-ummu taftahul-bāba', 'Ibu membuka pintu', 'الْأَبُ', FIIL],
  ['dzahaba-ab', 'ذَهَبَ الْأَبُ إِلَى الْمَسْجِدِ', 'dzahabal-abu ilal-masjidi', 'Ayah pergi ke masjid', 'فِي', [[0, 1, 2, 3], [1, 0, 2, 3]]],
];

const MAKS_KATA = 6;
const dasarnya = (teks) => hurufDasar(teks).join('');

/**
 * Kalimat yang ditulis Umi di Studio. Yang tanpa arti dilewati (anak tidak
 * tahu harus menyusun apa), begitu juga yang kata-katanya kembar atau terlalu
 * panjang. Urutan yang diterima hanya yang tertulis; pengecohnya diambil dari
 * kalimat lain, dan ditiadakan bila tidak ada yang cocok.
 */
export function kalimatPelajaran(kata) {
  const lihat = new Set();
  const hasil = [];
  for (const k of kata) {
    const { arab: mentah, arti } = pisahContoh(k.contoh);
    const bagian = mentah.split(/\s+/).map((x) => x.replace(/^[.,،؛؟?!:]+|[.,،؛؟?!:]+$/g, '')).filter((x) => dasarnya(x));
    const huruf = bagian.map(dasarnya);
    const kunci = huruf.join(' ');
    if (!arti || bagian.length < 2 || bagian.length > MAKS_KATA || new Set(huruf).size !== huruf.length || lihat.has(kunci)) continue;
    lihat.add(kunci);
    hasil.push({ id: `umi${hasil.length}`, arab: mentah, latin: '', arti, kata: bagian, urutan: [bagian.map((_, i) => i)], audioUrl: null });
  }
  return hasil.map((s, i) => {
    const milik = new Set(s.kata.map(dasarnya));
    const lain = hasil.flatMap((x, j) => (j === i ? [] : x.kata)).filter((w) => !milik.has(dasarnya(w)));
    return { ...s, kecoh: lain.length ? lain[(i * 7) % lain.length] : null };
  });
}

/** @returns {Array<{id:string, arab:string, latin:string, arti:string, audioUrl:string, kata:string[], kecoh:string, urutan:number[][]}>} */
export function daftarKalimat() {
  return DAFTAR.map(([id, arab, latin, arti, kecoh, urutan]) => ({
    id, arab, latin, arti, kecoh, urutan, contohBawaan: true, kata: arab.split(' '), audioUrl: `${FOLDER_KALIMAT}/${id}.mp3`,
  }));
}
