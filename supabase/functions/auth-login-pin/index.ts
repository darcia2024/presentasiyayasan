// PERISA AZHARIYAH — Edge Function: masuk dengan nomor WhatsApp + PIN.
//
// POST { nomor_wa: string, pin: string }
// -> { ok: true, access_token, expires_at, akun: {...}, santri?: [...] }
// -> { ok: false, error: string }
//
// MASA PENSIUN (30 Nov 2026). Sejak akun individual, orang masuk dengan
// email + password (Supabase Auth). Fungsi ini tetap hidup selama akun lama
// belum semuanya diaktifkan lewat aktivasi-akun-lama, lalu dihapus. Seluruh
// pemeriksaan nomor + PIN (pesan seragam, penyamaan waktu, kunci 5x salah)
// sekarang ada di _shared/cek-pin-lama.ts dan dipakai bersama aktivasi.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { gerbangCors, balasJson } from '../_shared/cors.ts';
import { cekPinLama } from '../_shared/cek-pin-lama.ts';
import { terbitkanSessionJwt } from '../_shared/session-jwt.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

Deno.serve(async (req) => {
  const cors = gerbangCors(req);
  if (cors.respons) return cors.respons;
  const hCors = cors.headers;

  try {
    const body = await req.json().catch(() => null);
    const hasil = await cekPinLama(supabase, body?.nomor_wa, body?.pin);
    if (!hasil.ok) return balasJson(hCors, { ok: false, error: hasil.error }, hasil.status);

    const { jenis: jenisAkun, akunId, nama: namaAkun, staffPeran } = hasil;

    // Akun yang ditangguhkan/dinonaktifkan Umi tidak boleh masuk lewat
    // pintu lama ini juga.
    const { data: akun } = await supabase.from('akun').select('status').eq('id', akunId).maybeSingle();
    if (akun && akun.status !== 'aktif') {
      return balasJson(hCors, { ok: false, error: 'Akun ini tidak aktif. Hubungi pengurus yayasan.' }, 403);
    }

    let daftarSantri: unknown[] | undefined;
    if (jenisAkun === 'wali') {
      await supabase.from('wali').update({ last_login_at: new Date().toISOString() }).eq('id', akunId);
      const { data: santriList } = await supabase
        .from('santri')
        .select('id, nama, jenjang, inisial, status')
        .eq('wali_id', akunId)
        .eq('status', 'aktif');
      daftarSantri = santriList ?? [];
    }

    const { token, expiresAt } = await terbitkanSessionJwt({ akunId, akunJenis: jenisAkun, staffPeran });

    // nomor_wa TIDAK ikut dicatat (minimisasi data, audit D22).
    await supabase.from('audit_log').insert({
      actor_type: jenisAkun,
      actor_id: akunId,
      aksi: 'login_berhasil',
      target_type: jenisAkun,
      target_id: akunId,
    });

    return balasJson(hCors, {
      ok: true,
      access_token: token,
      expires_at: expiresAt,
      akun: { id: akunId, nama: namaAkun, akun_jenis: jenisAkun, staff_peran: staffPeran ?? null },
      ...(daftarSantri ? { santri: daftarSantri } : {}),
    });
  } catch (err) {
    console.error('[auth-login-pin] gagal:', err);
    return balasJson(hCors, { ok: false, error: 'Terjadi kesalahan di server. Coba lagi.' }, 500);
  }
});
