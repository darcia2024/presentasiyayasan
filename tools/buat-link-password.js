#!/usr/bin/env node
/**
 * PERISA AZHARIYAH — Buat link ganti password
 *
 * Untuk pemilik akun yang perlu membuat password sendiri selama email
 * (SMTP) belum dipasang. Link dikirim langsung ke orangnya lewat WhatsApp.
 *
 *   node tools/buat-link-password.js <email akun> [--situs https://alamat]
 *
 * Password lama tetap berlaku sampai password baru disimpan. Link hanya bisa
 * dipakai sekali dan ada batas waktunya (Supabase → Authentication → Email →
 * Email OTP Expiration). Membuat link baru membatalkan link sebelumnya.
 *
 * Memakai SUPABASE_SERVICE_ROLE_KEY dari .env, jadi hanya jalan di laptop
 * pengembang dan tidak pernah ikut terbit.
 */

'use strict';

const SITUS_BAKU = 'https://presentasiyayasan.vercel.app';

/** Pasangan bacaTokenPassword() di js/core/link-password.js. */
function susunLink(situs, token) {
  return `${String(situs).replace(/\/+$/, '')}/#atur-password=${token}`;
}

async function panggil(jalur, opsi = {}) {
  const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${process.env.SUPABASE_URL}${jalur}`, {
    ...opsi,
    headers: { 'Content-Type': 'application/json', apikey: kunci, Authorization: `Bearer ${kunci}` },
  });
  const isi = await res.json().catch(() => null);
  if (!res.ok) throw new Error(isi?.msg || isi?.message || `Server menjawab HTTP ${res.status}.`);
  return isi;
}

async function utama(argv) {
  const email = String(argv[0] || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Tulis email akunnya. Contoh: node tools/buat-link-password.js nama@email.com');
  }
  const i = argv.indexOf('--situs');
  const situs = i >= 0 ? argv[i + 1] : SITUS_BAKU;
  if (!/^https?:\/\/[^\s/]+\/?$/.test(situs || '')) throw new Error('Alamat --situs tidak dikenali.');

  const env = require('./env');
  env.load();
  env.require(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']);

  const [akun] = await panggil(`/rest/v1/akun?email=eq.${encodeURIComponent(email)}&select=nama,jenis,status`);
  if (!akun) throw new Error(`Tidak ada akun PERISA dengan email ${email}.`);
  if (akun.status !== 'aktif') throw new Error(`Akun ${akun.nama} berstatus "${akun.status}". Setujui atau aktifkan dulu di Panel.`);

  const hasil = await panggil('/auth/v1/admin/generate_link', {
    method: 'POST',
    body: JSON.stringify({ type: 'recovery', email }),
  });
  if (!hasil?.hashed_token) throw new Error('Server tidak memberi token. Coba lagi.');

  console.log(`
  Akun  : ${akun.nama} (${akun.jenis})
  Email : ${email}

  ${susunLink(situs, hasil.hashed_token)}

  Kirim langsung ke orangnya, jangan ke grup: siapa pun yang memegang
  link ini bisa mengganti password akun tersebut. Sekali pakai.
`);
}

if (require.main === module) {
  utama(process.argv.slice(2)).catch((e) => {
    console.error(`\n  GAGAL: ${e.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { susunLink };
