/**
 * PERISA AZHARIYAH — Studio Kurikulum (Fase 2)
 *
 * Tempat Umi Elly dan pengajar menyusun modul, pelajaran, dan mufrodat
 * tanpa menyentuh kode. Hanya staff (akun_jenis === 'staff') yang bisa
 * membuka panel ini — RLS di Supabase menegakkan ini juga di lapisan
 * basis data, panel ini cuma lapisan kenyamanan di atasnya.
 *
 * Navigasi berbentuk drill-down sederhana: Jenjang -> Modul -> Pelajaran ->
 * Mufrodat. Satu state machine kecil (STATE) menggantikan router terpisah
 * untuk panel ini, supaya tidak menambah kerumitan ke router utama.
 */

import { bacaSesi } from '../core/supabase-client.js';
import {
  daftarModul,
  ambilModul,
  simpanModul,
  hapusModul,
  ubahStatusModul,
  daftarPelajaran,
  simpanPelajaran,
  hapusPelajaran,
  daftarMufrodat,
  simpanMufrodat,
  hapusMufrodat,
  importMufrodatMassal,
  unggahMedia,
  unggahVideoPelajaran,
  unggahPptPelajaran,
  hapusPptPelajaran,
  daftarSemuaBabPpt,
  simpanEmbedPpt,
  STATUS_EMBED,
  daftarDokumen,
  simpanDokumen,
  hapusDokumen,
  ubahStatusDokumen,
  unggahDokumenPdf,
  validasiSiapTerbit,
} from '../core/curriculum-client.js';
import { uraikanCsvMufrodat, templatCsvMufrodat } from '../core/csv.js';
import { pisahContoh, gabungContoh } from '../core/contoh-kalimat.js';
import { playTone, showToast } from '../core/feedback.js';
import { jenjangAktif } from './fase.js';
import { bukaPemutarPpt } from './ppt-player.js';

const $ = (id) => document.getElementById(id);

const NAMA_JENJANG = { sd: 'SD', smp: 'SMP', sma: 'SMA' };
const NAMA_TAHAP = {
  1: 'Tahap 1 — Mufrodat Dasar',
  2: 'Tahap 2 — Perkenalan & Sapaan',
  3: 'Tahap 3 — Muhadatsah Harian',
  4: 'Tahap 4 — Muhadatsah Bebas',
};
const NAMA_STATUS = { draft: 'Draf', ditinjau: 'Ditinjau', terbit: 'Terbit' };
const NAMA_TIPE_PELAJARAN = { materi: 'Materi', evaluasi: 'Evaluasi', sertifikat: 'Sertifikat' };

const STATE = {
  jenjang: jenjangAktif()[0],
  modulList: [],
  modulAktif: null,
  pelajaranList: [],
  pelajaranAktif: null,
  mufrodatList: [],
  bukuPpt: [],
  layar: 'modul-list', // modul-list | modul-form | pelajaran-list | pelajaran-form | mufrodat-list | mufrodat-form | impor-csv | materi-ppt
};

/* ---------------------------------------------------------------- UTILITAS */

