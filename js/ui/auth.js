/**
 * PERISA AZHARIYAH — Gerbang Login
 *
 * AKUN INDIVIDUAL (30 Nov 2026). Alur sekarang:
 *   Masuk   : email + password (Supabase Auth) -> baca baris `akun` ->
 *             status aktif? -> (wali dengan >1 anak: pilih profil) -> masuk.
 *             Status lain (menunggu/ditolak/ditangguhkan/nonaktif) berhenti
 *             di layar status, tanpa sesi.
 *   Daftar  : signUp dengan jenis yang diminta + persetujuan ketentuan.
 *             Baris akun dibuat trigger basis data berstatus 'menunggu'.
 *   Aktivasi: akun lama membuktikan diri sekali dengan WA + PIN
 *             (Edge Function aktivasi-akun-lama), lalu langsung masuk.
 *   Lupa    : resetPasswordForEmail -> tautan email -> Buat Password Baru.
 *             Atau link dari pengurus (tools/buat-link-password.js) -> layar
 *             yang sama, tanpa email.
 *
 * Catatan lama (sebelum akun individual):
 *
 * Alur: nomor WA + PIN -> (kalau wali punya lebih dari satu anak) pilih
 * profil santri -> masuk.
 *
 * 12 September 2026 — OTP WhatsApp DIGANTI PIN. Alasan lengkapnya di
 * supabase/migrations/20260912000001_login_pin.sql; ringkasnya: gateway
 * WhatsApp-nya tidak pernah ada, dan "mode pengembangan" yang menutupi
 * ketiadaannya membocorkan kode masuk ke siapa pun yang memintanya lewat
 * HTTP. PIN ditetapkan pengurus saat mendaftarkan keluarga, dan bisa
 * diganti sendiri oleh pemilik akun lewat menu Pengaturan Akun.
 *
 * Dua langkah OTP (minta kode -> masukkan kode) menyusut jadi satu.
 */

import {
  getSupabaseClient,
  bacaSesi,
  simpanSesi,
  pilihProfilSantri,
  keluar,
  segarkanKlien,
  pesanGalatJaringan,
  perbaruiTokenSesi,
  SUPABASE_TERKONFIGURASI,
} from '../core/supabase-client.js';
import { playTone, showToast } from '../core/feedback.js';
import {
  terapkanSantriAktif,
  terapkanIdentitasSesiAktif,
  beriTahuPergantianSantri,
  muatKontenJenjang,
} from './jenjang.js';
import { jenjangUntukSesiStaff } from '../core/guru-client.js';
import { escapeHtml } from '../core/html.js';
import { bacaTokenPassword } from '../core/link-password.js';
import { BOLEH_MODE_PENGEMBANGAN } from '../config.js';
import { terapkanKunciFase, fiturTerkunci, jenjangAktif } from './fase.js';
import { periksaKetentuan } from './gerbang-ketentuan.js';

const NAMA_JENJANG = { sd: 'SD', smp: 'SMP', sma: 'SMA' };

const $ = (id) => document.getElementById(id);

const LANGKAH = [
  'authStepMasuk', 'authStepDaftar', 'authStepAktivasi', 'authStepLupa',
  'authStepPasswordBaru', 'authStepStatus', 'authStepProfil',
];

function tampilkanLangkah(langkah) {
  LANGKAH.forEach((id) => {
    const el = $(id);
    if (el) el.style.display = id === langkah ? 'flex' : 'none';
  });
  // Pesan galat langkah sebelumnya tidak boleh ikut terbawa.
  ['authMasukError', 'authDaftarError', 'authAktivasiError', 'authLupaError', 'authPwBaruError']
    .forEach((id) => setError(id, ''));
  const gate = $('authGate');
  if (gate) gate.scrollTop = 0;
}

/* ---------------------------------------------------- aturan akun (klien) */
// Sama dengan supabase/functions/_shared/akun.ts — diperiksa di sini supaya
// salah ketik tidak perlu menempuh jaringan; server tetap memeriksa ulang.
const PASSWORD_MIN = 8;

