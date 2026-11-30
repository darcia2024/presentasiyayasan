/**
 * PERISA AZHARIYAH — Lapisan Akses Data Guru (Fase D)
 *
 * Kelas yang diampu, lembar pertemuan, dan absensi. Seluruh penulisan
 * mengandalkan RLS dari migrasi 20260913000001 — kalau sesi yang login bukan
 * pengampu kelasnya, Supabase yang menolak, bukan kode ini.
 *
 * Tidak ada Edge Function di sini, dan itu disengaja: yang ditulis guru
 * adalah catatannya sendiri tentang kelas yang ia ampu. Tidak ada nilai yang
 * bisa dicurangi seperti XP, tidak ada identitas yang harus diterbitkan
 * server seperti sertifikat. Alasan lengkapnya ada di kepala migrasinya.
 */

import { getSupabaseClient, bacaSesi } from './supabase-client.js';
import { jenjangAktif } from '../ui/fase.js';
import { SEMATAN_EMBED, embedBelumTersedia } from './onedrive.js';

const TABEL_KELAS = 'kelas';
const TABEL_SANTRI = 'santri';
const TABEL_PERTEMUAN = 'pertemuan';
const TABEL_ABSENSI = 'absensi';

export const STATUS_HADIR = ['hadir', 'izin', 'sakit', 'alfa'];

function lemparJikaError(error, konteks) {
  if (error) throw new Error(`${konteks}: ${error.message}`);
}

/**
 * Lihat catatan panjang di js/core/curriculum-client.js: RLS yang menolak
 * UPDATE/DELETE membuat PostgREST menjawab 200 dengan NOL baris, bukan
 * error. Tanpa pemeriksaan ini, antarmuka akan berkata "tersimpan" untuk
 * penyimpanan yang tidak pernah terjadi.
 */
function lemparJikaTakAdaBaris(data, konteks) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`${konteks}: tidak ada baris yang berubah (kemungkinan izin ditolak).`);
  }
}

/**
 * Tanggal hari ini menurut WIB, dalam bentuk YYYY-MM-DD.
 *
 * TIDAK memakai toISOString().slice(0,10) — itu tanggal UTC, dan guru yang
 * mencatat pertemuan sebelum pukul 07.00 WIB akan menyimpannya ke tanggal
 * KEMARIN tanpa ada yang menyadarinya. Bug yang persis sama pernah membuat
 * streak lencana putus tanpa sebab (lihat supabase/functions/_shared/waktu.ts).
 */
export function tanggalHariIniWib() {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

/* -------------------------------------------------------------- KELAS --- */

/**
 * Kelas yang diampu sesi yang sedang login.
 *
 * Tidak perlu menyaring `pengajar_id` di sini: kebijakan kelas_select_staff
 * sudah membatasi pengajar ke kelas ampuannya sejak audit S7. Menyaring
 * ulang di klien hanya akan menyembunyikan kelas dari pengurus, yang memang
 * berhak melihat semuanya.
 */
export async function daftarKelasSaya() {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_KELAS)
    .select('id, nama, jenjang, tahun_ajaran, pengajar_id')
    .order('nama', { ascending: true });
  lemparJikaError(error, 'Gagal memuat daftar kelas');
  return data || [];
}

/**
 * Jenjang materi yang pantas dibuka untuk sesi STAFF yang sedang login.
 *
 * MASALAH YANG DISELESAIKAN. Halaman Kurikulum memuat materinya dari jenjang
 * SANTRI yang sedang aktif — cara yang benar untuk wali, tapi staff tidak
 * punya santri. Akibatnya guru yang membuka Kurikulum selalu disambut
 * "Belum ada modul untuk jenjang ini", padahal modulnya terbit dan santri
 * bisa melihatnya. Di fase guru-first ini, layar itu justru yang dipakai
 * memproyeksikan materi di depan kelas.
 *
 * Urutan penentuannya:
 *   1. Jenjang kelas yang diampu — paling tepat, itu yang ia ajar.
 *   2. Kalau tidak mengampu kelas apa pun (mis. pengurus), jenjang pertama
 *      yang berlaku di fase ini.
 *
 * Jenjang dari kelas tetap disaring terhadap jenjangAktif(): kelas SMP yang
 * terlanjur dibuat saat SMP masih terkunci tidak boleh menarik guru ke materi
 * yang sengaja disembunyikan.
 */
export async function jenjangUntukSesiStaff() {
  const aktif = jenjangAktif();
  try {
    const kelas = await daftarKelasSaya();
    const cocok = kelas.map((k) => k.jenjang).find((j) => aktif.includes(j));
    if (cocok) return cocok;
  } catch (_) {
    // Gagal memuat kelas bukan alasan membiarkan halaman materi kosong —
    // jatuh ke jenjang baku di bawah.
  }
  return aktif[0];
}

