// PERISA AZHARIYAH — Pembacaan sesi dari header Authorization.
//
// Blok enam baris yang sama ("ambil Bearer, verifikasi, balas 401 kalau
// gagal") sebelumnya disalin di enam Edge Function. Disatukan di sini
// bukan demi kerapian, tapi karena kode keamanan yang disalin-tempel
// adalah kode yang cepat atau lambat akan diperbaiki di lima tempat dan
// terlewat di satu tempat.
//
// DUA JENIS SESI (30 Nov 2026). Sejak akun individual, orang masuk dengan
// email + password lewat Supabase Auth. Sesi PIN lama (JWT kustom dari
// auth-login-pin) masih diterima selama masa aktivasi akun lama, lalu
// dipensiunkan bersama auth-login-pin.
//
//   1. Sesi PIN lama  -> diverifikasi HMAC dengan APP_JWT_SECRET, seperti dulu.
//   2. Sesi Supabase Auth -> diverifikasi ke server Auth (getUser), lalu jenis
//      & status akunnya DIBACA DARI TABEL akun, bukan dari klaim token —
//      penangguhan oleh Umi berlaku seketika, tidak menunggu token habis.
//      getUser dipakai, bukan pemeriksaan tanda tangan lokal, karena proyek
//      bisa memakai kunci penandatangan asimetris yang tidak kita pegang.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { balasJson } from './cors.ts';
import { verifikasiSessionJwt, type SessionClaims } from './session-jwt.ts';

export type HasilSesi =
  | { ok: true; sesi: SessionClaims & { akunId: string } }
  | { ok: false; respons: Response };

/** Pesan untuk akun yang ada tapi belum/tidak lagi boleh memakai aplikasi. */
export const PESAN_STATUS: Record<string, string> = {
  menunggu: 'Akun Anda masih menunggu persetujuan Super Admin yayasan.',
  ditolak: 'Pendaftaran akun Anda tidak disetujui. Hubungi pengurus yayasan.',
  ditangguhkan: 'Akun Anda sedang ditangguhkan. Hubungi pengurus yayasan.',
  nonaktif: 'Akun Anda sudah dinonaktifkan. Hubungi pengurus yayasan.',
};

let adminCache: ReturnType<typeof createClient> | null = null;
function klienAdmin() {
  if (!adminCache) {
    adminCache = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminCache;
}

/** Pemetaan jenis akun (tabel akun) ke bentuk sesi yang dipakai seluruh fungsi. */
export function sesiDariAkun(
  akunId: string,
  jenis: string,
): (SessionClaims & { akunId: string }) | null {
  if (jenis === 'superadmin') return { akunId, akunJenis: 'staff', staffPeran: 'superadmin' };
  if (jenis === 'guru') return { akunId, akunJenis: 'staff', staffPeran: 'pengajar' };
  if (jenis === 'wali') return { akunId, akunJenis: 'wali' };
  if (jenis === 'santri') return { akunId, akunJenis: 'santri' };
  return null;
}

/**
 * Baca & verifikasi sesi PERISA dari header Authorization.
 * Mengembalikan respons 401/403 yang sudah jadi kalau tidak sah — pemanggil
 * cukup meneruskannya, tidak perlu menyusun pesan sendiri (dan karena itu
 * tidak bisa lupa menyusunnya).
 */
export async function bacaSesiDariHeader(
  req: Request,
  hCors: Record<string, string>,
): Promise<HasilSesi> {
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();

  const tidakSah = (pesan = 'Sesi tidak valid atau sudah kedaluwarsa.'): HasilSesi => ({
    ok: false,
    respons: balasJson(hCors, { ok: false, error: pesan }, 401),
  });

  if (!token) return tidakSah('Sesi tidak ditemukan. Silakan masuk kembali.');

  // 1. Sesi PIN lama.
  try {
    const sesi = await verifikasiSessionJwt(token);
    // verifikasiSessionJwt sudah memeriksa tanda tangan & kedaluwarsa.
    // Yang belum: memastikan klaim yang kita andalkan memang ADA. Token
    // bertanda tangan sah tapi tanpa akun_jenis tidak boleh diteruskan
    // sebagai sesi setengah jadi ke logika di hilir.
    if ((sesi.akunJenis === 'wali' || sesi.akunJenis === 'staff') && sesi.akunId) {
      return { ok: true, sesi };
    }
  } catch {
    /* bukan sesi PIN — coba Supabase Auth */
  }

  // 2. Sesi Supabase Auth.
  try {
    const admin = klienAdmin();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) return tidakSah();

    const { data: akun } = await admin
      .from('akun')
      .select('jenis, status')
      .eq('id', data.user.id)
      .maybeSingle();
    if (!akun) return tidakSah('Akun ini belum terdaftar di PERISA.');

    if (akun.status !== 'aktif') {
      return {
        ok: false,
        respons: balasJson(hCors, { ok: false, error: PESAN_STATUS[akun.status] ?? 'Akun tidak aktif.' }, 403),
      };
    }

    const sesi = sesiDariAkun(data.user.id, akun.jenis);
    return sesi ? { ok: true, sesi } : tidakSah();
  } catch {
    return tidakSah();
  }
}