function salahPassword(pw) {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter.`;
  if (pw.length > 72) return 'Password maksimal 72 karakter.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password harus berisi huruf dan angka.';
  return '';
}

function salahEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Format email tidak dikenali.';
}

/** Pesan Supabase Auth (bahasa Inggris) -> bahasa pengguna. */
function terjemahkanGalatAuth(error) {
  const pesan = String(error?.message || '');
  if (/invalid login credentials/i.test(pesan)) return 'Email atau password salah.';
  if (/email not confirmed/i.test(pesan)) return 'Email belum dikonfirmasi. Buka email dari PERISA dan klik tautan konfirmasinya dulu.';
  if (/already registered|already been registered|user already exists/i.test(pesan)) return 'Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa password".';
  if (/rate limit|too many/i.test(pesan)) return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
  if (/banned/i.test(pesan)) return 'Akun ini sedang ditangguhkan. Hubungi pengurus yayasan.';
  if (/different from the old/i.test(pesan)) return 'Password ini sama dengan yang lama. Pakai password yang berbeda.';
  if (/password should be|weak password/i.test(pesan)) return 'Password terlalu lemah. Pakai minimal 8 karakter dengan huruf dan angka.';
  if (/failed to fetch|network/i.test(pesan)) return 'Server PERISA sedang tidak bisa dihubungi. Periksa internet Anda, lalu coba lagi.';
  return pesan || 'Terjadi kesalahan. Coba lagi.';
}

const STATUS_TAMPIL = {
  menunggu: {
    ikon: 'ph-hourglass-medium',
    judul: 'Menunggu Persetujuan',
    pesan: 'Akun Anda sudah terdaftar dan sedang menunggu persetujuan Super Admin yayasan. Silakan masuk lagi setelah disetujui.',
  },
  ditolak: {
    ikon: 'ph-x-circle',
    judul: 'Pendaftaran Tidak Disetujui',
    pesan: 'Pendaftaran akun Anda tidak disetujui. Hubungi pengurus yayasan bila ada pertanyaan.',
  },
  ditangguhkan: {
    ikon: 'ph-pause-circle',
    judul: 'Akun Ditangguhkan',
    pesan: 'Akun Anda sedang ditangguhkan sementara. Hubungi pengurus yayasan.',
  },
  nonaktif: {
    ikon: 'ph-prohibit',
    judul: 'Akun Dinonaktifkan',
    pesan: 'Akun Anda sudah dinonaktifkan. Hubungi pengurus yayasan.',
  },
  terkirim: {
    ikon: 'ph-envelope-simple',
    judul: 'Pendaftaran Terkirim',
    pesan: '',
  },
};

function tampilkanStatus(kunci, pesanTambahan = '', alasan = '') {
  const s = STATUS_TAMPIL[kunci] || STATUS_TAMPIL.menunggu;
  const ikon = $('authStatusIkon');
  if (ikon) {
    const i = document.createElement('i');
    i.className = `ph ${s.ikon}`;
    ikon.replaceChildren(i);
  }
  const judul = $('authStatusJudul');
  if (judul) judul.textContent = s.judul;
  const pesan = $('authStatusPesan');
  if (pesan) {
    pesan.textContent = [pesanTambahan || s.pesan, alasan ? `Catatan dari pengurus: ${alasan}` : '']
      .filter(Boolean)
      .join('\n\n');
    pesan.style.whiteSpace = 'pre-line';
  }
  tampilkanLangkah('authStepStatus');
}

function setError(idElemen, pesan) {
  const el = $(idElemen);
  if (!el) return;
  el.textContent = pesan || '';
  el.style.display = pesan ? 'block' : 'none';
}

function setMemuat(idTombol, memuat, labelNormal) {
  const btn = $(idTombol);
  if (!btn) return;
  btn.disabled = memuat;
  btn.textContent = memuat ? 'Memproses…' : labelNormal;
}

/**
 * Ambil pesan error yang sebenarnya dari respons Edge Function.
 *
 * Klien Supabase TIDAK mengisi `data` saat status HTTP bukan 2xx (401, 429,
 * dst) — hanya mengisi `error` (objek SDK generik), padahal body respons
 * kita SENDIRI berisi `{ ok:false, error:"pesan yang jelas" }`. Tanpa fungsi
 * ini, wali cuma melihat satu pesan generik untuk SEMUA kegagalan —
 * termasuk yang penting seperti "akun dikunci 15 menit" yang seharusnya
 * memandu mereka, bukan membingungkan.
 */
async function ambilPesanError(data, error, fallback) {
  if (data?.error) return data.error;
  if (error?.context && typeof error.context.json === 'function') {
    try {
      const body = await error.context.clone().json();
      if (body?.error) return body.error;
    } catch (_) {
      /* body bukan JSON atau sudah terbaca — pakai fallback di bawah */
    }
  }
  return pesanGalatJaringan(error) || error?.message || fallback;
}

/**
 * Tombol mata di kolom PIN/password ([data-lihat="idInput"]).
 *
 * Bukan hiasan: PIN dan password diketik tertutup di ponsel, dan orang yang
 * salah ketik tidak punya cara membedakannya dari sandi yang memang salah.
 */
function pasangTombolLihat() {
  document.querySelectorAll('#authGate [data-lihat]').forEach((tombol) => {
    const input = $(tombol.dataset.lihat);
    if (!input) return;
    tombol.addEventListener('click', () => {
      const terlihat = input.type === 'text';
      input.type = terlihat ? 'password' : 'text';
      tombol.setAttribute('aria-label', terlihat ? 'Tampilkan' : 'Sembunyikan');
      const ikon = tombol.querySelector('i');
      if (ikon) ikon.className = terlihat ? 'ph ph-eye' : 'ph ph-eye-slash';
      input.focus();
    });
  });
}

/* ------------------------------------------------------------------ MASUK */

/**
 * Sesudah Supabase Auth menerima email + password: baca baris akun, tolak
 * yang belum/tidak aktif, susun sesi tampilan, lalu masuk.
 *
 * @returns {Promise<string>} '' kalau berhasil, atau pesan untuk ditampilkan.
 */
async function lanjutkanSesudahMasukAuth(client, user, session) {
  const { data: akun, error } = await client
    .from('akun')
    .select('id, jenis, nama, email, status, alasan_status')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !akun) {
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
    return 'Akun ini belum terdaftar di PERISA. Hubungi pengurus yayasan.';
  }

  if (akun.status !== 'aktif') {
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
    tampilkanStatus(akun.status, '', akun.alasan_status || '');
    return null; // layar status sudah tampil
  }

  // Klaim akun_jenis diisi Custom Access Token Hook. Token yang terbit
  // sebelum akun disetujui belum membawanya — perbarui sekali.
  let sesiAuth = session;
  if (!bacaKlaim(sesiAuth?.access_token).akun_jenis) {
    const { data: segar } = await client.auth.refreshSession();
    sesiAuth = segar?.session || sesiAuth;
  }
  if (!bacaKlaim(sesiAuth?.access_token).akun_jenis) {
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
    return 'Server belum siap: hook klaim akun belum diaktifkan di Supabase. Hubungi pengembang.';
  }

  const akunJenis = akun.jenis === 'superadmin' || akun.jenis === 'guru' ? 'staff' : akun.jenis;
  const staffPeran = akun.jenis === 'superadmin' ? 'superadmin' : akun.jenis === 'guru' ? 'pengajar' : null;

  let daftarSantri = [];
  if (akun.jenis === 'wali') {
    const { data } = await client
      .from('santri')
      .select('id, nama, jenjang, inisial, status')
      .eq('wali_id', akun.id)
      .eq('status', 'aktif');
    daftarSantri = data || [];
  } else if (akun.jenis === 'santri') {
    const { data } = await client
      .from('santri')
      .select('id, nama, jenjang, inisial, status')
      .eq('id', akun.id)
      .maybeSingle();
    daftarSantri = data ? [data] : [];
  }

  const santriAktif = daftarSantri.length === 1 ? daftarSantri[0].id : null;
  simpanSesi({
    mode: 'auth',
    token: sesiAuth.access_token,
    // Batas tampilan saja — keabsahan sesi dipegang refresh token Supabase.
    expiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
    akun: { id: akun.id, nama: akun.nama, email: akun.email, akun_jenis: akunJenis, staff_peran: staffPeran },
    santri: daftarSantri,
    santriAktifId: santriAktif,
  });

  playTone(659, 'sine', 0.14, 0.08);

  if (akunJenis === 'wali' && daftarSantri.length > 1) {
    renderPemilihProfil(daftarSantri);
    tampilkanLangkah('authStepProfil');
    return '';
  }
  if (santriAktif) terapkanProfil(daftarSantri[0]);
  selesai();
  return '';
}

/** Isi klaim JWT (tanpa verifikasi — hanya untuk keputusan tampilan). */
function bacaKlaim(token) {
  try {
    const bagian = String(token || '').split('.')[1];
    const json = atob(bagian.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) || {};
  } catch (_) {
    return {};
  }
}

async function masuk() {
  const inputEmail = $('authEmailInput');
  const inputPw = $('authPasswordInput');
  if (!inputEmail || !inputPw) return;

  const email = inputEmail.value.trim().toLowerCase();
  const password = inputPw.value;

  setError('authMasukError', '');
  if (!email || salahEmail(email)) {
    setError('authMasukError', 'Masukkan email akun Anda.');
    inputEmail.focus();
    return;
  }
  if (!password) {
    setError('authMasukError', 'Masukkan password.');
    inputPw.focus();
    return;
  }

  setMemuat('authMasukSubmit', true, 'Masuk');
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data?.user) {
      setError('authMasukError', terjemahkanGalatAuth(error));
      inputPw.value = '';
      inputPw.focus();
      return;
    }
    inputPw.value = '';
    const pesan = await lanjutkanSesudahMasukAuth(client, data.user, data.session);
    if (pesan) setError('authMasukError', pesan);
  } catch (e) {
    setError('authMasukError', terjemahkanGalatAuth(e));
  } finally {
    setMemuat('authMasukSubmit', false, 'Masuk');
  }
}

/* ----------------------------------------------------------------- DAFTAR */

let ketentuanVersi = null;

async function muatKetentuan() {
  const wadah = $('authKetentuanIsi');
  try {
    const { data } = await getSupabaseClient()
      .from('ketentuan_versi')
      .select('versi, judul, isi')
      .order('versi', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      ketentuanVersi = data.versi;
      if (wadah) wadah.textContent = `${data.judul}\n\n${data.isi}`;
      return;
    }
  } catch (_) { /* jatuh ke pesan di bawah */ }
  if (wadah) wadah.textContent = 'Ketentuan belum bisa dimuat. Coba muat ulang halaman.';
}

function siapkanFormDaftar() {
  const pilihJenjang = $('authDaftarJenjang');
  if (pilihJenjang && !pilihJenjang.options.length) {
    // Hanya jenjang yang terbuka di fase ini (js/ui/fase.js).
    jenjangAktif().forEach((j) => {
      const opsi = document.createElement('option');
      opsi.value = j;
      opsi.textContent = NAMA_JENJANG[j] || j.toUpperCase();
      pilihJenjang.appendChild(opsi);
    });
  }
  const jenis = $('authDaftarJenis');
  const wrapJenjang = $('authDaftarJenjangWrap');
  const sesuaikan = () => {
    if (wrapJenjang) wrapJenjang.style.display = jenis?.value === 'santri' ? '' : 'none';
  };
  jenis?.addEventListener('change', sesuaikan);
  sesuaikan();
}

async function daftar() {
  const jenis = $('authDaftarJenis')?.value || '';
  const jenjang = $('authDaftarJenjang')?.value || 'sd';
  const nama = ($('authDaftarNama')?.value || '').trim().replace(/\s+/g, ' ');
  const email = ($('authDaftarEmail')?.value || '').trim().toLowerCase();
  const password = $('authDaftarPassword')?.value || '';
  const ulang = $('authDaftarUlang')?.value || '';
  const setuju = $('authDaftarSetuju')?.checked;

  setError('authDaftarError', '');
  if (!['santri', 'wali', 'guru'].includes(jenis)) return setError('authDaftarError', 'Pilih jenis akun.');
  if (nama.length < 3) return setError('authDaftarError', 'Tulis nama lengkap (minimal 3 huruf).');
  if (salahEmail(email)) return setError('authDaftarError', salahEmail(email));
  if (salahPassword(password)) return setError('authDaftarError', salahPassword(password));
  if (password !== ulang) return setError('authDaftarError', 'Password dan ulangannya belum sama.');
  if (!setuju) return setError('authDaftarError', 'Centang persetujuan ketentuan penggunaan materi dulu.');
  if (!ketentuanVersi) return setError('authDaftarError', 'Ketentuan belum termuat. Muat ulang halaman lalu coba lagi.');

  setMemuat('authDaftarSubmit', true, 'Daftar');
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${location.origin}/`,
        data: {
          jenis,
          nama,
          ...(jenis === 'santri' ? { jenjang } : {}),
          setuju_ketentuan_versi: ketentuanVersi,
        },
      },
    });
    if (error) {
      setError('authDaftarError', terjemahkanGalatAuth(error));
      return;
    }
    // Supabase sengaja tidak memberi tahu kalau email sudah terdaftar (supaya
    // daftar email pengguna tidak bisa ditebak). Tanda khasnya: identities kosong.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setError('authDaftarError', 'Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa password".');
      return;
    }
    // Kalau konfirmasi email dimatikan, signUp langsung memberi sesi —
    // akunnya tetap menunggu persetujuan, jadi sesinya tidak dipakai.
    if (data?.session) await client.auth.signOut({ scope: 'local' }).catch(() => {});

    ['authDaftarPassword', 'authDaftarUlang'].forEach((id) => { if ($(id)) $(id).value = ''; });
    playTone(659, 'sine', 0.14, 0.08);
    tampilkanStatus(
      'terkirim',
      data?.session
        ? 'Pendaftaran Anda sudah kami terima dan sedang menunggu persetujuan Super Admin yayasan. Silakan masuk lagi setelah disetujui.'
        : `Kami mengirim email konfirmasi ke ${email}. Klik tautan di email itu, lalu tunggu persetujuan Super Admin yayasan sebelum masuk.`,
    );
  } catch (e) {
    setError('authDaftarError', terjemahkanGalatAuth(e));
  } finally {
    setMemuat('authDaftarSubmit', false, 'Daftar');
  }
}

