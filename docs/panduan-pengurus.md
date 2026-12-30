# Panduan Pemakaian PERISA untuk Umi Elly & Pengurus

Fase 8. Ditulis untuk yang akan memakai sehari-hari, bukan untuk yang menulis kodenya — tidak ada istilah teknis yang tidak dijelaskan.

## 1. Masuk ke Aplikasi

Buka alamat situs PERISA di peramban (Chrome/Safari). Masukkan nomor WhatsApp Anda yang sudah didaftarkan sebagai staff, lalu masukkan **PIN** (6–12 angka) yang ditetapkan untuk akun Anda. Lupa PIN? Minta pengurus lain mengaturkan PIN baru. Kalau nomor Anda belum terdaftar, minta pengurus lain mendaftarkan Anda dulu lewat langkah 3 di bawah (staff didaftarkan langsung di basis data oleh pengurus teknis — sistem belum punya tombol "daftarkan staff baru" di panel, beri tahu pengurus teknis kalau perlu menambah staff baru).

## 2. Menerbitkan Materi Belajar (Studio Kurikulum)

Menu **Studio Kurikulum** di sidebar (hanya terlihat untuk akun staff).

1. **Pilih Jenjang** (SD/SMP/SMA) di bagian atas.
2. **Buat Modul** — judul, tahap (1–4, urutan tangga belajar), kode singkat unik untuk jenjang itu.
3. Di dalam modul, **tambah Pelajaran** — judul dan urutan tampil.
4. Di dalam pelajaran, **tambah Mufrodat** (kosakata) satu per satu, atau **impor lewat CSV** (unduh dulu templatnya lewat tombol yang tersedia, isi di Excel/Sheets, unggah kembali) — jauh lebih cepat untuk banyak kosakata sekaligus.
5. Untuk setiap mufrodat, unggah **gambar** — **wajib untuk jenjang SD** sebelum modul boleh diterbitkan (anak kelas 1–3 belum lancar membaca). **Audio pelafalan** opsional: kata tanpa rekaman diucapkan suara mesin, jadi rekaman guru tetap lebih baik.
6. Kalau ada video pengantar pelajaran, unggah lewat bagian **Video** di pelajaran itu.
7. Kalau ada dokumen silabus resmi (PDF), unggah lewat menu **Dokumen**.
8. Ubah status modul dari **Draf** → **Ditinjau** → **Terbit**. **Santri baru bisa melihat begitu berstatus Terbit** — draf dan ditinjau hanya terlihat staff, aman untuk disiapkan pelan-pelan tanpa terburu-buru.

## 2a. Menayangkan PPT ke Guru (lewat OneDrive)

Guru menayangkan PPT langsung di dalam aplikasi, dengan animasi dan klik-per-langkah yang **sama persis seperti di PowerPoint** — karena yang menampilkannya memang PowerPoint milik Microsoft. Berkas PPT-nya disimpan di **OneDrive yayasan**; aplikasi hanya menyimpan *link embed*-nya.

**Sekali untuk setiap bab:**

1. Taruh berkas PPT di OneDrive yayasan (seret ke folder OneDrive seperti biasa).
2. Di OneDrive, klik kanan berkasnya (atau tombol titik tiga **⋯**) → **Embed** / **Sematkan** → **Generate** / **Buat**.
   - Kalau memakai Microsoft 365 kantor: buka PPT-nya di PowerPoint versi web → **File** → **Share** / **Bagikan** → **Embed** / **Sematkan**.
3. **Salin** kode yang muncul. Boleh kodenya utuh (`<iframe src="…">`), boleh link-nya saja — aplikasi mengambil bagian yang dibutuhkan sendiri.
4. Di aplikasi: **Studio Kurikulum** → **Materi PPT** → di baris bab yang sesuai klik **Tempel link** → tempel → **Simpan**.
5. Klik **Pratinjau** untuk memastikan presentasinya tampil. Selesai — guru sekarang melihat tombol **▶ PPT** di bab itu.

**Mengganti isi PPT:** cukup perbarui berkasnya di OneDrive (unggah versi baru dengan nama yang sama, atau sunting langsung). Link-nya tetap sama, jadi tidak perlu menempel ulang.

**Yang perlu diingat:**

- **Jangan pindahkan atau hapus berkasnya di OneDrive** — link-nya ikut mati dan pemutar di bab itu akan kosong. Kalau terpaksa dipindah, ambil link embed baru dan tempel ulang.
- Link embed bisa dibuka **siapa pun yang memegangnya**, termasuk di luar aplikasi. Jangan bagikan link-nya di grup atau media sosial.
- Yang ditolak aplikasi: link dari selain OneDrive/Microsoft 365, dan link yang tidak lengkap. Pesan di layar akan menjelaskan apa yang salah.
- Pemutar butuh internet — tidak bisa dipakai saat luring.

