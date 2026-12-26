-- PERISA AZHARIYAH — Uji alur lengkap Tahap 1–3 di basis data sungguhan
-- (Tahap 4, 30 Nov 2026).
--
-- Jalankan:  deno run --allow-net --allow-read --allow-env --allow-sys tools/uji-sql.ts tests/sql/alur-izin-kelas.sql
--
-- SELURUH skrip berjalan dalam SATU transaksi yang selalu DIBATALKAN di
-- akhir (raise exception berisi hasil). Tidak ada akun, izin, atau log uji
-- yang tertinggal di basis data.
--
-- Alur yang diuji (arahan pemilik: Umi mengajar guru, guru mengajar murid,
-- akses materi dikonfirmasi Umi):
--   1. Guru & santri mendaftar sendiri -> status menunggu, tanpa akses.
--   2. Umi menyetujui keduanya.
--   3. Guru melihat judul modul, tetapi isinya tertutup; meminta akses;
--      Umi menyetujui -> isi modul terbuka untuk guru itu.
--   4. Santri meminta masuk kelas terbuka; Umi menyetujui -> modul kelas
--      terbuka untuk santri; pembukaannya tercatat di log.
--   5. Santri tidak bisa membaca log; Umi bisa.
--   6. Umi mencabut izin guru -> tertutup seketika. Keanggotaan kelas
--      santri berakhir -> tertutup.
--   7. Ketentuan: santri menyetujui versi terbaru.
--   8. Umi menghubungkan wali yang mendaftar sendiri ke santrinya, dan
--      memindahkan santri yang keanggotaannya sudah berakhir -> terbuka lagi.

do $$
declare
  hasil   text[] := '{}';
  gagal   int := 0;
  v_umi   uuid;
  v_guru  uuid := gen_random_uuid();
  v_santri uuid := gen_random_uuid();
  v_wali  uuid := gen_random_uuid();
  v_modul uuid;
  v_pel   uuid;
  v_kelas uuid;
  v_pid   uuid;
  v_izin  uuid;
  v_n     int;