/* ---------------------------------------------------- AKTIVASI AKUN LAMA */

async function aktivasi() {
  const nomor = ($('authNomorInput')?.value || '').trim();
  const pin = ($('authPinInput')?.value || '').trim();
  const email = ($('authAktivasiEmail')?.value || '').trim().toLowerCase();
  const password = $('authAktivasiPassword')?.value || '';
  const ulang = $('authAktivasiUlang')?.value || '';

  setError('authAktivasiError', '');
  if (!nomor) return setError('authAktivasiError', 'Masukkan nomor WhatsApp akun lama.');
  if (!pin) return setError('authAktivasiError', 'Masukkan PIN lama.');
  if (salahEmail(email)) return setError('authAktivasiError', salahEmail(email));
  if (salahPassword(password)) return setError('authAktivasiError', salahPassword(password));
  if (password !== ulang) return setError('authAktivasiError', 'Password dan ulangannya belum sama.');

  setMemuat('authAktivasiSubmit', true, 'Aktifkan & Masuk');
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.functions.invoke('aktivasi-akun-lama', {
      body: { nomor_wa: nomor, pin, email, password },
    });
    if (error || !data?.ok) {
      setError('authAktivasiError', await ambilPesanError(data, error, 'Gagal mengaktifkan akun. Coba lagi.'));
      if ($('authPinInput')) $('authPinInput').value = '';
      return;
    }
    if ($('authPinInput')) $('authPinInput').value = '';

    const masukHasil = await client.auth.signInWithPassword({ email, password });
    ['authAktivasiPassword', 'authAktivasiUlang'].forEach((id) => { if ($(id)) $(id).value = ''; });
    if (masukHasil.error || !masukHasil.data?.user) {
      // Akunnya sudah aktif; tinggal masuk biasa.
      tampilkanLangkah('authStepMasuk');
      if ($('authEmailInput')) $('authEmailInput').value = email;
      setError('authMasukError', 'Akun sudah diaktifkan. Silakan masuk dengan email dan password baru Anda.');
      return;
    }
    const pesan = await lanjutkanSesudahMasukAuth(client, masukHasil.data.user, masukHasil.data.session);
    if (pesan) setError('authAktivasiError', pesan);
  } catch (e) {
    setError('authAktivasiError', terjemahkanGalatAuth(e));
  } finally {
    setMemuat('authAktivasiSubmit', false, 'Aktifkan & Masuk');
  }
}

