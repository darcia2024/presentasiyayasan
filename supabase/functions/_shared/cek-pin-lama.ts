// PERISA AZHARIYAH — Pembuktian diri dengan nomor WA + PIN (akun lama).
//
// Dipisah dari auth-login-pin (30 Nov 2026) karena sekarang ada DUA
// pemakainya: auth-login-pin (masih hidup selama masa aktivasi) dan
// aktivasi-akun-lama (akun lama memilih email + password). Keduanya harus
// menegakkan aturan yang sama persis — pesan seragam, penyamaan waktu, dan
// kunci 5x salah — dan kode keamanan yang disalin dua kali adalah kode yang
// suatu hari diperbaiki di satu tempat saja.

import { normalizeNomorWa } from './phone.ts';
import {
  cocokkanPin,
  periksaKunci,
  turunkanHashPin,
  buatSalt,
  PIN_ITERASI,
  PIN_KUNCI_MENIT,
  PIN_MAKS_PERCOBAAN,
} from './pin.ts';

/**
 * SATU pesan untuk tiga keadaan berbeda: nomor tidak terdaftar, akun belum
 * punya PIN, dan PIN salah.
 *
 * Kalau ketiganya dibedakan, siapa pun bisa memakai halaman login sebagai
 * alat untuk menguji "apakah nomor ini keluarga santri PERISA?".
 */
export const PESAN_GAGAL = 'Nomor WhatsApp atau PIN salah.';

/**
 * Untuk nomor yang TIDAK terdaftar, kerjakan tetap satu penurunan PBKDF2
 * yang dibuang hasilnya — tanpa ini selisih waktu jawaban membocorkan
 * apakah sebuah nomor terdaftar.
 */
async function samakanWaktu(pin: string): Promise<void> {
  try {
    await turunkanHashPin(pin, buatSalt(), PIN_ITERASI);
  } catch {
    /* diabaikan — ini murni pengisi waktu */
  }
}

interface BarisKredensial {
  pin_hash: string;
  pin_salt: string;
  pin_iterasi: number;
}

export type HasilCekPin =
  | {
      ok: true;
      jenis: 'wali' | 'staff';
      akunId: string;
      nama: string;
      staffPeran?: 'pengajar' | 'pengurus' | 'superadmin';
      tabelKredensial: 'wali_kredensial' | 'staff_kredensial';
      kolomId: 'wali_id' | 'staff_id';
    }
  | { ok: false; status: number; error: string };

// deno-lint-ignore no-explicit-any
type Klien = any;

/**
 * Periksa nomor + PIN. Mencatat percobaan gagal & penguncian ke audit_log;
 * keberhasilan dicatat pemanggil (aksinya berbeda per pemanggil).
 */
export async function cekPinLama(supabase: Klien, nomorMentah: unknown, pinMentah: unknown): Promise<HasilCekPin> {
  const pinInput = typeof pinMentah === 'string' ? pinMentah.trim() : '';
  if (typeof nomorMentah !== 'string' || !pinInput) {
    return { ok: false, status: 400, error: 'Nomor WhatsApp dan PIN wajib diisi.' };
  }

  const nomorWa = normalizeNomorWa(nomorMentah);
  if (!nomorWa) return { ok: false, status: 400, error: 'Format nomor WhatsApp tidak dikenali.' };

  const [{ data: wali }, { data: staff }] = await Promise.all([
    supabase.from('wali').select('id, nama').eq('nomor_wa', nomorWa).maybeSingle(),
    supabase.from('staff').select('id, nama, peran, aktif').eq('nomor_wa', nomorWa).maybeSingle(),
  ]);

  if (!wali && !staff) {
    await samakanWaktu(pinInput);
    return { ok: false, status: 401, error: PESAN_GAGAL };
  }

  // Staff yang dinonaktifkan diperlakukan seperti tidak ada — pesan yang
  // sama, supaya status kepegawaian seseorang tidak bisa diintip.
  if (staff && !staff.aktif && !wali) {
    await samakanWaktu(pinInput);
    return { ok: false, status: 401, error: PESAN_GAGAL };
  }

  const jenis: 'wali' | 'staff' = wali ? 'wali' : 'staff';
  const akunId: string = wali ? wali.id : staff.id;
  const nama: string = wali ? wali.nama : staff.nama;
  const tabelKredensial = jenis === 'wali' ? 'wali_kredensial' : 'staff_kredensial';
  const kolomId = jenis === 'wali' ? 'wali_id' : 'staff_id';

  const { data: kred } = await supabase
    .from(tabelKredensial)
    .select('pin_hash, pin_salt, pin_iterasi')
    .eq(kolomId, akunId)
    .maybeSingle();

  if (!kred) {
    await samakanWaktu(pinInput);
    return { ok: false, status: 401, error: PESAN_GAGAL };
  }

  // Jatah percobaan diambil SEBELUM PIN diperiksa, dalam satu UPDATE atomik
  // (migrasi 20261024000001).
  const { data: jatah, error: errJatah } = await supabase
    .rpc('pin_ambil_percobaan', {
      p_jenis: jenis,
      p_akun: akunId,
      p_maks: PIN_MAKS_PERCOBAAN,
      p_kunci_menit: PIN_KUNCI_MENIT,
    })
    .single();
  if (errJatah || !jatah) throw errJatah ?? new Error('pin_ambil_percobaan tidak mengembalikan baris');

  if (!jatah.boleh) {
    const kunci = periksaKunci(jatah.terkunci_sampai);
    return {
      ok: false,
      status: 429,
      error: `Akun dikunci sementara karena terlalu banyak percobaan. Coba lagi dalam ${kunci.sisaMenit} menit.`,
    };
  }

  const cocok = await cocokkanPin(pinInput, kred as BarisKredensial);

  if (!cocok) {
    const baruDikunci = periksaKunci(jatah.terkunci_sampai).terkunci;
    await supabase.from('audit_log').insert({
      actor_type: jenis,
      actor_id: akunId,
      aksi: baruDikunci ? 'login_akun_dikunci' : 'login_pin_salah',
      target_type: jenis,
      target_id: akunId,
    });
    if (baruDikunci) {
      return {
        ok: false,
        status: 429,
        error: `Terlalu banyak percobaan. Akun dikunci ${PIN_KUNCI_MENIT} menit. Hubungi pengurus bila lupa PIN.`,
      };
    }
    return { ok: false, status: 401, error: PESAN_GAGAL };
  }

  await supabase.from(tabelKredensial).update({ percobaan: 0, terkunci_sampai: null }).eq(kolomId, akunId);

  return {
    ok: true,
    jenis,
    akunId,
    nama,
    staffPeran: jenis === 'staff' ? staff.peran : undefined,
    tabelKredensial,
    kolomId,
  };
}
