-- PERISA AZHARIYAH — Akun individual + persetujuan Super Admin (30 Nov 2026)
--
-- KEPUTUSAN PEMILIK (revisi kebutuhan dari Umi, Nov 2026). Setiap orang
-- punya akun sendiri (email + password, Supabase Auth). Guru, santri, dan
-- wali mendaftar sendiri lalu MENUNGGU persetujuan Umi. Umi bisa
-- menyetujui, menolak, menangguhkan, atau menonaktifkan akun kapan saja.
--
-- RANCANGANNYA: id akun Supabase Auth = id baris yang sudah ada.
--   staff.id / wali.id / santri.id dipakai apa adanya sebagai auth.users.id.
--   Akibatnya auth.uid() di SELURUH kebijakan RLS lama tetap menunjuk baris
--   yang benar — tidak ada satu kebijakan lama pun yang perlu ditulis ulang.
--   Akun lama mendapat auth.users-nya lewat Edge Function aktivasi-akun-lama
--   (masuk sekali dengan WA + PIN, lalu memilih email + password).
--
-- KLAIM JWT akun_jenis & staff_peran yang dibaca RLS sekarang diisi oleh
-- Custom Access Token Hook di bawah (bukan lagi oleh auth-login-pin). Hook
-- itu HARUS diaktifkan manual di dashboard: Authentication -> Hooks ->
-- Customize Access Token (JWT) Claims -> public.custom_access_token_hook.
--
-- STATUS AKUN. Satu sumber kebenaran: akun.status. Kolom lama yang dibaca
-- kebijakan yang sudah ada (staff.aktif, santri.status) disinkronkan oleh
-- Edge Function putuskan-akun, jadi auth_is_staff()/auth_is_admin() dan
-- periksaStaffAktif() otomatis ikut menolak akun yang ditangguhkan —
-- seketika, tanpa menunggu token kedaluwarsa. Untuk wali, hook berhenti
-- memberi klaim akun_jenis dan akunnya di-ban di Supabase Auth.

begin;

-- ---------------------------------------------------------------- AKUN
create table akun (
  id                     uuid primary key,
  jenis                  text not null check (jenis in ('superadmin', 'guru', 'santri', 'wali')),
  nama                   text not null,
  email                  text unique,
  nomor_wa               text,
  status                 text not null default 'menunggu'
                         check (status in ('menunggu', 'aktif', 'ditolak', 'ditangguhkan', 'nonaktif')),
  alasan_status          text,
  diputuskan_oleh        uuid,
  diputuskan_at          timestamptz,
  setuju_ketentuan_versi integer,
  setuju_ketentuan_at    timestamptz,
  catatan_daftar         jsonb not null default '{}'::jsonb,
  dibuat_at              timestamptz not null default now()
);

create index idx_akun_status on akun(status, dibuat_at desc);

comment on table akun is
  'Satu baris per orang. id = auth.users.id = staff.id / wali.id / santri.id. Status dipegang Super Admin.';
comment on column akun.catatan_daftar is
  'Isian formulir pendaftaran yang dibutuhkan Umi untuk memutuskan (mis. jenjang santri). Bukan dasar wewenang.';

alter table akun enable row level security;

create policy akun_select_diri on akun
  for select to authenticated
  using (id = (select auth.uid()));

create policy akun_select_admin on akun
  for select to authenticated
  using (auth_is_admin());

-- Sengaja TIDAK ada kebijakan tulis: status hanya berubah lewat Edge
-- Function putuskan-akun (service_role), supaya tidak ada satu pun
-- permintaan dari peramban yang bisa menyetujui dirinya sendiri.
grant select on akun to authenticated;


-- ------------------------------------------- AKUN LAMA -> BARIS AKUN
insert into akun (id, jenis, nama, nomor_wa, status, dibuat_at)
select id,
       case when peran = 'superadmin' then 'superadmin' else 'guru' end,
       nama, nomor_wa,
       case when aktif then 'aktif' else 'nonaktif' end,
       created_at
from staff
on conflict (id) do nothing;

insert into akun (id, jenis, nama, nomor_wa, status, dibuat_at)
select id, 'wali', nama, nomor_wa, 'aktif', created_at
from wali
on conflict (id) do nothing;

-- Akun yang mendaftar sendiri belum tentu punya nomor WA.
alter table wali  alter column nomor_wa drop not null;
alter table staff alter column nomor_wa drop not null;