/* --------------------------------------------------------- LUPA PASSWORD */

async function kirimTautanLupa() {
  const email = ($('authLupaEmail')?.value || '').trim().toLowerCase();
  setError('authLupaError', '');
  const info = $('authLupaInfo');
  if (info) info.style.display = 'none';
  if (salahEmail(email)) return setError('authLupaError', salahEmail(email));

  setMemuat('authLupaSubmit', true, 'Kirim Tautan');
  try {
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/`,
    });
    if (error) return setError('authLupaError', terjemahkanGalatAuth(error));
    // Jawaban sama apakah emailnya terdaftar atau tidak — sengaja.
    if (info) {
      info.textContent = `Kalau ${email} terdaftar, tautan untuk membuat password baru sudah dikirim. Periksa kotak masuk dan folder spam.`;
      info.style.display = 'block';
    }
  } catch (e) {
    setError('authLupaError', terjemahkanGalatAuth(e));
  } finally {
    setMemuat('authLupaSubmit', false, 'Kirim Tautan');
  }
}

// Token dari link pengurus. Baru ditukar jadi sesi saat password disimpan:
// membuka link saja tidak menghanguskannya.
let tokenPassword = '';

function lupakanTokenPassword() {
  tokenPassword = '';
  history.replaceState(null, '', location.pathname + location.search);
}

async function simpanPasswordBaru() {
  const pw = $('authPwBaru')?.value || '';
  const ulang = $('authPwBaruUlang')?.value || '';
  setError('authPwBaruError', '');
  if (salahPassword(pw)) return setError('authPwBaruError', salahPassword(pw));
  if (pw !== ulang) return setError('authPwBaruError', 'Password dan ulangannya belum sama.');

  setMemuat('authPwBaruSubmit', true, 'Simpan Password');
  try {
    // Sesi PIN lama memakai klien yang tidak menyimpan sesi Supabase Auth.
    if (tokenPassword && bacaSesi() && bacaSesi().mode !== 'auth') {
      keluar();
      segarkanKlien();
    }
    const client = getSupabaseClient();
    if (tokenPassword) {
      const { error: galatLink } = await client.auth.verifyOtp({ type: 'recovery', token_hash: tokenPassword });
      if (galatLink) {
        if (!/expired|invalid|not found/i.test(galatLink.message || '')) {
          return setError('authPwBaruError', terjemahkanGalatAuth(galatLink));
        }
        // Token SENGAJA tetap dipegang: kalau dilupakan, tekan Simpan sekali lagi
        // akan mengganti password akun lain yang sedang masuk di perangkat ini.
        history.replaceState(null, '', location.pathname + location.search);
        return setError('authPwBaruError', 'Link ini sudah dipakai atau kedaluwarsa. Minta link baru ke pengurus, lalu buka link yang baru.');
      }
      lupakanTokenPassword();
    }
    const { data, error } = await client.auth.updateUser({ password: pw });
    if (error) return setError('authPwBaruError', terjemahkanGalatAuth(error));
    ['authPwBaru', 'authPwBaruUlang'].forEach((id) => { if ($(id)) $(id).value = ''; });
    showToast('Password baru tersimpan.');
    const { data: sesiData } = await client.auth.getSession();
    const pesan = await lanjutkanSesudahMasukAuth(client, data.user, sesiData?.session);
    if (pesan) setError('authPwBaruError', pesan);
  } catch (e) {
    setError('authPwBaruError', terjemahkanGalatAuth(e));
  } finally {
    setMemuat('authPwBaruSubmit', false, 'Simpan Password');
  }
}

function renderPemilihProfil(daftarSantri) {
  const wrap = $('authProfilList');
  if (!wrap) return;
  wrap.innerHTML = '';

  daftarSantri.forEach((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'auth-profil-btn';
    btn.innerHTML = `
      <span class="auth-profil-avatar">${escapeHtml(s.inisial)}</span>
      <span class="auth-profil-info">
        <span class="auth-profil-nama">${escapeHtml(s.nama)}</span>
        <span class="auth-profil-jenjang">Jenjang ${escapeHtml(String(s.jenjang).toUpperCase())}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      pilihProfilSantri(s.id);
      terapkanProfil(s);
      playTone(560, 'sine', 0.1, 0.06);
      selesai();
    });
    wrap.appendChild(btn);
  });
}