function kosongkan(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/**
 * AUDIT DESAIN 5 September 2026 — dulu tombol/tanda di Studio memakai
 * karakter emoji langsung. Emoji dirender oleh font sistem: bentuknya
 * berbeda di Android, iOS, dan Windows; ukurannya tidak sejajar dengan
 * teks di sebelahnya; dan warnanya tidak bisa mengikuti palet yayasan.
 * Aplikasi ini sudah memvendor set ikon Phosphor untuk alasan itu —
 * dua pembantu ini yang membuatnya konsisten dipakai.
 */
function ikonTombol(namaIkon) {
  const btn = document.createElement('button');
  btn.className = 'studio-btn-icon';
  const i = document.createElement('i');
  i.className = `ph ${namaIkon}`;
  btn.appendChild(i);
  return btn;
}

function ikonKotak(namaIkon, kelas) {
  const wrap = document.createElement('div');
  wrap.className = kelas;
  const i = document.createElement('i');
  i.className = `ph ${namaIkon}`;
  wrap.appendChild(i);
  return wrap;
}

function labelUntuk(id, teks) {
  const el = buatEl('label', 'studio-label', teks);
  el.htmlFor = id;
  return el;
}

function buatEl(tag, kelas, teks) {
  const el = document.createElement(tag);
  if (kelas) el.className = kelas;
  if (teks !== undefined) el.textContent = teks;
  return el;
}

function chipStatus(status) {
  const chip = buatEl('span', `studio-chip studio-chip--${status}`, NAMA_STATUS[status] || status);
  return chip;
}

async function jalankan(aksi, pesanError = 'Terjadi kesalahan.') {
  try {
    await aksi();
  } catch (e) {
    console.error(e);
    showToast(e.message || pesanError);
  }
}

/* -------------------------------------------------------------- KERANGKA */

export function isStaffLogin() {
  const sesi = bacaSesi();
  return !!(sesi && sesi.akun?.akun_jenis === 'staff');
}

/*
 * Layar yang dibuka berikutnya — dipakai Dashboard Yayasan supaya "Lengkapi
 * Materi PPT" mendarat langsung di daftar bab, bukan di daftar modul.
 */
let layarBerikutnya = null;

export function setelLayarStudioBerikutnya(layar) {
  layarBerikutnya = ['modul-list', 'materi-ppt'].includes(layar) ? layar : null;
}

export async function bukaStudio() {
  const root = $('viewStudioKurikulum');
  if (!root) return;
  if (!isStaffLogin()) {
    showToast('Studio Kurikulum khusus staff yayasan.');
    return;
  }
  const tujuan = layarBerikutnya;
  layarBerikutnya = null;
  STATE.layar = 'modul-list';
  STATE.modulAktif = null;
  STATE.pelajaranAktif = null;
  await muatModul();
  if (tujuan === 'materi-ppt') {
    await jalankan(async () => {
      STATE.bukuPpt = await daftarSemuaBabPpt(STATE.jenjang);
      STATE.layar = 'materi-ppt';
    }, 'Gagal memuat daftar bab.');
  }
  render();
}

function pindahJenjang(j) {
  STATE.jenjang = j;
  STATE.layar = 'modul-list';
  STATE.modulAktif = null;
  jalankan(async () => {
    await muatModul();
    render();
  });
}

async function muatModul() {
  STATE.modulList = await daftarModul(STATE.jenjang);
}

async function bukaModul(modul) {
  STATE.modulAktif = modul;
  STATE.layar = 'pelajaran-list';
  await jalankan(async () => {
    STATE.pelajaranList = await daftarPelajaran(modul.id);
    render();
  });
}

async function bukaPelajaran(pelajaran) {
  STATE.pelajaranAktif = pelajaran;
  STATE.layar = 'mufrodat-list';
  await jalankan(async () => {
    STATE.mufrodatList = await daftarMufrodat(pelajaran.id);
    render();
  });
}

/* --------------------------------------------------------------- RENDER */

function render() {
  const root = $('viewStudioKurikulum');
  if (!root) return;
  const body = $('studioBody');
  const breadcrumb = $('studioBreadcrumb');
  kosongkan(body);
  kosongkan(breadcrumb);

  renderBreadcrumb(breadcrumb);

  switch (STATE.layar) {
    case 'modul-list':
      renderDaftarModul(body);
      break;
    case 'modul-form':
      renderFormModul(body);
      break;
    case 'pelajaran-list':
      renderDaftarPelajaran(body);
      break;
    case 'pelajaran-form':
      renderFormPelajaran(body);
      break;
    case 'mufrodat-list':
      renderDaftarMufrodat(body);
      break;
    case 'mufrodat-form':
      renderFormMufrodat(body);
      break;
    case 'impor-csv':
      renderImporCsv(body);
      break;
    case 'materi-ppt':
      renderMateriPpt(body);
      break;
    case 'dokumen-list':
      renderDaftarDokumen(body);
      break;
    case 'dokumen-form':
      renderFormDokumen(body);
      break;
  }
}

function renderBreadcrumb(el) {
  if (STATE.layar === 'materi-ppt') {
    const a = buatEl('button', 'studio-breadcrumb-item', 'Materi PPT');
    a.type = 'button';
    a.addEventListener('click', () => { STATE.layar = 'materi-ppt'; render(); });
    el.appendChild(a);
    return;
  }

  if (STATE.layar === 'dokumen-list' || STATE.layar === 'dokumen-form') {
    const a = buatEl('button', 'studio-breadcrumb-item', 'Dokumen PDF');
    a.type = 'button';
    a.addEventListener('click', () => { STATE.layar = 'dokumen-list'; render(); });
    el.appendChild(a);
    return;
  }

  const bagian = [{ teks: `Jenjang ${NAMA_JENJANG[STATE.jenjang]}`, aksi: () => { STATE.layar = 'modul-list'; STATE.modulAktif = null; render(); } }];
  if (STATE.modulAktif) {
    bagian.push({
      teks: STATE.modulAktif.judul,
      aksi: () => { STATE.layar = 'pelajaran-list'; STATE.pelajaranAktif = null; render(); },
    });
  }
  if (STATE.pelajaranAktif) {
    bagian.push({ teks: STATE.pelajaranAktif.judul, aksi: () => { STATE.layar = 'mufrodat-list'; render(); } });
  }

  bagian.forEach((b, i) => {
    if (i > 0) el.appendChild(buatEl('span', 'studio-breadcrumb-sep', '/'));
    const a = buatEl('button', 'studio-breadcrumb-item', b.teks);
    a.type = 'button';
    a.addEventListener('click', b.aksi);
    el.appendChild(a);
  });
}

/* ----------------------------------------------------------- DAFTAR MODUL */

function renderDaftarModul(body) {
  const tabs = buatEl('div', 'studio-tabs');
  // Jenjang mengikuti fase yang sedang berjalan. Tab SMP/SMA yang bisa
  // diklik selagi jenjangnya terkunci mengundang Umi menyusun materi yang
  // tidak akan tampil di mana pun — dan tidak ada yang memberitahunya.
  jenjangAktif().forEach((j) => {
    const btn = buatEl('button', `studio-tab${j === STATE.jenjang ? ' studio-tab--active' : ''}`, NAMA_JENJANG[j]);
    btn.type = 'button';
    btn.addEventListener('click', () => pindahJenjang(j));
    tabs.appendChild(btn);
  });
  body.appendChild(tabs);

  const headerRow = buatEl('div', 'studio-row-header');
  headerRow.appendChild(buatEl('h3', 'studio-h3', `Modul — Jenjang ${NAMA_JENJANG[STATE.jenjang]}`));

  const kananHeader = buatEl('div', 'studio-header-actions');
  const btnPpt = buatEl('button', 'studio-btn-secondary', 'Materi PPT');
  btnPpt.type = 'button';
  btnPpt.addEventListener('click', () =>
    jalankan(async () => {
      STATE.bukuPpt = await daftarSemuaBabPpt(STATE.jenjang);
      STATE.layar = 'materi-ppt';
      render();
    }, 'Gagal memuat daftar bab.'),
  );

  // Materi PPT lebih dulu: itu yang dipakai setiap hari di fase ini,
  // sementara Dokumen PDF adalah jalur lama yang tinggal menunggu dipensiunkan
  // (butir C4 di rencana pasca-rapat).
  kananHeader.appendChild(btnPpt);

  const btnDokumen = buatEl('button', 'studio-btn-secondary', 'Dokumen PDF');
  btnDokumen.type = 'button';
  btnDokumen.addEventListener('click', () =>
    jalankan(async () => {
      STATE.layar = 'dokumen-list';
      STATE.dokumenList = await daftarDokumen(STATE.jenjang);
      render();
    }, 'Gagal memuat daftar dokumen.'),
  );
  kananHeader.appendChild(btnDokumen);

  const btnTambah = buatEl('button', 'studio-btn-primary', '+ Modul Baru');
  btnTambah.type = 'button';
  btnTambah.addEventListener('click', () => {
    STATE.layar = 'modul-form';
    STATE.formModul = { jenjang: STATE.jenjang, tahap: 1 };
    render();
  });
  kananHeader.appendChild(btnTambah);
  headerRow.appendChild(kananHeader);
  body.appendChild(headerRow);

  if (!STATE.modulList.length) {
    body.appendChild(buatEl('p', 'studio-empty', 'Belum ada modul untuk jenjang ini. Klik "+ Modul Baru" untuk mulai.'));
    return;
  }

  [1, 2, 3, 4].forEach((tahap) => {
    const modulTahap = STATE.modulList.filter((m) => m.tahap === tahap);
    if (!modulTahap.length) return;

    body.appendChild(buatEl('h4', 'studio-h4', NAMA_TAHAP[tahap]));
    const list = buatEl('div', 'studio-list');
    modulTahap.forEach((m) => {
      const item = buatEl('div', 'studio-list-item');
      const kiri = buatEl('div', 'studio-list-item-main');
      kiri.appendChild(buatEl('span', 'studio-list-item-kode', m.kode));
      kiri.appendChild(buatEl('span', 'studio-list-item-judul', m.judul));
      item.appendChild(kiri);
      item.appendChild(chipStatus(m.status));

      const btnEdit = ikonTombol('ph-pencil-simple');
      btnEdit.type = 'button';
      btnEdit.title = 'Ubah';
      btnEdit.addEventListener('click', (e) => {
        e.stopPropagation();
        STATE.layar = 'modul-form';
        STATE.formModul = { ...m };
        render();
      });
      item.appendChild(btnEdit);

      item.addEventListener('click', () => bukaModul(m));
      list.appendChild(item);
    });
    body.appendChild(list);
  });
}

function renderFormModul(body) {
  const f = STATE.formModul || { jenjang: STATE.jenjang, tahap: 1 };
  const form = buatEl('div', 'studio-form');
  form.appendChild(buatEl('h3', 'studio-h3', f.id ? 'Ubah Modul' : 'Modul Baru'));

  form.appendChild(labelInput('Kode Modul', 'studioModulKode', f.kode, 'contoh: SD-T1-01'));
  form.appendChild(labelInput('Judul Modul', 'studioModulJudul', f.judul, 'contoh: Mufrodat Peralatan Belajar'));

  const groupTahap = buatEl('div', 'studio-field');
  groupTahap.appendChild(labelUntuk('studioModulTahap', 'Tahap Belajar'));
  const selTahap = document.createElement('select');
  selTahap.id = 'studioModulTahap';
  selTahap.className = 'studio-input';
  [1, 2, 3, 4].forEach((t) => {
    const opt = document.createElement('option');
    opt.value = String(t);
    opt.textContent = NAMA_TAHAP[t];
    if (f.tahap === t) opt.selected = true;
    selTahap.appendChild(opt);
  });
  groupTahap.appendChild(selTahap);
  form.appendChild(groupTahap);

  form.appendChild(labelInput('Urutan (angka, terkecil tampil dulu)', 'studioModulUrutan', f.urutan ?? 0, '', 'number'));

  const tombolBaris = buatEl('div', 'studio-form-actions');
  const btnSimpan = buatEl('button', 'studio-btn-primary', 'Simpan');
  btnSimpan.type = 'button';
  btnSimpan.addEventListener('click', () =>
    jalankan(async () => {
      const kode = $('studioModulKode').value.trim();
      const judul = $('studioModulJudul').value.trim();
      if (!kode || !judul) {
        showToast('Kode dan judul modul wajib diisi.');
        return;
      }
      await simpanModul({
        id: f.id,
        jenjang: f.jenjang,
        kode,
        judul,
        tahap: Number($('studioModulTahap').value),
        urutan: Number($('studioModulUrutan').value) || 0,
      });
      showToast('Modul disimpan.');
      playTone(560, 'sine', 0.1, 0.06);
      STATE.layar = 'modul-list';
      await muatModul();
      render();
    }, 'Gagal menyimpan modul.'),
  );
  tombolBaris.appendChild(btnSimpan);

  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => { STATE.layar = 'modul-list'; render(); });
  tombolBaris.appendChild(btnBatal);

  if (f.id) {
    const btnHapus = buatEl('button', 'studio-btn-danger', 'Hapus Modul');
    btnHapus.type = 'button';
    btnHapus.addEventListener('click', () =>
      jalankan(async () => {
        if (!confirm(`Hapus modul "${f.judul}"? Seluruh pelajaran dan mufrodat di dalamnya ikut terhapus.`)) return;
        await hapusModul(f.id);
        showToast('Modul dihapus.');
        STATE.layar = 'modul-list';
        await muatModul();
        render();
      }, 'Gagal menghapus modul.'),
    );
    tombolBaris.appendChild(btnHapus);
  }

  form.appendChild(tombolBaris);
  body.appendChild(form);
}

