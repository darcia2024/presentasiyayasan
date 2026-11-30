// PERISA AZHARIYAH — Edge Function: akun lama (WA + PIN) pindah ke email + password.
//
// POST { nomor_wa, pin, email, password }
// -> { ok: true }   lalu klien masuk dengan signInWithPassword(email, password)
// -> { ok: false, error }
//
// KEPUTUSAN PEMILIK (30 Nov 2026): akun lama dipindah otomatis, bukan
// daftar ulang. Pemiliknya membuktikan diri SEKALI dengan nomor WA + PIN
// lama (aturan yang sama persis dengan auth-login-pin: pesan seragam,
// penyamaan waktu, kunci 5x salah), lalu memilih email + password.
//
// Pengguna Supabase Auth dibuat dengan id = id akun lama (staff.id/wali.id),
// sehingga seluruh riwayat (absensi, sertifikat, anak-anak wali) tetap
// menempel tanpa satu baris pun dipindah. Email langsung ditandai
// terkonfirmasi: kepemilikan akunnya sudah dibuktikan lewat PIN, dan email
// konfirmasi bergantung pada SMTP yang mungkin belum disiapkan.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { gerbangCors, balasJson } from '../_shared/cors.ts';
import { cekPinLama } from '../_shared/cek-pin-lama.ts';
import { periksaEmail, periksaPassword } from '../_shared/akun.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve(async (req) => {
  const cors = gerbangCors(req);
  if (cors.respons) return cors.respons;
  const hCors = cors.headers;

  try {
    const body = await req.json().catch(() => null);

    // Email & password diperiksa LEBIH DULU, supaya salah ketik password
    // tidak ikut menghabiskan jatah percobaan PIN.
    const salahEmail = periksaEmail(body?.email);
    if (salahEmail) return balasJson(hCors, { ok: false, error: salahEmail }, 400);
    const salahPw = periksaPassword(body?.password);
    if (salahPw) return balasJson(hCors, { ok: false, error: salahPw }, 400);
    const email = String(body.email).trim().toLowerCase();

    const hasil = await cekPinLama(supabase, body?.nomor_wa, body?.pin);
    if (!hasil.ok) return balasJson(hCors, { ok: false, error: hasil.error }, hasil.status);

    const { data: akun } = await supabase.from('akun').select('status, email').eq('id', hasil.akunId).maybeSingle();
    if (!akun) {
      console.error('[aktivasi-akun-lama] akun lama tanpa baris akun:', hasil.akunId);
      return balasJson(hCors, { ok: false, error: 'Data akun belum siap. Hubungi pengurus yayasan.' }, 500);
    }
    if (akun.status !== 'aktif') {
      return balasJson(hCors, { ok: false, error: 'Akun ini tidak aktif. Hubungi pengurus yayasan.' }, 403);
    }
    if (akun.email) {
      return balasJson(hCors, {
        ok: false,
        error: `Akun ini sudah diaktifkan dengan email ${akun.email}. Masuk pakai email itu, atau pakai "Lupa password".`,
      }, 409);
    }

    const { error: errBuat } = await supabase.auth.admin.createUser({
      id: hasil.akunId,
      email,
      password: String(body.password),
      email_confirm: true,
    });
    if (errBuat) {
      if (/already|registered|exists/i.test(errBuat.message)) {
        return balasJson(hCors, { ok: false, error: 'Email ini sudah dipakai akun lain. Pakai email yang berbeda.' }, 409);
      }
      console.error('[aktivasi-akun-lama] createUser gagal:', errBuat.message);
      return balasJson(hCors, { ok: false, error: 'Gagal membuat akun baru. Coba lagi.' }, 500);
    }

    // Trigger akun_dari_pendaftaran sudah mengisi akun.email; ini hanya
    // jaring pengaman kalau trigger belum terpasang.
    await supabase.from('akun').update({ email }).eq('id', hasil.akunId);

    await supabase.from('audit_log').insert({
      actor_type: hasil.jenis,
      actor_id: hasil.akunId,
      aksi: 'aktivasi_akun_lama',
      target_type: 'akun',
      target_id: hasil.akunId,
    });

    return balasJson(hCors, { ok: true });
  } catch (err) {
    console.error('[aktivasi-akun-lama] gagal:', err);
    return balasJson(hCors, { ok: false, error: 'Terjadi kesalahan di server. Coba lagi.' }, 500);
  }
});