/**
 * Terapkan santri yang dipilih: identitasnya ke sidebar/drawer, lalu muat
 * kurikulum jenjangnya dari basis data.
 *
 * Sampai 11 September 2026 fungsi ini memetakan jenjang santri ke salah
 * satu dari tiga PERSONA PERAGA ('santri-sd'/'santri-smp'/'santri-sma') —
 * jadi yang tampil bukan materi anak itu, melainkan materi karangan yang
 * kebetulan sejenjang. Sekarang jenjangnya diteruskan apa adanya dan
 * kontennya datang dari tabel modul/pelajaran/mufrodat.
 */
function terapkanProfil(santri) {
  terapkanSantriAktif(santri);
}

/**
 * Identitas untuk sesi STAFF — staff tidak punya "jenjang santri".
 *
 * Sekaligus memuat materi kurikulum untuk staff. Tanpa ini halaman Kurikulum
 * tetap kosong sepanjang sesi guru: muatKontenJenjang() hanya pernah
 * dipanggil dari terapkanSantriAktif(), jalur yang tidak pernah dilewati
 * staff. Sengaja tidak ditunggu (await) — identitas di sidebar tidak boleh
 * menunggu jaringan, dan halaman materinya mengisi dirinya sendiri.
 */
function terapkanIdentitasStaff() {
  terapkanIdentitasSesiAktif();
  jenjangUntukSesiStaff()
    .then((jenjang) => muatKontenJenjang(jenjang))
    .catch(() => { /* halaman materi tetap menampilkan keadaan kosongnya */ });
}

/**
 * Fase 8: sebelum ini, dashboard demo/presentasi ("SIMULASI SISTEM" di
 * bar atas, "Ganti Perspektif Pengguna" di drawer mobile, dan "Pilih
 * Perspektif Santri" di dropdown profil yang isinya TIGA NAMA PERAGA
 * tetap) tetap tampil apa adanya ke wali/staff yang baru saja login
 * SUNGGUHAN lewat OTP asli — membingungkan sekaligus tidak pantas
 * (wali melihat nama anak ORANG LAIN di akunnya sendiri). Disembunyikan
 * total untuk sesi sungguhan; dropdown perspektif digambar ulang dengan
 * anak-anak SUNGGUHAN wali itu HANYA kalau lebih dari satu (satu anak
 * tidak butuh "berganti").
 *
 * 12 September 2026 — syaratnya diperketat satu tingkat lagi. Sebelum ini
 * alat peraga hanya bersembunyi kalau ADA sesi; artinya build produksi yang
 * karena satu dan lain hal belum punya sesi (Supabase salah konfigurasi,
 * gerbang login gagal tampil) menyajikan bar "SIMULASI SISTEM" lengkap
 * dengan tombol berpindah ke Panel Pengurus kepada siapa pun yang membuka
 * situsnya. Sekarang peraga hanya hidup kalau build-nya MEMANG build
 * pengembangan (APP_ENV development/test) DAN belum ada sesi. Di produksi
 * tidak ada keadaan apa pun yang memunculkannya.
 */
function bolehTampilkanPeraga() {
  return BOLEH_MODE_PENGEMBANGAN && !bacaSesi();
}

function terapkanVisibilitasDemo() {
  const sesi = bacaSesi();
  const peraga = bolehTampilkanPeraga();

  const demoBar = $('demoControlBar');
  if (demoBar) demoBar.style.display = peraga ? '' : 'none';
  // Kerangka desktop dihitung calc(100vh - 46px) untuk memberi ruang bar
  // demo. Begitu barnya disembunyikan, ruang itu harus dikembalikan —
  // kalau tidak, sidebar berhenti 46px sebelum dasar layar dan garis
  // pemisahnya terputus (temuan audit desain 5 Sep 2026).
  document.body.classList.toggle('tanpa-bar-demo', !peraga);
  const drawerPerspektif = $('mDrawerPerspektif');
  if (drawerPerspektif) drawerPerspektif.style.display = peraga ? '' : 'none';
  const berandaJenjang = $('berandaPilihanJenjang');
  if (berandaJenjang) berandaJenjang.style.display = peraga ? '' : 'none';

  const wrap = $('dropdownPerspektifWrap');
  if (!wrap) return;

  // Mode peraga: biarkan daftar tiga persona bawaan HTML apa adanya.
  if (peraga) {
    wrap.style.display = '';
    return;
  }

  const daftarSantri = sesi?.akun?.akun_jenis === 'wali' ? sesi.santri || [] : [];
  if (daftarSantri.length < 2) {
    wrap.style.display = 'none';
    return;
  }

  wrap.style.display = '';
  const list = $('dropdownAccountList');
  if (!list) return;
  list.innerHTML = '';
  daftarSantri.forEach((s) => {
    const item = document.createElement('div');
    item.className = `dropdown-account-item${s.id === sesi.santriAktifId ? ' current' : ''}`;
    item.innerHTML = `
      <div class="dropdown-account-left">
        <div class="dropdown-mini-avatar">${escapeHtml(s.inisial)}</div>
        <div>
          <div style="font-size: 12px; font-weight: 700;">${escapeHtml(s.nama)}</div>
          <div style="font-size: 11px; color: var(--text-muted);">Santri Jenjang ${escapeHtml(NAMA_JENJANG[s.jenjang] || String(s.jenjang).toUpperCase())}</div>
        </div>
      </div>
      <i class="ph ph-check" style="font-size: 14px; color: var(--teal-primary); display: ${s.id === sesi.santriAktifId ? 'block' : 'none'};"></i>
    `;
    item.addEventListener('click', () => {
      gantiProfilSantri(s.id);
      window.PrototypeApp?.toggleProfileDropdown?.();
    });
    list.appendChild(item);
  });
}