/* ------------------------------------------------------- DAFTAR PELAJARAN */

function renderDaftarPelajaran(body) {
  const m = STATE.modulAktif;
  const headerRow = buatEl('div', 'studio-row-header');
  headerRow.appendChild(buatEl('h3', 'studio-h3', `Pelajaran — ${m.judul}`));

  const kananHeader = buatEl('div', 'studio-header-actions');
  kananHeader.appendChild(statusDropdown(m));

  const btnTambah = buatEl('button', 'studio-btn-primary', '+ Pelajaran Baru');
  btnTambah.type = 'button';
  btnTambah.addEventListener('click', () => {
    STATE.layar = 'pelajaran-form';
    STATE.formPelajaran = { modul_id: m.id, tipe: 'materi' };
    render();
  });
  kananHeader.appendChild(btnTambah);
  headerRow.appendChild(kananHeader);
  body.appendChild(headerRow);

  if (!STATE.pelajaranList.length) {
    body.appendChild(buatEl('p', 'studio-empty', 'Belum ada pelajaran di modul ini.'));
    return;
  }

  const list = buatEl('div', 'studio-list');
  STATE.pelajaranList.forEach((p) => {
    const item = buatEl('div', 'studio-list-item');
    const kiri = buatEl('div', 'studio-list-item-main');
    kiri.appendChild(buatEl('span', 'studio-list-item-judul', p.judul));
    kiri.appendChild(buatEl('span', 'studio-list-item-meta', NAMA_TIPE_PELAJARAN[p.tipe] + (p.durasi_menit ? ` · ${p.durasi_menit} menit` : '')));
    item.appendChild(kiri);

    const btnEdit = ikonTombol('ph-pencil-simple');
    btnEdit.type = 'button';
    btnEdit.addEventListener('click', (e) => {
      e.stopPropagation();
      STATE.layar = 'pelajaran-form';
      STATE.formPelajaran = { ...p };
      render();
    });
    item.appendChild(btnEdit);

    item.addEventListener('click', () => bukaPelajaran(p));
    list.appendChild(item);
  });
  body.appendChild(list);
}

function statusDropdown(modul) {
  const wrap = buatEl('div', 'studio-status-wrap');
  const sel = document.createElement('select');
  sel.className = `studio-status-select studio-status-select--${modul.status}`;
  ['draft', 'ditinjau', 'terbit'].forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = NAMA_STATUS[s];
    if (modul.status === s) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () =>
    jalankan(async () => {
      const statusBaru = sel.value;
      if (statusBaru === 'terbit') {
        const pelajaran = await daftarPelajaran(modul.id);
        const mufrodatPerPelajaran = {};
        for (const p of pelajaran) {
          mufrodatPerPelajaran[p.id] = await daftarMufrodat(p.id);
        }
        const masalah = await validasiSiapTerbit(modul, pelajaran, mufrodatPerPelajaran);
        if (masalah.length) {
          sel.value = modul.status;
          tampilkanMasalahTerbit(masalah);
          return;
        }
      }
      const hasil = await ubahStatusModul(modul.id, statusBaru);
      modul.status = hasil.status;
      sel.className = `studio-status-select studio-status-select--${hasil.status}`;
      showToast(`Status modul diubah ke ${NAMA_STATUS[hasil.status]}.`);
      playTone(600, 'sine', 0.12, 0.06);
    }, 'Gagal mengubah status modul.'),
  );
  wrap.appendChild(sel);
  return wrap;
}

function tampilkanMasalahTerbit(masalah) {
  const daftar = masalah.map((m) => `• ${m}`).join('\n');
  alert(`Modul belum bisa diterbitkan:\n\n${daftar}`);
}

function renderFormPelajaran(body) {
  const f = STATE.formPelajaran;
  const form = buatEl('div', 'studio-form');
  form.appendChild(buatEl('h3', 'studio-h3', f.id ? 'Ubah Pelajaran' : 'Pelajaran Baru'));

  form.appendChild(labelInput('Judul Pelajaran', 'studioPelajaranJudul', f.judul, 'contoh: Peralatan Belajar'));
  form.appendChild(labelInput('Durasi (menit)', 'studioPelajaranDurasi', f.durasi_menit, '', 'number'));
  form.appendChild(labelInput('Urutan', 'studioPelajaranUrutan', f.urutan ?? 0, '', 'number'));

  const groupTipe = buatEl('div', 'studio-field');
  groupTipe.appendChild(labelUntuk('studioPelajaranTipe', 'Tipe'));
  const selTipe = document.createElement('select');
  selTipe.id = 'studioPelajaranTipe';
  selTipe.className = 'studio-input';
  Object.entries(NAMA_TIPE_PELAJARAN).forEach(([v, teks]) => {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = teks;
    if (f.tipe === v) opt.selected = true;
    selTipe.appendChild(opt);
  });
  groupTipe.appendChild(selTipe);
  form.appendChild(groupTipe);

  // Video dan PPT butuh ID pelajaran untuk path storage-nya — cuma tersedia
  // saat mengubah pelajaran yang sudah tersimpan, bukan saat membuat baru.
  if (f.id) {
    form.appendChild(bidangPpt(f));
    form.appendChild(bidangVideo(f));
  }

  const tombolBaris = buatEl('div', 'studio-form-actions');
  const btnSimpan = buatEl('button', 'studio-btn-primary', 'Simpan');
  btnSimpan.type = 'button';
  btnSimpan.addEventListener('click', () =>
    jalankan(async () => {
      const judul = $('studioPelajaranJudul').value.trim();
      if (!judul) { showToast('Judul pelajaran wajib diisi.'); return; }
      await simpanPelajaran({
        id: f.id,
        modul_id: f.modul_id,
        judul,
        durasi_menit: Number($('studioPelajaranDurasi').value) || null,
        urutan: Number($('studioPelajaranUrutan').value) || 0,
        tipe: $('studioPelajaranTipe').value,
      });
      showToast('Pelajaran disimpan.');
      playTone(560, 'sine', 0.1, 0.06);
      STATE.layar = 'pelajaran-list';
      STATE.pelajaranList = await daftarPelajaran(f.modul_id);
      render();
    }, 'Gagal menyimpan pelajaran.'),
  );
  tombolBaris.appendChild(btnSimpan);

  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => { STATE.layar = 'pelajaran-list'; render(); });
  tombolBaris.appendChild(btnBatal);

  if (f.id) {
    const btnHapus = buatEl('button', 'studio-btn-danger', 'Hapus Pelajaran');
    btnHapus.type = 'button';
    btnHapus.addEventListener('click', () =>
      jalankan(async () => {
        if (!confirm(`Hapus pelajaran "${f.judul}"? Seluruh mufrodat di dalamnya ikut terhapus.`)) return;
        await hapusPelajaran(f.id);
        showToast('Pelajaran dihapus.');
        STATE.layar = 'pelajaran-list';
        STATE.pelajaranList = await daftarPelajaran(f.modul_id);
        render();
      }, 'Gagal menghapus pelajaran.'),
    );
    tombolBaris.appendChild(btnHapus);
  }

  form.appendChild(tombolBaris);
  body.appendChild(form);
}

