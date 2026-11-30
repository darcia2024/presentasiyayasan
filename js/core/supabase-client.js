/**
 * PERISA AZHARIYAH — Klien Supabase & Penyimpanan Sesi
 *
 * DUA JENIS SESI (30 Nov 2026):
 *   - mode 'auth'  — akun individual: email + password lewat Supabase Auth.
 *     Token akses & refresh disimpan & diperbarui sendiri oleh supabase-js
 *     di localStorage 'perisa.auth'. 'perisa.sesi' hanya menyimpan data
 *     tampilan (akun, daftar santri, santri aktif) + salinan token terbaru
 *     untuk unggahan XHR.
 *   - tanpa mode   — sesi PIN lama dari auth-login-pin (JWT kustom, dipasang
 *     lewat header Authorization statis). Tetap jalan selama masa aktivasi.
 *
 * Bentuk objek sesi sengaja SAMA untuk keduanya, supaya seluruh aplikasi
 * yang membaca bacaSesi().akun tidak perlu tahu bedanya.
 */

import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_TERKONFIGURASI } from '../config.js';

const STORAGE_KEY = 'perisa.sesi';
export const AUTH_STORAGE_KEY = 'perisa.auth';

/** @typedef {{id:string, nama:string, akun_jenis:'wali'|'staff'|'santri', staff_peran:string|null, email?:string}} Akun */
/** @typedef {{id:string, nama:string, jenjang:string, inisial:string, status:string}} ProfilSantri */
/** @typedef {{mode?:'auth', token:string, expiresAt:number, akun:Akun, santri:ProfilSantri[], santriAktifId:string|null}} Sesi */

export { SUPABASE_TERKONFIGURASI };

/** Baca sesi tersimpan. null kalau belum login atau sudah kedaluwarsa. */
export function bacaSesi() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    /** @type {Sesi} */
    const sesi = JSON.parse(raw);
    // Sesi Supabase Auth hidup selama refresh token-nya masih tersimpan;
    // kalau supabase-js membuangnya (logout di tab lain, refresh gagal),
    // data tampilannya ikut tidak berlaku.
    const mati = sesi.mode === 'auth'
      ? !localStorage.getItem(AUTH_STORAGE_KEY)
      : !sesi.token || sesi.expiresAt * 1000 < Date.now();
    if (mati) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return sesi;
  } catch (_) {
    return null;
  }
}

/** @param {Sesi} sesi */
export function simpanSesi(sesi) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sesi));
}

/** @param {string} santriId */
export function pilihProfilSantri(santriId) {
  const sesi = bacaSesi();
  if (!sesi) return;
  sesi.santriAktifId = santriId;
  simpanSesi(sesi);
}

export function keluar() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

/** Salin token akses terbaru (dipanggil saat supabase-js memperbaruinya). */
export function perbaruiTokenSesi(token) {
  const sesi = bacaSesi();
  if (!sesi || sesi.mode !== 'auth' || !token) return;
  sesi.token = token;
  simpanSesi(sesi);
}

let clientCache = null;
let clientCacheToken = null;

/**
 * Klien Supabase.
 *
 * Sesi Supabase Auth (dan belum login): satu klien yang menyimpan &
 * memperbarui sesinya sendiri — signInWithPassword lewat klien ini langsung
 * membuat permintaan berikutnya membawa token yang benar.
 * Sesi PIN lama: token kustom dipasang sebagai header Authorization, seperti
 * sebelum 30 Nov 2026.
 */
export function getSupabaseClient() {
  if (!SUPABASE_TERKONFIGURASI) {
    throw new Error(
      'Supabase belum dikonfigurasi (SUPABASE_URL/SUPABASE_ANON_KEY kosong). ' +
        'Jalankan npm run build setelah mengisi .env, atau lihat DEPLOY.md.',
    );
  }
  if (typeof window.supabase === 'undefined') {
    throw new Error('Pustaka Supabase (vendor/supabase/*.min.js) belum termuat.');
  }

  const sesi = bacaSesi();
  // Kunci cache: token PIN lama, atau 'auth' untuk klien Supabase Auth.
  const kunci = sesi && sesi.mode !== 'auth' ? sesi.token : 'auth';

  if (clientCache && clientCacheToken === kunci) return clientCache;

  clientCache = kunci === 'auth'
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: AUTH_STORAGE_KEY,
        },
      })
    : window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${kunci}` } },
      });
  clientCacheToken = kunci;
  return clientCache;
}

/** Panggil ulang setelah simpanSesi()/keluar() supaya klien memakai token terbaru. */
export function segarkanKlien() {
  clientCache = null;
}

/**
 * Pesan galat SDK Supabase yang tidak punya padanan dari server kita sendiri.
 *
 * Kalau permintaan sama sekali tidak sampai (server tak terjangkau, internet
 * putus, project Supabase sedang di-pause), SDK hanya memberi pesan Inggris
 * "Failed to send a request to the Edge Function" — dan pengguna mengira
 * nomor atau PIN-nya yang salah. Dikembalikan null kalau galatnya bukan
 * jenis ini, supaya pemanggil tetap memakai pesannya sendiri.
 *
 * @param {{ name?: string } | null | undefined} error
 * @returns {string | null}
 */
export function pesanGalatJaringan(error) {
  if (error?.name === 'FunctionsFetchError') {
    return 'Server PERISA sedang tidak bisa dihubungi. Periksa internet Anda, lalu coba lagi beberapa saat lagi. Kalau tetap gagal, hubungi pengurus yayasan.';
  }
  if (error?.name === 'FunctionsRelayError') {
    return 'Server PERISA sedang bermasalah. Coba lagi beberapa saat lagi.';
  }
  return null;
}
