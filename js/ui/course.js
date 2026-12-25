/**
 * PERISA AZHARIYAH — Sub-Tab Modul
 *
 * Tombol putar peraga (togglePlayVideo) serta tab "Pemberitahuan" dan
 * "Catatan & Ulasan" dihapus 26 Des 2026: tombolnya hanya mengaku memutar
 * video, dan kedua tab itu tidak punya sumber data sehingga selalu kosong.
 * Video sungguhan ada di js/ui/video-player.js.
 */

import { playTone, showToast } from '../core/feedback.js';

const SUB_TABS = {
  ringkasan: 'Ringkasan Materi',
  audio: 'Pelafalan Mufrodat',
  kuis: 'Evaluasi Pemahaman'
};

export function switchSubTab(tabName) {
  document.querySelectorAll('.sub-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.subtab === tabName);
  });

  Object.keys(SUB_TABS).forEach((key) => {
    const el = document.getElementById(`subtab-${key}`);
    if (el) el.style.display = key === tabName ? 'block' : 'none';
  });

  showToast(`Membuka: ${SUB_TABS[tabName] || SUB_TABS.ringkasan}`);
  playTone(520, 'sine', 0.08, 0.05);
}

/**
 * Buka satu sub-tab materi LANGSUNG dari sidebar ("Latihan & Evaluasi",
 * "Mufrodat & Pelafalan").
 *
 * Sub-tab hidup di dalam pemutar materi, jadi memanggil switchSubTab saja
 * tidak cukup: kalau santri sedang berada di Dashboard atau Perpustakaan,
 * tab-nya memang berganti tapi tidak ada yang terlihat berubah. Fungsi ini
 * memindahkan tampilan lebih dulu, baru memilih tab-nya.
 *
 * switchMainView dipanggil lewat objek global supaya pembungkus versi
 * mobile (prototype-mobile.js) ikut berjalan — sama alasannya dengan
 * pemanggilan openCertificate di js/ui/syllabus.js.
 */
export function bukaSubTab(tabName) {
  if (window.PrototypeApp?.switchMainView) window.PrototypeApp.switchMainView('kurikulum');
  switchSubTab(tabName);
  // Jeda yang sama dengan bukaModul(): switchMainView mengembalikan gulir ke atas.
  setTimeout(() => {
    document.querySelector('.ref-sub-tabs-bar')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 90);
}

export function claimGameXp() {
  playTone(523.25, 'sine', 0.12, 0.08);
  setTimeout(() => playTone(783.99, 'sine', 0.18, 0.08), 120);
  // AUDIT 10 Sep 2026 (M12): dulu berbunyi "Pemahaman materi modul telah
  // diverifikasi" — kalimat yang mengaku ada pencatatan resmi, padahal
  // blok ini murni peraga dan tidak menulis apa pun. Kuis SUNGGUHAN ada di
  // js/ui/kuis.js dan XP-nya dicatat server.
  showToast('Jawaban tepat!');
}