/* -------------------------------------------------------- DAFTAR MUFRODAT */

function renderDaftarMufrodat(body) {
  const p = STATE.pelajaranAktif;
  const headerRow = buatEl('div', 'studio-row-header');
  headerRow.appendChild(buatEl('h3', 'studio-h3', `Mufrodat — ${p.judul}`));

  const kananHeader = buatEl('div', 'studio-header-actions');
  const btnImpor = buatEl('button', 'studio-btn-secondary', 'Impor CSV');
  btnImpor.type = 'button';
  btnImpor.addEventListener('click', () => { STATE.layar = 'impor-csv'; render(); });
  kananHeader.appendChild(btnImpor);

  const btnTambah = buatEl('button', 'studio-btn-primary', '+ Mufrodat Baru');
  btnTambah.type = 'button';
  btnTambah.addEventListener('click', () => {
    STATE.layar = 'mufrodat-form';
    STATE.formMufrodat = { pelajaran_id: p.id };
    render();
  });
  kananHeader.appendChild(btnTambah);
  headerRow.appendChild(kananHeader);
  body.appendChild(headerRow);

  if (STATE.modulAktif?.jenjang === 'sd') {
    body.appendChild(
      buatEl('p', 'studio-note', 'Jenjang SD: setiap mufrodat wajib punya gambar sebelum modul bisa diterbitkan. Audio boleh dikosongkan.'),
    );
  }

  if (!STATE.mufrodatList.length) {
    body.appendChild(buatEl('p', 'studio-empty', 'Belum ada mufrodat. Tambah satu per satu atau impor dari CSV.'));
    return;
  }

  const list = buatEl('div', 'studio-mufrodat-grid');
  STATE.mufrodatList.forEach((m) => {
    const kartu = buatEl('div', 'studio-mufrodat-card');

    if (m.gambar_url) {
      const img = document.createElement('img');
      img.src = m.gambar_url;
      img.alt = m.latin;
      img.className = 'studio-mufrodat-gambar';
      kartu.appendChild(img);
    } else {
      kartu.appendChild(ikonKotak('ph-image', 'studio-mufrodat-gambar studio-mufrodat-gambar--kosong'));
    }

    kartu.appendChild(buatEl('div', 'studio-mufrodat-arab', m.arab));
    kartu.appendChild(buatEl('div', 'studio-mufrodat-latin', `${m.latin} — ${m.arti}`));

    const tandaMedia = buatEl('div', 'studio-mufrodat-tanda');
    tandaMedia.appendChild(ikonKotak('ph-image', `studio-tanda ${m.gambar_url ? 'studio-tanda--ada' : 'studio-tanda--tidak'}`));
    tandaMedia.appendChild(ikonKotak('ph-speaker-high', `studio-tanda ${m.audio_url ? 'studio-tanda--ada' : 'studio-tanda--tidak'}`));
    kartu.appendChild(tandaMedia);

    const btnEdit = buatEl('button', 'studio-btn-secondary studio-mufrodat-edit', 'Ubah');
    btnEdit.type = 'button';
    btnEdit.addEventListener('click', () => {
      STATE.layar = 'mufrodat-form';
      STATE.formMufrodat = { ...m };
      render();
    });
    kartu.appendChild(btnEdit);

    list.appendChild(kartu);
  });
  body.appendChild(list);
}

function renderFormMufrodat(body) {
  const f = STATE.formMufrodat;
  const form = buatEl('div', 'studio-form');
  form.appendChild(buatEl('h3', 'studio-h3', f.id ? 'Ubah Mufrodat' : 'Mufrodat Baru'));

  form.appendChild(labelInput('Kata Arab (berharakat)', 'studioMufrodatArab', f.arab, 'contoh: اَلْمَكْتَبَةُ'));
  form.appendChild(labelInput('Latin', 'studioMufrodatLatin', f.latin, 'contoh: Al-Maktabatu'));
  form.appendChild(labelInput('Arti', 'studioMufrodatArti', f.arti, 'contoh: Perpustakaan'));
  const contoh = pisahContoh(f.contoh_kalimat);
  form.appendChild(labelInput('Contoh Kalimat Arab (opsional)', 'studioMufrodatContoh', contoh.arab, 'contoh: هٰذِهِ مَكْتَبَةٌ كَبِيْرَةٌ'));
  form.appendChild(labelInput('Arti Kalimat', 'studioMufrodatContohArti', contoh.arti, 'contoh: Ini perpustakaan besar'));
  form.appendChild(buatEl('p', 'studio-note', 'Kalimat yang ada artinya jadi soal di permainan Susun Kalimat. Panjangnya 2 sampai 6 kata.'));

  form.appendChild(bidangMedia('Gambar', 'studioMufrodatGambar', f.gambar_url, 'gambar', 'image/jpeg,image/png,image/webp'));
  form.appendChild(bidangMedia('Audio (opsional)', 'studioMufrodatAudio', f.audio_url, 'audio', 'audio/mpeg,audio/mp4,audio/ogg,audio/wav'));

  const tombolBaris = buatEl('div', 'studio-form-actions');
  const btnSimpan = buatEl('button', 'studio-btn-primary', 'Simpan');
  btnSimpan.type = 'button';
  btnSimpan.addEventListener('click', () =>
    jalankan(async () => {
      const arab = $('studioMufrodatArab').value.trim();
      const latin = $('studioMufrodatLatin').value.trim();
      const arti = $('studioMufrodatArti').value.trim();
      if (!arab || !latin || !arti) {
        showToast('Kata Arab, latin, dan arti wajib diisi.');
        return;
      }
      if ($('studioMufrodatContohArti').value.trim() && !$('studioMufrodatContoh').value.trim()) {
        showToast('Arti kalimat sudah diisi, tapi kalimat Arabnya masih kosong.');
        return;
      }
      await simpanMufrodat({
        id: f.id,
        pelajaran_id: f.pelajaran_id,
        arab,
        latin,
        arti,
        contoh_kalimat: gabungContoh($('studioMufrodatContoh').value, $('studioMufrodatContohArti').value),
        gambar_url: $('studioMufrodatGambar').dataset.url || null,
        audio_url: $('studioMufrodatAudio').dataset.url || null,
        urutan: f.urutan,
      });
      showToast('Mufrodat disimpan.');
      playTone(560, 'sine', 0.1, 0.06);
      STATE.layar = 'mufrodat-list';
      STATE.mufrodatList = await daftarMufrodat(f.pelajaran_id);
      render();
    }, 'Gagal menyimpan mufrodat.'),
  );
  tombolBaris.appendChild(btnSimpan);

  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => { STATE.layar = 'mufrodat-list'; render(); });
  tombolBaris.appendChild(btnBatal);

  if (f.id) {
    const btnHapus = buatEl('button', 'studio-btn-danger', 'Hapus');
    btnHapus.type = 'button';
    btnHapus.addEventListener('click', () =>
      jalankan(async () => {
        if (!confirm(`Hapus mufrodat "${f.arab}"?`)) return;
        await hapusMufrodat(f.id);
        showToast('Mufrodat dihapus.');
        STATE.layar = 'mufrodat-list';
        STATE.mufrodatList = await daftarMufrodat(f.pelajaran_id);
        render();
      }, 'Gagal menghapus mufrodat.'),
    );
    tombolBaris.appendChild(btnHapus);
  }

  form.appendChild(tombolBaris);
  body.appendChild(form);
}

function bidangMedia(label, id, urlAwal, jenis, accept) {
  const wrap = buatEl('div', 'studio-field');
  wrap.appendChild(buatEl('label', 'studio-label', label));

  const kotak = buatEl('div', 'studio-media-box');
  kotak.id = id;
  kotak.dataset.url = urlAwal || '';

  const pratinjau = buatEl('div', 'studio-media-preview');
  const statusTeks = buatEl('span', 'studio-media-status', urlAwal ? 'Sudah ada berkas' : 'Belum ada berkas');
  pratinjau.appendChild(statusTeks);
  kotak.appendChild(pratinjau);

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.className = 'studio-media-input';
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    statusTeks.textContent = 'Mengunggah…';
    try {
      const url = await unggahMedia(file, jenis);
      kotak.dataset.url = url;
      statusTeks.textContent = 'Berhasil diunggah';
      showToast(`${label} berhasil diunggah.`);
    } catch (e) {
      statusTeks.textContent = 'Gagal mengunggah';
      showToast(e.message || 'Gagal mengunggah berkas.');
    }
  });
  kotak.appendChild(input);

  wrap.appendChild(kotak);
  return wrap;
}