/** Berganti antar-anak TANPA logout — dipanggil dari dropdown profil (Fase 8). */
function gantiProfilSantri(santriId) {
  const sesi = bacaSesi();
  const santri = sesi?.santri?.find((s) => s.id === santriId);
  if (!santri) return;
  pilihProfilSantri(santriId);
  terapkanProfil(santri);
  terapkanVisibilitasDemo();
  playTone(560, 'sine', 0.1, 0.06);
  beriTahuPergantianSantri(santri.nama);
}

/**
 * Kelompok menu "Pengurus Yayasan" — Panel Otoritas & Studio Kurikulum.
 *
 * 12 September 2026: sebelum ini hanya Studio yang dijaga, sementara
 * "Panel Otoritas Yayasan" duduk di sidebar SEMUA orang termasuk santri
 * kelas 5 SD. Datanya memang selalu ditolak (panelnya sendiri memeriksa
 * peran, lihat js/ui/pengurus-panel.js), jadi ini bukan lubang keamanan —
 * tapi menu yang tidak akan pernah bisa dipakai tidak punya urusan berada
 * di layar santri, apalagi menu bernama "Otoritas Yayasan".
 *
 * Tetap terlihat saat mode peraga di build pengembangan, supaya panel ini
 * masih bisa ditunjukkan waktu presentasi lokal.
 */
function terapkanVisibilitasStaff() {
  const sesi = bacaSesi();
  const staff = sesi?.akun?.akun_jenis === 'staff';
  const peraga = bolehTampilkanPeraga();
  const peran = sesi?.akun?.staff_peran;

  /*
   * Dipisah per peran, bukan satu saklar "staff atau bukan".
   *
   * Sebelum Fase D, seluruh menu staff muncul untuk SETIAP staff — termasuk
   * pengajar, yang kalau menekan "Panel Otoritas Yayasan" hanya disambut
   * kalimat "panel ini khusus pengurus/superadmin". Selama satu-satunya
   * akun staff yang dipakai adalah pengurus, itu tidak pernah kelihatan.
   * Di fase ini pengajar justru pengguna utamanya, jadi menu yang menjanjikan
   * sesuatu lalu menolaknya sendiri akan ditemui setiap hari — persis jenis
   * antarmuka yang dibersihkan audit M12.
   */
  const guru = staff || peraga ? '' : 'none';
  const admin = (staff && (peran === 'pengurus' || peran === 'superadmin')) || peraga ? '' : 'none';

  const pasang = (ids, nilai) => ids.forEach((id) => {
    const el = $(id);
    if (el) el.style.display = nilai;
  });

  pasang(['navGroupGuru', 'navGuruDashboardItem',
          'navGroupGuruMobile', 'navGuruDashboardItemMobile'], guru);

  pasang(['navGroupPengurus', 'navDashboardYayasanItem', 'navAdminPanelItem', 'navStudioKurikulumItem',
          'navGroupPengurusMobile', 'navDashboardYayasanItemMobile', 'navAdminPanelItemMobile',
          'navStudioKurikulumItemMobile'], admin);

  /*
   * Peran di <body> (24 Okt 2026) — dibaca CSS untuk memisahkan menu per
   * peran: tab bar bawah mobile pengurus berisi Dashboard/Panel/Studio,
   * bukan Silabus/Suara/Piagam milik santri, dan menu yang hanya bermakna
   * bagi santri (Piagam Kelulusan "milik saya") tidak tampil untuk staff.
   * Mode peraga tidak menyetel apa pun: tampilannya tetap seperti dulu.
   */
  let peranTampilan = '';
  if (staff) peranTampilan = peran === 'pengurus' || peran === 'superadmin' ? 'admin' : 'guru';
  else if (sesi?.akun?.akun_jenis === 'wali') peranTampilan = 'wali';
  if (peranTampilan) document.body.dataset.peran = peranTampilan;
  else delete document.body.dataset.peran;
}

/**
 * Tombol "Keluar" (sidebar desktop + drawer mobile). Hanya berguna kalau
 * memang ada sesi — di mode peraga tidak ada yang bisa dikeluarkan, dan
 * tombol yang tidak berbuat apa-apa persis jenis antarmuka yang dibersihkan
 * audit M12.
 */
function terapkanVisibilitasSesi() {
  const sesi = bacaSesi();
  const ada = Boolean(sesi);
  ['sidebarLogout', 'drawerLogout'].forEach((id) => {
    const el = $(id);
    if (el) el.style.display = ada ? '' : 'none';
  });
  // Akun email + password mengganti password, bukan PIN.
  const label = sesi?.mode === 'auth' ? 'Ganti Password' : 'Ganti PIN';
  document.querySelectorAll('.label-ganti-sandi').forEach((el) => { el.textContent = label; });
}

/**
 * Layar pendaratan sesudah login — inti alur LMS: masuk, lihat posisi,
 * baru pilih materi.
 *
 *   wali   → Dashboard Wali (ringkasan seluruh anaknya)
 *   staff  → Panel Otoritas Yayasan (dashboard kerja mereka)
 *   sisanya→ Dashboard Santri
 *
 * Dipanggil dari DUA jalan: login baru (selesai) dan sesi yang bertahan
 * lewat muat ulang halaman (initAuthGate). Keduanya harus mendarat di
 * tempat yang sama — kalau tidak, layar pertama yang dilihat wali berbeda
 * tergantung apakah dia baru login atau sekadar menyegarkan halaman.
 */
