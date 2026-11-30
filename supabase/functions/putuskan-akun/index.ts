// PERISA AZHARIYAH — Edge Function: Super Admin memutuskan status akun (30 Nov 2026).
//
// POST { akun_id, aksi: 'setujui'|'tolak'|'tangguhkan'|'nonaktifkan'|'aktifkan', alasan? }
//   (header Authorization: Bearer <sesi Super Admin>)
// -> { ok: true, akun: { id, status } }
// -> { ok: false, error }
//
// Satu-satunya jalan status akun berubah: tabel akun sengaja tidak punya
// kebijakan tulis untuk peramban. Selain akun.status, fungsi ini
// menyinkronkan kolom lama yang dibaca kebijakan yang sudah ada:
//   - guru   -> staff.aktif   (auth_is_staff, periksaStaffAktif)
//   - santri -> santri.status (periksaSantriBolehBelajar, kebijakan wali)
// dan mem-ban/membuka akun di Supabase Auth, supaya akun yang ditangguhkan
// tidak bisa memperbarui tokennya lagi.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { gerbangCors, balasJson } from '../_shared/cors.ts';
import { bacaSesiDariHeader } from '../_shared/sesi.ts';
import { periksaStaffAktif, KOLOM_STAFF } from '../_shared/akun-aktif.ts';
import { statusSesudah, bolehDiputuskan, AKSI_SAH } from '../_shared/akun.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** Ban "selamanya" — Supabase Auth menerima durasi, bukan bendera. */
const BAN_PERMANEN = '876000h';

Deno.serve(async (req) => {
  const cors = gerbangCors(req);
  if (cors.respons) return cors.respons;
  const hCors = cors.headers;

  try {
    const hasilSesi = await bacaSesiDariHeader(req, hCors);
    if (!hasilSesi.ok) return hasilSesi.respons;
    const { sesi } = hasilSesi;

    const { data: barisStaff } = await supabase.from('staff').select(KOLOM_STAFF).eq('id', sesi.akunId).maybeSingle();
    const berhak = periksaStaffAktif(barisStaff, sesi, true);
    if (!berhak.boleh) return balasJson(hCors, { ok: false, error: berhak.alasan! }, 403);

    const body = await req.json().catch(() => null);
    const akunId = typeof body?.akun_id === 'string' ? body.akun_id : '';
    const aksi = typeof body?.aksi === 'string' ? body.aksi : '';
    const alasan = typeof body?.alasan === 'string' ? body.alasan.trim().slice(0, 300) : '';

    if (!akunId) return balasJson(hCors, { ok: false, error: 'akun_id wajib diisi.' }, 400);
    if (!AKSI_SAH.includes(aksi as typeof AKSI_SAH[number])) {
      return balasJson(hCors, { ok: false, error: 'Aksi tidak dikenali.' }, 400);
    }
    if ((aksi === 'tolak' || aksi === 'tangguhkan' || aksi === 'nonaktifkan') && alasan.length < 3) {
      return balasJson(hCors, { ok: false, error: 'Tuliskan alasannya (minimal 3 karakter).' }, 400);
    }

    const { data: target } = await supabase
      .from('akun')
      .select('id, jenis, nama, status')
      .eq('id', akunId)
      .maybeSingle();
    if (!target) return balasJson(hCors, { ok: false, error: 'Akun tidak ditemukan.' }, 404);

    const larangan = bolehDiputuskan(target, sesi.akunId);
    if (larangan) return balasJson(hCors, { ok: false, error: larangan }, 403);

    const pindah = statusSesudah(target.status, aksi);
    if (!pindah.ok) return balasJson(hCors, { ok: false, error: pindah.alasan }, 409);

    // Hanya berhasil kalau statusnya MASIH sama dengan yang dibaca — dua
    // Super Admin yang menekan tombol bersamaan tidak saling menimpa.
    const { data: hasil, error: errUbah } = await supabase
      .from('akun')
      .update({
        status: pindah.ke,
        alasan_status: alasan || null,
        diputuskan_oleh: sesi.akunId,
        diputuskan_at: new Date().toISOString(),
      })
      .eq('id', akunId)
      .eq('status', target.status)
      .select('id, status')
      .maybeSingle();
    if (errUbah) throw errUbah;
    if (!hasil) {
      return balasJson(hCors, { ok: false, error: 'Status akun ini baru saja diubah orang lain. Muat ulang daftarnya.' }, 409);
    }

    const aktif = pindah.ke === 'aktif';
    if (target.jenis === 'guru') {
      await supabase.from('staff').update({ aktif }).eq('id', akunId);
    } else if (target.jenis === 'santri') {
      await supabase.from('santri').update({ status: aktif ? 'aktif' : 'nonaktif' }).eq('id', akunId);
    }

    // Akun lama yang belum aktivasi belum punya pengguna Supabase Auth —
    // galat "user not found" di sini wajar dan diabaikan.
    const { error: errBan } = await supabase.auth.admin.updateUserById(akunId, {
      ban_duration: aktif ? 'none' : BAN_PERMANEN,
    });
    if (errBan && !/not.?found/i.test(errBan.message)) {
      console.error('[putuskan-akun] gagal mengubah ban Supabase Auth:', errBan.message);
    }

    await supabase.from('audit_log').insert({
      actor_type: 'staff',
      actor_id: sesi.akunId,
      aksi: `akun_${aksi}`,
      target_type: 'akun',
      target_id: akunId,
      detail: { jenis: target.jenis, nama: target.nama, dari: target.status, ke: pindah.ke, alasan: alasan || null },
    });

    return balasJson(hCors, { ok: true, akun: hasil });
  } catch (err) {
    console.error('[putuskan-akun] gagal:', err);
    return balasJson(hCors, { ok: false, error: 'Terjadi kesalahan di server. Coba lagi.' }, 500);
  }
});