/* ==========================================================================
   LAYAR MATERI PPT (Fase C2)

   SATU LAYAR BERISI SELURUH BAB, dan alasannya bukan kerapian.

   Jalur unggah yang ada di formulir pelajaran menuntut lima langkah untuk
   SATU bab: pilih jenjang, buka modul, cari bab, klik sunting, baru ada
   bidang unggahnya. Umi harus melakukannya sekitar 60 kali, dan di antaranya
   tidak pernah ada satu layar pun yang menjawab "yang mana yang belum".

   Prima juga menyebut PPT sering disusun ulang — jadi MENGGANTI berkas harus
   sekali seret, bukan alur berlapis (butir C2 di rencana).

   Di sini tiap bab satu baris: seret berkas ke barisnya, selesai. Baris yang
   sudah terisi menunjukkan nama berkas dan tanggalnya; yang belum ditandai
   jelas, dan dihitung di kepala layar.
   ========================================================================== */

function renderMateriPpt(body) {
  const tabs = buatEl('div', 'studio-tabs');
  jenjangAktif().forEach((j) => {
    const btn = buatEl('button', `studio-tab${j === STATE.jenjang ? ' studio-tab--active' : ''}`, NAMA_JENJANG[j]);
    btn.type = 'button';
    btn.addEventListener('click', () =>
      jalankan(async () => {
        STATE.jenjang = j;
        STATE.bukuPpt = await daftarSemuaBabPpt(j);
        render();
      }, 'Gagal memuat daftar bab.'),
    );
    tabs.appendChild(btn);
  });
  body.appendChild(tabs);

  const buku = STATE.bukuPpt || [];
  const semuaBab = buku.flatMap((m) => m.pelajaran);
  // Bab dihitung "sudah ada materinya" kalau punya berkas ATAU link embed —
  // bab yang hanya punya link OneDrive sudah bisa ditayangkan guru.
  const terisi = semuaBab.filter((p) => p.ppt_path || p.ppt_embed_url).length;

  const headerRow = buatEl('div', 'studio-row-header');
  headerRow.appendChild(buatEl('h3', 'studio-h3', `Materi PPT — Jenjang ${NAMA_JENJANG[STATE.jenjang]}`));
  body.appendChild(headerRow);

  // Cara mengambil link embed, di tempat link itu dibutuhkan — bukan di
  // dokumen yang harus dicari dulu.
  const panduan = buatEl('div', 'studio-note',
    STATUS_EMBED.tersedia
      ? 'Untuk menayangkan PPT ke guru (animasi utuh seperti PowerPoint): buka berkasnya di OneDrive → '
        + 'klik kanan / titik tiga → Embed (Sematkan) → Generate → salin, lalu klik "Tempel link" di bab yang sesuai.'
      : 'Kolom link embed OneDrive belum aktif: migrasi basis data 20261024000002 belum dijalankan.'
        + 'Unggah berkas tetap bisa dipakai seperti biasa.');
  panduan.style.marginBottom = '10px';
  body.appendChild(panduan);

  // Angka kemajuan di paling atas: satu-satunya pertanyaan yang Umi punya
  // tiap kali membuka layar ini adalah "tinggal berapa lagi".
  const ringkas = buatEl('div', 'studio-note',
    semuaBab.length
      ? `${terisi} dari ${semuaBab.length} bab sudah ada materinya.`
      : 'Belum ada bab sama sekali. Buat modul dan babnya dulu lewat menu Modul.');
  ringkas.style.marginBottom = '16px';
  body.appendChild(ringkas);

  if (!buku.length) return;

  buku.forEach((modul) => {
    const kartu = buatEl('div', 'studio-ppt-buku');

    const kepala = buatEl('div', 'studio-ppt-buku-kepala');
    kepala.appendChild(buatEl('span', 'studio-list-item-kode', modul.kode || ''));
    kepala.appendChild(buatEl('span', 'studio-ppt-buku-judul', modul.judul));
    kepala.appendChild(chipStatus(modul.status));
    kartu.appendChild(kepala);

    if (!modul.pelajaran.length) {
      kartu.appendChild(buatEl('div', 'studio-note', 'Belum ada bab di modul ini.'));
    } else {
      modul.pelajaran.forEach((bab, i) => kartu.appendChild(barisBabPpt(bab, i + 1)));
    }

    body.appendChild(kartu);
  });
}

/** Satu bab = satu baris yang bisa diseret berkas ke atasnya. */
function barisBabPpt(bab, nomor) {
  const baris = buatEl('div', 'studio-ppt-baris');

  const kiri = buatEl('div', 'studio-ppt-baris-kiri');
  kiri.appendChild(buatEl('span', 'studio-ppt-nomor', `Bab ${nomor}`));
  kiri.appendChild(buatEl('span', 'studio-ppt-judul', bab.judul));
  baris.appendChild(kiri);

  const status = buatEl('div', 'studio-ppt-status');
  const bar = buatEl('div', 'studio-ppt-bar');
  const barIsi = buatEl('div', 'studio-ppt-bar-isi');
  bar.appendChild(barIsi);
  bar.hidden = true;
  const teks = buatEl('span', 'studio-ppt-status-teks', '');
  status.append(teks, bar);
  baris.appendChild(status);

  const aksi = buatEl('div', 'studio-ppt-aksi');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pptx,.ppt,.odp,.pdf';
  input.hidden = true;
  const btnUnggah = buatEl('button', 'studio-btn-secondary', '');
  btnUnggah.type = 'button';
  btnUnggah.addEventListener('click', () => input.click());
  const btnLepas = buatEl('button', 'studio-btn-text', 'Lepas');
  btnLepas.type = 'button';
  aksi.append(input, btnUnggah, btnLepas);
  baris.appendChild(aksi);

  const perbarui = () => {
    if (bab.ppt_path) {
      baris.classList.add('is-terisi');
      const ukuran = ukuranTerbaca(bab.ppt_ukuran_bytes);
      teks.textContent = `${bab.ppt_nama || 'PPT tersimpan'}${ukuran ? ` · ${ukuran}` : ''}`;
      btnUnggah.textContent = 'Ganti';
      btnLepas.hidden = false;
    } else {
      baris.classList.remove('is-terisi');
      // Baris ini hanya soal BERKAS; link OneDrive punya barisnya sendiri di
      // bawah. "Belum ada materi" dulu tampil tepat di atas "Link OneDrive
      // Terpasang" dan saling bertentangan.
      teks.textContent = 'Belum ada berkas';
      btnUnggah.textContent = 'Unggah';
      btnLepas.hidden = true;
    }
  };
  perbarui();

  const kirim = (file) =>
    jalankan(async () => {
      if (!file) return;
      btnUnggah.disabled = true;
      btnLepas.disabled = true;
      bar.hidden = false;
      barIsi.style.width = '0%';
      teks.textContent = `Mengunggah ${file.name}…`;
      try {
        const path = await unggahPptPelajaran(file, bab.id, (rasio) => {
          if (rasio === null) {
            // Progres tidak terukur di balik sebagian proxy — barnya dibuat
            // penuh-samar, bukan diam di 0% yang terbaca sebagai macet.
            bar.classList.add('is-tak-terukur');
            barIsi.style.width = '100%';
            return;
          }
          barIsi.style.width = `${Math.round(rasio * 100)}%`;
          teks.textContent = `Mengunggah ${file.name}… ${Math.round(rasio * 100)}%`;
        });
        bab.ppt_path = path;
        bab.ppt_nama = file.name;
        bab.ppt_ukuran_bytes = file.size;
        showToast(`Materi bab "${bab.judul}" tersimpan.`);
        // Digambar ulang supaya penghitung "x dari y" di kepala layar ikut
        // maju — itu yang memberi Umi rasa bahwa pekerjaannya berkurang.
        render();
      } catch (e) {
        perbarui();
        throw e;
      } finally {
        btnUnggah.disabled = false;
        btnLepas.disabled = false;
        bar.hidden = true;
        bar.classList.remove('is-tak-terukur');
        input.value = '';
      }
    }, 'Gagal mengunggah materi.');

  input.addEventListener('change', () => kirim(input.files[0]));

  btnLepas.addEventListener('click', () =>
    jalankan(async () => {
      if (!window.confirm(`Lepas "${bab.ppt_nama || 'materi'}" dari bab "${bab.judul}"? Berkasnya ikut terhapus.`)) return;
      await hapusPptPelajaran(bab.id);
      bab.ppt_path = null;
      bab.ppt_nama = null;
      bab.ppt_ukuran_bytes = null;
      showToast('Materi dilepas.');
      render();
    }, 'Gagal melepas materi.'),
  );

  // Seret-dan-lepas ke barisnya — inilah "sekali seret" yang diminta C2.
  ['dragenter', 'dragover'].forEach((n) =>
    baris.addEventListener(n, (e) => {
      e.preventDefault();
      baris.classList.add('is-seret');
    }),
  );
  ['dragleave', 'drop'].forEach((n) =>
    baris.addEventListener(n, (e) => {
      e.preventDefault();
      baris.classList.remove('is-seret');
    }),
  );
  baris.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) kirim(file);
  });

  if (STATUS_EMBED.tersedia) baris.appendChild(bidangEmbedBab(bab));

  return baris;
}