/**
 * Kategori staff yang sedang login: 'internal' | 'eksternal'.
 *
 * Dipakai HANYA untuk memilih kalimat yang tepat di layar, bukan sebagai
 * penjaga. Penjagaannya ada di auth_kelas_diampu() dan kebijakan RLS
 * (20260913000003) — guru eksternal yang memalsukan nilai ini di peramban
 * tetap mendapat nol baris dari server.
 *
 * Membaca barisnya sendiri diizinkan kebijakan `staff_select_self`. Gagal
 * baca dijawab 'internal' supaya guru sungguhan yang jaringannya sedang
 * bermasalah tidak dituduh eksternal dan dikirim ke pesan yang salah.
 *
 * Kegagalannya DICATAT ke console, tidak ditelan diam-diam. Versi pertama
 * fungsi ini mengambil id dari `sesi.akunId` — kolom yang tidak pernah ada;
 * bacaSesi() menaruhnya di `sesi.akun.id`. Query-nya selalu galat, jalur
 * mundur selalu menjawab 'internal', dan layarnya terlihat wajar. Jalur
 * mundur yang diam mengubah kesalahan menjadi jawaban yang salah.
 */
export async function kategoriStaffSaya() {
  const akunId = bacaSesi()?.akun?.id;
  if (!akunId) return 'internal';
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('staff')
    .select('kategori')
    .eq('id', akunId)
    .maybeSingle();
  if (error || !data) {
    console.error('[guru-client] gagal membaca kategori staff:', error?.message || 'baris kosong');
    return 'internal';
  }
  return data.kategori === 'eksternal' ? 'eksternal' : 'internal';
}

/** Santri aktif di satu kelas, urut nama — urutan absen yang dipakai guru. */
export async function daftarSantriKelas(kelasId) {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_SANTRI)
    .select('id, nama, inisial, status')
    .eq('kelas_id', kelasId)
    .eq('status', 'aktif')
    .order('nama', { ascending: true });
  lemparJikaError(error, 'Gagal memuat daftar santri');
  return data || [];
}

/* ---------------------------------------------------------- PERTEMUAN --- */

/** Riwayat lembar pertemuan satu kelas, terbaru lebih dulu. */
export async function daftarPertemuan(kelasId, batas = 30) {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_PERTEMUAN)
    .select('id, kelas_id, tanggal, materi_dari, materi_sampai, evaluasi, updated_at')
    .eq('kelas_id', kelasId)
    .order('tanggal', { ascending: false })
    .limit(batas);
  lemparJikaError(error, 'Gagal memuat riwayat pertemuan');
  return data || [];
}

/** Satu lembar pertemuan untuk tanggal tertentu, atau null kalau belum ada. */
export async function ambilPertemuan(kelasId, tanggal) {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_PERTEMUAN)
    .select('id, kelas_id, tanggal, dicatat_oleh, materi_dari, materi_sampai, evaluasi')
    .eq('kelas_id', kelasId)
    .eq('tanggal', tanggal)
    .maybeSingle();
  lemparJikaError(error, 'Gagal memuat lembar pertemuan');
  return data;
}

/**
 * Buat lembar pertemuan untuk satu tanggal, atau ambil yang sudah ada.
 *
 * Dua guru (pengampu dan penggantinya) bisa membuka kelas yang sama nyaris
 * bersamaan. Batasan unique (kelas_id, tanggal) di basis data yang menjadi
 * wasitnya; di sini tabrakannya ditangkap dan diubah jadi "ambil yang sudah
 * ada" — bukan dilemparkan sebagai galat ke wajah guru yang tidak melakukan
 * apa pun yang salah.
 */
export async function bukaAtauBuatPertemuan(kelasId, tanggal, staffId) {
  const adaDulu = await ambilPertemuan(kelasId, tanggal);
  if (adaDulu) return adaDulu;

  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_PERTEMUAN)
    .insert({ kelas_id: kelasId, tanggal, dicatat_oleh: staffId || null })
    .select('id, kelas_id, tanggal, dicatat_oleh, materi_dari, materi_sampai, evaluasi')
    .single();

  if (error) {
    // 23505 = unique_violation: seseorang menyelipkan lembar untuk tanggal
    // yang sama di antara pemeriksaan di atas dan insert ini.
    if (error.code === '23505') {
      const susulan = await ambilPertemuan(kelasId, tanggal);
      if (susulan) return susulan;
    }
    lemparJikaError(error, 'Gagal membuat lembar pertemuan');
  }
  return data;
}