-- Akun yang masih dibuat lewat jalur lama (Panel: daftarkan-guru,
-- daftarkan-wali-santri; skrip daftarkan-akun-awal.js) otomatis mendapat
-- baris akun berstatus aktif — mereka dibuat oleh Super Admin sendiri.
create or replace function akun_ikut_staff_wali()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'staff' then
    insert into akun (id, jenis, nama, nomor_wa, status)
    values (new.id,
            case when new.peran = 'superadmin' then 'superadmin' else 'guru' end,
            new.nama, new.nomor_wa,
            case when new.aktif then 'aktif' else 'nonaktif' end)
    on conflict (id) do nothing;
  else
    insert into akun (id, jenis, nama, nomor_wa, status)
    values (new.id, 'wali', new.nama, new.nomor_wa, 'aktif')
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function akun_ikut_staff_wali() from public, anon, authenticated;

create trigger trg_akun_ikut_staff after insert on staff
  for each row execute function akun_ikut_staff_wali();
create trigger trg_akun_ikut_wali after insert on wali
  for each row execute function akun_ikut_staff_wali();


-- --------------------------------------------------------- KETENTUAN
create table ketentuan_versi (
  versi      integer primary key,
  judul      text not null,
  isi        text not null,
  berlaku_at timestamptz not null default now()
);

alter table ketentuan_versi enable row level security;

create policy ketentuan_select_semua on ketentuan_versi
  for select to anon, authenticated
  using (true);

grant select on ketentuan_versi to anon, authenticated;

insert into ketentuan_versi (versi, judul, isi) values (
  1,
  'Ketentuan Penggunaan Materi PERISA Azhariyah',
  'Seluruh materi, metode, dan sistem pembelajaran di PERISA adalah milik Yayasan Peradaban Islam Azhariyah dan dilindungi Hak Kekayaan Intelektual.' || E'\n\n' ||
  '1. Materi hanya boleh diakses melalui akun pribadi Anda dan hanya untuk keperluan belajar atau mengajar yang diizinkan yayasan.' || E'\n' ||
  '2. Dilarang menyalin, merekam, memotret, mengunduh, membagikan, atau mengajarkan materi di luar kelas yang diizinkan tanpa izin tertulis dari yayasan.' || E'\n' ||
  '3. Akun tidak boleh dipinjamkan atau dipakai bersama orang lain.' || E'\n' ||
  '4. Setiap pembukaan materi dicatat dan materi dapat diberi tanda identitas akun Anda.' || E'\n' ||
  '5. Yayasan berhak menangguhkan atau menonaktifkan akun yang melanggar ketentuan ini.'
);


-- ------------------------------------------- PENDAFTARAN SENDIRI
-- Dipicu setiap kali Supabase Auth membuat pengguna baru.
--
-- jenis diambil dari raw_user_meta_data — isian pendaftar sendiri, jadi
-- TIDAK dipercaya sebagai wewenang: superadmin tidak pernah bisa dibuat
-- dari sini, dan apa pun jenisnya, akun mulai sebagai 'menunggu' tanpa
-- akses apa pun sampai Umi memutuskan. Umi melihat jenis yang diminta
-- sebelum menyetujui.
create or replace function akun_dari_pendaftaran()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta    jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_jenis text := meta ->> 'jenis';
  v_nama  text := left(btrim(regexp_replace(coalesce(meta ->> 'nama', ''), '\s+', ' ', 'g')), 80);
  v_jenjang text := coalesce(nullif(meta ->> 'jenjang', ''), 'sd');
  v_versi integer;
