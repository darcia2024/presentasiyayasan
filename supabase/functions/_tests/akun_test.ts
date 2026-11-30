// PERISA AZHARIYAH — Uji aturan akun individual (30 Nov 2026).

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { statusSesudah, bolehDiputuskan, periksaEmail, periksaPassword } from '../_shared/akun.ts';
import { periksaSantriBolehBelajar } from '../_shared/akun-aktif.ts';
import { sesiDariAkun } from '../_shared/sesi.ts';

Deno.test('akun menunggu hanya bisa disetujui atau ditolak', () => {
  assertEquals(statusSesudah('menunggu', 'setujui'), { ok: true, ke: 'aktif' });
  assertEquals(statusSesudah('menunggu', 'tolak'), { ok: true, ke: 'ditolak' });
  assertEquals(statusSesudah('menunggu', 'tangguhkan').ok, false);
  assertEquals(statusSesudah('menunggu', 'aktifkan').ok, false);
});

Deno.test('akun aktif bisa ditangguhkan & dinonaktifkan, lalu diaktifkan lagi', () => {
  assertEquals(statusSesudah('aktif', 'tangguhkan'), { ok: true, ke: 'ditangguhkan' });
  assertEquals(statusSesudah('aktif', 'nonaktifkan'), { ok: true, ke: 'nonaktif' });
  assertEquals(statusSesudah('ditangguhkan', 'aktifkan'), { ok: true, ke: 'aktif' });
  assertEquals(statusSesudah('nonaktif', 'aktifkan'), { ok: true, ke: 'aktif' });
  assertEquals(statusSesudah('aktif', 'setujui').ok, false);
});

Deno.test('aksi tak dikenal ditolak', () => {
  assertEquals(statusSesudah('aktif', 'hapus').ok, false);
  assertEquals(statusSesudah('aktif', '').ok, false);
});

Deno.test('Super Admin tidak bisa memutuskan dirinya sendiri atau Super Admin lain', () => {
  assertEquals(typeof bolehDiputuskan({ id: 'a', jenis: 'guru' }, 'a'), 'string');
  assertEquals(typeof bolehDiputuskan({ id: 'b', jenis: 'superadmin' }, 'a'), 'string');
  assertEquals(bolehDiputuskan({ id: 'b', jenis: 'guru' }, 'a'), null);
  assertEquals(bolehDiputuskan({ id: 'b', jenis: 'santri' }, 'a'), null);
});

Deno.test('jenis akun dipetakan ke bentuk sesi yang dipakai fungsi lain', () => {
  assertEquals(sesiDariAkun('x', 'superadmin'), { akunId: 'x', akunJenis: 'staff', staffPeran: 'superadmin' });
  assertEquals(sesiDariAkun('x', 'guru'), { akunId: 'x', akunJenis: 'staff', staffPeran: 'pengajar' });
  assertEquals(sesiDariAkun('x', 'wali'), { akunId: 'x', akunJenis: 'wali' });
  assertEquals(sesiDariAkun('x', 'santri'), { akunId: 'x', akunJenis: 'santri' });
  assertEquals(sesiDariAkun('x', 'admin'), null);
});

Deno.test('santri berakun sendiri hanya boleh belajar atas namanya sendiri', () => {
  const sesi = { akunId: 's-1', akunJenis: 'santri' as const };
  assertEquals(periksaSantriBolehBelajar({ id: 's-1', wali_id: null, status: 'aktif' }, sesi).boleh, true);
  assertEquals(periksaSantriBolehBelajar({ id: 's-2', wali_id: null, status: 'aktif' }, sesi).boleh, false);
  assertEquals(periksaSantriBolehBelajar({ id: 's-1', wali_id: null, status: 'nonaktif' }, sesi).boleh, false);
});

Deno.test('validasi email & password', () => {
  assertEquals(periksaEmail('umi@contoh.id'), null);
  assertEquals(typeof periksaEmail('bukan-email'), 'string');
  assertEquals(periksaPassword('rahasia123'), null);
  assertEquals(typeof periksaPassword('pendek1'), 'string');
  assertEquals(typeof periksaPassword('tanpaangka'), 'string');
  assertEquals(typeof periksaPassword('12345678'), 'string');
});
