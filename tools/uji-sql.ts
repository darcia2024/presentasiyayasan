// PERISA AZHARIYAH — Jalankan berkas SQL ke basis data lewat SUPABASE_DB_URL (.env).
//
//   deno run --no-config --allow-net --allow-read --allow-env --allow-sys tools/uji-sql.ts <berkas.sql> [--commit]
//
// TANPA --commit: berkas dijalankan dalam satu transaksi yang lalu DIBATALKAN
// — dipakai untuk uji (tests/sql/*.sql) dan uji coba migrasi sebelum dipasang.
// DENGAN --commit: perubahan disimpan (memasang migrasi). Jangan pakai
// --commit untuk berkas di tests/sql/.
//
// --no-config wajib: deno.json repo ini memakai node_modules manual, sedangkan
// skrip ini mengambil driver postgres langsung dari npm.

import postgres from 'npm:postgres@3.4.5';

const env = Object.fromEntries(
  Deno.readTextFileSync('.env').split(/\r?\n/).filter((b) => /^[A-Z_]+=/.test(b))
    .map((b) => [b.slice(0, b.indexOf('=')), b.slice(b.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
);
const url = env.SUPABASE_DB_URL;
if (!url) throw new Error('SUPABASE_DB_URL belum diisi di .env');
const berkas = Deno.args[0];
if (!berkas) throw new Error('Pakai: tools/uji-sql.ts <berkas.sql> [--commit]');
const commit = Deno.args.includes('--commit');
const sqlTeks = Deno.readTextFileSync(berkas);

const sql = postgres(url, { ssl: 'require', max: 1, onnotice: (n) => console.log('NOTICE:', n.message) });
try {
  await sql.begin(async (tx) => {
    await tx.unsafe(sqlTeks);
    if (!commit) throw new Error('__BATAL__');
  });
  console.log('SELESAI: perubahan DISIMPAN.');
} catch (e) {
  const pesan = (e as Error).message;
  if (pesan === '__BATAL__') console.log('Lolos tanpa galat; transaksi DIBATALKAN (tidak ada yang berubah).');
  else {
    console.log(pesan);
    Deno.exitCode = /HASIL UJI .* — 0 gagal/.test(pesan) ? 0 : 1;
  }
} finally {
  await sql.end();
}
