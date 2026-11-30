/**
 * PERISA AZHARIYAH — Catat pembukaan materi (Tahap 3, 30 Nov 2026).
 *
 * Memanggil RPC catat_buka_materi(), yang memeriksa akses dulu lalu menulis
 * log_akses_materi (dibaca Super Admin di Panel → Aktivitas). Sengaja
 * "kirim lalu lupakan": gagal mencatat tidak boleh menghalangi santri
 * belajar. Dokumen PDF tidak lewat sini — dicatat di server oleh Edge
 * Function buka-dokumen sebelum URL-nya diberikan.
 *
 * @param {'pelajaran'|'video'|'ppt'|'ppt_embed'} jenis
 * @param {string} pelajaranId
 */

import { getSupabaseClient, bacaSesi, SUPABASE_TERKONFIGURASI } from './supabase-client.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function catatBukaMateri(jenis, pelajaranId) {
  if (!SUPABASE_TERKONFIGURASI || !bacaSesi() || !UUID.test(String(pelajaranId || ''))) return;
  try {
    getSupabaseClient()
      .rpc('catat_buka_materi', { p_jenis: jenis, p_pelajaran: pelajaranId })
      .then(({ error }) => { if (error) console.warn('[log-akses]', error.message); }, () => {});
  } catch (_) { /* jangan pernah menghalangi belajar */ }
}