/**
 * Link embed OneDrive satu bab (Fase C3) — yang ditayangkan guru di pemutar.
 *
 * Baris sempit sengaja: kebanyakan waktu isinya cuma "Terpasang" dan dua
 * tombol. Kotak isian baru muncul saat owner menekan "Tempel link", supaya
 * 60 baris bab tidak berubah jadi 60 formulir terbuka.
 */
function bidangEmbedBab(bab) {
  const wadah = buatEl('div', 'studio-ppt-embed');

  const gambar = (modeSunting = false) => {
    wadah.replaceChildren();
    const label = buatEl('span', 'studio-ppt-embed-label');
    const ikon = document.createElement('i');
    ikon.className = 'ph ph-microsoft-powerpoint-logo';
    label.append(ikon, document.createTextNode(' Link OneDrive'));
    wadah.appendChild(label);

    if (modeSunting) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'studio-input studio-ppt-embed-input';
      input.placeholder = 'Tempel link atau kode <iframe> dari OneDrive → Embed';
      input.value = bab.ppt_embed_url || '';
      const simpan = buatEl('button', 'studio-btn-primary', 'Simpan');
      simpan.type = 'button';
      const batal = buatEl('button', 'studio-btn-text', 'Batal');
      batal.type = 'button';

      const kirim = () => jalankan(async () => {
        simpan.disabled = true;
        try {
          const hasil = await simpanEmbedPpt(bab.id, input.value);
          bab.ppt_embed_url = hasil.url;
          showToast(hasil.peringatan || (hasil.url ? 'Link tersimpan — guru sudah bisa menayangkannya.' : 'Link dihapus.'));
          // Digambar ulang seluruh layar supaya penghitung "x dari y bab" ikut maju.
          render();
        } finally {
          simpan.disabled = false;
        }
      }, 'Gagal menyimpan link.');

      simpan.addEventListener('click', kirim);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') kirim();
        if (e.key === 'Escape') gambar();
      });
      batal.addEventListener('click', () => gambar());
      wadah.append(input, simpan, batal);
      input.focus();
      return;
    }

    wadah.appendChild(buatEl('span', `studio-ppt-embed-status${bab.ppt_embed_url ? ' is-terpasang' : ''}`,
      bab.ppt_embed_url ? 'Terpasang — bisa ditayangkan guru' : 'Belum ada link'));

    const aksi = buatEl('div', 'studio-ppt-embed-aksi');
    if (bab.ppt_embed_url) {
      const pratinjau = buatEl('button', 'studio-btn-secondary', 'Pratinjau');
      pratinjau.type = 'button';
      pratinjau.addEventListener('click', () => bukaPemutarPpt({ judul: bab.judul, url: bab.ppt_embed_url }));
      aksi.appendChild(pratinjau);
    }
    const ganti = buatEl('button', 'studio-btn-text', bab.ppt_embed_url ? 'Ganti link' : 'Tempel link');
    ganti.type = 'button';
    ganti.addEventListener('click', () => gambar(true));
    aksi.appendChild(ganti);
    if (bab.ppt_embed_url) {
      const hapus = buatEl('button', 'studio-btn-text', 'Hapus link');
      hapus.type = 'button';
      hapus.addEventListener('click', () => jalankan(async () => {
        if (!window.confirm(`Hapus link OneDrive dari bab "${bab.judul}"? Berkas di OneDrive tidak ikut terhapus.`)) return;
        await simpanEmbedPpt(bab.id, '');
        bab.ppt_embed_url = null;
        showToast('Link dihapus.');
        render();
      }, 'Gagal menghapus link.'));
      aksi.appendChild(hapus);
    }
    wadah.appendChild(aksi);
  };

  gambar();
  return wadah;
}

