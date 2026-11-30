/**
 * PERISA AZHARIYAH — Teks watermark yang SAMA untuk semua materi
 * (Tahap 3, 30 Nov 2026).
 *
 * Video, pemutar PPT, dan penampil PDF menandai layar dengan identitas
 * pembuka: nama (dan nama anak bila wali), email, serta tanggal. Dulu video
 * & PPT hanya memakai nama — dua guru bernama "Ustazah Nadia" tidak bisa
 * dibedakan dari tangkapan layarnya. Email membuatnya menunjuk satu akun.
 *
 * Teks ini hanya dipasang lewat textContent / fillText — tidak pernah
 * dirangkai jadi HTML.
 */

import { bacaSesi } from './supabase-client.js';

export function teksWatermark({ denganWaktu = true } = {}) {
  const sesi = bacaSesi();
  if (!sesi?.akun) return '';
  let nama = sesi.akun.nama || '';
  if (sesi.akun.akun_jenis === 'wali' && sesi.santriAktifId) {
    const anak = (sesi.santri || []).find((s) => s.id === sesi.santriAktifId);
    if (anak) nama = `${anak.nama} • ${nama}`;
  }
  const waktu = denganWaktu
    ? new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
    : '';
  return [nama, sesi.akun.email, waktu].filter(Boolean).join(' • ');
}
