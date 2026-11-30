-- PERISA AZHARIYAH — Tahap 2: izin materi, materi per kelas, permintaan masuk kelas
-- (30 Nov 2026, revisi kebutuhan Umi Elly).
--
-- SEBELUM: santri & wali membaca SEMUA modul terbit, dan SEMUA guru aktif
-- boleh menulis materi. Akses ditentukan peran saja.
--
-- SESUDAH:
--   * Guru membaca/menulis materi hanya lewat IZIN dari Super Admin
--     (tabel izin; jenis akses_materi / publikasi; cakupan semua / jenjang /
--     modul; bisa diberi tanggal berakhir dan bisa dicabut).
--   * Santri (dan wali atas nama anaknya) membaca modul yang DIHUBUNGKAN
--     ke kelasnya (tabel kelas_materi), selama keanggotaan kelasnya berlaku.
--   * Santri/wali masuk kelas lewat PERMINTAAN yang disetujui Super Admin.
--
-- SATU SUMBER KEPUTUSAN: akses_modul(akun, modul). RLS memanggilnya lewat
-- pembungkus auth_*() (memakai auth.uid()), Edge Function memanggilnya
-- dengan service_role. Status akun dibaca dari tabel akun, bukan dari JWT,
-- supaya penangguhan berlaku seketika.
--
-- TIDAK ADA YANG HILANG AKSESNYA HARI INI: guru yang sudah ada diberi izin
-- penuh (dicatat sebagai pemberian awal, bisa dicabut Umi), dan setiap kelas
-- dihubungkan ke semua modul jenjangnya. Yang berubah: santri TANPA kelas
-- tidak lagi melihat materi sampai permintaan kelasnya disetujui.


-- ------------------------------------------------------------------ IZIN
create table izin (
  id               uuid primary key default gen_random_uuid(),
  akun_id          uuid not null references akun(id) on delete cascade,
  jenis            text not null check (jenis in ('akses_materi', 'publikasi')),
  sasaran_tipe     text not null check (sasaran_tipe in ('semua', 'jenjang', 'modul')),
  sasaran_jenjang  text check (sasaran_jenjang in ('sd', 'smp', 'sma')),
  sasaran_modul_id uuid references modul(id) on delete cascade,
  berlaku_mulai    timestamptz not null default now(),
  berlaku_sampai   date,
  diberikan_oleh   uuid references akun(id) on delete set null,
  diberikan_at     timestamptz not null default now(),
  dicabut_at       timestamptz,
  dicabut_oleh     uuid references akun(id) on delete set null,
  catatan          text,
  check (
    (sasaran_tipe = 'semua'   and sasaran_jenjang is null and sasaran_modul_id is null) or
    (sasaran_tipe = 'jenjang' and sasaran_jenjang is not null and sasaran_modul_id is null) or
    (sasaran_tipe = 'modul'   and sasaran_modul_id is not null and sasaran_jenjang is null)
  )
);

create index idx_izin_akun on izin(akun_id) where dicabut_at is null;

comment on table izin is
  'Izin guru atas materi (Tahap 2, 30 Nov 2026). Hanya ditulis lewat beri_izin()/cabut_izin(); publikasi juga memberi akses baca.';

alter table izin enable row level security;

create policy izin_select_diri on izin
  for select to authenticated
  using (akun_id = (select auth.uid()));

create policy izin_select_admin on izin
  for select to authenticated
  using (auth_is_admin());

grant select on izin to authenticated;


-- ----------------------------------------------------- KELAS: TERBUKA & MATERI
alter table kelas add column terbuka boolean not null default false;
alter table kelas add column deskripsi text;

comment on column kelas.terbuka is
  'true = tampil di daftar "Minta masuk kelas" bagi santri/wali sejenjang.';

alter table santri add column kelas_berlaku_sampai date;

comment on column santri.kelas_berlaku_sampai is
  'Akhir keanggotaan kelas (null = tanpa batas). Lewat tanggal ini materi kelas tertutup.';

