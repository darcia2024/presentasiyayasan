/**
 * PERISA AZHARIYAH — Gerbang persetujuan ulang ketentuan (Tahap 3, 30 Nov 2026).
 *
 * Kalau Umi menerbitkan versi ketentuan baru, setiap pengguna (selain Super
 * Admin) yang belum menyetujui versi TERBARU melihat layar ini sebelum bisa
 * memakai aplikasi lagi — termasuk akun lama yang terdaftar sebelum ada
 * ketentuan sama sekali. Pilihannya hanya dua: setuju, atau keluar.
 *
 * Persetujuan dicatat lewat RPC setujui_ketentuan() (akun + audit_log).
 * Teks ketentuan dipasang lewat textContent — diketik manusia di Panel.
 */

import { getSupabaseClient, bacaSesi, SUPABASE_TERKONFIGURASI } from '../core/supabase-client.js';
import { elemen } from '../core/html.js';

const ID = 'gerbangKetentuan';
const TOKEN_DEMO = 'sesi-demo-bukan-token-sungguhan';
let sedangMemeriksa = false;

async function ambilKeadaan(akunId) {
  const client = getSupabaseClient();
  const [ket, akun] = await Promise.all([
    client.from('ketentuan_versi').select('versi, judul, isi').order('versi', { ascending: false }).limit(1).maybeSingle(),
    client.from('akun').select('jenis, setuju_ketentuan_versi').eq('id', akunId).maybeSingle(),
  ]);
  return { ketentuan: ket.data, akun: akun.data };
}

function tampilkan(ketentuan, sudahPernah) {
  document.getElementById(ID)?.remove();
  const cek = elemen('input', { atribut: { type: 'checkbox' } });
  const galat = elemen('div', { kelas: 'auth-error', gaya: 'display:none;' });
  const setuju = elemen('button', { kelas: 'auth-btn-primary', teks: 'Setuju & Lanjutkan', atribut: { type: 'button' } });
  const keluar = elemen('button', { kelas: 'auth-tautan', teks: 'Tidak setuju, keluar', atribut: { type: 'button' } });
  setuju.disabled = true;
  cek.addEventListener('change', () => { setuju.disabled = !cek.checked; });

  const lapis = elemen('div', { kelas: 'auth-gate', atribut: { id: ID, role: 'dialog', 'aria-modal': 'true' } }, [
    elemen('div', { kelas: 'auth-card' }, [
      elemen('div', { kelas: 'auth-step' }, [
        elemen('h2', { kelas: 'auth-step-title', teks: sudahPernah ? 'Ketentuan materi diperbarui' : 'Ketentuan penggunaan materi' }),
        elemen('p', {
          kelas: 'auth-step-desc',
          teks: sudahPernah
            ? `Yayasan menerbitkan ketentuan versi ${ketentuan.versi}. Baca dan setujui untuk melanjutkan.`
            : 'Sebelum melanjutkan, baca dan setujui ketentuan penggunaan materi PERISA.',
        }),
        elemen('div', { kelas: 'auth-ketentuan-isi', gaya: 'max-height:42vh;', teks: `${ketentuan.judul}\n\n${ketentuan.isi}` }),
        elemen('label', { kelas: 'auth-cek' }, [cek, elemen('span', { teks: 'Saya sudah membaca dan menyetujui ketentuan ini.' })]),
        galat,
        setuju,
        keluar,
      ]),
    ]),
  ]);
  lapis.style.display = 'flex';
  document.body.appendChild(lapis);
  document.body.classList.add('auth-gate-open');

  setuju.addEventListener('click', async () => {
    setuju.disabled = true;
    galat.style.display = 'none';
    const { error } = await getSupabaseClient().rpc('setujui_ketentuan', { p_versi: ketentuan.versi });
    if (error) {
      galat.textContent = error.message || 'Gagal menyimpan persetujuan. Coba lagi.';
      galat.style.display = '';
      setuju.disabled = !cek.checked;
      return;
    }
    lapis.remove();
    document.body.classList.remove('auth-gate-open');
  });
  keluar.addEventListener('click', () => window.PrototypeApp?.logout?.());
}

/** Panggil setelah sesi sah (login baru maupun sesi yang dipulihkan). */
export async function periksaKetentuan() {
  const sesi = bacaSesi();
  if (!SUPABASE_TERKONFIGURASI || !sesi?.akun?.id || sesi.token === TOKEN_DEMO || sedangMemeriksa) return;
  if (sesi.akun.staff_peran === 'superadmin') return; // Umi penulisnya
  sedangMemeriksa = true;
  try {
    const { ketentuan, akun } = await ambilKeadaan(sesi.akun.id);
    if (!ketentuan || !akun || akun.jenis === 'superadmin') return;
    if ((akun.setuju_ketentuan_versi || 0) < ketentuan.versi) {
      tampilkan(ketentuan, akun.setuju_ketentuan_versi != null);
    }
  } catch (e) {
    console.warn('[gerbang-ketentuan]', e.message);
  } finally {
    sedangMemeriksa = false;
  }
}