begin
  -- Aktivasi akun lama: baris akunnya sudah ada sejak migrasi ini, tinggal
  -- dicatat emailnya.
  if exists (select 1 from akun where id = new.id) then
    update akun set email = new.email where id = new.id;
    return new;
  end if;

  -- Pengguna yang dibuat dari dashboard tanpa jenis yang sah tidak
  -- dibuatkan apa pun — tanpa baris akun, ia tidak punya akses.
  if v_jenis is null or v_jenis not in ('guru', 'santri', 'wali') then
    return new;
  end if;

  if length(v_nama) < 3 then
    v_nama := split_part(coalesce(new.email, 'pengguna'), '@', 1);
  end if;
  if v_jenjang not in ('sd', 'smp', 'sma') then
    v_jenjang := 'sd';
  end if;

  begin
    v_versi := nullif(meta ->> 'setuju_ketentuan_versi', '')::integer;
  exception when others then
    v_versi := null;
  end;

  insert into akun (id, jenis, nama, email, status, setuju_ketentuan_versi, setuju_ketentuan_at, catatan_daftar)
  values (new.id, v_jenis, v_nama, new.email, 'menunggu',
          v_versi, case when v_versi is not null then now() end,
          case when v_jenis = 'santri' then jsonb_build_object('jenjang', v_jenjang) else '{}'::jsonb end);

  if v_jenis = 'guru' then
    -- aktif=false: auth_is_staff() & periksaStaffAktif() menolaknya sampai disetujui.
    insert into staff (id, nama, peran, kategori, aktif)
    values (new.id, v_nama, 'pengajar', 'internal', false);
  elsif v_jenis = 'wali' then
    insert into wali (id, nama) values (new.id, v_nama);
  else
    insert into santri (id, nama, jenjang, inisial, status)
    values (new.id, v_nama, v_jenjang, upper(left(v_nama, 1)), 'nonaktif');
  end if;

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values (case when v_jenis = 'guru' then 'staff' else v_jenis end,
          new.id, 'daftar_akun', 'akun', new.id,
          jsonb_build_object('jenis', v_jenis, 'nama', v_nama));

  return new;
end;
$$;

revoke execute on function akun_dari_pendaftaran() from public, anon, authenticated;

create trigger trg_akun_dari_pendaftaran
  after insert on auth.users
  for each row execute function public.akun_dari_pendaftaran();


-- --------------------------------------------- CUSTOM ACCESS TOKEN HOOK
-- Klaim aplikasi hanya diberikan kepada akun berstatus 'aktif'. Akun yang
-- menunggu/ditolak/ditangguhkan tetap bisa masuk (supaya bisa melihat
-- statusnya sendiri lewat akun_select_diri), tapi tanpa akun_jenis seluruh
-- kebijakan RLS lain menolaknya.
create or replace function custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  klaim  jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_jenis  text;
  v_status text;
begin
  select a.jenis, a.status into v_jenis, v_status
  from public.akun a
  where a.id = (event ->> 'user_id')::uuid;

  -- Klaim aplikasi tidak pernah boleh terbawa dari sumber lain.
  klaim := klaim - 'akun_jenis' - 'staff_peran';
  klaim := jsonb_set(klaim, '{akun_status}', to_jsonb(coalesce(v_status, 'tidak_terdaftar')));

  if v_status = 'aktif' then
    if v_jenis in ('superadmin', 'guru') then
      klaim := jsonb_set(klaim, '{akun_jenis}', '"staff"');
      klaim := jsonb_set(klaim, '{staff_peran}',
                         to_jsonb(case when v_jenis = 'superadmin' then 'superadmin' else 'pengajar' end));
    else
      klaim := jsonb_set(klaim, '{akun_jenis}', to_jsonb(v_jenis));
    end if;
  end if;

  return jsonb_set(event, '{claims}', klaim);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function custom_access_token_hook(jsonb) from public, anon, authenticated;

grant select on table akun to supabase_auth_admin;
create policy akun_select_auth_admin on akun
  as permissive for select to supabase_auth_admin
  using (true);


-- ------------------------------------------------- SANTRI BERAKUN SENDIRI
-- Santri yang mendaftar sendiri: santri.id = auth.uid(). Ia melihat
-- datanya sendiri dengan cara yang sama seperti wali melihat anaknya.
create policy santri_select_diri on santri
  for select to authenticated
  using (auth_akun_jenis() = 'santri' and id = (select auth.uid()));

create policy progres_select_santri_diri on progres_santri
  for select to authenticated
  using (auth_akun_jenis() = 'santri' and santri_id = (select auth.uid()));

create policy xp_log_select_santri_diri on xp_log
  for select to authenticated
  using (auth_akun_jenis() = 'santri' and santri_id = (select auth.uid()));

create policy santri_lencana_select_santri_diri on santri_lencana
  for select to authenticated
  using (auth_akun_jenis() = 'santri' and santri_id = (select auth.uid()));

create policy sertifikat_select_santri_diri on sertifikat
  for select to authenticated
  using (auth_akun_jenis() = 'santri' and santri_id = (select auth.uid()));

commit;
