-- PERISA AZHARIYAH — Tahap 3: PDF di bucket privat + log akses materi
-- (30 Nov 2026, perlindungan HAKI materi Yayasan Perisa).
--
-- SEBELUM: PDF silabus/modul ada di bucket PUBLIK kurikulum-media; siapa
-- pun yang memegang URL-nya bisa mengunduh, termasuk dokumen draf. Tidak
-- ada catatan siapa membuka materi apa.
--
-- SESUDAH:
--   * PDF baru masuk bucket PRIVAT kurikulum-dokumen, folder per jenjang.
--     Tidak ada kebijakan SELECT untuk pengguna: satu-satunya jalan membaca
--     adalah Edge Function buka-dokumen (service_role) yang memeriksa akses,
--     mencatat log, lalu memberi URL bertanda tangan berumur pendek.
--   * log_akses_materi: siapa membuka dokumen/pelajaran/video/PPT, kapan.
--     Dokumen dicatat di server (buka-dokumen); pelajaran, video, dan PPT
--     dicatat lewat RPC catat_buka_materi() yang memeriksa akses dulu.
--   * Hanya Super Admin yang membaca log (tab Aktivitas di Panel).


-- --------------------------------------------------------- BUCKET PRIVAT
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kurikulum-dokumen', 'kurikulum-dokumen', false, 26214400, array['application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Folder pertama = jenjang (sd/…, smp/…, sma/…) — izin publikasi per jenjang.
create policy dokumen_berkas_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'kurikulum-dokumen'
              and (storage.foldername(name))[1] in ('sd', 'smp', 'sma')
              and auth_boleh_publikasi(null, (storage.foldername(name))[1]));

create policy dokumen_berkas_delete on storage.objects for delete to authenticated
  using (bucket_id = 'kurikulum-dokumen'
         and (auth_is_admin() or auth_boleh_publikasi(null, (storage.foldername(name))[1])));


-- ------------------------------------------------------- KOLOM DOKUMEN
alter table dokumen add column file_path text;
alter table dokumen alter column file_url drop not null;
alter table dokumen add constraint dokumen_ada_berkas check (file_path is not null or file_url is not null);

comment on column dokumen.file_path is
  'Path di bucket privat kurikulum-dokumen (Tahap 3). file_url hanya untuk dokumen lama di bucket publik.';


-- -------------------------------------------------------- LOG AKSES
create table log_akses_materi (
  id           uuid primary key default gen_random_uuid(),
  akun_id      uuid references akun(id) on delete set null,
  jenis_materi text not null check (jenis_materi in ('dokumen', 'pelajaran', 'video', 'ppt', 'ppt_embed')),
  materi_id    uuid not null,
  judul        text,
  user_agent   text,
  dibuat_at    timestamptz not null default now()
);

create index idx_log_akses_waktu on log_akses_materi(dibuat_at desc);
create index idx_log_akses_akun on log_akses_materi(akun_id, dibuat_at desc);

comment on table log_akses_materi is
  'Siapa membuka materi apa (Tahap 3, 30 Nov 2026). Ditulis buka-dokumen & catat_buka_materi(); dibaca Super Admin saja.';

alter table log_akses_materi enable row level security;

create policy log_akses_select_admin on log_akses_materi for select to authenticated
  using (auth_is_admin());

grant select on log_akses_materi to authenticated;


/**
 * Catat pembukaan pelajaran/video/PPT oleh pemanggil. Akses diperiksa dulu
 * (akses_pelajaran) — tidak ada log palsu untuk materi yang tak boleh dibuka.
 * Pembukaan berulang dalam 2 menit dianggap satu, supaya pindah-pindah bab
 * tidak membanjiri log.
 */
create or replace function catat_buka_materi(p_jenis text, p_pelajaran uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_judul text;
begin
  if p_jenis not in ('pelajaran', 'video', 'ppt', 'ppt_embed') then
    raise exception 'Jenis materi tidak dikenali.' using errcode = '22023';
  end if;
  if not akses_pelajaran(auth.uid(), p_pelajaran) then
    return;
  end if;
  if exists (select 1 from log_akses_materi
             where akun_id = auth.uid() and materi_id = p_pelajaran and jenis_materi = p_jenis
               and dibuat_at > now() - interval '2 minutes') then
    return;
  end if;

  select m.kode || ' • ' || p.judul into v_judul
  from pelajaran p join modul m on m.id = p.modul_id where p.id = p_pelajaran;

  insert into log_akses_materi (akun_id, jenis_materi, materi_id, judul, user_agent)
  values (auth.uid(), p_jenis, p_pelajaran, v_judul,
          left(coalesce(current_setting('request.headers', true)::jsonb ->> 'user-agent', ''), 200));
end;
$$;

revoke execute on function catat_buka_materi(text, uuid) from public, anon;
grant execute on function catat_buka_materi(text, uuid) to authenticated;
