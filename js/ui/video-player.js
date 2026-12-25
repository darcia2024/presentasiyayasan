/**
 * PERISA AZHARIYAH — Pemutar Video Terproteksi (Fase 3)
 *
 * Menyisipkan elemen <video> sungguhan ke dalam kotak peraga yang sudah ada
 * (.ref-video-player-box) dan menyembunyikan judul/tombol peraga.
 * Watermark nama penonton dihapus 1 Des 2026 atas permintaan pemilik.
 *
 * URL video TIDAK PERNAH disimpan lebih lama dari masa berlakunya — begitu
 * signed URL kedaluwarsa, video tidak diminta ulang otomatis (santri perlu
 * membuka pelajarannya lagi). Ini disengaja: tautan yang disalin dan
 * dikirim ke orang lain harus benar-benar mati, bukan diam-diam diperbarui
 * di latar oleh klien siapa pun yang memegangnya.
 */

import { mintaUrlVideo } from '../core/video-client.js';

const ID_VIDEO = 'realVideoPlayer';

function elemenPeraga() {
  return {
    box: document.querySelector('.ref-video-player-box'),
    judul: document.getElementById('currentVideoArabic'),
    subjudul: document.getElementById('currentVideoSubtitle'),
    status: document.getElementById('videoStatus'),
  };
}

/**
 * Tampilkan video sungguhan untuk satu pelajaran, kalau ada dan sesi
 * berhak menontonnya. Kalau tidak ada video (belum diunggah, atau
 * permintaan URL ditolak), kotak peraga dibiarkan seperti semula —
 * tidak pernah menampilkan kotak kosong/rusak.
 *
 * @returns {Promise<boolean>} true kalau video sungguhan berhasil tampil.
 */
export async function tampilkanVideoPelajaran(pelajaranId) {
  const { box, judul, subjudul, status } = elemenPeraga();
  if (!box) return false;

  const hasil = await mintaUrlVideo(pelajaranId);
  if (!hasil) {
    sembunyikanVideoPelajaran('Videonya belum bisa dibuka. Pilih lagi babnya untuk mencoba ulang.');
    return false;
  }

  let video = document.getElementById(ID_VIDEO);
  if (!video) {
    video = document.createElement('video');
    video.id = ID_VIDEO;
    video.controls = true;
    video.controlsList = 'nodownload'; // Chrome: sembunyikan tombol unduh di kontrol bawaan.
    video.setAttribute('controlsList', 'nodownload noremoteplayback');
    video.setAttribute('disablePictureInPicture', '');
    video.style.cssText =
      'position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:1; background:#000;';
    box.insertBefore(video, box.firstChild);
  }

  video.src = hasil.url;
  video.style.display = 'block';

  // Sembunyikan judul & keterangan di belakang video.
  if (judul) judul.style.display = 'none';
  if (subjudul) subjudul.style.display = 'none';
  if (status) status.hidden = true;

  // Video berhenti otomatis begitu URL bertanda tangan kedaluwarsa —
  // daripada terus memutar berkas yang "seharusnya" sudah tidak bisa
  // diakses lagi kalau videonya dibuka ulang dari awal.
  setTimeout(() => {
    if (video.src === hasil.url) {
      video.pause();
    }
  }, hasil.kedaluwarsaDetik * 1000);

  return true;
}

/**
 * Kembalikan kotak ke judul pelajaran (dipanggil saat berganti peran/pelajaran).
 * @param {string} [pesan] keterangan di bawah judul, mis. "Bab ini belum punya video."
 */
export function sembunyikanVideoPelajaran(pesan = '') {
  const { judul, subjudul, status } = elemenPeraga();
  const video = document.getElementById(ID_VIDEO);
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.style.display = 'none';
  }
  if (judul) judul.style.display = '';
  if (subjudul) subjudul.style.display = '';
  if (status) {
    status.textContent = pesan;
    status.hidden = !pesan;
  }
}
