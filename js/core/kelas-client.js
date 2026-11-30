/**
 * PERISA AZHARIYAH — Kelas Saya: data untuk santri & wali (Tahap 2, 30 Nov 2026).
 *
 * Semua lewat RLS (migrasi 20261130000002): santri/wali hanya membaca
 * santrinya sendiri, kelas yang terbuka untuk jenjangnya, dan permintaannya
 * sendiri; insert permintaan diperiksa basis data (kelas harus terbuka &
 * sejenjang). Tidak ada keputusan akses di berkas ini.
 */

import { getSupabaseClient, pesanGalatJaringan } from './supabase-client.js';

function galat(error, cadangan) {
  if (error?.code === '23505') return new Error('Masih ada permintaan yang menunggu untuk santri ini. Batalkan dulu bila ingin mengganti kelas.');
  return new Error(error?.message || pesanGalatJaringan(error) || cadangan);
}

/** Santri milik sesi ini beserta kelasnya. */
export async function muatSantriDanKelas(santriIds) {
  if (!santriIds.length) return [];
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('santri')
    .select('id, nama, jenjang, kelas_id, kelas_berlaku_sampai, kelas:kelas_id(id, nama, tahun_ajaran)')
    .in('id', santriIds);
  if (error) throw galat(error, 'Gagal memuat data kelas.');
  return data || [];
}

/** Kelas yang menerima permintaan masuk (RLS menyaring ke jenjang santri sendiri). */
export async function daftarKelasTerbuka() {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('kelas')
    .select('id, nama, jenjang, tahun_ajaran, deskripsi')
    .eq('terbuka', true)
    .order('nama');
  if (error) throw galat(error, 'Gagal memuat daftar kelas.');
  return data || [];
}

export async function daftarPermintaanSaya() {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('permintaan_kelas')
    .select('id, santri_id, kelas_id, status, catatan, berlaku_sampai, dibuat_at, diputuskan_at, kelas:kelas_id(nama)')
    .order('dibuat_at', { ascending: false })
    .limit(30);
  if (error) throw galat(error, 'Gagal memuat permintaan.');
  return data || [];
}

export async function mintaMasukKelas(santriId, kelasId) {
  const client = getSupabaseClient();
  const { error } = await client.from('permintaan_kelas').insert({ santri_id: santriId, kelas_id: kelasId });
  if (error) throw galat(error, 'Gagal mengirim permintaan.');
}

export async function batalkanPermintaan(id) {
  const client = getSupabaseClient();
  const { error } = await client.from('permintaan_kelas').delete().eq('id', id).eq('status', 'menunggu');
  if (error) throw galat(error, 'Gagal membatalkan permintaan.');
}
