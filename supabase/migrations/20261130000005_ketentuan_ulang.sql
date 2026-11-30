-- PERISA AZHARIYAH — Ketentuan materi: versi baru wajib disetujui ulang
-- (Tahap 3, 30 Nov 2026).
--
-- Umi menerbitkan versi ketentuan baru dari Panel; setiap pengguna (selain
-- Super Admin) yang belum menyetujui versi TERBARU diminta menyetujuinya
-- sebelum memakai aplikasi lagi. Persetujuan dicatat di akun
-- (setuju_ketentuan_versi/_at) dan audit_log.
--
-- Tabel akun tidak punya kebijakan tulis untuk pengguna (sengaja — lihat
-- 20261130000001), jadi keduanya lewat RPC SECURITY DEFINER yang hanya
-- menyentuh kolom yang dimaksud.


/** Pemanggil menyetujui versi ketentuan TERBARU. */
create or replace function setujui_ketentuan(p_versi integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_terbaru integer := (select max(versi) from ketentuan_versi);
begin
  if auth.uid() is null or akun_aktif_jenis(auth.uid()) is null then
    raise exception 'Sesi tidak valid.' using errcode = '42501';
  end if;
  if p_versi is distinct from v_terbaru then
    raise exception 'Ketentuan sudah diperbarui. Muat ulang halaman lalu baca versi terbarunya.' using errcode = '22023';
  end if;

  update akun set setuju_ketentuan_versi = p_versi, setuju_ketentuan_at = now()
  where id = auth.uid();

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values (case (select jenis from akun where id = auth.uid())
            when 'superadmin' then 'staff' when 'guru' then 'staff' else (select jenis from akun where id = auth.uid()) end,
          auth.uid(), 'ketentuan_setuju', 'akun', auth.uid(), jsonb_build_object('versi', p_versi));
end;
$$;

/** Super Admin menerbitkan versi ketentuan baru. Mengembalikan nomor versinya. */
create or replace function terbitkan_ketentuan(p_judul text, p_isi text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_versi integer;
begin
  if not auth_is_admin() then
    raise exception 'Hanya Super Admin yang boleh menerbitkan ketentuan.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_judul, ''))) < 3 or length(btrim(coalesce(p_isi, ''))) < 20 then
    raise exception 'Judul dan isi ketentuan terlalu pendek.' using errcode = '22023';
  end if;

  v_versi := coalesce((select max(versi) from ketentuan_versi), 0) + 1;
  insert into ketentuan_versi (versi, judul, isi) values (v_versi, btrim(p_judul), btrim(p_isi));

  -- Penerbitnya dianggap sudah menyetujui teks yang ia tulis sendiri.
  update akun set setuju_ketentuan_versi = v_versi, setuju_ketentuan_at = now() where id = auth.uid();

  insert into audit_log (actor_type, actor_id, aksi, target_type, target_id, detail)
  values ('staff', auth.uid(), 'ketentuan_terbit', 'ketentuan', null, jsonb_build_object('versi', v_versi));
  return v_versi;
end;
$$;

revoke execute on function setujui_ketentuan(integer), terbitkan_ketentuan(text, text) from public, anon;
grant execute on function setujui_ketentuan(integer), terbitkan_ketentuan(text, text) to authenticated;