create table kelas_materi (
  kelas_id   uuid not null references kelas(id) on delete cascade,
  modul_id   uuid not null references modul(id) on delete cascade,
  dibuat_at  timestamptz not null default now(),
  primary key (kelas_id, modul_id)
);

create index idx_kelas_materi_modul on kelas_materi(modul_id);

alter table kelas_materi enable row level security;


-- ------------------------------------------------------ PERMINTAAN KELAS
create table permintaan_kelas (
  id              uuid primary key default gen_random_uuid(),
  santri_id       uuid not null references santri(id) on delete cascade,
  kelas_id        uuid not null references kelas(id) on delete cascade,
  diminta_oleh    uuid not null default auth.uid() references akun(id) on delete cascade,
  status          text not null default 'menunggu'
                  check (status in ('menunggu', 'disetujui', 'ditolak')),
  catatan         text,
  berlaku_sampai  date,
  diputuskan_oleh uuid references akun(id) on delete set null,
  diputuskan_at   timestamptz,
  dibuat_at       timestamptz not null default now()
);

-- Satu permintaan terbuka per santri — cegah antrean ganda.
create unique index uq_permintaan_kelas_menunggu on permintaan_kelas(santri_id) where status = 'menunggu';
create index idx_permintaan_kelas_status on permintaan_kelas(status, dibuat_at);

alter table permintaan_kelas enable row level security;


-- ============================================================= KEPUTUSAN
-- Semua fungsi keputusan SECURITY DEFINER (membaca tabel yang RLS-nya
-- tertutup bagi pemanggil), search_path dikunci, dan EXECUTE dicabut dari
-- public. Yang menerima akun_id bebas hanya boleh dipanggil service_role;
-- yang dipakai RLS memakai auth.uid() sendiri.

create or replace function izin_berlaku(i izin)
returns boolean
language sql
stable
set search_path = public
as $$
  select i.dicabut_at is null
     and i.berlaku_mulai <= now()
     and (i.berlaku_sampai is null or i.berlaku_sampai >= current_date);
$$;

create or replace function izin_mencakup(i izin, p_modul uuid, p_jenjang text)
returns boolean
language sql
stable
set search_path = public
as $$
  select case i.sasaran_tipe
    when 'semua'   then true
    when 'jenjang' then i.sasaran_jenjang = p_jenjang
    when 'modul'   then p_modul is not null and i.sasaran_modul_id = p_modul
    else false
  end;
$$;