/** "1048576" -> "1 MB". Untuk memberi tahu Umi berkasnya sebesar apa. */
function ukuranTerbaca(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

/**
 * Unggah PPT satu bab — inti Fase C, dan layar tempat Umi Elly bekerja.
 *
 * Rapat 12 September: PDF diganti PPT, satu PPT per bab, ~60 PPT untuk 12
 * buku. Isinya diunggah Umi sendiri; yang dibangun di sini jalurnya.
 *
 * Tersimpan LANGSUNG begitu berkas dipilih, sama seperti bidangVideo() —
 * path storage-nya butuh pelajaran.id yang sudah ada.
 *
 * Nama berkas dan ukurannya ditampilkan setelah terunggah. Saat mengisi 60
 * bab, pertanyaan yang terus muncul adalah "bab ini sudah atau belum, dan
 * yang tadi kekirim yang mana" — status "Sudah ada" saja tidak menjawabnya.
 */
function bidangPpt(pelajaran) {
  const wrap = buatEl('div', 'studio-field');
  wrap.appendChild(buatEl('label', 'studio-label', 'Materi PPT Bab Ini'));

  const kotak = buatEl('div', 'studio-media-box');
  const pratinjau = buatEl('div', 'studio-media-preview');
  const statusTeks = buatEl('span', 'studio-media-status', '');
  pratinjau.appendChild(statusTeks);
  kotak.appendChild(pratinjau);

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pptx,.ppt,.odp,.pdf';
  input.className = 'studio-media-input';
  kotak.appendChild(input);

  const btnHapus = buatEl('button', 'studio-btn-text', 'Lepas PPT');
  btnHapus.type = 'button';
  kotak.appendChild(btnHapus);

  const perbaruiTampilan = () => {
    if (pelajaran.ppt_path) {
      const ukuran = ukuranTerbaca(pelajaran.ppt_ukuran_bytes);
      statusTeks.textContent = pelajaran.ppt_nama
        ? `${pelajaran.ppt_nama}${ukuran ? ` — ${ukuran}` : ''}`
        : 'Sudah ada PPT';
      btnHapus.hidden = false;
    } else {
      statusTeks.textContent = 'Belum ada PPT';
      btnHapus.hidden = true;
    }
  };
  perbaruiTampilan();

  input.addEventListener('change', () =>
    jalankan(async () => {
      const file = input.files[0];
      if (!file) return;
      statusTeks.textContent = `Mengunggah ${file.name}… (berkas besar bisa beberapa menit)`;
      input.disabled = true;
      try {
        const path = await unggahPptPelajaran(file, pelajaran.id);
        pelajaran.ppt_path = path;
        pelajaran.ppt_nama = file.name;
        pelajaran.ppt_ukuran_bytes = file.size;
        perbaruiTampilan();
        showToast('PPT berhasil diunggah.');
      } catch (e) {
        perbaruiTampilan();
        throw e;
      } finally {
        input.disabled = false;
        input.value = '';
      }
    }, 'Gagal mengunggah PPT.'),
  );

  btnHapus.addEventListener('click', () =>
    jalankan(async () => {
      // Melepas PPT menghapus berkasnya dari storage dan tidak bisa
      // dibatalkan — pertanyaan yang pantas ditanyakan sekali.
      if (!window.confirm(`Lepas "${pelajaran.ppt_nama || 'PPT ini'}" dari bab ini? Berkasnya ikut terhapus.`)) return;
      await hapusPptPelajaran(pelajaran.id);
      pelajaran.ppt_path = null;
      pelajaran.ppt_nama = null;
      pelajaran.ppt_ukuran_bytes = null;
      perbaruiTampilan();
      showToast('PPT dilepas dari bab ini.');
    }, 'Gagal melepas PPT.'),
  );

  wrap.appendChild(kotak);
  wrap.appendChild(
    buatEl(
      'p',
      'studio-note',
      'Format .pptx, .ppt, .odp, atau .pdf — maksimal 200 MB. Disimpan di bucket privat: '
      + 'guru membukanya lewat tautan sekali pakai yang berlaku 15 menit, bukan tautan tetap '
      + 'yang bisa disalin ke mana-mana. Wali dan santri tidak bisa membukanya.',
    ),
  );
  return wrap;
}

/**
 * Unggahan gagal: status tidak boleh tertinggal di "Mengunggah…", karena
 * dibaca sebagai masih berjalan. Isian berkas dikosongkan supaya berkas yang
 * sama bisa dipilih lagi. Galatnya diteruskan ke jalankan() untuk ditampilkan.
 */
function gagalUnggah(statusTeks, input, e, adaBerkasLama) {
  statusTeks.textContent = adaBerkasLama
    ? 'Gagal mengunggah. Berkas sebelumnya tetap dipakai.'
    : 'Gagal mengunggah. Pilih berkasnya lagi.';
  input.value = '';
  if (/maximum allowed size|too large/i.test(e?.message || '')) {
    throw new Error('Berkas terlalu besar untuk server. Kecilkan ukurannya, lalu coba lagi.');
  }
  throw e;
}

/**
 * Unggah video untuk satu pelajaran. Beda dari bidangMedia(): tersimpan
 * langsung begitu berkas dipilih (bukan menunggu tombol Simpan pelajaran),
 * karena video butuh baris pelajaran.id yang SUDAH ADA untuk path
 * storage-nya — tidak ada "dataset.url" yang ditunda seperti gambar/audio.
 */
function bidangVideo(pelajaran) {
  const wrap = buatEl('div', 'studio-field');
  wrap.appendChild(buatEl('label', 'studio-label', 'Video Pelajaran'));

  const kotak = buatEl('div', 'studio-media-box');
  const pratinjau = buatEl('div', 'studio-media-preview');
  const statusTeks = buatEl(
    'span',
    'studio-media-status',
    pelajaran.video_path ? 'Sudah ada video' : 'Belum ada video',
  );
  pratinjau.appendChild(statusTeks);
  kotak.appendChild(pratinjau);

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'video/mp4,video/webm';
  input.className = 'studio-media-input';
  input.addEventListener('change', () =>
    jalankan(async () => {
      const file = input.files[0];
      if (!file) return;
      statusTeks.textContent = 'Mengunggah… (bisa beberapa menit untuk video)';
      let path;
      try {
        path = await unggahVideoPelajaran(file, pelajaran.id);
      } catch (e) {
        gagalUnggah(statusTeks, input, e, !!pelajaran.video_path);
      }
      pelajaran.video_path = path;
      statusTeks.textContent = 'Berhasil diunggah';
      showToast('Video berhasil diunggah.');
    }, 'Gagal mengunggah video.'),
  );
  kotak.appendChild(input);

  wrap.appendChild(kotak);
  wrap.appendChild(
    buatEl(
      'p',
      'studio-note',
      'Video disimpan di bucket privat — santri hanya menerima tautan sekali pakai yang berlaku 5 menit, bukan tautan tetap.',
    ),
  );
  return wrap;
}

/* ------------------------------------------------------------ IMPOR CSV */

function renderImporCsv(body) {
  const p = STATE.pelajaranAktif;
  body.appendChild(buatEl('h3', 'studio-h3', `Impor Mufrodat — ${p.judul}`));
  body.appendChild(
    buatEl(
      'p',
      'studio-step-desc',
      'Berkas CSV dengan kolom arab, latin, arti, contoh_kalimat (opsional, tulis: kalimat Arab = artinya). Baris pertama harus header.',
    ),
  );

  const btnTemplat = buatEl('button', 'studio-btn-text', 'Unduh templat CSV kosong');
  btnTemplat.type = 'button';
  btnTemplat.addEventListener('click', () => {
    const blob = new Blob([templatCsvMufrodat()], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'templat-mufrodat-perisa.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  body.appendChild(btnTemplat);

  const inputFile = document.createElement('input');
  inputFile.type = 'file';
  inputFile.accept = '.csv,text/csv';
  inputFile.className = 'studio-input';
  body.appendChild(inputFile);

  const hasilWrap = buatEl('div', 'studio-import-hasil');
  body.appendChild(hasilWrap);

  let barisSiapImpor = [];

  inputFile.addEventListener('change', async () => {
    const file = inputFile.files[0];
    if (!file) return;
    const teks = await file.text();
    const { baris, kesalahan } = uraikanCsvMufrodat(teks);
    barisSiapImpor = baris;

    kosongkan(hasilWrap);
    hasilWrap.appendChild(buatEl('p', 'studio-import-ringkasan', `${baris.length} baris siap diimpor.`));
    if (kesalahan.length) {
      const ul = document.createElement('ul');
      ul.className = 'studio-import-error-list';
      kesalahan.forEach((k) => ul.appendChild(buatEl('li', null, k)));
      hasilWrap.appendChild(ul);
    }

    if (baris.length) {
      const pratinjau = buatEl('table', 'studio-import-preview');
      baris.slice(0, 5).forEach((b) => {
        const tr = document.createElement('tr');
        tr.appendChild(buatEl('td', null, b.arab));
        tr.appendChild(buatEl('td', null, b.latin));
        tr.appendChild(buatEl('td', null, b.arti));
        pratinjau.appendChild(tr);
      });
      hasilWrap.appendChild(pratinjau);
      if (baris.length > 5) {
        hasilWrap.appendChild(buatEl('p', 'studio-import-more', `...dan ${baris.length - 5} baris lainnya.`));
      }

      const btnImporSekarang = buatEl('button', 'studio-btn-primary', `Impor ${baris.length} Mufrodat`);
      btnImporSekarang.type = 'button';
      btnImporSekarang.addEventListener('click', () =>
        jalankan(async () => {
          await importMufrodatMassal(p.id, barisSiapImpor);
          showToast(`${barisSiapImpor.length} mufrodat berhasil diimpor.`);
          playTone(659, 'sine', 0.14, 0.08);
          STATE.layar = 'mufrodat-list';
          STATE.mufrodatList = await daftarMufrodat(p.id);
          render();
        }, 'Gagal mengimpor mufrodat.'),
      );
      hasilWrap.appendChild(btnImporSekarang);
    }
  });

  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => { STATE.layar = 'mufrodat-list'; render(); });
  body.appendChild(btnBatal);
}

/* ---------------------------------------------------------------- DOKUMEN */

function renderDaftarDokumen(body) {
  const tabs = buatEl('div', 'studio-tabs');
  // Sama dengan daftar modul dan Materi PPT: hanya jenjang yang terbuka di
  // fase ini. Dokumen SMP/SMA yang diunggah sekarang tidak tampil di mana pun.
  jenjangAktif().forEach((j) => {
    const btn = buatEl('button', `studio-tab${j === STATE.jenjang ? ' studio-tab--active' : ''}`, NAMA_JENJANG[j]);
    btn.type = 'button';
    btn.addEventListener('click', () =>
      jalankan(async () => {
        STATE.jenjang = j;
        STATE.dokumenList = await daftarDokumen(j);
        render();
      }, 'Gagal memuat daftar dokumen.'),
    );
    tabs.appendChild(btn);
  });
  body.appendChild(tabs);

  const headerRow = buatEl('div', 'studio-row-header');
  headerRow.appendChild(buatEl('h3', 'studio-h3', `Dokumen PDF — Jenjang ${NAMA_JENJANG[STATE.jenjang]}`));
  const btnTambah = buatEl('button', 'studio-btn-primary', '+ Dokumen Baru');
  btnTambah.type = 'button';
  btnTambah.addEventListener('click', () => {
    STATE.layar = 'dokumen-form';
    STATE.formDokumen = { jenjang: STATE.jenjang };
    render();
  });
  headerRow.appendChild(btnTambah);
  body.appendChild(headerRow);

  if (!STATE.dokumenList || !STATE.dokumenList.length) {
    body.appendChild(buatEl('p', 'studio-empty', 'Belum ada dokumen PDF untuk jenjang ini.'));
    return;
  }

  const list = buatEl('div', 'studio-list');
  STATE.dokumenList.forEach((d) => {
    const item = buatEl('div', 'studio-list-item');
    const kiri = buatEl('div', 'studio-list-item-main');
    kiri.appendChild(buatEl('span', 'studio-list-item-judul', d.judul));
    kiri.appendChild(buatEl('span', 'studio-list-item-meta', d.penyusun));
    item.appendChild(kiri);
    item.appendChild(chipStatus(d.status === 'terbit' ? 'terbit' : 'draft'));

    const btnEdit = ikonTombol('ph-pencil-simple');
    btnEdit.type = 'button';
    btnEdit.addEventListener('click', (e) => {
      e.stopPropagation();
      STATE.layar = 'dokumen-form';
      STATE.formDokumen = { ...d };
      render();
    });
    item.appendChild(btnEdit);
    list.appendChild(item);
  });
  body.appendChild(list);
}

function renderFormDokumen(body) {
  const f = STATE.formDokumen;
  const form = buatEl('div', 'studio-form');
  form.appendChild(buatEl('h3', 'studio-h3', f.id ? 'Ubah Dokumen' : 'Dokumen Baru'));

  form.appendChild(labelInput('Judul Dokumen', 'studioDokumenJudul', f.judul, 'contoh: Silabus Bahasa Arab SD'));
  form.appendChild(labelInput('Penyusun', 'studioDokumenPenyusun', f.penyusun || 'Umi Elly', ''));
  form.appendChild(labelInput('Deskripsi Singkat (opsional)', 'studioDokumenDeskripsi', f.deskripsi, ''));

  const bidangFile = buatEl('div', 'studio-field');
  bidangFile.appendChild(buatEl('label', 'studio-label', 'Berkas PDF'));
  const kotak = buatEl('div', 'studio-media-box');
  // Tahap 3 (30 Nov 2026): PDF di bucket privat; yang disimpan path-nya.
  kotak.dataset.path = f.file_path || '';
  kotak.dataset.url = f.file_url || '';
  const adaBerkas = !!(f.file_path || f.file_url);
  const statusTeks = buatEl('span', 'studio-media-status', adaBerkas ? 'Sudah ada berkas' : 'Belum ada berkas');
  kotak.appendChild(statusTeks);
  const inputFile = document.createElement('input');
  inputFile.type = 'file';
  inputFile.accept = 'application/pdf';
  inputFile.className = 'studio-media-input';
  inputFile.addEventListener('change', () =>
    jalankan(async () => {
      const file = inputFile.files[0];
      if (!file) return;
      statusTeks.textContent = 'Mengunggah…';
      try {
        kotak.dataset.path = await unggahDokumenPdf(file, f.jenjang);
      } catch (e) {
        gagalUnggah(statusTeks, inputFile, e, !!(kotak.dataset.path || kotak.dataset.url));
      }
      statusTeks.textContent = 'Berhasil diunggah';
      showToast('PDF berhasil diunggah.');
    }, 'Gagal mengunggah PDF.'),
  );
  kotak.appendChild(inputFile);
  bidangFile.appendChild(kotak);
  form.appendChild(bidangFile);

  const tombolBaris = buatEl('div', 'studio-form-actions');
  const btnSimpan = buatEl('button', 'studio-btn-primary', 'Simpan');
  btnSimpan.type = 'button';
  btnSimpan.addEventListener('click', () =>
    jalankan(async () => {
      const judul = $('studioDokumenJudul').value.trim();
      const filePath = kotak.dataset.path;
      if (!judul) { showToast('Judul dokumen wajib diisi.'); return; }
      if (!filePath && !kotak.dataset.url) { showToast('Unggah berkas PDF-nya dulu.'); return; }
      await simpanDokumen({
        id: f.id,
        jenjang: f.jenjang,
        judul,
        penyusun: $('studioDokumenPenyusun').value.trim() || 'Umi Elly',
        deskripsi: $('studioDokumenDeskripsi').value.trim(),
        file_path: filePath || null,
        file_url: filePath ? null : kotak.dataset.url,
      });
      showToast('Dokumen disimpan.');
      playTone(560, 'sine', 0.1, 0.06);
      STATE.layar = 'dokumen-list';
      STATE.dokumenList = await daftarDokumen(f.jenjang);
      render();
    }, 'Gagal menyimpan dokumen.'),
  );
  tombolBaris.appendChild(btnSimpan);

  if (f.id) {
    const btnTerbit = buatEl(
      'button',
      'studio-btn-secondary',
      f.status === 'terbit' ? 'Jadikan Draf' : 'Terbitkan',
    );
    btnTerbit.type = 'button';
    btnTerbit.addEventListener('click', () =>
      jalankan(async () => {
        const statusBaru = f.status === 'terbit' ? 'draft' : 'terbit';
        await ubahStatusDokumen(f.id, statusBaru);
        showToast(`Dokumen ${statusBaru === 'terbit' ? 'diterbitkan' : 'dijadikan draf'}.`);
        STATE.layar = 'dokumen-list';
        STATE.dokumenList = await daftarDokumen(f.jenjang);
        render();
      }, 'Gagal mengubah status dokumen.'),
    );
    tombolBaris.appendChild(btnTerbit);
  }

  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => { STATE.layar = 'dokumen-list'; render(); });
  tombolBaris.appendChild(btnBatal);

  if (f.id) {
    const btnHapus = buatEl('button', 'studio-btn-danger', 'Hapus');
    btnHapus.type = 'button';
    btnHapus.addEventListener('click', () =>
      jalankan(async () => {
        if (!confirm(`Hapus dokumen "${f.judul}"?`)) return;
        await hapusDokumen(f.id);
        showToast('Dokumen dihapus.');
        STATE.layar = 'dokumen-list';
        STATE.dokumenList = await daftarDokumen(f.jenjang);
        render();
      }, 'Gagal menghapus dokumen.'),
    );
    tombolBaris.appendChild(btnHapus);
  }

  form.appendChild(tombolBaris);
  body.appendChild(form);
}

/* ------------------------------------------------------------- HELPER UI */

function labelInput(label, id, nilai, placeholder, tipe = 'text') {
  const wrap = buatEl('div', 'studio-field');
  wrap.appendChild(labelUntuk(id, label));
  const input = document.createElement('input');
  input.type = tipe;
  input.id = id;
  input.className = 'studio-input';
  input.placeholder = placeholder || '';
  if (nilai !== undefined && nilai !== null) input.value = nilai;
  wrap.appendChild(input);
  return wrap;
}
