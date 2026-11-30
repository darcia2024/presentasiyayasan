// PERISA AZHARIYAH — Akses materi dari Edge Function (Tahap 2, 30 Nov 2026).
//
// Keputusan "boleh membuka materi ini?" TIDAK ditulis ulang di TypeScript.
// Satu-satunya sumber adalah fungsi Postgres akses_pelajaran() /
// akses_pelajaran_santri() (migrasi 20261130000002) — yang sama dengan yang
// dipakai RLS. Dua salinan aturan yang sama pasti suatu hari berbeda.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

/** Akun (guru, santri, wali, Super Admin) boleh membuka pelajaran ini. */
export async function bolehBukaPelajaran(
  supabase: SupabaseClient,
  akunId: string,
  pelajaranId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('akses_pelajaran', { p_akun: akunId, p_pelajaran: pelajaranId });
  if (error) {
    console.error('[akses-materi] akses_pelajaran gagal:', error.message);
    return false;
  }
  return data === true;
}

/** Santri tertentu (bukan akun pemanggil) boleh belajar pelajaran ini. */
export async function santriBolehBukaPelajaran(
  supabase: SupabaseClient,
  santriId: string,
  pelajaranId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('akses_pelajaran_santri', { p_santri: santriId, p_pelajaran: pelajaranId });
  if (error) {
    console.error('[akses-materi] akses_pelajaran_santri gagal:', error.message);
    return false;
  }
  return data === true;
}

export const PESAN_TANPA_AKSES =
  'Materi ini belum dibuka untuk akun Anda. Minta izin atau masuk kelas lewat Super Admin yayasan.';