begin
  select id into v_umi from akun where jenis = 'superadmin' and status = 'aktif' limit 1;
  select m.id, p.id into v_modul, v_pel from modul m join pelajaran p on p.modul_id = m.id
    where m.status = 'terbit' and m.jenjang = 'sd' limit 1;
  select id into v_kelas from kelas where jenjang = 'sd' limit 1;
  if v_umi is null or v_modul is null or v_kelas is null then
    raise exception 'Butuh Super Admin aktif, satu modul SD terbit berpelajaran, dan satu kelas SD.';
  end if;

  -- ------------------------------------------------ 1. pendaftaran sendiri
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values
    (v_guru, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'uji-guru-' || v_guru || '@contoh.invalid',
     jsonb_build_object('jenis', 'guru', 'nama', 'Guru Uji Tahap4', 'setuju_ketentuan_versi', '1'), '{}', now(), now()),
    (v_santri, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'uji-santri-' || v_santri || '@contoh.invalid',
     jsonb_build_object('jenis', 'santri', 'nama', 'Santri Uji Tahap4', 'jenjang', 'sd'), '{}', now(), now());

  hasil := hasil || format('1a akun guru menunggu: %s', (select status from akun where id = v_guru) = 'menunggu');
  hasil := hasil || format('1b akun santri menunggu: %s', (select status from akun where id = v_santri) = 'menunggu');
  hasil := hasil || format('1c guru menunggu tanpa akses: %s', not akses_modul(v_guru, v_modul));

  -- ------------------------------------------------ 2. Umi menyetujui
  -- (efek basis data dari Edge Function putuskan-akun)
  update akun set status = 'aktif' where id in (v_guru, v_santri);
  update staff set aktif = true where id = v_guru;
  update santri set status = 'aktif' where id = v_santri;

  -- ------------------------------------------------ 3. guru minta akses
  perform set_config('request.jwt.claims', json_build_object('sub', v_guru, 'role', 'authenticated', 'akun_jenis', 'staff', 'staff_peran', 'pengajar')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from katalog_modul_guru() where id = v_modul;
  hasil := hasil || format('3a guru melihat judul modul: %s', v_n = 1);
  select count(*) into v_n from pelajaran where modul_id = v_modul;
  hasil := hasil || format('3b isi modul tertutup sebelum disetujui: %s', v_n = 0);
  insert into permintaan_izin (modul_id, pesan) values (v_modul, 'uji tahap 4') returning id into v_pid;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_umi, 'role', 'authenticated', 'akun_jenis', 'staff', 'staff_peran', 'superadmin')::text, true);
  execute 'set local role authenticated';
  select izin_id into v_izin from putuskan_permintaan_izin(v_pid, 'setujui', null, 'uji');
  update kelas set terbuka = true where id = v_kelas;
  insert into kelas_materi (kelas_id, modul_id) values (v_kelas, v_modul) on conflict do nothing;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_guru, 'role', 'authenticated', 'akun_jenis', 'staff', 'staff_peran', 'pengajar')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from pelajaran where modul_id = v_modul;
  hasil := hasil || format('3c isi modul terbuka setelah Umi setuju: %s', v_n > 0);
  execute 'reset role';

  -- ------------------------------------------------ 4. santri masuk kelas
  perform set_config('request.jwt.claims', json_build_object('sub', v_santri, 'role', 'authenticated', 'akun_jenis', 'santri')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from modul where id = v_modul;
  hasil := hasil || format('4a santri tanpa kelas tidak melihat modul: %s', v_n = 0);
  select count(*) into v_n from kelas where id = v_kelas;
  hasil := hasil || format('4b santri melihat kelas terbuka: %s', v_n = 1);
  insert into permintaan_kelas (santri_id, kelas_id) values (v_santri, v_kelas) returning id into v_pid;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_umi, 'role', 'authenticated', 'akun_jenis', 'staff', 'staff_peran', 'superadmin')::text, true);
  execute 'set local role authenticated';
  perform putuskan_permintaan_kelas(v_pid, 'setujui', null, null);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_santri, 'role', 'authenticated', 'akun_jenis', 'santri')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from modul where id = v_modul;
  hasil := hasil || format('4c santri melihat modul kelasnya: %s', v_n = 1);
  perform catat_buka_materi('pelajaran', v_pel);
  select count(*) into v_n from log_akses_materi;
  hasil := hasil || format('5a santri tidak bisa membaca log: %s', v_n = 0);
  perform setujui_ketentuan((select max(versi) from ketentuan_versi));
  execute 'reset role';

  hasil := hasil || format('4d pembukaan santri tercatat: %s',
    exists (select 1 from log_akses_materi where akun_id = v_santri and materi_id = v_pel));
  hasil := hasil || format('7a santri menyetujui ketentuan terbaru: %s',
    (select setuju_ketentuan_versi from akun where id = v_santri) = (select max(versi) from ketentuan_versi));

  perform set_config('request.jwt.claims', json_build_object('sub', v_umi, 'role', 'authenticated', 'akun_jenis', 'staff', 'staff_peran', 'superadmin')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from log_akses_materi where akun_id = v_santri;
  hasil := hasil || format('5b Umi membaca log santri: %s', v_n >= 1);

  -- ------------------------------------------------ 6. pencabutan
  perform cabut_izin(v_izin);
  execute 'reset role';
  hasil := hasil || format('6a izin guru dicabut -> tertutup: %s', not akses_modul(v_guru, v_modul));

  update santri set kelas_berlaku_sampai = current_date - 1 where id = v_santri;
  hasil := hasil || format('6b keanggotaan kelas berakhir -> tertutup: %s', not akses_modul(v_santri, v_modul));

  -- ------------------------------------------------ 8. wali & pindah kelas
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_wali, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'uji-wali-' || v_wali || '@contoh.invalid',
          jsonb_build_object('jenis', 'wali', 'nama', 'Wali Uji'), '{}', now(), now());
  update akun set status = 'aktif' where id = v_wali;
  execute 'set local role authenticated';  -- klaim masih milik Umi
  update santri set wali_id = v_wali, kelas_id = v_kelas, kelas_berlaku_sampai = null where id = v_santri;
  execute 'reset role';
  hasil := hasil || format('8a pindah kelas lewat Panel membuka materi lagi: %s', akses_modul(v_santri, v_modul));

  perform set_config('request.jwt.claims', json_build_object('sub', v_wali, 'role', 'authenticated', 'akun_jenis', 'wali')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from santri where id = v_santri;
  hasil := hasil || format('8b wali melihat anak yang dihubungkan: %s', v_n = 1);
  select count(*) into v_n from modul where id = v_modul;
  hasil := hasil || format('8c wali melihat modul kelas anaknya: %s', v_n = 1);
  update santri set wali_id = null where id = v_santri;
  execute 'reset role';
  hasil := hasil || format('8d wali tidak bisa mengubah data santri: %s', (select wali_id from santri where id = v_santri) = v_wali);

  update akun set status = 'ditangguhkan' where id = v_santri;
  update santri set kelas_berlaku_sampai = null where id = v_santri;
  hasil := hasil || format('6c akun ditangguhkan -> tertutup: %s', not akses_modul(v_santri, v_modul));

  -- format('%s', boolean) menulis t/f; NULL berarti pemeriksaannya sendiri tidak jalan.
  select count(*) into gagal from unnest(hasil) h where h not like '%: t';
  raise exception E'HASIL UJI TAHAP 4 (dibatalkan) — % gagal dari %\n%', gagal, array_length(hasil, 1), array_to_string(hasil, E'\n');
end $$;