/** Simpan isi lembar pertemuan (cakupan materi + evaluasi kelas). */
export async function simpanPertemuan(pertemuanId, isi) {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_PERTEMUAN)
    .update({
      materi_dari: isi.materi_dari ?? null,
      materi_sampai: isi.materi_sampai ?? null,
      evaluasi: isi.evaluasi ?? null,
    })
    .eq('id', pertemuanId)
    .select('id');
  lemparJikaError(error, 'Gagal menyimpan lembar pertemuan');
  lemparJikaTakAdaBaris(data, 'Gagal menyimpan lembar pertemuan');
}

export async function hapusPertemuan(pertemuanId) {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_PERTEMUAN)
    .delete()
    .eq('id', pertemuanId)
    .select('id');
  lemparJikaError(error, 'Gagal menghapus lembar pertemuan');
  lemparJikaTakAdaBaris(data, 'Gagal menghapus lembar pertemuan');
}

/* ------------------------------------------------------------ ABSENSI --- */

/** Baris absensi yang sudah tersimpan untuk satu pertemuan. */
export async function ambilAbsensi(pertemuanId) {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_ABSENSI)
    .select('pertemuan_id, santri_id, status, catatan')
    .eq('pertemuan_id', pertemuanId);
  lemparJikaError(error, 'Gagal memuat absensi');
  return data || [];
}

/**
 * Simpan seluruh absensi satu pertemuan sekaligus.
 *
 * Satu upsert untuk semua baris, bukan satu permintaan per santri: kelas
 * berisi 25 anak, dan 25 permintaan berurutan membuat penyimpanan terasa
 * menggantung sekaligus membuka peluang setengahnya tersimpan kalau
 * jaringan putus di tengah.
 *
 * @param {Array<{santri_id:string, status:string, catatan?:string}>} baris
 */
export async function simpanAbsensi(pertemuanId, baris) {
  if (!Array.isArray(baris) || baris.length === 0) return;

  const muatan = baris.map((b) => ({
    pertemuan_id: pertemuanId,
    santri_id: b.santri_id,
    status: STATUS_HADIR.includes(b.status) ? b.status : 'hadir',
    catatan: b.catatan?.trim() ? b.catatan.trim() : null,
  }));

  const client = getSupabaseClient();
  const { data, error } = await client
    .from(TABEL_ABSENSI)
    .upsert(muatan, { onConflict: 'pertemuan_id,santri_id' })
    .select('santri_id');
  lemparJikaError(error, 'Gagal menyimpan absensi');
  lemparJikaTakAdaBaris(data, 'Gagal menyimpan absensi');
}

/* ----------------------------------------------------- DASHBOARD GURU --- */

/** Tanggal WIB `geser` hari dari hari ini, YYYY-MM-DD. */
function tanggalWibGeser(geser) {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000 + geser * 86400000);
  return wib.toISOString().slice(0, 10);
}

/**
 * Seluruh angka Dashboard Guru dalam satu pemanggilan (24 Okt 2026).
 *
 * Polanya sama dengan ambilDashboardYayasan() di pengurus-client.js: satu
 * pemuatan supaya "Perlu Perhatian", ringkasan, dan kartu kelas
 * menceritakan keadaan yang sama. Empat kueri untuk SEMUA kelas sekaligus
 * — bukan empat kueri per kelas — karena satu guru bisa memegang tiga
 * kelas (≈75 anak) dan layar ini dibuka setiap hari.
 *
 * Batas baris aman: pertemuan satu guru ≈20 per kelas per semester, absensi
 * hanya 30 hari terakhir (≈25 anak × 8 pertemuan × 3 kelas = 600 baris).
 *
 * RLS-lah yang membatasi ke kelas ampuan (kelas_select_staff,
 * pertemuan_select_staff, absensi_select_staff) — kode ini tidak menyaring.
 */
export async function ambilDashboardGuru() {
  const client = getSupabaseClient();
  const [kelas, kategori] = await Promise.all([daftarKelasSaya(), kategoriStaffSaya()]);
  const idKelas = kelas.map((k) => k.id);

  const batas30 = tanggalWibGeser(-30);
  if (!idKelas.length) return { kategori, kelas: [], santri: [], pertemuan: [], absensi: [], batas30 };

  const [santri, pertemuan] = await Promise.all([
    client.from(TABEL_SANTRI).select('id, nama, kelas_id')
      .in('kelas_id', idKelas).eq('status', 'aktif').order('nama'),
    client.from(TABEL_PERTEMUAN).select('id, kelas_id, tanggal, materi_dari, materi_sampai, evaluasi')
      .in('kelas_id', idKelas).order('tanggal', { ascending: false }).limit(500),
  ]);
  lemparJikaError(santri.error, 'Gagal memuat santri');
  lemparJikaError(pertemuan.error, 'Gagal memuat pertemuan');

  const idBaru = (pertemuan.data || []).filter((p) => p.tanggal >= batas30).map((p) => p.id);
  let absensi = [];
  if (idBaru.length) {
    const hasil = await client.from(TABEL_ABSENSI)
      .select('pertemuan_id, santri_id, status').in('pertemuan_id', idBaru);
    lemparJikaError(hasil.error, 'Gagal memuat absensi');
    absensi = hasil.data || [];
  }

  return { kategori, kelas, santri: santri.data || [], pertemuan: pertemuan.data || [], absensi, batas30 };
}