/** Status & jenis akun aktif, atau null. */
create or replace function akun_aktif_jenis(p_akun uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.jenis
  from akun a
  where a.id = p_akun
    and a.status = 'aktif'
    and (a.jenis not in ('superadmin', 'guru')
         or exists (select 1 from staff s where s.id = a.id and s.aktif));
$$;

/** Guru punya izin (jenis tertentu, atau publikasi yang juga memberi baca). */
create or replace function guru_punya_izin(p_akun uuid, p_jenis text, p_modul uuid, p_jenjang text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from izin i
    where i.akun_id = p_akun
      and (i.jenis = p_jenis or (p_jenis = 'akses_materi' and i.jenis = 'publikasi'))
      and izin_berlaku(i)
      and izin_mencakup(i, p_modul, p_jenjang)
  );
$$;

/** Santri boleh belajar modul ini: aktif, kelasnya berlaku, modul terhubung & terbit. */
create or replace function akses_modul_santri(p_santri uuid, p_modul uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from santri s
    join kelas_materi km on km.kelas_id = s.kelas_id and km.modul_id = p_modul
    join modul m on m.id = km.modul_id and m.status = 'terbit'
    where s.id = p_santri
      and s.status = 'aktif'
      and (s.kelas_berlaku_sampai is null or s.kelas_berlaku_sampai >= current_date)
  );
$$;

/** Santri punya kelas berlaku di jenjang ini (untuk dokumen PDF per jenjang). */
create or replace function akses_jenjang_santri(p_santri uuid, p_jenjang text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from santri s
    join kelas k on k.id = s.kelas_id and k.jenjang = p_jenjang
    where s.id = p_santri
      and s.status = 'aktif'
      and (s.kelas_berlaku_sampai is null or s.kelas_berlaku_sampai >= current_date)
  );
$$;

/**
 * SATU-SATUNYA jawaban "boleh membaca modul ini?".
 * Guru: draf pun terbaca bila izinnya mencakup (perlu meninjau sebelum terbit).
 * Santri/wali: hanya modul terbit yang terhubung ke kelas berlaku.
 */
create or replace function akses_modul(p_akun uuid, p_modul uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_jenis   text := akun_aktif_jenis(p_akun);
  v_jenjang text;
begin
  if v_jenis is null then return false; end if;
  if v_jenis = 'superadmin' then return true; end if;
  if v_jenis = 'guru' then
    select jenjang into v_jenjang from modul where id = p_modul;
    return v_jenjang is not null and guru_punya_izin(p_akun, 'akses_materi', p_modul, v_jenjang);
  end if;
  if v_jenis = 'santri' then
    return akses_modul_santri(p_akun, p_modul);
  end if;
  if v_jenis = 'wali' then
    return exists (select 1 from santri s where s.wali_id = p_akun and akses_modul_santri(s.id, p_modul));
  end if;
  return false;
end;
$$;

create or replace function akses_jenjang(p_akun uuid, p_jenjang text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_jenis text := akun_aktif_jenis(p_akun);
begin
  if v_jenis is null then return false; end if;
  if v_jenis = 'superadmin' then return true; end if;
  if v_jenis = 'guru' then return guru_punya_izin(p_akun, 'akses_materi', null, p_jenjang); end if;
  if v_jenis = 'santri' then return akses_jenjang_santri(p_akun, p_jenjang); end if;
  if v_jenis = 'wali' then
    return exists (select 1 from santri s where s.wali_id = p_akun and akses_jenjang_santri(s.id, p_jenjang));
  end if;
  return false;
end;
$$;

/** Boleh menulis (membuat/menyunting/menerbitkan) materi. p_modul null = modul baru. */
create or replace function boleh_publikasi(p_akun uuid, p_modul uuid, p_jenjang text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_jenis   text := akun_aktif_jenis(p_akun);
  v_jenjang text := p_jenjang;
begin
  if v_jenis = 'superadmin' then return true; end if;
  if v_jenis is distinct from 'guru' then return false; end if;
  -- Jenjang yang diberikan pemanggil (mis. nilai BARU saat update) menang;
  -- tanpa itu dibaca dari modulnya.
  if v_jenjang is null and p_modul is not null then
    select jenjang into v_jenjang from modul where id = p_modul;
  end if;
  if v_jenjang is null and p_modul is null then
    -- "Boleh publikasi sesuatu" (bank mufrodat): izin publikasi apa pun.
    return exists (select 1 from izin i where i.akun_id = p_akun and i.jenis = 'publikasi' and izin_berlaku(i));
  end if;
  return guru_punya_izin(p_akun, 'publikasi', p_modul, v_jenjang);
end;
$$;

/** Pelajaran -> akses modulnya (dipakai Edge Function video/PPT). */
create or replace function akses_pelajaran(p_akun uuid, p_pelajaran uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select akses_modul(p_akun, p.modul_id) from pelajaran p where p.id = p_pelajaran), false);
$$;

create or replace function akses_pelajaran_santri(p_santri uuid, p_pelajaran uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select akses_modul_santri(p_santri, p.modul_id) from pelajaran p where p.id = p_pelajaran), false);
$$;

-- Pembungkus untuk RLS: selalu atas nama pemanggil sendiri.
create or replace function auth_akses_modul(p_modul uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select akses_modul(auth.uid(), p_modul); $$;

create or replace function auth_akses_jenjang(p_jenjang text)
returns boolean language sql stable security definer set search_path = public
as $$ select akses_jenjang(auth.uid(), p_jenjang); $$;

create or replace function auth_boleh_publikasi(p_modul uuid, p_jenjang text)
returns boolean language sql stable security definer set search_path = public
as $$ select boleh_publikasi(auth.uid(), p_modul, p_jenjang); $$;

create or replace function auth_akses_pelajaran(p_pelajaran uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select akses_pelajaran(auth.uid(), p_pelajaran); $$;

/** Pemanggil adalah santri itu sendiri atau walinya. */
create or replace function auth_pemilik_santri(p_santri uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select akun_aktif_jenis(auth.uid()) in ('santri', 'wali')
     and exists (select 1 from santri s
                 where s.id = p_santri
                   and (s.id = auth.uid() or s.wali_id = auth.uid()));
$$;

revoke execute on function
  izin_berlaku(izin), izin_mencakup(izin, uuid, text), akun_aktif_jenis(uuid),
  guru_punya_izin(uuid, text, uuid, text), akses_modul_santri(uuid, uuid),
  akses_jenjang_santri(uuid, text), akses_modul(uuid, uuid), akses_jenjang(uuid, text),
  boleh_publikasi(uuid, uuid, text), akses_pelajaran(uuid, uuid), akses_pelajaran_santri(uuid, uuid),
  auth_akses_modul(uuid), auth_akses_jenjang(text), auth_boleh_publikasi(uuid, text),
  auth_akses_pelajaran(uuid), auth_pemilik_santri(uuid)
from public, anon, authenticated;

grant execute on function
  auth_akses_modul(uuid), auth_akses_jenjang(text), auth_boleh_publikasi(uuid, text),
  auth_akses_pelajaran(uuid), auth_pemilik_santri(uuid)
to authenticated;

grant execute on function
  akses_modul(uuid, uuid), akses_jenjang(uuid, text), boleh_publikasi(uuid, uuid, text),
  akses_pelajaran(uuid, uuid), akses_pelajaran_santri(uuid, uuid)
to service_role;


-- ======================================================== RLS MATERI BARU
drop policy if exists modul_select_terbit on modul;
drop policy if exists modul_write_staff on modul;
drop policy if exists modul_update_staff on modul;
drop policy if exists modul_delete on modul;

create policy modul_select on modul for select to authenticated
  using (auth_akses_modul(id));
create policy modul_insert on modul for insert to authenticated
  with check (auth_boleh_publikasi(null, jenjang));
create policy modul_update on modul for update to authenticated
  using (auth_boleh_publikasi(id, jenjang))
  with check (auth_boleh_publikasi(id, jenjang));
create policy modul_delete on modul for delete to authenticated
  using (auth_is_admin() or (auth_boleh_publikasi(id, jenjang) and status <> 'terbit'));

drop policy if exists pelajaran_select on pelajaran;
drop policy if exists pelajaran_insert_staff on pelajaran;
drop policy if exists pelajaran_update_staff on pelajaran;
drop policy if exists pelajaran_delete on pelajaran;

create policy pelajaran_select on pelajaran for select to authenticated
  using (auth_akses_modul(modul_id));
create policy pelajaran_insert on pelajaran for insert to authenticated
  with check (auth_boleh_publikasi(modul_id, null));
create policy pelajaran_update on pelajaran for update to authenticated
  using (auth_boleh_publikasi(modul_id, null))
  with check (auth_boleh_publikasi(modul_id, null));
create policy pelajaran_delete on pelajaran for delete to authenticated
  using (auth_is_admin() or (auth_boleh_publikasi(modul_id, null) and exists (
    select 1 from modul m where m.id = pelajaran.modul_id and m.status <> 'terbit')));

drop policy if exists mufrodat_select on mufrodat;
drop policy if exists mufrodat_insert_staff on mufrodat;
drop policy if exists mufrodat_update_staff on mufrodat;
drop policy if exists mufrodat_delete on mufrodat;

-- Mufrodat tanpa pelajaran (bank kata) tetap milik staff berizin publikasi.
create policy mufrodat_select on mufrodat for select to authenticated
  using (case when pelajaran_id is null then auth_boleh_publikasi(null, null) or auth_is_admin()
              else auth_akses_pelajaran(pelajaran_id) end);
create policy mufrodat_insert on mufrodat for insert to authenticated
  with check (auth_is_admin() or (pelajaran_id is not null and exists (
    select 1 from pelajaran p where p.id = mufrodat.pelajaran_id and auth_boleh_publikasi(p.modul_id, null))));
create policy mufrodat_update on mufrodat for update to authenticated
  using (auth_is_admin() or (pelajaran_id is not null and exists (
    select 1 from pelajaran p where p.id = mufrodat.pelajaran_id and auth_boleh_publikasi(p.modul_id, null))))
  with check (auth_is_admin() or (pelajaran_id is not null and exists (
    select 1 from pelajaran p where p.id = mufrodat.pelajaran_id and auth_boleh_publikasi(p.modul_id, null))));
create policy mufrodat_delete on mufrodat for delete to authenticated
  using (auth_is_admin() or (pelajaran_id is not null and exists (
    select 1 from pelajaran p join modul m on m.id = p.modul_id
    where p.id = mufrodat.pelajaran_id and m.status <> 'terbit' and auth_boleh_publikasi(m.id, null))));

drop policy if exists dokumen_select_terbit on dokumen;
drop policy if exists dokumen_insert_staff on dokumen;
drop policy if exists dokumen_update_staff on dokumen;
drop policy if exists dokumen_delete on dokumen;

-- Dokumen PDF melekat ke jenjang, bukan ke modul.
create policy dokumen_select on dokumen for select to authenticated
  using (auth_boleh_publikasi(null, jenjang) or (status = 'terbit' and auth_akses_jenjang(jenjang)));
create policy dokumen_insert on dokumen for insert to authenticated
  with check (auth_boleh_publikasi(null, jenjang));
create policy dokumen_update on dokumen for update to authenticated
  using (auth_boleh_publikasi(null, jenjang))
  with check (auth_boleh_publikasi(null, jenjang));
create policy dokumen_delete on dokumen for delete to authenticated
  using (auth_is_admin() or (auth_boleh_publikasi(null, jenjang) and status <> 'terbit'));

drop policy if exists ppt_embed_select_staff on pelajaran_ppt_embed;
drop policy if exists ppt_embed_insert_staff on pelajaran_ppt_embed;
drop policy if exists ppt_embed_update_staff on pelajaran_ppt_embed;
drop policy if exists ppt_embed_delete_staff on pelajaran_ppt_embed;

-- Link PPT tetap khusus staff (keputusan 24 Okt 2026), kini ikut izin.
create policy ppt_embed_select on pelajaran_ppt_embed for select to authenticated
  using (auth_is_staff() and auth_akses_pelajaran(pelajaran_id));
create policy ppt_embed_insert on pelajaran_ppt_embed for insert to authenticated
  with check (exists (select 1 from pelajaran p where p.id = pelajaran_id and auth_boleh_publikasi(p.modul_id, null)));
create policy ppt_embed_update on pelajaran_ppt_embed for update to authenticated
  using (exists (select 1 from pelajaran p where p.id = pelajaran_id and auth_boleh_publikasi(p.modul_id, null)))
  with check (exists (select 1 from pelajaran p where p.id = pelajaran_id and auth_boleh_publikasi(p.modul_id, null)));
create policy ppt_embed_delete on pelajaran_ppt_embed for delete to authenticated
  using (exists (select 1 from pelajaran p where p.id = pelajaran_id and auth_boleh_publikasi(p.modul_id, null)));


-- ================================================= RLS KELAS & PERMINTAAN
-- Santri/wali melihat kelas yang terbuka untuk jenjangnya, dan kelasnya sendiri.
-- Lewat fungsi SECURITY DEFINER, bukan subquery ke santri di dalam kebijakan:
-- kebijakan santri_select_pengajar membaca kelas (auth_kelas_diampu), jadi
-- kelas -> santri -> kelas akan berputar ("infinite recursion detected").
create or replace function auth_kelas_terlihat(p_kelas uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select akun_aktif_jenis(auth.uid()) in ('santri', 'wali')
     and exists (
       select 1 from santri s join kelas k on k.id = p_kelas
       where (s.id = auth.uid() or s.wali_id = auth.uid())
         and (s.kelas_id = k.id or (k.terbuka and s.jenjang = k.jenjang))
     );
$$;

revoke execute on function auth_kelas_terlihat(uuid) from public, anon;
grant execute on function auth_kelas_terlihat(uuid) to authenticated;

create policy kelas_select_santri_wali on kelas for select to authenticated
  using (auth_kelas_terlihat(id));

create policy kelas_materi_select on kelas_materi for select to authenticated
  using (auth_is_admin() or auth_akses_modul(modul_id));
create policy kelas_materi_insert_admin on kelas_materi for insert to authenticated
  with check (auth_is_admin());
create policy kelas_materi_delete_admin on kelas_materi for delete to authenticated
  using (auth_is_admin());

grant select, insert, delete on kelas_materi to authenticated;

create policy permintaan_select on permintaan_kelas for select to authenticated
  using (auth_is_admin() or auth_pemilik_santri(santri_id));

-- Santri/wali mengajukan untuk santri miliknya, hanya ke kelas terbuka sejenjang.
create policy permintaan_insert on permintaan_kelas for insert to authenticated
  with check (
    status = 'menunggu'
    and diminta_oleh = (select auth.uid())
    and diputuskan_oleh is null
    and auth_pemilik_santri(santri_id)
    and exists (select 1 from kelas k join santri s on s.id = permintaan_kelas.santri_id
                where k.id = permintaan_kelas.kelas_id and k.terbuka and k.jenjang = s.jenjang)
  );

-- Membatalkan permintaan sendiri yang belum diputuskan.
create policy permintaan_delete on permintaan_kelas for delete to authenticated
  using (status = 'menunggu' and auth_pemilik_santri(santri_id));

grant select, insert, delete on permintaan_kelas to authenticated;


-- ============================================================ RPC ADMIN
/** Beri izin ke guru. Hanya Super Admin. */
create or replace function beri_izin(
  p_akun uuid, p_jenis text, p_tipe text,
  p_jenjang text default null, p_modul uuid default null,
  p_sampai date default null, p_catatan text default null
)
returns izin
language plpgsql
security definer
set search_path = public
as $$
declare
  v_baris izin;
begin
  if not auth_is_admin() then
    raise exception 'Hanya Super Admin yang boleh memberi izin.' using errcode = '42501';
  end if;
  if not exists (select 1 from akun where id = p_akun and jenis = 'guru') then
    raise exception 'Izin materi hanya untuk akun guru.' using errcode = '22023';
  end if;
  if p_sampai is not null and p_sampai < current_date then
    raise exception 'Tanggal berakhir sudah lewat.' using errcode = '22023';
  end if;

  insert into izin (akun_id, jenis, sasaran_tipe, sasaran_jenjang, sasaran_modul_id,
                    berlaku_sampai, diberikan_oleh, catatan)
  values (p_akun, p_jenis, p_tipe,
          case when p_tipe = 'jenjang' then p_jenjang end,
          case when p_tipe = 'modul' then p_modul end,
          p_sampai, auth.uid(), nullif(btrim(coalesce(p_catatan, '')), ''))
  returning * into v_baris;

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values ('staff', auth.uid(), 'izin_beri', 'akun', p_akun,
          jsonb_build_object('izin_id', v_baris.id, 'jenis', p_jenis, 'tipe', p_tipe,
                             'jenjang', v_baris.sasaran_jenjang, 'modul_id', v_baris.sasaran_modul_id,
                             'sampai', p_sampai));
  return v_baris;
end;
$$;

create or replace function cabut_izin(p_izin uuid)
returns izin
language plpgsql
security definer
set search_path = public
as $$
declare
  v_baris izin;
begin
  if not auth_is_admin() then
    raise exception 'Hanya Super Admin yang boleh mencabut izin.' using errcode = '42501';
  end if;
  update izin set dicabut_at = now(), dicabut_oleh = auth.uid()
  where id = p_izin and dicabut_at is null
  returning * into v_baris;
  if v_baris.id is null then
    raise exception 'Izin tidak ditemukan atau sudah dicabut.' using errcode = 'P0002';
  end if;

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values ('staff', auth.uid(), 'izin_cabut', 'akun', v_baris.akun_id,
          jsonb_build_object('izin_id', v_baris.id, 'jenis', v_baris.jenis, 'tipe', v_baris.sasaran_tipe));
  return v_baris;
end;
$$;

/** Setujui / tolak permintaan masuk kelas. Menyetujui = memindahkan santri ke kelas itu. */
create or replace function putuskan_permintaan_kelas(
  p_id uuid, p_aksi text, p_sampai date default null, p_catatan text default null
)
returns permintaan_kelas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_baris permintaan_kelas;
begin
  if not auth_is_admin() then
    raise exception 'Hanya Super Admin yang boleh memutuskan permintaan kelas.' using errcode = '42501';
  end if;
  if p_aksi not in ('setujui', 'tolak') then
    raise exception 'Aksi tidak dikenali.' using errcode = '22023';
  end if;
  if p_sampai is not null and p_sampai < current_date then
    raise exception 'Tanggal berakhir sudah lewat.' using errcode = '22023';
  end if;

  update permintaan_kelas
  set status = case when p_aksi = 'setujui' then 'disetujui' else 'ditolak' end,
      berlaku_sampai = case when p_aksi = 'setujui' then p_sampai end,
      catatan = nullif(btrim(coalesce(p_catatan, '')), ''),
      diputuskan_oleh = auth.uid(),
      diputuskan_at = now()
  where id = p_id and status = 'menunggu'
  returning * into v_baris;

  if v_baris.id is null then
    raise exception 'Permintaan tidak ditemukan atau sudah diputuskan.' using errcode = 'P0002';
  end if;

  if p_aksi = 'setujui' then
    update santri
    set kelas_id = v_baris.kelas_id,
        kelas_berlaku_sampai = p_sampai
    where id = v_baris.santri_id;
  end if;

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values ('staff', auth.uid(), 'permintaan_kelas_' || p_aksi, 'santri', v_baris.santri_id,
          jsonb_build_object('permintaan_id', v_baris.id, 'kelas_id', v_baris.kelas_id, 'sampai', p_sampai));
  return v_baris;
end;
$$;

revoke execute on function
  beri_izin(uuid, text, text, text, uuid, date, text), cabut_izin(uuid),
  putuskan_permintaan_kelas(uuid, text, date, text)
from public, anon;

grant execute on function
  beri_izin(uuid, text, text, text, uuid, date, text), cabut_izin(uuid),
  putuskan_permintaan_kelas(uuid, text, date, text)
to authenticated;


-- ================================================== DATA AWAL (TANPA PUTUS)
-- Guru yang sudah aktif hari ini: izin penuh seperti sebelumnya.
insert into izin (akun_id, jenis, sasaran_tipe, catatan)
select a.id, j.jenis, 'semua', 'Pemberian awal Tahap 2 (akses sama seperti sebelum 30 Nov 2026)'
from akun a
cross join (values ('akses_materi'), ('publikasi')) as j(jenis)
where a.jenis = 'guru' and a.status = 'aktif';

-- Setiap kelas melihat semua modul jenjangnya, seperti sebelumnya.
insert into kelas_materi (kelas_id, modul_id)
select k.id, m.id from kelas k join modul m on m.jenjang = k.jenjang
on conflict do nothing;