## 3. Mendaftarkan Keluarga Baru (Panel Pengurus)

Menu **Panel Otoritas Yayasan** → tab **Santri & Wali** → **+ Daftarkan Wali & Santri Baru**.

1. Isi nomor WhatsApp dan nama wali (orang tua).
2. Isi nama dan jenjang santri (anaknya).
3. **Centang kotak persetujuan** — pastikan wali SUDAH benar-benar diberi tahu dan menyetujui [Kebijakan Privasi](../kebijakan-privasi.html) sebelum mencentang ini atas nama mereka. Ini bukan formalitas — itu dasar hukum kita mengolah data anak mereka.
4. Tekan **Daftarkan**. Wali sekarang bisa masuk pakai nomor WhatsApp itu.

**Mendaftarkan anak kedua/ketiga** ke wali yang sama: ulangi langkah di atas dengan nomor WhatsApp wali yang SAMA — sistem otomatis mengenali dan tidak membuat akun wali duplikat, persetujuan juga tidak ditanya ulang.

**Menetapkan kelas**: di tabel Santri & Wali, ada kolom **Kelas** berupa pilihan (dropdown) untuk tiap santri — pilih kelasnya di sana (kelas dibuat dulu di tab **Kelas** kalau belum ada).

## 4. Menerbitkan Sertifikat

Tab **Sertifikat** di Panel Pengurus.

1. **Pilih santri** dari daftar — dikelompokkan per kelas, jadi tidak perlu mengetik nama atau nomor WA wali. Santri yang didaftarkan per kelas tanpa wali juga ada di sini.
2. Isi judul sertifikat, misal "Kelulusan Buku 1", dan pilih **Level** (1–12) kalau sertifikatnya untuk salah satu dari 12 buku.
3. Tekan **Terbitkan** — proses beberapa detik (PDF sedang dirangkai di peramban Anda), **jangan tutup halaman** sampai selesai.
4. PDF akan otomatis terunduh ke perangkat Anda, dan tautan verifikasi publiknya (yang berisi kode QR) juga tersedia di daftar sertifikat.

Wali/santri yang bersangkutan otomatis melihat sertifikat sungguhan ini menggantikan contoh peraga di menu "Piagam Sanad" mereka.

## 5. Infaq

Tab **Infaq**: catat pembayaran (nomor WA wali + jumlah), status awal **Menunggu**. Setelah dana benar diterima yayasan, tekan **Verifikasi** di baris itu.

## 6. Laporan

Tab **Laporan**: pilih kelas, lihat **kehadiran** tiap santri — jumlah hadir, izin, sakit, alfa, dan persentase hadir — dari pertemuan yang dicatat guru lewat Dashboard Guru. Di atas tabel tertulis berapa pertemuan yang sudah dicatat dan kapan terakhir. Tombol **Ekspor CSV** mengunduh tabel yang sama sebagai berkas yang bisa dibuka di Excel.

(Kolom XP dan pelajaran selesai muncul lagi sendiri begitu kelas online untuk santri dibuka.)

## 7. Menghapus Data Santri (Permintaan Wali)

Kalau ada wali yang secara resmi meminta data anaknya dihapus (hak yang dijelaskan di Kebijakan Privasi): tab **Santri & Wali** → tombol **Hapus** di baris santri itu → konfirmasi. **Kalau santri itu sudah punya sertifikat diterbitkan, sistem akan menolak** (sertifikat adalah dokumen resmi yang mungkin sudah dicetak/beredar) — hubungi pengurus teknis untuk membahas kasus itu secara khusus.

## 8. Kalau Ada yang Tidak Beres

- **Wali tidak bisa masuk**: pastikan nomornya benar-benar terdaftar (cek tab Santri & Wali) dan PIN-nya sudah diatur. Kalau masih gagal, hubungi pengurus teknis.
- **PPT tidak tampil di pemutar (kotak hitam/kosong)**: buka Studio → Materi PPT → **Pratinjau** di bab itu. Kalau kosong juga, berkasnya kemungkinan sudah dipindah/dihapus di OneDrive atau link yang ditempel bukan link *Embed* — ambil ulang lewat langkah 2a.
- **Konten yang saya terbitkan tidak muncul di akun santri**: pastikan status modul benar-benar **Terbit**, bukan "Ditinjau".
- **Halaman terasa aneh/rusak**: minta wali/santri memuat ulang halaman (refresh). Kalau masih terjadi, catat langkah persis yang dilakukan sebelum masalah muncul, lalu sampaikan ke pengurus teknis.
