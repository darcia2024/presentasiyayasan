// PERISA AZHARIYAH — Edge Function: buka dokumen PDF (Tahap 3, 30 Nov 2026).
//
// POST { dokumen_id: string }  (header Authorization: Bearer <sesi>)
// -> { ok: true, url, judul, watermark: { nama, email }, kedaluwarsa_detik }
// -> { ok: false, error }
//
// Satu-satunya jalan membaca PDF di bucket privat kurikulum-dokumen. Urutan
// sengaja: periksa akses -> CATAT LOG -> baru beri URL. Log ditulis sebelum
// URL diberikan, jadi tidak ada pembukaan yang lolos tanpa tercatat.
//
// Akses: penyusun berizin publikasi jenjang itu (draf pun boleh, untuk
// ditinjau), atau dokumen TERBIT dan akun punya akses jenjangnya (guru
// berizin, santri/wali lewat kelas). Keputusan di Postgres (boleh_publikasi,
// akses_jenjang) — sama dengan RLS, tidak ditulis ulang di sini.
//
// Nama + email untuk watermark diambil dari tabel akun di server, bukan
// dikirim klien: watermark harus menunjuk pemilik sesi yang sebenarnya.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { gerbangCors, balasJson } from '../_shared/cors.ts';
import { bacaSesiDariHeader } from '../_shared/sesi.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

// Cukup untuk mengunduh berkasnya sekali ke penampil; bukan untuk dibagikan.
const MASA_BERLAKU_DETIK = 90;

Deno.serve(async (req) => {
  const cors = gerbangCors(req);
  if (cors.respons) return cors.respons;
  const hCors = cors.headers;

  try {
    const hasilSesi = await bacaSesiDariHeader(req, hCors);
    if (!hasilSesi.ok) return hasilSesi.respons;
    const { sesi } = hasilSesi;

    const body = await req.json().catch(() => null);
    const dokumenId = body?.dokumen_id;
    if (typeof dokumenId !== 'string' || !dokumenId) {
      return balasJson(hCors, { ok: false, error: 'dokumen_id wajib diisi.' }, 400);
    }

    const { data: dok } = await supabase
      .from('dokumen')
      .select('id, jenjang, judul, status, file_path, file_url')
      .eq('id', dokumenId)
      .maybeSingle();
    if (!dok) return balasJson(hCors, { ok: false, error: 'Dokumen tidak ditemukan.' }, 404);

    const { data: bolehSusun } = await supabase.rpc('boleh_publikasi', {
      p_akun: sesi.akunId, p_modul: null, p_jenjang: dok.jenjang,
    });
    let boleh = bolehSusun === true;
    if (!boleh && dok.status === 'terbit') {
      const { data: bolehBaca } = await supabase.rpc('akses_jenjang', { p_akun: sesi.akunId, p_jenjang: dok.jenjang });
      boleh = bolehBaca === true;
    }
    if (!boleh) {
      return balasJson(hCors, {
        ok: false,
        error: 'Dokumen ini belum dibuka untuk akun Anda. Minta izin atau masuk kelas lewat Super Admin yayasan.',
      }, 403);
    }

    const { data: akun } = await supabase.from('akun').select('nama, email').eq('id', sesi.akunId).maybeSingle();

    const { error: errLog } = await supabase.from('log_akses_materi').insert({
      akun_id: sesi.akunId,
      jenis_materi: 'dokumen',
      materi_id: dok.id,
      judul: dok.judul,
      user_agent: (req.headers.get('user-agent') || '').slice(0, 200),
    });
    if (errLog) {
      // Tanpa log, tidak ada URL — itu inti perlindungannya.
      console.error('[buka-dokumen] gagal mencatat log:', errLog.message);
      return balasJson(hCors, { ok: false, error: 'Gagal membuka dokumen. Coba lagi.' }, 500);
    }

    let url: string | null = null;
    if (dok.file_path) {
      const { data: signed, error } = await supabase.storage
        .from('kurikulum-dokumen')
        .createSignedUrl(dok.file_path, MASA_BERLAKU_DETIK);
      if (error || !signed) {
        console.error('[buka-dokumen] gagal membuat signed URL:', error?.message);
        return balasJson(hCors, { ok: false, error: 'Gagal menyiapkan dokumen. Coba lagi.' }, 500);
      }
      url = signed.signedUrl;
    } else {
      url = dok.file_url; // dokumen lama di bucket publik (sebelum Tahap 3)
    }

    return balasJson(hCors, {
      ok: true,
      url,
      judul: dok.judul,
      watermark: { nama: akun?.nama || 'Pengguna PERISA', email: akun?.email || '' },
      kedaluwarsa_detik: MASA_BERLAKU_DETIK,
    });
  } catch (err) {
    console.error('[buka-dokumen] gagal:', err);
    return balasJson(hCors, { ok: false, error: 'Terjadi kesalahan di server. Coba lagi.' }, 500);
  }
});
