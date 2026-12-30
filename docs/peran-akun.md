# Peran Akun & Akses Materi PERISA

**Diperbarui 30 November 2026** (revisi kebutuhan Umi Elly: akun individual,
persetujuan Super Admin, izin materi, perlindungan HAKI). Menggantikan versi
24 Oktober 2026 yang masih berbasis nomor WA + PIN.

Prinsipnya satu: **Umi mengajar guru, guru mengajar murid, dan setiap akses
materi dikonfirmasi Umi lebih dulu.**

## Jenis akun

| Peran | Siapa | Cara mendapat akun | Layar pertama |
|---|---|---|---|
| **Super Admin** | Umi Elly (+ Prima bila perlu) | Dibuat pengembang (Authentication → Users, lalu diangkat lewat SQL). Tidak bisa dibuat dari aplikasi. | Dashboard Yayasan |
| **Guru** | Guru internal & guru mitra | Mendaftar sendiri di layar masuk (**Daftar → Guru**), lalu disetujui Umi | Dashboard Guru |
| **Santri** | Murid yang punya email sendiri | Mendaftar sendiri (**Daftar → Santri**, pilih jenjang), lalu disetujui Umi | Kurikulum |
| **Wali** | Orang tua santri SD yang belum punya akun | Mendaftar sendiri (**Daftar → Wali**) atau didaftarkan Umi dari Panel | Dashboard Wali |

Wali yang mendaftar sendiri dihubungkan ke anaknya oleh Umi di **Panel →
Santri & Wali → Hubungkan wali** (jangan lewat formulir WA + PIN: itu membuat
akun wali kedua).

Semua akun masuk dengan **email + password** (Supabase Auth). Akun lama yang
dulu memakai nomor WA + PIN diaktifkan sekali lewat **"Punya akun lama?
Aktifkan di sini"** di layar masuk.

## Link ganti password (tanpa email)

Pemilik akun membuat password sendiri lewat link yang dikirim pengembang
di WhatsApp. Pengembang tidak perlu tahu passwordnya.

```bash
node tools/buat-link-password.js nama@email.com
```

Kirim link yang muncul **langsung ke orangnya**, jangan ke grup: siapa pun yang
memegangnya bisa mengganti password akun itu. Link hanya bisa dipakai sekali
dan punya batas waktu (Supabase → Authentication → Email → *Email OTP
Expiration*). Membuka link saja, termasuk oleh pratinjau WhatsApp, tidak
menghanguskannya; link baru terpakai saat **Simpan Password** ditekan.

## Status akun

`menunggu` → (Umi) `aktif` / `ditolak`; `aktif` → `ditangguhkan` / `nonaktif`;
yang ditangguhkan/nonaktif/ditolak bisa `aktif` kembali. Semua lewat
**Panel → Akun & Persetujuan**, tercatat di `audit_log`. Akun yang tidak
`aktif` tidak bisa membuka apa pun — diperiksa basis data di setiap
permintaan, jadi penangguhan berlaku seketika.

## Akses materi

| Siapa | Bagaimana mendapat akses | Diatur di |
|---|---|---|
| **Guru** | Melihat **judul** modul terbit di Dashboard Guru → **Akses Materi**, menekan **Minta Akses**. Isinya baru terbuka setelah Umi menyetujui. Umi juga bisa memberi izin langsung. | Panel → **Guru** (antrean "Permintaan akses materi", tombol **Izin Materi** per guru) |
| **Santri / Wali** | Menu **Kelas Saya** → **Minta Masuk** ke kelas yang dibuka. Setelah Umi menyetujui, modul yang dihubungkan ke kelas itu terbuka (hanya yang terbit). | Panel → **Kelas** (antrean "Permintaan masuk kelas", centang **Terima permintaan masuk**, tombol **Materi Kelas**) |

Jenis izin guru:

- **Akses materi** — membuka & mengajarkan.
- **Publikasi** — menyusun, mengubah, dan menerbitkan (sekaligus membuka).

Cakupan izin: satu modul, satu jenjang, atau semua materi. Izin bisa diberi
**tanggal berakhir** dan **dicabut** kapan saja; pencabutan berlaku seketika
dan riwayatnya tetap tersimpan. Keanggotaan kelas santri juga bisa diberi
tanggal berakhir saat disetujui.

Satu sumber keputusan di basis data: fungsi `akses_modul(akun, modul)`
(migrasi `20261130000002_izin_kelas.sql`). RLS tabel materi dan Edge Function
video/PPT/kuis/dokumen semuanya memakainya.

## Perlindungan materi (HAKI)

- **PDF** disimpan di bucket privat `kurikulum-dokumen`. Satu-satunya jalan
  membacanya adalah Edge Function `buka-dokumen`: periksa akses → catat log →
  URL berumur 90 detik. Penampilnya menggambar halaman ke canvas, tanpa
  tombol unduh/cetak.
- **Tanpa watermark** (sejak 1 Des 2026, atas permintaan pemilik): PDF,
  video, dan PPT tampil bersih. Pelacakan bergantung pada log akses.
- **Log akses**: setiap pembukaan dokumen, pelajaran, video, dan PPT tercatat
  (`log_akses_materi`). Umi membacanya di **Panel → Aktivitas**, bersama
  jejak tindakan (persetujuan, izin, permintaan kelas).
- **Ketentuan penggunaan materi**: disetujui saat mendaftar. Umi bisa
  menerbitkan versi baru di **Panel → Akun & Persetujuan → Ketentuan**;
  setiap pengguna (selain Super Admin) wajib menyetujui versi terbaru saat
  membuka aplikasi berikutnya, atau keluar.

**Batas yang jujur:** tangkapan layar dan rekaman layar tidak bisa dicegah
100%, dan salinannya tidak membawa identitas pembukanya. Yang ada hanya
catatan siapa membuka materi apa dan kapan. Tautan PPT OneDrive (embed) tetap bisa dibuka siapa
pun yang memegang tautannya — untuk materi rahasia, unggah sebagai PDF.

## Migrasi terkait (urut)

| Migrasi | Isi |
|---|---|
| `20261130000001_akun_individual.sql` | Tabel `akun`, pendaftaran sendiri, Custom Access Token Hook |
| `20261130000002_izin_kelas.sql` | `izin`, `kelas_materi`, `permintaan_kelas`, RLS materi baru |
| `20261130000003_permintaan_izin_guru.sql` | Guru meminta akses; izin otomatis awal dicabut |
| `20261130000004_dokumen_privat_log.sql` | Bucket PDF privat, `log_akses_materi` |
| `20261130000005_ketentuan_ulang.sql` | Persetujuan ulang ketentuan |

## Menguji alur lengkap

```bash
npm run test:sql
```

Menjalankan `tests/sql/alur-izin-kelas.sql` ke basis data sungguhan (butuh
`SUPABASE_DB_URL` di `.env`) dalam satu transaksi yang **selalu dibatalkan**:
guru & santri mendaftar → Umi menyetujui → guru meminta akses → santri masuk
kelas → log tercatat → izin dicabut / keanggotaan berakhir / akun
ditangguhkan → akses tertutup. Tidak ada data uji yang tertinggal.

## Yang masih perlu disiapkan

- **SMTP sendiri** (mis. Resend) supaya "Lupa password" dan email konfirmasi
  sampai ke guru/santri. Sampai itu ada, *Confirm email* dimatikan.
- **Teks ketentuan final** dari Umi (versi 1 masih draf pengembang).