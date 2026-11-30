/**
 * PERISA AZHARIYAH — Perpustakaan Dokumen PDF Sungguhan (Fase 3)
 *
 * Mengisi "Modul & Silabus PDF" dengan dokumen PDF asli dari tabel
 * `dokumen` (diisi lewat Studio Kurikulum). Kalau belum ada satu pun,
 * grid-nya mengatakan begitu — sampai 11 September 2026 yang tampil justru
 * empat kartu peraga yang terlihat seperti dokumen resmi yayasan.
 *
 * Pembaca PDF (Tahap 3, 30 Nov 2026): js/ui/pdf-aman.js — halaman digambar
 * ke canvas dengan watermark nama + email pembuka, tanpa tombol unduh/cetak;
 * URL berkasnya berumur pendek dari Edge Function buka-dokumen yang juga
 * mencatat log. Screenshot tetap mungkin — tetapi setiap salinan membawa
 * identitas akun yang membukanya.
 */

import { getSupabaseClient, SUPABASE_TERKONFIGURASI, pesanGalatJaringan } from '../core/supabase-client.js';
import { showToast } from '../core/feedback.js';
import { tampilkanPdfAman } from './pdf-aman.js';

let dokumenTerbitCache = null;

/** Muat seluruh dokumen terbit (lintas jenjang — perpustakaan ini memang dijelajah bebas, bukan dibatasi per jenjang). */
async function muatDokumenTerbit() {
  if (!SUPABASE_TERKONFIGURASI) return [];
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('dokumen')
      .select('id, jenjang, judul, deskripsi, penyusun')
      .eq('status', 'terbit')
      .order('urutan', { ascending: true });
    if (error) {
      console.error('[dokumen-viewer] gagal memuat dokumen:', error.message);
      return [];
    }
    return data || [];
  } catch (e) {
    console.error('[dokumen-viewer] gagal memuat dokumen:', e.message);
    return [];
  }
}

function buatKartu(d) {
  const kartu = document.createElement('div');
  kartu.className = 'pdf-card';
  kartu.dataset.category = d.jenjang;

  const badge = document.createElement('div');
  badge.className = 'pdf-card-badge';
  badge.textContent = `Jenjang ${d.jenjang.toUpperCase()}`;

  const judul = document.createElement('div');
  judul.className = 'pdf-card-title';
  judul.textContent = d.judul;

  const meta = document.createElement('div');
  meta.className = 'pdf-card-meta';
  meta.textContent = `Format: PDF • Penyusun: ${d.penyusun}`;

  const aksi = document.createElement('div');
  aksi.className = 'pdf-card-actions';
  const tombol = document.createElement('button');
  tombol.type = 'button';
  tombol.className = 'btn-enroll-primary';
  tombol.textContent = 'Buka Dokumen';
  tombol.addEventListener('click', () => bukaDokumenAsli(d));
  aksi.appendChild(tombol);

  kartu.append(badge, judul, meta, aksi);
  kartu.addEventListener('click', (e) => {
    if (e.target === tombol) return;
    bukaDokumenAsli(d);
  });
  return kartu;
}

/** Ganti grid peraga dengan dokumen asli. Kembalikan jumlah kartu yang digambar. */
export async function muatDanRenderDokumen() {
  const grid = document.getElementById('pdfDocsGrid');
  if (!grid) return 0;

  if (dokumenTerbitCache === null) {
    dokumenTerbitCache = await muatDokumenTerbit();
  }
  if (!dokumenTerbitCache.length) {
    tampilkanDokumenKosong(grid);
    return 0;
  }

  grid.innerHTML = '';
  dokumenTerbitCache.forEach((d) => grid.appendChild(buatKartu(d)));
  return dokumenTerbitCache.length;
}

/** Grid perpustakaan saat belum ada satu pun dokumen terbit. */
function tampilkanDokumenKosong(grid) {
  grid.replaceChildren();

  const kosong = document.createElement('div');
  kosong.className = 'dokumen-kosong';

  const judul = document.createElement('div');
  judul.className = 'kosong-judul';
  judul.textContent = 'Belum ada dokumen terbit.';

  const sub = document.createElement('div');
  sub.className = 'kosong-sub';
  sub.textContent = 'Silabus dan modul PDF yang diunggah Super Admin akan muncul di sini.';

  kosong.append(judul, sub);
  grid.appendChild(kosong);
}

/** Buka pembaca PDF sungguhan lewat modal docReaderModal yang sudah ada. */
async function bukaDokumenAsli(d) {
  const modal = document.getElementById('docReaderModal');
  const headerTitle = document.getElementById('readerHeaderDocTitle');
  const sheetTitle = document.getElementById('readerSheetTitle');
  const sheetSub = document.getElementById('readerSheetSub');
  const sheetBody = document.getElementById('readerSheetBody');

  if (headerTitle) headerTitle.textContent = d.judul;
  if (sheetTitle) sheetTitle.textContent = d.judul;
  if (sheetSub) sheetSub.textContent = `${d.deskripsi || ''} • Penyusun: ${d.penyusun}`.replace(/^ • /, '');

  if (modal) modal.classList.add('open');
  // Di ponsel, modal ini berperilaku sebagai bottom sheet — lihat
  // PerisaMobile.bukaSheetDokumen() di prototype-mobile.js.
  window.PerisaMobile?.bukaSheetDokumen?.();
  showToast(`Membuka dokumen: "${d.judul}"`);

  if (!sheetBody) return;
  sheetBody.replaceChildren();
  const wadah = document.createElement('div');
  wadah.className = 'pdf-aman';
  const memuat = document.createElement('div');
  memuat.className = 'pdf-aman-status';
  memuat.textContent = 'Memeriksa akses…';
  wadah.appendChild(memuat);
  sheetBody.appendChild(wadah);

  // Tahap 3 (30 Nov 2026): tidak ada lagi <iframe> ke URL publik. Edge
  // Function buka-dokumen memeriksa akses, mencatat log, dan memberi URL
  // berumur pendek; penampil menggambar halaman dengan watermark akun.
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.functions.invoke('buka-dokumen', { body: { dokumen_id: d.id } });
    if (error || !data?.ok) {
      let pesan = data?.error;
      if (!pesan && error?.context) {
        try { pesan = (await error.context.clone().json())?.error; } catch (_) { /* bukan JSON */ }
      }
      throw new Error(pesan || pesanGalatJaringan(error) || 'Gagal membuka dokumen.');
    }
    await tampilkanPdfAman(wadah, data);
  } catch (e) {
    console.error('[dokumen-viewer]', e);
    wadah.replaceChildren();
    const pesan = document.createElement('div');
    pesan.className = 'pdf-aman-status';
    pesan.textContent = e.message || 'Gagal membuka dokumen.';
    wadah.appendChild(pesan);
  }
}