export function arahkanKeDashboard() {
  const sesi = bacaSesi();
  if (!sesi || !window.PrototypeApp?.switchMainView) {
    // Tanpa sesi (mode peraga): perilaku lama logo — rute bawaan router.
    window.PrototypeApp?.switchMainView?.('beranda');
    return;
  }

  const jenis = sesi.akun?.akun_jenis;

  // 12 September 2026 — Dashboard Wali dan Dashboard Santri terkunci selama
  // kelas online belum dibuka (lihat js/ui/fase.js). Mengarahkan ke sana
  // berarti mendaratkan orang di layar kosong, jadi selama kunci itu aktif
  // semua yang bukan staff mendarat di materi kurikulum — layar yang memang
  // dipakai guru di kelas.
  // Pengajar mendarat di Dashboard Guru, bukan Panel Pengurus — panel itu
  // memang digerbang ke pengurus/superadmin, jadi mengarahkan pengajar ke
  // sana berarti mendaratkannya di layar yang menolaknya sendiri.
  // Pengurus & superadmin mendarat di Dashboard Yayasan (24 Okt 2026), bukan
  // langsung di Panel Pengurus: yang pertama mereka butuhkan adalah "apa yang
  // menunggu saya", baru kemudian alat untuk mengerjakannya.
  if (jenis === 'staff') {
    const peran = sesi.akun?.staff_peran;
    window.PrototypeApp.switchMainView(peran === 'pengajar' ? 'guru-dashboard' : 'dashboard-yayasan');
  }
  // Wali punya kuncinya sendiri sejak 24 Okt 2026 — Dashboard Wali tidak
  // lagi ikut tertutup kunci kelas-online (lihat js/ui/fase.js).
  else if (jenis === 'wali' && !fiturTerkunci('dashboard-wali')) window.PrototypeApp.switchMainView('wali-dashboard');
  else if (fiturTerkunci('kelas-online')) window.PrototypeApp.switchMainView('kurikulum');
  else window.PrototypeApp.switchMainView('beranda');
}

/**
 * Dipanggil sekali saat boot dari js/app.js, SEBELUM initAuthGate dan tanpa
 * syarat apa pun.
 *
 * Alasannya: initAuthGate berhenti lebih awal kalau Supabase belum
 * terkonfigurasi, dan dulu itu berarti seluruh penyembunyian alat peraga
 * ikut tidak berjalan. Build produksi yang variabel lingkungannya salah
 * ketik akan menyajikan bar "SIMULASI SISTEM" ke publik — kegagalan
 * konfigurasi berubah jadi kebocoran antarmuka. Sekarang aturan tampilan
 * dijalankan lebih dulu, terlepas dari status Supabase.
 */
export function terapkanAturanTampilan() {
  // Gerbang fase lebih dulu: sebagian menu memang tidak berlaku di fase ini
  // untuk SIAPA PUN, jadi tidak perlu diputuskan ulang per jenis akun.
  terapkanKunciFase();
  terapkanVisibilitasStaff();
  terapkanVisibilitasWali();
  terapkanVisibilitasDemo();
  terapkanVisibilitasSesi();
}

/** Tampilkan menu "Dashboard Wali" (sidebar + drawer mobile) hanya untuk sesi wali. */
function terapkanVisibilitasWali() {
  const sesi = bacaSesi();
  const terlihat = sesi?.akun?.akun_jenis === 'wali' ? '' : 'none';
  const item = $('navWaliDashboardItem');
  if (item) item.style.display = terlihat;
  const itemMobile = $('navWaliDashboardItemMobile');
  if (itemMobile) itemMobile.style.display = terlihat;
}

/**
 * Daftar anak di sesi wali disusun saat login. Anak yang dihubungkan (atau
 * dilepas) Super Admin sesudah itu baru terlihat kalau daftarnya dibaca ulang
 * setiap aplikasi dibuka (26 Des 2026).
 */
async function segarkanDaftarAnak() {
  const sesi = bacaSesi();
  if (sesi?.akun?.akun_jenis !== 'wali') return;
  try {
    const { data, error } = await getSupabaseClient()
      .from('santri')
      .select('id, nama, jenjang, inisial, status')
      .eq('wali_id', sesi.akun.id)
      .eq('status', 'aktif');
    if (error || !data) return;
    const kunci = (daftar) => daftar.map((s) => s.id).sort().join(',');
    if (kunci(data) === kunci(sesi.santri || [])) return;
    const terkini = bacaSesi();
    if (terkini?.akun?.id !== sesi.akun.id) return; // sudah keluar / ganti akun
    const masihAda = data.some((s) => s.id === terkini.santriAktifId);
    simpanSesi({ ...terkini, santri: data, santriAktifId: masihAda ? terkini.santriAktifId : (data[0]?.id || null) });
    location.reload();
  } catch (_) { /* tetap memakai daftar lama */ }
}

function selesai() {
  const gate = $('authGate');
  if (gate) gate.style.display = 'none';
  document.body.classList.remove('auth-gate-open');
  terapkanAturanTampilan();
  if (bacaSesi()?.akun?.akun_jenis === 'staff') terapkanIdentitasStaff();
  arahkanKeDashboard();
  showToast('Berhasil masuk. Ahlan wa sahlan!');
  periksaKetentuan(); // Tahap 3: versi ketentuan baru wajib disetujui
}

/**
 * Jalankan sekali saat boot. Menampilkan gerbang login kalau perlu,
 * atau langsung menembus ke aplikasi kalau sesi masih berlaku.
 */
