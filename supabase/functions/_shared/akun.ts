// PERISA AZHARIYAH — Aturan akun individual (30 Nov 2026).
//
// Fungsi MURNI saja (tanpa Supabase), supaya aturan siapa-boleh-jadi-apa
// bisa diuji tanpa basis data hidup — sama seperti akun-aktif.ts.

import type { SessionClaims } from './session-jwt.ts';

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

export type StatusAkun = 'menunggu' | 'aktif' | 'ditolak' | 'ditangguhkan' | 'nonaktif';
export type AksiAkun = 'setujui' | 'tolak' | 'tangguhkan' | 'nonaktifkan' | 'aktifkan';

/**
 * Perpindahan status yang sah. Apa pun di luar tabel ini ditolak — mis.
 * "menyetujui" akun yang sudah ditangguhkan harus lewat 'aktifkan', supaya
 * catatan audit menyebut apa yang sebenarnya terjadi.
 */
const TRANSISI: Record<AksiAkun, { dari: StatusAkun[]; ke: StatusAkun }> = {
  setujui: { dari: ['menunggu'], ke: 'aktif' },
  tolak: { dari: ['menunggu'], ke: 'ditolak' },
  tangguhkan: { dari: ['aktif'], ke: 'ditangguhkan' },
  nonaktifkan: { dari: ['aktif', 'ditangguhkan'], ke: 'nonaktif' },
  aktifkan: { dari: ['ditangguhkan', 'nonaktif', 'ditolak'], ke: 'aktif' },
};

export const AKSI_SAH = Object.keys(TRANSISI) as AksiAkun[];

export function statusSesudah(
  statusSekarang: string,
  aksi: string,
): { ok: true; ke: StatusAkun } | { ok: false; alasan: string } {
  const t = TRANSISI[aksi as AksiAkun];
  if (!t) return { ok: false, alasan: 'Aksi tidak dikenali.' };
  if (!t.dari.includes(statusSekarang as StatusAkun)) {
    return { ok: false, alasan: `Akun berstatus "${statusSekarang}" tidak bisa di-${aksi}.` };
  }
  return { ok: true, ke: t.ke };
}

/**
 * Siapa yang boleh diputuskan oleh Super Admin dari Panel.
 * Akun superadmin sengaja tidak bisa diubah dari sini (termasuk akunnya
 * sendiri) — kalau tidak, satu klik salah bisa mengunci yayasan dari
 * panelnya sendiri.
 */
export function bolehDiputuskan(target: { id: string; jenis: string }, pemutusId: string): string | null {
  if (target.id === pemutusId) return 'Anda tidak bisa mengubah status akun Anda sendiri.';
  if (target.jenis === 'superadmin') return 'Status akun Super Admin hanya bisa diubah pengembang.';
  return null;
}

export function periksaEmail(email: unknown): string | null {
  if (typeof email !== 'string') return 'Email wajib diisi.';
  const e = email.trim();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Format email tidak dikenali.';
  return null;
}

export const PASSWORD_MIN = 8;

export function periksaPassword(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) {
    return `Password minimal ${PASSWORD_MIN} karakter.`;
  }
  if (pw.length > 72) return 'Password maksimal 72 karakter.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password harus berisi huruf dan angka.';
  return null;
}