/**
 * Kesiapan materi tayang per jenjang: berapa bab di modul TERBIT yang sudah
 * punya PPT (berkas atau link embed). Untuk guru — terutama guru mitra, yang
 * aksesnya memang hanya materi — angka ini menjawab "apa yang bisa saya
 * tayangkan hari ini" sebelum membuka Kurikulum.
 *
 * @returns {Promise<Array<{jenjang:string, bab:number, babBerPpt:number}>>}
 */
export async function kesiapanMateri(daftarJenjang) {
  const client = getSupabaseClient();
  const muat = (kolom) => client.from('modul')
    .select(`jenjang, pelajaran(${kolom})`)
    .in('jenjang', daftarJenjang).eq('status', 'terbit');
  let { data, error } = await muat(`id, ppt_path, ${SEMATAN_EMBED}`);
  if (embedBelumTersedia(error)) ({ data, error } = await muat('id, ppt_path'));
  lemparJikaError(error, 'Gagal memuat kesiapan materi');

  return daftarJenjang.map((j) => {
    const bab = (data || []).filter((m) => m.jenjang === j).flatMap((m) => m.pelajaran || []);
    return { jenjang: j, bab: bab.length, babBerPpt: bab.filter((p) => p.ppt_path || p.ppt_embed?.url).length };
  });
}

/* ------------------------------------- AKSES MATERI GURU (Tahap 2b, 30 Nov 2026) */

/**
 * Judul modul terbit + status akses/permintaan guru ini (RPC
 * katalog_modul_guru). Isi modul tetap tertutup RLS sampai Umi menyetujui.
 * @returns {Promise<Array<{id,jenjang,tahap,kode,judul,punya_akses:boolean,status_permintaan:string|null,catatan_permintaan:string|null}>>}
 */
export async function katalogModulGuru() {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('katalog_modul_guru');
  lemparJikaError(error, 'Gagal memuat daftar materi');
  return data || [];
}

export async function mintaAksesMateri(modulId, pesan = '') {
  const client = getSupabaseClient();
  const { error } = await client.from('permintaan_izin').insert({ modul_id: modulId, pesan: pesan || null });
  if (error?.code === '23505') throw new Error('Permintaan untuk modul ini masih menunggu persetujuan.');
  lemparJikaError(error, 'Gagal mengirim permintaan');
}

export async function batalkanPermintaanAkses(modulId) {
  const client = getSupabaseClient();
  const { error } = await client.from('permintaan_izin').delete()
    .eq('modul_id', modulId).eq('status', 'menunggu');
  lemparJikaError(error, 'Gagal membatalkan permintaan');
}

/* ----------------------------------------------------------- RINGKASAN --- */

/**
 * Angka ringkas untuk kartu kelas di dashboard: jumlah santri, jumlah
 * pertemuan tercatat, dan tanggal pertemuan terakhir.
 *
 * Dihitung dengan `head: true` + `count: 'exact'` supaya yang berpindah dari
 * server hanya angkanya — dashboard guru membuka beberapa kelas sekaligus,
 * dan menarik seluruh baris hanya untuk menghitung panjangnya akan
 * memperlambat layar pertama tanpa alasan.
 */
export async function ringkasanKelas(kelasId) {
  const client = getSupabaseClient();

  const [santri, pertemuan, terakhir] = await Promise.all([
    client.from(TABEL_SANTRI).select('id', { count: 'exact', head: true })
      .eq('kelas_id', kelasId).eq('status', 'aktif'),
    client.from(TABEL_PERTEMUAN).select('id', { count: 'exact', head: true })
      .eq('kelas_id', kelasId),
    client.from(TABEL_PERTEMUAN).select('tanggal')
      .eq('kelas_id', kelasId).order('tanggal', { ascending: false }).limit(1).maybeSingle(),
  ]);

  return {
    jumlahSantri: santri.count ?? 0,
    jumlahPertemuan: pertemuan.count ?? 0,
    pertemuanTerakhir: terakhir.data?.tanggal || null,
  };
}