export function initAuthGate() {
  const gate = $('authGate');
  if (!gate) return;

  if (!SUPABASE_TERKONFIGURASI) {
    // Supabase belum disiapkan (mis. pengembangan lokal tanpa .env terisi).
    // Jangan kunci aplikasi — biarkan mode peraga tombol ganti akun tetap
    // bisa dipakai seperti sebelum Fase 1 ada.
    //
    // Catatan: aturan tampilan sudah dijalankan js/app.js sebelum fungsi ini
    // dipanggil, jadi di BUILD PRODUKSI yang keadaannya begini alat peraga
    // tetap tersembunyi — aplikasi tampil apa adanya tanpa panel simulasi.
    gate.style.display = 'none';
    return;
  }

  // Tautan dari email (konfirmasi pendaftaran / lupa password) membawa
  // penanda di hash URL. Dibaca SEBELUM klien dibuat, karena supabase-js
  // langsung membersihkan hash itu begitu ia membacanya.
  const hash = location.hash || '';
  const dariEmailDaftar = /type=signup/.test(hash);
  tokenPassword = bacaTokenPassword(hash);
  const dariEmailPulih = Boolean(tokenPassword) || /type=recovery/.test(hash);
  // Link dibuka di tab yang sudah memuat aplikasi: hanya hash yang berubah.
  window.addEventListener('hashchange', () => {
    if (bacaTokenPassword(location.hash)) location.reload();
  });
  pantauSesiAuth(dariEmailDaftar, dariEmailPulih);

  const sesi = bacaSesi();
  if (!dariEmailPulih && sesi && (sesi.akun.akun_jenis === 'staff' || sesi.santriAktifId || sesi.santri.length <= 1)) {
    if (sesi.santri.length === 1 && !sesi.santriAktifId) {
      pilihProfilSantri(sesi.santri[0].id);
    }
    if ((sesi.akun.akun_jenis === 'wali' || sesi.akun.akun_jenis === 'santri') && sesi.santri.length >= 1) {
      const aktif = sesi.santri.find((s) => s.id === (sesi.santriAktifId || sesi.santri[0].id));
      if (aktif) terapkanProfil(aktif);
    }
    gate.style.display = 'none';
    terapkanAturanTampilan();
    if (sesi.akun.akun_jenis === 'staff') terapkanIdentitasStaff();
    // Sesi yang bertahan lewat muat ulang halaman mendarat di layar yang
    // sama dengan login baru — lihat arahkanKeDashboard().
    arahkanKeDashboard();
    periksaKetentuan();
    segarkanDaftarAnak();
    return;
  }

  if (dariEmailPulih) {
    tampilkanLangkah('authStepPasswordBaru');
  } else if (sesi && sesi.akun.akun_jenis === 'wali' && sesi.santri.length > 1) {
    renderPemilihProfil(sesi.santri);
    tampilkanLangkah('authStepProfil');
  } else {
    tampilkanLangkah('authStepMasuk');
  }

  gate.style.display = 'flex';
  document.body.classList.add('auth-gate-open');

  pasangGerbang();
}

/** Pasang semua tombol & tombol Enter di gerbang login (sekali saja). */
function pasangGerbang() {
  const gate = $('authGate');
  if (!gate || gate.dataset.terpasang) return;
  gate.dataset.terpasang = '1';

  gate.querySelectorAll('[data-langkah]').forEach((tombol) => {
    tombol.addEventListener('click', () => {
      const tujuan = tombol.dataset.langkah;
      if (tokenPassword) lupakanTokenPassword(); // linknya sendiri tetap berlaku
      if (tujuan === 'authStepDaftar') muatKetentuan();
      tampilkanLangkah(tujuan);
    });
  });
  pasangTombolLihat();
  siapkanFormDaftar();

  $('authMasukSubmit')?.addEventListener('click', masuk);
  $('authDaftarSubmit')?.addEventListener('click', daftar);
  $('authAktivasiSubmit')?.addEventListener('click', aktivasi);
  $('authLupaSubmit')?.addEventListener('click', kirimTautanLupa);
  $('authPwBaruSubmit')?.addEventListener('click', simpanPasswordBaru);

  const enterKe = (idInput, aksi) => {
    $(idInput)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') aksi();
    });
  };
  enterKe('authEmailInput', () => $('authPasswordInput')?.focus());
  enterKe('authPasswordInput', masuk);
  enterKe('authLupaEmail', kirimTautanLupa);
  enterKe('authPwBaruUlang', simpanPasswordBaru);
  enterKe('authAktivasiUlang', aktivasi);
  enterKe('authDaftarUlang', () => $('authDaftarSetuju')?.focus());
}

/**
 * Dengarkan perubahan sesi Supabase Auth:
 *   - token diperbarui  -> salin ke sesi tampilan (dipakai unggahan XHR)
 *   - sesi dicabut      -> (mis. akun ditangguhkan & refresh ditolak) keluar
 *   - tautan konfirmasi -> akun masih menunggu persetujuan, jangan dipakai
 */
function pantauSesiAuth(dariEmailDaftar, dariEmailPulih) {
  let client;
  try {
    client = getSupabaseClient();
  } catch (_) {
    return;
  }
  if (!client?.auth?.onAuthStateChange) return;

  client.auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED' && session?.access_token) {
      perbaruiTokenSesi(session.access_token);
    } else if (event === 'SIGNED_OUT' && bacaSesi()?.mode === 'auth') {
      keluar();
      segarkanKlien();
      location.reload();
    } else if (event === 'PASSWORD_RECOVERY') {
      const gate = $('authGate');
      if (gate) gate.style.display = 'flex';
      document.body.classList.add('auth-gate-open');
      tampilkanLangkah('authStepPasswordBaru');
      pasangGerbang();
    }
  });

  if (dariEmailDaftar && !dariEmailPulih) {
    // Email sudah terkonfirmasi. Sesi yang ikut dari tautan dibuang —
    // akunnya belum tentu sudah disetujui; orangnya masuk sendiri nanti.
    setTimeout(async () => {
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      tampilkanStatus(
        'menunggu',
        'Email Anda sudah terkonfirmasi. Akun sedang menunggu persetujuan Super Admin yayasan — silakan masuk setelah disetujui.',
      );
    }, 0);
  }
}

/** Dipanggil dari dropdown profil — "Keluar". */
export async function logout() {
  const sesi = bacaSesi();
  if (sesi?.mode === 'auth') {
    try {
      await getSupabaseClient().auth.signOut({ scope: 'local' });
    } catch (_) { /* tetap keluar di perangkat ini */ }
  }
  keluar();
  segarkanKlien();
  location.reload();
}
