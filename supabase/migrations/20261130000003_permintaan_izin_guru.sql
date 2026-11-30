-- PERISA AZHARIYAH — Tahap 2b: guru MEMINTA akses materi, Umi mengonfirmasi
-- (30 Nov 2026, arahan pemilik: "untuk yang dipelajarinya itu ketika mau
-- akses harus dikonfirmasi dulu sama Umi").
--
-- Alur: Umi mengajar guru, guru mengajar murid. Guru melihat DAFTAR JUDUL
-- modul (bukan isinya), menekan "Minta Akses", dan baru bisa membuka isinya
-- setelah Umi menyetujui — persis seperti santri yang meminta masuk kelas.
--
-- Izin "Pemberian awal Tahap 2" (migrasi 20261130000002) DICABUT di sini:
-- guru lama pun harus dikonfirmasi Umi, sesuai arahan yang sama. Riwayatnya
-- tetap ada (dicabut_at terisi), tidak dihapus.


-- Jenis akun aktif pemanggil (dipakai kebijakan insert di bawah).
create or replace function auth_jenis_aktif()
returns text language sql stable security definer set search_path = public
as $$ select akun_aktif_jenis(auth.uid()); $$;

revoke execute on function auth_jenis_aktif() from public, anon;
grant execute on function auth_jenis_aktif() to authenticated;


create table permintaan_izin (
  id              uuid primary key default gen_random_uuid(),
  akun_id         uuid not null default auth.uid() references akun(id) on delete cascade,
  modul_id        uuid not null references modul(id) on delete cascade,
  jenis           text not null default 'akses_materi' check (jenis in ('akses_materi', 'publikasi')),
  pesan           text check (pesan is null or length(pesan) <= 300),
  status          text not null default 'menunggu' check (status in ('menunggu', 'disetujui', 'ditolak')),
  catatan         text,
  izin_id         uuid references izin(id) on delete set null,
  diputuskan_oleh uuid references akun(id) on delete set null,
  diputuskan_at   timestamptz,
  dibuat_at       timestamptz not null default now()
);

create unique index uq_permintaan_izin_menunggu on permintaan_izin(akun_id, modul_id, jenis) where status = 'menunggu';
create index idx_permintaan_izin_status on permintaan_izin(status, dibuat_at);

comment on table permintaan_izin is
  'Guru meminta izin materi per modul; Super Admin menyetujui (membuat baris izin) atau menolak. Tahap 2b, 30 Nov 2026.';

alter table permintaan_izin enable row level security;

create policy permintaan_izin_select on permintaan_izin for select to authenticated
  using (akun_id = (select auth.uid()) or auth_is_admin());

create policy permintaan_izin_insert on permintaan_izin for insert to authenticated
  with check (
    akun_id = (select auth.uid())
    and status = 'menunggu'
    and diputuskan_oleh is null
    and izin_id is null
    and auth_jenis_aktif() = 'guru'
  );

create policy permintaan_izin_delete on permintaan_izin for delete to authenticated
  using (akun_id = (select auth.uid()) and status = 'menunggu');

grant select, insert, delete on permintaan_izin to authenticated;


/**
 * Katalog untuk guru: JUDUL modul terbit + status akses/permintaannya.
 * Isi modul (pelajaran, mufrodat, PPT) tetap tertutup RLS sampai disetujui —
 * yang dibuka di sini hanya cukup untuk memilih apa yang mau diminta.
 */
create or replace function katalog_modul_guru()
returns table (
  id uuid, jenjang text, tahap int, kode text, judul text,
  punya_akses boolean, status_permintaan text, catatan_permintaan text
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.jenjang, m.tahap, m.kode, m.judul,
         guru_punya_izin(auth.uid(), 'akses_materi', m.id, m.jenjang),
         p.status, p.catatan
  from modul m
  left join lateral (
    select pi.status, pi.catatan from permintaan_izin pi
    where pi.akun_id = auth.uid() and pi.modul_id = m.id and pi.jenis = 'akses_materi'
    order by pi.dibuat_at desc limit 1
  ) p on true
  where m.status = 'terbit'
    and akun_aktif_jenis(auth.uid()) = 'guru'
  order by m.jenjang, m.tahap, m.urutan;
$$;

revoke execute on function katalog_modul_guru() from public, anon;
grant execute on function katalog_modul_guru() to authenticated;


/** Setujui (membuat izin modul) atau tolak permintaan guru. Hanya Super Admin. */
create or replace function putuskan_permintaan_izin(
  p_id uuid, p_aksi text, p_sampai date default null, p_catatan text default null
)
returns permintaan_izin
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p    permintaan_izin;
  v_izin izin;
begin
  if not auth_is_admin() then
    raise exception 'Hanya Super Admin yang boleh memutuskan permintaan akses.' using errcode = '42501';
  end if;
  if p_aksi not in ('setujui', 'tolak') then
    raise exception 'Aksi tidak dikenali.' using errcode = '22023';
  end if;
  if p_sampai is not null and p_sampai < current_date then
    raise exception 'Tanggal berakhir sudah lewat.' using errcode = '22023';
  end if;

  select * into v_p from permintaan_izin where id = p_id and status = 'menunggu' for update;
  if v_p.id is null then
    raise exception 'Permintaan tidak ditemukan atau sudah diputuskan.' using errcode = 'P0002';
  end if;

  if p_aksi = 'setujui' then
    insert into izin (akun_id, jenis, sasaran_tipe, sasaran_modul_id, berlaku_sampai, diberikan_oleh, catatan)
    values (v_p.akun_id, v_p.jenis, 'modul', v_p.modul_id, p_sampai, auth.uid(),
            coalesce(nullif(btrim(coalesce(p_catatan, '')), ''), 'Disetujui dari permintaan guru'))
    returning * into v_izin;
  end if;

  update permintaan_izin
  set status = case when p_aksi = 'setujui' then 'disetujui' else 'ditolak' end,
      catatan = nullif(btrim(coalesce(p_catatan, '')), ''),
      izin_id = v_izin.id,
      diputuskan_oleh = auth.uid(),
      diputuskan_at = now()
  where id = v_p.id
  returning * into v_p;

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values ('staff', auth.uid(), 'permintaan_izin_' || p_aksi, 'akun', v_p.akun_id,
          jsonb_build_object('permintaan_id', v_p.id, 'modul_id', v_p.modul_id, 'izin_id', v_izin.id, 'sampai', p_sampai));
  return v_p;
end;
$$;

revoke execute on function putuskan_permintaan_izin(uuid, text, date, text) from public, anon;
grant execute on function putuskan_permintaan_izin(uuid, text, date, text) to authenticated;


-- ----------------------------------- CABUT IZIN OTOMATIS (arahan pemilik)
with dicabut as (
  update izin
  set dicabut_at = now()
  where dicabut_at is null
    and catatan like 'Pemberian awal Tahap 2%'
  returning id, akun_id, jenis
)
insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
select 'system', null, 'izin_cabut', 'akun', akun_id,
       jsonb_build_object('izin_id', id, 'jenis', jenis, 'alasan', 'Guru wajib dikonfirmasi Umi (Tahap 2b)')
from dicabut;
