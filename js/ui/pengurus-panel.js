/**
 * PERISA AZHARIYAH — Panel Pengurus Yayasan (Fase 6)
 *
 * Menggantikan tabel peraga tiga-baris yang sebelumnya tertulis keras di
 * viewAdminPanel dengan data sungguhan: daftar santri (verifikasi/
 * beasiswa/nonaktifkan), pendaftaran wali+santri baru, kelas, infaq,
 * penerbitan sertifikat, dan laporan progres per kelas (ekspor CSV).
 *
 * Dibangun ulang total setiap tab dibuka (bukan cache di memori) — volume
 * data yayasan ini kecil (ratusan santri, bukan ribuan), jadi kesederhanaan
 * "muat ulang tiap pindah tab" lebih berharga daripada state-sync yang
 * rumit. Pola state-machine (STATE.tab/STATE.subLayar + render()) sama
 * persis dengan js/ui/studio.js — dipertahankan supaya siapa pun yang
 * sudah paham Studio Kurikulum langsung paham berkas ini juga.
 */

import { bacaSesi } from '../core/supabase-client.js';
import { playTone, showToast } from '../core/feedback.js';
import { jenjangAktif, fiturTerkunci } from './fase.js';
import { buatCsv } from '../core/csv.js';
import { elemen, ikon } from '../core/html.js';
import { bagianPerhatian, bagianRingkasan, bagianPertemuan } from './dashboard-yayasan.js';
import {
  ambilDashboardYayasan,
  daftarSantriAdmin,
  perbaruiSantri,
  daftarkanWaliSantri,
  daftarkanSantriKelas,
  daftarStaff,
  tugaskanPengajarKelas,
  ubahKategoriGuru,
  daftarkanGuru,
  aturPinAkun,
  hapusSantri,
  cariWaliIdLewatNomor,
  daftarKelas,
  buatKelas,
  daftarInfaq,
  catatInfaq,
  verifikasiInfaq,
  daftarSertifikat,
  laporanProgresKelas,
  daftarAkun,
  putuskanAkun,
  daftarIzinGuru,
  beriIzin,
  cabutIzin,
  daftarModulRingkas,
  daftarMateriKelas,
  aturMateriKelas,
  aturKelasTerbuka,
  daftarPermintaanKelas,
  putuskanPermintaanKelas,
  daftarPermintaanIzin,
  putuskanPermintaanIzin,
  daftarLogAkses,
  daftarAudit,
  ambilKetentuanTerbaru,
  terbitkanKetentuan,
} from '../core/pengurus-client.js';
import { terbitkanDanUnggahSertifikat, unduhBlob } from './sertifikat-admin.js';

const $ = (id) => document.getElementById(id);
const NAMA_JENJANG = { sd: 'SD', smp: 'SMP', sma: 'SMA' };

/**
 * Pilihan jenjang untuk setiap dropdown di panel ini — mengikuti fase yang
 * sedang berjalan, bukan daftar mati.
 *
 * Membuat kelas atau santri SMP selagi SMP terkunci menghasilkan baris yang
 * kurikulumnya sengaja disembunyikan: guru membukanya dan menemukan layar
 * kosong, tanpa apa pun yang menjelaskan kenapa.
 *
 * SATU FUNGSI, dipakai dua dropdown. Versi pertama perubahan ini hanya
 * menambal salah satunya, dan yang tertinggal tidak terlihat sampai
 * dropdown-nya dibuka satu per satu.
 */
function pilihanJenjang() {
  return jenjangAktif().map((j) => ({ value: j, label: NAMA_JENJANG[j] }));
}

const TABS = [
  { key: 'ringkasan', label: 'Ringkasan' },
  { key: 'akun', label: 'Akun & Persetujuan' },
  { key: 'santri', label: 'Santri & Wali' },
  { key: 'guru', label: 'Guru' },
  { key: 'kelas', label: 'Kelas' },
  { key: 'infaq', label: 'Infaq' },
  { key: 'sertifikat', label: 'Sertifikat' },
  { key: 'laporan', label: 'Laporan' },
  { key: 'aktivitas', label: 'Aktivitas' },
];

const NAMA_PERAN = { pengajar: 'Pengajar', pengurus: 'Super Admin', superadmin: 'Super Admin' };

const STATE = {
  tab: 'ringkasan',
  subLayar: null, // null | 'santri-form' | 'santri-kelas-form' | 'kelas-form' | 'infaq-form' | 'sertifikat-form'
  kelasUntukRombongan: null,
  kelasList: [],
  kelasTerpilih: null,
  laporanBaris: [],
};

function kosongkan(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function buatEl(tag, kelas, teks) {
  const el = document.createElement(tag);
  if (kelas) el.className = kelas;
  if (teks !== undefined) el.textContent = teks;
  return el;
}

async function jalankan(aksi, pesanError = 'Terjadi kesalahan.') {
  try {
    await aksi();
  } catch (e) {
    console.error(e);
    showToast(e.message || pesanError);
  }
}

function isAdminLogin() {
  const sesi = bacaSesi();
  return !!(sesi && sesi.akun?.akun_jenis === 'staff' && ['pengurus', 'superadmin'].includes(sesi.akun?.staff_peran));
}

/*
 * Tab yang dibuka berikutnya. Diisi setelTabPanelBerikutnya() sebelum router
 * membuka panel — tombol "Verifikasi Infaq" di Dashboard Yayasan harus
 * mendarat di tab Infaq, bukan di Ringkasan lalu menyuruh pengurus mencari.
 */
let tabBerikutnya = null;

export function setelTabPanelBerikutnya(tab) {
  tabBerikutnya = TABS.some((t) => t.key === tab) ? tab : null;
}

/** Panggil sekali saat viewAdminPanel dibuka lewat router. */
export async function bukaPengurusPanel() {
  const root = $('viewAdminPanel');
  if (!root) return;
  if (!isAdminLogin()) {
    root.innerHTML = '';
    const pesan = pesanKosong('Panel ini khusus Super Admin yayasan. Masuk dengan akun yang sesuai untuk membukanya.');
    // Jarak tepi disamakan dengan kepala panel di render() (24px 32px) —
    // tanpa ini pesannya menempel ke garis sidebar.
    pesan.style.margin = '24px 32px';
    root.appendChild(pesan);
    return;
  }
  STATE.tab = tabBerikutnya || 'ringkasan';
  tabBerikutnya = null;
  STATE.subLayar = null;
  STATE.kelasUntukRombongan = null;
  await render();
}

function pesanKosong(teks) {
  const wrap = buatEl('div', 'studio-empty');
  wrap.textContent = teks;
  wrap.style.margin = '24px 0';
  return wrap;
}

async function render() {
  const root = $('viewAdminPanel');
  if (!root) return;
  kosongkan(root);

  const header = buatEl('div', 'studio-header-row');
  header.style.padding = '24px 32px 0';
  header.append(
    (() => {
      const d = document.createElement('div');
      d.appendChild(buatEl('h2', 'studio-h3', 'Panel Super Admin PERISA'));
      const sub = buatEl('p', null, 'Persetujuan akun, izin materi, kelas, santri, infaq, sertifikat, dan aktivitas.');
      sub.style.cssText = 'font-size:12px; color:var(--text-muted); margin-top:2px;';
      d.appendChild(sub);
      return d;
    })(),
  );
  root.appendChild(header);

  const tabsWrap = buatEl('div', 'studio-tabs');
  tabsWrap.style.margin = '18px 32px 0';
  TABS.forEach((t) => {
    const btn = buatEl('button', `studio-tab${STATE.tab === t.key ? ' studio-tab--active' : ''}`, t.label);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      STATE.tab = t.key;
      STATE.subLayar = null;
      STATE.kelasUntukRombongan = null;
      render();
    });
    tabsWrap.appendChild(btn);
  });
  root.appendChild(tabsWrap);
  // Di HP baris tab digulir menyamping; tanpa ini tab yang aktif (mis.
  // "Kelas" setelah menekan Aksi Cepat) berada di luar layar dan Umi tidak
  // tahu sedang di tab mana.
  const tabAktif = tabsWrap.querySelector('.studio-tab--active');
  if (tabAktif && tabsWrap.scrollWidth > tabsWrap.clientWidth) {
    const geser = tabAktif.getBoundingClientRect().left - tabsWrap.getBoundingClientRect().left;
    tabsWrap.scrollLeft += geser - (tabsWrap.clientWidth - tabAktif.offsetWidth) / 2;
  }

  const body = buatEl('div');
  body.style.padding = '20px 32px 32px';
  root.appendChild(body);

  const muat = {
    ringkasan: renderRingkasan, akun: renderAkun, santri: renderSantri, guru: renderGuru, kelas: renderKelas,
    infaq: renderInfaq, sertifikat: renderSertifikatTab, laporan: renderLaporan,
    aktivitas: renderAktivitas,
  };
  const fn = muat[STATE.tab];
  if (fn) await jalankan(() => fn(body));
}

/* ============================================================ RINGKASAN */

/**
 * Navigasi di DALAM panel: pindah tab (dan buka formulirnya) tanpa lewat
 * router. Lewat router, "buka tab Infaq" dari tab yang sama malah memuat ulang
 * seluruh panel dari tab Ringkasan.
 */
function keTab(tab, subLayar = null) {
  STATE.tab = tab;
  STATE.subLayar = subLayar;
  STATE.kelasUntukRombongan = null;
  render();
}

const NAV_PANEL = {
  panel: (tab) => keTab(tab),
  studio: (layar) => window.PrototypeApp?.bukaStudioDi?.(layar),
};

/** Pintasan ke pekerjaan yang paling sering dilakukan pengurus. */
const AKSI_CEPAT = [
  { ikon: 'ph-user-check', label: 'Setujui Akun Baru', tab: 'akun' },
  { ikon: 'ph-key', label: 'Konfirmasi Akses Guru', tab: 'guru' },
  { ikon: 'ph-user-plus', label: 'Daftarkan Wali & Santri', tab: 'santri', sub: 'santri-form' },
  { ikon: 'ph-chalkboard-teacher', label: 'Tambah Guru', tab: 'guru', sub: 'guru-form' },
  { ikon: 'ph-chalkboard', label: 'Atur Kelas', tab: 'kelas' },
  { ikon: 'ph-hand-coins', label: 'Catat & Verifikasi Infaq', tab: 'infaq' },
  { ikon: 'ph-certificate', label: 'Terbitkan Sertifikat', tab: 'sertifikat' },
  { ikon: 'ph-download-simple', label: 'Unduh Laporan Kelas', tab: 'laporan' },
];

function bagianAksiCepat() {
  const daftar = elemen('div', { kelas: 'pengurus-aksi' });
  AKSI_CEPAT.forEach((a) => {
    const tombol = elemen('button', { kelas: 'pengurus-aksi-btn', atribut: { type: 'button' } }, [ikon(a.ikon), a.label]);
    tombol.addEventListener('click', () => keTab(a.tab, a.sub || null));
    daftar.appendChild(tombol);
  });
  return elemen('section', { kelas: 'dy-bagian' }, [elemen('h3', { kelas: 'dy-h3', teks: 'Aksi Cepat' }), daftar]);
}

/**
 * Ringkasan memakai SATU pemanggilan data yang sama dengan Dashboard Yayasan
 * (ambilDashboardYayasan), jadi angka di kedua layar tidak pernah berbeda.
 * Dulu tab ini hanya empat angka mati; sekarang tiap angka membuka tab yang
 * mengurusnya, dan daftar "Perlu Perhatian" menunjuk langsung ke tempat
 * menyelesaikannya.
 */
async function renderRingkasan(body) {
  body.appendChild(pesanMemuat());
  let data = null;
  try {
    data = await ambilDashboardYayasan(jenjangAktif());
  } catch (e) {
    console.error('[pengurus-panel] ringkasan gagal dimuat:', e);
  }
  // Pengurus sudah pindah tab selagi data dimuat: jangan timpa tab barunya.
  if (STATE.tab !== 'ringkasan' || !body.isConnected) return;
  kosongkan(body);

  if (!data) {
    const gagal = pesanKosong('Ringkasan gagal dimuat. Periksa koneksi, lalu coba lagi.');
    const ulang = buatEl('button', 'studio-btn-secondary', 'Coba lagi');
    ulang.type = 'button';
    ulang.style.marginTop = '12px';
    ulang.addEventListener('click', () => render());
    gagal.appendChild(document.createElement('br'));
    gagal.appendChild(ulang);
    body.appendChild(gagal);
    return;
  }

  const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const segarkan = elemen('button', { kelas: 'studio-btn-secondary dy-segarkan', atribut: { type: 'button' } },
    [ikon('ph-arrows-clockwise'), ' Segarkan']);
  segarkan.addEventListener('click', () => render());
  body.appendChild(elemen('div', { kelas: 'pengurus-stempel' }, [
    elemen('span', { kelas: 'dy-stempel', teks: `Diperbarui pukul ${waktu}` }),
    segarkan,
  ]));

  body.append(
    bagianAksiCepat(),
    bagianPerhatian(data, NAV_PANEL),
    bagianRingkasan(data, NAV_PANEL),
    bagianPertemuan(data, NAV_PANEL),
  );
  if (data.galat.length) {
    body.appendChild(elemen('p', {
      kelas: 'dy-catatan',
      teks: `Sebagian data belum bisa dimuat (${data.galat.join(', ')}). Angka di bagian itu ditampilkan nol.`,
    }));
  }
}

function pesanMemuat() {
  const d = buatEl('div', 'studio-note', 'Memuat…');
  return d;
}

/* =============================================================== SANTRI */

async function renderSantri(body) {
  if (STATE.subLayar === 'santri-form') {
    renderFormSantri(body);
    return;
  }

  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Daftar Santri'));
  const btnBaru = buatEl('button', 'studio-btn-primary', '+ Daftarkan Wali & Santri Baru');
  btnBaru.type = 'button';
  btnBaru.addEventListener('click', () => {
    STATE.subLayar = 'santri-form';
    render();
  });
  rowHeader.appendChild(btnBaru);
  body.appendChild(rowHeader);

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const [daftar, kelasList, akunAktif] = await Promise.all([daftarSantriAdmin(), daftarKelas(), daftarAkun('aktif')]);
  body.removeChild(wrapMuat);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Belum ada santri terdaftar. Mulai dengan tombol "Daftarkan Wali & Santri Baru" di atas.'));
    return;
  }

  const waliList = akunAktif.filter((a) => a.jenis === 'wali').sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  body.appendChild(tabelSantri(daftar, kelasList, waliList));
}

/**
 * AUDIT DESAIN 5 September 2026 — dulu ini <table> tujuh kolom.
 *
 * Di lebar kerja ~560px (laptop 13", atau jendela terbagi dua) tabel itu
 * meluber 178px ke luar kartunya dan kolom "Infaq" serta "Aksi" ikut
 * terpotong — artinya tombol Hapus (hak penghapusan UU PDP) TIDAK BISA
 * DIKLIK sama sekali, tanpa isyarat apa pun bahwa ada yang tersembunyi.
 * Kolom tabel tidak bisa melipat; kartu bisa. Lihat blok "PANEL PENGURUS"
 * di js/ui/studio.css untuk aturan lipatnya.
 *
 * @param {Array} daftar @param {Array} kelasList dipakai isi dropdown kelas per kartu.
 * @param {Array} waliList akun wali aktif, untuk menghubungkan wali ke santri.
 */
function tabelSantri(daftar, kelasList, waliList) {
  const wrap = buatEl('div', 'pengurus-daftar');

  daftar.forEach((s) => {
    const kartu = buatEl('div', 'pengurus-kartu');

    /* --- Identitas --- */
    const identitas = buatEl('div', 'pengurus-identitas');
    identitas.appendChild(buatEl('div', 'pengurus-avatar', s.inisial || inisialDari(s.nama)));
    const teksId = document.createElement('div');
    teksId.style.minWidth = '0';
    const nama = buatEl('div', 'pengurus-nama', s.nama);
    nama.title = s.nama;
    const meta = buatEl('div', 'pengurus-meta', `Jenjang ${NAMA_JENJANG[s.jenjang] || s.jenjang}${s.nisn ? ` • NISN ${s.nisn}` : ''}`);
    teksId.append(nama, meta);
    identitas.appendChild(teksId);
    kartu.appendChild(identitas);

    /* --- Wali --- */
    const sekunder = buatEl('div', 'pengurus-sekunder');
    sekunder.appendChild(buatEl('div', 'pengurus-label-kecil', 'Wali'));
    const namaWali = buatEl('div', 'pengurus-nama', s.wali?.nama || '—');
    namaWali.style.fontSize = '12.5px';
    const teleponWali = buatEl('div', 'pengurus-meta', s.wali ? formatNomorWa(s.wali.nomor_wa) : '');
    if (s.wali) {
      namaWali.title = `${s.wali.nama} — ${formatNomorWa(s.wali.nomor_wa)}`;
    }
    sekunder.append(namaWali, teleponWali, tombolHubungkanWali(s, waliList));
    kartu.appendChild(sekunder);

    /* --- Kontrol: kelas, status, beasiswa, infaq, hapus --- */
    const kontrol = buatEl('div', 'pengurus-kontrol');

    const selectKelas = document.createElement('select');
    selectKelas.className = 'pengurus-select';
    selectKelas.title = 'Kelas santri';
    selectKelas.setAttribute('aria-label', 'Kelas santri');
    const optKosong = document.createElement('option');
    optKosong.value = '';
    optKosong.textContent = '— Belum ada kelas —';
    selectKelas.appendChild(optKosong);
    (kelasList || [])
      .filter((k) => k.jenjang === s.jenjang)
      .forEach((k) => {
        const opt = document.createElement('option');
        opt.value = k.id;
        opt.textContent = `${k.nama} (${k.tahun_ajaran})`;
        if (k.id === s.kelas_id) opt.selected = true;
        selectKelas.appendChild(opt);
      });
    selectKelas.addEventListener('change', () =>
      jalankan(async () => {
        // Tanggal berakhir milik kelas LAMA dikosongkan; kalau terbawa dan
        // sudah lewat, santri masuk kelas baru tetapi materinya tetap terkunci.
        await perbaruiSantri(s.id, { kelas_id: selectKelas.value || null, kelas_berlaku_sampai: null });
        showToast(`Kelas ${s.nama} diperbarui.`);
      }, 'Gagal memperbarui kelas.'),
    );
    kontrol.appendChild(selectKelas);

    kontrol.appendChild(
      toggleChip(s.status === 'aktif', 'Aktif', 'Nonaktif', async (jadiAktif) => {
        await perbaruiSantri(s.id, { status: jadiAktif ? 'aktif' : 'nonaktif' });
        showToast(`Status ${s.nama} diperbarui.`);
        render();
      }, 'Status santri — klik untuk mengubah'),
    );

    kontrol.appendChild(
      toggleChip(s.beasiswa, 'Beasiswa', 'Tanpa Beasiswa', async (jadiYa) => {
        await perbaruiSantri(s.id, { beasiswa: jadiYa });
        showToast(`Status beasiswa ${s.nama} diperbarui.`);
        render();
      }, 'Jalur beasiswa dhuafa — klik untuk mengubah'),
    );

    const chipInfaq = buatEl(
      'span',
      `studio-chip studio-chip--${s.infaq_aktif ? 'terbit' : 'draft'}`,
      s.infaq_aktif ? 'Infaq Aktif' : 'Infaq Belum Aktif',
    );
    kontrol.appendChild(chipInfaq);

    /* --- Atur ulang PIN wali ---
     * Satu-satunya jalan keluar ketika keluarga lupa PIN-nya: tidak ada
     * "lupa PIN" otomatis, karena tidak ada kanal untuk mengirimkannya
     * (itulah alasan OTP dilepas sejak awal). Pengurus menetapkan PIN baru
     * lalu menyampaikannya langsung ke wali.
     *
     * Menetapkan PIN baru sekaligus membuka kunci akun — wali yang salah
     * lima kali lalu menelepon pengurus tidak perlu menunggu 15 menit lagi
     * sesudah ditolong. */
    // Wali yang mendaftar dengan email tidak punya nomor WA, jadi tidak ber-PIN.
    if (s.wali?.id && s.wali.nomor_wa) {
      const btnPin = buatEl('button', 'studio-btn-text', 'Atur PIN');
      btnPin.type = 'button';
      btnPin.style.cssText = 'padding:6px 13px; font-size:11.5px;';
      btnPin.title = `Tetapkan PIN login baru untuk wali ${s.wali.nama}`;
      btnPin.addEventListener('click', () =>
        jalankan(async () => {
          const pinBaru = prompt(
            `PIN login baru untuk wali "${s.wali.nama}" (${formatNomorWa(s.wali.nomor_wa)}).\n\n` +
              '6–12 angka. Hindari angka berurutan atau berulang.\n' +
              'Sampaikan langsung ke wali, jangan lewat pesan yang bisa diteruskan.',
          );
          if (pinBaru === null) return; // pengurus membatalkan
          await aturPinAkun({ targetJenis: 'wali', targetId: s.wali.id, pinBaru: pinBaru.trim() });
          playTone(620, 'sine', 0.12, 0.08);
          showToast(`PIN wali ${s.wali.nama} berhasil diperbarui.`);
        }, 'Gagal memperbarui PIN wali.'),
      );
      kontrol.appendChild(btnPin);
    }

    const btnHapus = buatEl('button', 'studio-btn-danger', 'Hapus');
    btnHapus.type = 'button';
    // Diberi jarak dari tombol status/beasiswa di sebelahnya: tombol
    // permanen tidak boleh berdempetan dengan sakelar yang sering diklik.
    btnHapus.style.cssText = 'padding:6px 13px; font-size:11.5px; margin-left:16px;';
    btnHapus.title = 'Hak penghapusan (UU PDP) — hapus seluruh data belajar santri ini secara permanen.';
    btnHapus.addEventListener('click', () =>
      jalankan(async () => {
        if (
          !confirm(
            `Hapus PERMANEN seluruh data "${s.nama}" (XP, progres, lencana)? Tindakan ini tidak bisa dibatalkan. Pastikan ini memang permintaan wali (hak penghapusan data — UU PDP).`,
          )
        ) {
          return;
        }
        await hapusSantri(s.id);
        showToast(`Data ${s.nama} berhasil dihapus permanen.`);
        render();
      }, 'Gagal menghapus data santri.'),
    );
    kontrol.appendChild(btnHapus);

    kartu.appendChild(kontrol);
    wrap.appendChild(kartu);
  });

  return wrap;
}

/**
 * Hubungkan santri ke akun wali yang sudah ada (26 Des 2026).
 *
 * Wali yang mendaftar sendiri dengan email tidak punya nomor WA, sedangkan
 * formulir "Daftarkan Wali & Santri" mencari wali lewat nomor WA — jadi
 * anaknya tidak pernah bisa disambungkan ke akun itu.
 */
function tombolHubungkanWali(s, waliList) {
  const wadah = buatEl('div', 'pengurus-wali-aksi');
  const label = s.wali ? 'Ganti wali' : 'Hubungkan wali';
  const btn = buatEl('button', 'studio-btn-text', label);
  btn.type = 'button';
  btn.setAttribute('aria-label', `${label} ${s.nama}`);
  wadah.appendChild(btn);

  btn.addEventListener('click', () => {
    if (!waliList.length) {
      showToast('Belum ada akun wali yang aktif. Setujui dulu di tab Akun & Persetujuan.');
      return;
    }
    const pilih = document.createElement('select');
    pilih.className = 'pengurus-select';
    pilih.setAttribute('aria-label', `Akun wali untuk ${s.nama}`);
    [{ id: '', nama: '— Tanpa wali —' }, ...waliList].forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w.id;
      const kontak = w.email || formatNomorWa(w.nomor_wa);
      opt.textContent = kontak ? `${w.nama} (${kontak})` : w.nama;
      if (w.id === (s.wali?.id || '')) opt.selected = true;
      pilih.appendChild(opt);
    });
    const btnSimpan = buatEl('button', 'studio-btn-secondary', 'Simpan');
    btnSimpan.type = 'button';
    const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
    btnBatal.type = 'button';
    btnBatal.addEventListener('click', () => wadah.replaceChildren(btn));
    btnSimpan.addEventListener('click', () => jalankan(async () => {
      btnSimpan.disabled = true;
      try {
        await perbaruiSantri(s.id, { wali_id: pilih.value || null });
        const wali = waliList.find((w) => w.id === pilih.value);
        showToast(wali ? `${s.nama} terhubung ke ${wali.nama}.` : `Wali ${s.nama} dilepas.`);
        render();
      } finally {
        btnSimpan.disabled = false;
      }
    }, 'Gagal menghubungkan wali.'));
    wadah.replaceChildren(pilih, btnSimpan, btnBatal);
    pilih.focus();
  });
  return wadah;
}

/**
 * Sel tabel biasa. Masih dipakai tab LAPORAN — di sana <table> memang alat
 * yang tepat (empat kolom angka yang perlu disejajarkan untuk dibandingkan
 * antar-santri, dan terukur tidak meluber). Daftar santri/infaq TIDAK lagi
 * memakai ini; keduanya kartu sejak audit desain.
 */
function sel(teks) {
  const td = document.createElement('td');
  td.style.padding = '12px 10px';
  td.textContent = teks;
  return td;
}

/** "628123456789" -> "0812-3456-789" — audit: nomor mentah sulit dibaca & dicocokkan. */
function formatNomorWa(nomor) {
  if (!nomor) return '';
  const lokal = String(nomor).replace(/^62/, '0');
  return lokal.replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3');
}

function inisialDari(nama) {
  const bagian = String(nama || '').trim().split(/\s+/).filter(Boolean);
  if (!bagian.length) return '?';
  return bagian.slice(0, 2).map((b) => b[0].toUpperCase()).join('');
}

/** Chip yang bisa diklik untuk membalik nilai boolean — dipakai status & beasiswa. */
function toggleChip(nilaiSekarang, labelYa, labelTidak, onUbah, judul) {
  const chip = buatEl(
    'button',
    `studio-chip studio-chip--${nilaiSekarang ? 'terbit' : 'draft'} pengurus-chip-tombol pengurus-sakelar`,
    nilaiSekarang ? labelYa : labelTidak,
  );
  chip.type = 'button';
  // Sakelar, bukan label: tampil bergambar sakelar & dibacakan "ditekan /
  // tidak ditekan" oleh pembaca layar (audit kenyamanan 1 Des 2026).
  chip.setAttribute('aria-pressed', nilaiSekarang ? 'true' : 'false');
  if (judul) chip.title = judul;
  chip.addEventListener('click', () => jalankan(() => onUbah(!nilaiSekarang), 'Gagal memperbarui.'));
  return chip;
}

function renderFormSantri(body) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Daftarkan Wali & Santri Baru'));
  body.appendChild(rowHeader);

  const catatan = buatEl(
    'p',
    'studio-note',
    'Kalau nomor WhatsApp wali sudah pernah didaftarkan sebelumnya (mis. mendaftarkan anak kedua), sistem akan memakai akun wali yang sudah ada — tidak membuat duplikat.',
  );
  body.appendChild(catatan);

  const form = buatEl('div', 'studio-form');
  form.style.maxWidth = '520px';

  const fWaWali = fieldTeks('Nomor WhatsApp Wali', 'tel', '0812xxxxxxxx');
  const fNamaWali = fieldTeks('Nama Wali', 'text', 'Nama lengkap wali/orang tua');
  form.append(fWaWali.wrap, fNamaWali.wrap);

  /* PIN login keluarga (12 Sep 2026, menggantikan OTP WhatsApp).
     Ditaruh tepat di bawah nomor WA karena keduanya adalah SATU hal bagi
     pengurus: pasangan yang akan mereka sampaikan ke keluarga. */
  const fPin = fieldTeks('PIN Aktivasi (6–12 angka)', 'text', 'mis. 482913');
  fPin.input.inputMode = 'numeric';
  fPin.input.maxLength = 12;
  const bantuanPin = buatEl(
    'div',
    'studio-field-hint',
    'Dipakai wali SEKALI saja untuk mengaktifkan akunnya lewat "Punya akun lama? ' +
      'Aktifkan di sini", lalu ia masuk dengan email dan password. Sampaikan ' +
      'langsung ke wali, jangan lewat pesan yang bisa diteruskan. Untuk wali ' +
      'yang SUDAH terdaftar, kolom ini diabaikan.',
  );
  fPin.wrap.appendChild(bantuanPin);
  form.appendChild(fPin.wrap);

  const fNamaSantri = fieldTeks('Nama Santri', 'text', 'Nama lengkap santri');
  const fJenjang = fieldSelect('Jenjang', pilihanJenjang());
  const fNisn = fieldTeks('NISN (opsional)', 'text', 'Kosongkan bila belum ada');
  form.append(fNamaSantri.wrap, fJenjang.wrap, fNisn.wrap);

  // Fase 7 (UU PDP No. 27/2022): persetujuan eksplisit wajib SAAT WALI
  // BARU dibuat — Edge Function yang menegakkannya (lihat komentar di
  // sana), checkbox ini cuma pintu depan supaya staff tidak lupa
  // menanyakan ke wali dulu sebelum mencentangnya atas nama mereka.
  const fPersetujuan = buatEl('div', 'studio-field');
  const labelPersetujuan = document.createElement('label');
  labelPersetujuan.style.cssText = 'display:flex; align-items:flex-start; gap:8px; font-size:12.5px; color:var(--text-body); cursor:pointer;';
  const cbPersetujuan = document.createElement('input');
  cbPersetujuan.type = 'checkbox';
  cbPersetujuan.style.marginTop = '2px';
  const teksPersetujuan = document.createElement('span');
  teksPersetujuan.innerHTML =
    'Wali sudah diberi tahu dan menyetujui <a href="kebijakan-privasi.html" target="_blank" rel="noopener" style="color:var(--teal-primary); font-weight:700;">Kebijakan Privasi PERISA</a> mengenai pengolahan data anaknya. <em>(Wajib untuk wali baru; tidak ditanya ulang untuk anak kedua/ketiga.)</em>';
  labelPersetujuan.append(cbPersetujuan, teksPersetujuan);
  fPersetujuan.appendChild(labelPersetujuan);
  form.appendChild(fPersetujuan);

  const actions = buatEl('div', 'studio-form-actions');
  const btnSimpan = buatEl('button', 'studio-btn-primary', 'Daftarkan');
  btnSimpan.type = 'button';
  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => {
    STATE.subLayar = null;
    render();
  });
  actions.append(btnSimpan, btnBatal);
  form.appendChild(actions);
  body.appendChild(form);

  btnSimpan.addEventListener('click', () =>
    jalankan(async () => {
      if (!fWaWali.input.value.trim() || !fNamaWali.input.value.trim() || !fNamaSantri.input.value.trim()) {
        showToast('Nomor WA wali, nama wali, dan nama santri wajib diisi.');
        return;
      }
      if (!cbPersetujuan.checked) {
        showToast('Konfirmasi dulu bahwa wali sudah menyetujui Kebijakan Privasi.');
        return;
      }
      const hasil = await daftarkanWaliSantri({
        nomorWaWali: fWaWali.input.value,
        namaWali: fNamaWali.input.value,
        persetujuanData: true,
        pin: fPin.input.value.trim(),
        santri: [{ nama: fNamaSantri.input.value, jenjang: fJenjang.select.value, nisn: fNisn.input.value || undefined }],
      });
      playTone(620, 'sine', 0.12, 0.08);
      // AUDIT M9: pendaftaran sekarang satu transaksi, dan santri yang
      // SUDAH terdaftar untuk wali yang sama dilewati alih-alih dibuat
      // ulang. Perlu dikatakan apa adanya — pengurus yang mengulang
      // karena jaringan putus harus tahu bahwa anaknya tidak dobel,
      // bukan mengira pendaftarannya gagal.
      const anak = hasil.santri[0];
      showToast(
        anak?.sudahAda
          ? `${anak.nama} memang sudah terdaftar sebelumnya — tidak dibuat ulang.`
          : hasil.waliBaru
            ? `${anak.nama} berhasil didaftarkan dengan wali baru.`
            : `${anak.nama} berhasil ditambahkan ke akun wali yang sudah ada.`,
      );
      STATE.subLayar = null;
      render();
    }, 'Gagal mendaftarkan wali & santri.'),
  );
}

let nomorIsian = 0;
/** <label> yang tersambung ke isiannya, supaya labelnya bisa diketuk dan dibaca pembaca layar. */
function labelUntuk(isian, teks) {
  isian.id = isian.id || `panelIsian${++nomorIsian}`;
  const el = buatEl('label', 'studio-label', teks);
  el.htmlFor = isian.id;
  return el;
}

function fieldTeks(label, tipe, placeholder) {
  const wrap = buatEl('div', 'studio-field');
  const input = document.createElement('input');
  input.type = tipe;
  input.className = 'studio-input';
  input.placeholder = placeholder || '';
  wrap.append(labelUntuk(input, label), input);
  return { wrap, input };
}

function fieldSelect(label, opsi) {
  const wrap = buatEl('div', 'studio-field');
  const select = document.createElement('select');
  select.className = 'studio-input';
  opsi.forEach((o) => {
    const opt = document.createElement('option');
    opt.value = o.value;
    opt.textContent = o.label;
    select.appendChild(opt);
  });
  wrap.append(labelUntuk(select, label), select);
  return { wrap, select };
}

/* ================================================================= GURU */

/**
 * Daftar staff yayasan, dan satu-satunya tempat kategori guru bisa diubah
 * tanpa membuka terminal (Fase B2).
 *
 * 24 Okt 2026 — Super Admin MENDAFTARKAN GURU dari sini (keputusan
 * pemilik: dua Super Admin, tiga guru, wali diterbitkan Super Admin). Lewat
 * Edge Function daftarkan-guru yang menulis peran 'pengajar' secara mati —
 * formulir ini tidak punya pilihan peran sama sekali. Akun SUPER ADMIN
 * tetap hanya lewat `tools/daftarkan-akun-awal.js`: memberi wewenang penuh
 * atas data seluruh santri pantas dilakukan sadar-sadar, bukan lewat
 * formulir yang bisa terklik di sela pekerjaan lain.
 */
/* ===================================================== AKUN & PERSETUJUAN */
/*
 * 30 Nov 2026 — revisi kebutuhan Umi: setiap orang mendaftar sendiri dan
 * menunggu persetujuan. Di sini Super Admin melihat antrean pendaftaran dan
 * seluruh akun, lalu menyetujui, menolak, menangguhkan, menonaktifkan, atau
 * mengaktifkan kembali. Keputusan dijalankan Edge Function putuskan-akun —
 * tabel akun tidak bisa ditulis dari peramban.
 */

const NAMA_JENIS_AKUN = { superadmin: 'Super Admin', guru: 'Guru', santri: 'Santri', wali: 'Wali' };
const NAMA_STATUS_AKUN = {
  menunggu: 'Menunggu persetujuan', aktif: 'Aktif', ditolak: 'Ditolak',
  ditangguhkan: 'Ditangguhkan', nonaktif: 'Nonaktif',
};

/** Aksi yang tersedia per status — sama dengan _shared/akun.ts di server. */
const AKSI_PER_STATUS = {
  menunggu: [['setujui', 'Setujui', 'studio-btn-primary'], ['tolak', 'Tolak', 'studio-btn-text']],
  aktif: [['tangguhkan', 'Tangguhkan', 'studio-btn-secondary'], ['nonaktifkan', 'Nonaktifkan', 'studio-btn-text']],
  ditangguhkan: [['aktifkan', 'Aktifkan lagi', 'studio-btn-primary'], ['nonaktifkan', 'Nonaktifkan', 'studio-btn-text']],
  nonaktif: [['aktifkan', 'Aktifkan lagi', 'studio-btn-secondary']],
  ditolak: [['aktifkan', 'Setujui', 'studio-btn-secondary']],
};

const PERLU_ALASAN = new Set(['tolak', 'tangguhkan', 'nonaktifkan']);

function formatTanggalAkun(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (_) {
    return '';
  }
}

function barisAkun(a, idSaya) {
  const item = buatEl('div', 'studio-list-item');
  const main = buatEl('div', 'studio-list-item-main');
  main.appendChild(buatEl('div', 'studio-list-item-judul', a.nama));

  const meta = [
    NAMA_JENIS_AKUN[a.jenis] || a.jenis,
    a.jenis === 'santri' && a.catatan_daftar?.jenjang ? `Jenjang ${NAMA_JENJANG[a.catatan_daftar.jenjang] || a.catatan_daftar.jenjang}` : '',
    a.email || (a.nomor_wa ? `WA ${formatNomorWa(a.nomor_wa)} (belum aktivasi email)` : ''),
    `Daftar ${formatTanggalAkun(a.dibuat_at)}`,
  ].filter(Boolean).join(' • ');
  main.appendChild(buatEl('div', 'studio-list-item-meta', meta));

  const status = buatEl('div', 'studio-list-item-meta', NAMA_STATUS_AKUN[a.status] || a.status);
  status.style.fontWeight = '700';
  status.style.color = a.status === 'aktif' ? 'var(--teal-hover)' : a.status === 'menunggu' ? 'var(--emas-tua)' : 'var(--status-bahaya)';
  main.appendChild(status);
  if (a.alasan_status && a.status !== 'aktif') {
    main.appendChild(buatEl('div', 'studio-field-hint', `Alasan: ${a.alasan_status}`));
  }
  if (a.status === 'menunggu' && !a.setuju_ketentuan_versi) {
    main.appendChild(buatEl('div', 'studio-field-hint', 'Belum tercatat menyetujui ketentuan materi.'));
  }
  item.appendChild(main);

  const aksiWrap = buatEl('div', 'studio-list-item-aksi');
  if (a.jenis === 'superadmin' || a.id === idSaya) {
    aksiWrap.appendChild(buatEl('div', 'studio-field-hint',
      a.id === idSaya ? 'Akun Anda sendiri.' : 'Super Admin diatur pengembang.'));
  } else {
    (AKSI_PER_STATUS[a.status] || []).forEach(([aksi, label, kelas]) => {
      const tombol = buatEl('button', kelas, label);
      tombol.type = 'button';
      const putuskan = async (alasan) => {
        await putuskanAkun(a.id, aksi, alasan);
        playTone(620, 'sine', 0.1, 0.06);
        showToast(`${a.nama}: ${NAMA_STATUS_AKUN[aksiKeStatus(aksi)] || 'diperbarui'}.`);
        await render();
      };
      tombol.addEventListener('click', () => {
        if (PERLU_ALASAN.has(aksi)) {
          formAlasanDiBaris(aksiWrap, {
            judul: `Alasan ${label.toLowerCase()} (dibaca ${a.nama})`,
            tombol: label,
            minimal: 3,
            onKirim: putuskan,
          });
          return;
        }
        jalankan(async () => {
          tombol.disabled = true;
          try {
            await putuskan('');
          } finally {
            tombol.disabled = false;
          }
        }, 'Gagal memperbarui status akun.');
      });
      aksiWrap.appendChild(tombol);
    });
  }
  item.appendChild(aksiWrap);
  return item;
}

function aksiKeStatus(aksi) {
  return { setujui: 'aktif', aktifkan: 'aktif', tolak: 'ditolak', tangguhkan: 'ditangguhkan', nonaktifkan: 'nonaktif' }[aksi];
}

async function renderAkun(body) {
  const idSaya = bacaSesi()?.akun?.id;
  const filter = STATE.filterAkun || 'semua';

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const semua = await daftarAkun(null);
  body.removeChild(wrapMuat);

  const menunggu = semua.filter((a) => a.status === 'menunggu');

  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', `Menunggu persetujuan (${menunggu.length})`));
  body.appendChild(rowHeader);

  const ket = buatEl('div', 'studio-field-hint',
    'Orang yang mendaftar sendiri belum bisa membuka apa pun sampai disetujui. '
    + 'Guru yang disetujui masuk sebagai guru internal; ubah kategorinya di tab Guru bila perlu. '
    + 'Wali yang disetujui dihubungkan ke anaknya di tab Santri & Wali, tombol "Hubungkan wali".');
  ket.style.marginBottom = '12px';
  body.appendChild(ket);

  if (!menunggu.length) {
    body.appendChild(pesanKosong('Tidak ada pendaftaran yang menunggu.'));
  } else {
    const list = buatEl('div', 'studio-list');
    menunggu.forEach((a) => list.appendChild(barisAkun(a, idSaya)));
    body.appendChild(list);
  }

  const rowSemua = buatEl('div', 'studio-row-header');
  rowSemua.style.marginTop = '28px';
  rowSemua.appendChild(buatEl('h3', 'studio-h3', 'Semua akun'));
  body.appendChild(rowSemua);

  const chips = buatEl('div', 'studio-tabs');
  chips.style.marginBottom = '12px';
  [['semua', 'Semua'], ['aktif', 'Aktif'], ['ditangguhkan', 'Ditangguhkan'], ['nonaktif', 'Nonaktif'], ['ditolak', 'Ditolak']]
    .forEach(([kunci, label]) => {
      const n = kunci === 'semua' ? semua.filter((a) => a.status !== 'menunggu').length : semua.filter((a) => a.status === kunci).length;
      const btn = buatEl('button', `studio-tab${filter === kunci ? ' studio-tab--active' : ''}`, `${label} (${n})`);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        STATE.filterAkun = kunci;
        render();
      });
      chips.appendChild(btn);
    });
  body.appendChild(chips);

  const tersaring = semua.filter((a) => a.status !== 'menunggu' && (filter === 'semua' || a.status === filter));
  if (!tersaring.length) {
    body.appendChild(pesanKosong('Tidak ada akun dengan status ini.'));
  } else {
    const listSemua = buatEl('div', 'studio-list');
    tersaring.forEach((a) => listSemua.appendChild(barisAkun(a, idSaya)));
    body.appendChild(listSemua);
  }

  await bagianKetentuan(body, semua);
}

/**
 * Teks ketentuan materi (Tahap 3). Menerbitkan versi baru = semua pengguna
 * selain Super Admin wajib menyetujuinya lagi saat membuka aplikasi
 * (js/ui/gerbang-ketentuan.js). Versi lama tidak diubah — tetap jadi
 * catatan apa yang disetujui siapa.
 */
async function bagianKetentuan(body, semuaAkun) {
  const ket = await ambilKetentuanTerbaru();
  const judul = buatEl('h3', 'studio-h3', `Ketentuan penggunaan materi${ket ? ` (versi ${ket.versi})` : ''}`);
  judul.style.marginTop = '28px';
  body.appendChild(judul);

  const aktif = semuaAkun.filter((a) => a.status === 'aktif' && a.jenis !== 'superadmin');
  const sudah = ket ? aktif.filter((a) => (a.setuju_ketentuan_versi || 0) >= ket.versi).length : 0;
  body.appendChild(buatEl('div', 'studio-field-hint',
    `${sudah} dari ${aktif.length} akun aktif sudah menyetujui versi ini. Yang belum akan diminta menyetujui saat membuka aplikasi.`));

  const form = buatEl('div', 'studio-form');
  form.style.cssText = 'max-width:none; margin-top:12px;';
  const fJudul = fieldTeks('Judul', 'text', 'Ketentuan Penggunaan Materi PERISA Azhariyah');
  fJudul.input.value = ket?.judul || '';
  const wrapIsi = buatEl('div', 'studio-field');
  const isi = document.createElement('textarea');
  wrapIsi.appendChild(labelUntuk(isi, 'Isi ketentuan'));
  isi.className = 'studio-input';
  isi.rows = 10;
  isi.value = ket?.isi || '';
  wrapIsi.appendChild(isi);
  form.append(fJudul.wrap, wrapIsi);

  const actions = buatEl('div', 'studio-form-actions');
  const btn = buatEl('button', 'studio-btn-primary', 'Terbitkan Versi Baru');
  btn.type = 'button';
  actions.appendChild(btn);
  form.appendChild(actions);
  body.appendChild(form);

  btn.addEventListener('click', () => jalankan(async () => {
    if (ket && fJudul.input.value.trim() === ket.judul && isi.value.trim() === ket.isi.trim()) {
      showToast('Teksnya belum diubah.');
      return;
    }
    if (!window.confirm('Terbitkan sebagai versi baru? Semua guru, santri, dan wali wajib menyetujuinya lagi saat membuka aplikasi.')) return;
    btn.disabled = true;
    try {
      const versi = await terbitkanKetentuan(fJudul.input.value.trim(), isi.value.trim());
      showToast(`Ketentuan versi ${versi} terbit.`);
      render();
    } finally {
      btn.disabled = false;
    }
  }, 'Gagal menerbitkan ketentuan.'));
}

async function renderGuru(body) {
  if (STATE.subLayar === 'guru-form') {
    renderFormGuru(body);
    return;
  }
  if (STATE.subLayar === 'guru-izin' && STATE.guruIzin) {
    await renderIzinGuru(body, STATE.guruIzin);
    return;
  }

  await bagianPermintaanIzin(body);

  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.style.marginTop = '28px';
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Guru & Super Admin'));
  const btnTambah = buatEl('button', 'studio-btn-primary', '+ Daftarkan Guru');
  btnTambah.type = 'button';
  btnTambah.addEventListener('click', () => {
    STATE.subLayar = 'guru-form';
    render();
  });
  rowHeader.appendChild(btnTambah);
  body.appendChild(rowHeader);

  const ket = buatEl('div', 'studio-field-hint',
    'Guru internal direkrut yayasan dan memegang data santri kelas ampuannya. '
    + 'Guru mitra (mis. TPA Gorontalo) hanya memegang materi ajar — tidak melihat '
    + 'santri, absensi, maupun sertifikat, walau ditugaskan ke sebuah kelas.');
  ket.style.marginBottom = '16px';
  body.appendChild(ket);

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const daftar = await daftarStaff();
  body.removeChild(wrapMuat);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Belum ada staff terdaftar.'));
    return;
  }

  const list = buatEl('div', 'studio-list');
  daftar.forEach((s) => {
    const item = buatEl('div', 'studio-list-item');

    const main = buatEl('div', 'studio-list-item-main');
    main.appendChild(buatEl('div', 'studio-list-item-judul', s.nama));
    main.appendChild(buatEl('div', 'studio-list-item-meta',
      `${NAMA_PERAN[s.peran] || s.peran}${s.aktif ? '' : ' • NONAKTIF'}`));
    item.appendChild(main);

    if (s.peran !== 'pengajar') {
      // Pengurus membaca data santri lewat auth_is_admin(), bukan lewat
      // kelas ampuan — menandainya 'eksternal' tidak membatasi apa pun.
      // Menyembunyikan pilihannya lebih jujur daripada menyediakan tombol
      // yang hasilnya tidak sesuai namanya.
      item.appendChild(buatEl('div', 'studio-field-hint', 'Kategori tidak berlaku untuk peran ini.'));
      list.appendChild(item);
      return;
    }

    const aksi = buatEl('div', 'studio-list-item-aksi');
    const select = document.createElement('select');
    select.className = 'studio-input';
    select.style.minWidth = '190px';
    select.setAttribute('aria-label', `Kategori ${s.nama}`);
    [
      { value: 'internal', label: 'Internal — akses penuh' },
      { value: 'eksternal', label: 'Mitra — materi saja' },
    ].forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      if (o.value === s.kategori) opt.selected = true;
      select.appendChild(opt);
    });

    select.addEventListener('change', () =>
      jalankan(async () => {
        const sebelum = s.kategori;
        select.disabled = true;
        try {
          const hasil = await ubahKategoriGuru(s.id, select.value);
          s.kategori = hasil.staff?.kategori || select.value;
          showToast(s.kategori === 'eksternal'
            ? `${s.nama} jadi guru mitra — akses data santri dicabut.`
            : `${s.nama} jadi guru internal — akses data santri dibuka.`);
        } catch (e) {
          select.value = sebelum;
          throw e;
        } finally {
          select.disabled = false;
        }
      }, 'Gagal mengubah kategori guru.'),
    );

    aksi.appendChild(select);

    const btnIzin = buatEl('button', 'studio-btn-secondary', 'Izin Materi');
    btnIzin.type = 'button';
    btnIzin.addEventListener('click', () => {
      STATE.subLayar = 'guru-izin';
      STATE.guruIzin = s;
      render();
    });
    aksi.appendChild(btnIzin);

    item.appendChild(aksi);
    list.appendChild(item);
  });
  body.appendChild(list);
}

/* ============================================================ AKTIVITAS */

const NAMA_JENIS_MATERI = {
  dokumen: 'Dokumen PDF', pelajaran: 'Pelajaran', video: 'Video', ppt: 'Berkas PPT', ppt_embed: 'Tayang PPT',
};

const NAMA_AKSI_AUDIT = {
  akun_setujui: 'Menyetujui akun', akun_tolak: 'Menolak akun', akun_tangguhkan: 'Menangguhkan akun',
  akun_nonaktifkan: 'Menonaktifkan akun', akun_aktifkan: 'Mengaktifkan akun', daftar_akun: 'Mendaftar akun',
  izin_beri: 'Memberi izin materi', izin_cabut: 'Mencabut izin materi',
  permintaan_kelas_setujui: 'Menyetujui masuk kelas', permintaan_kelas_tolak: 'Menolak masuk kelas',
  permintaan_izin_setujui: 'Menyetujui akses materi guru', permintaan_izin_tolak: 'Menolak akses materi guru',
  ketentuan_setuju: 'Menyetujui ketentuan', ketentuan_terbit: 'Menerbitkan ketentuan baru',
};

function waktuLengkap(iso) {
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
}

/**
 * Siapa membuka materi apa, dan siapa memutuskan apa (Tahap 3).
 * Penyaring nama sengaja di klien: volumenya ratusan baris terakhir, dan
 * Umi biasanya mencari satu orang ("Ustaz X buka apa saja minggu ini?").
 */
async function renderAktivitas(body) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Pembukaan materi'));
  body.appendChild(rowHeader);
  const ket = buatEl('div', 'studio-field-hint',
    'Setiap kali dokumen PDF, pelajaran, video, atau PPT dibuka, tercatat di sini (300 terakhir).');
  ket.style.marginBottom = '12px';
  body.appendChild(ket);

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const [log, audit, akun] = await Promise.all([daftarLogAkses(), daftarAudit(), daftarAkun(null)]);
  body.removeChild(wrapMuat);
  const namaAkun = new Map(akun.map((a) => [a.id, a.nama]));

  const fCari = fieldTeks('Cari nama atau judul materi', 'search', 'mis. Ustazah Nadia, atau SD-01');
  const fJenis = fieldSelect('Jenis materi', [{ value: '', label: 'Semua jenis' }]
    .concat(Object.entries(NAMA_JENIS_MATERI).map(([value, label]) => ({ value, label }))));
  const saring = buatEl('div', 'studio-form');
  saring.style.cssText = 'max-width:none; display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px;';
  [fCari.wrap, fJenis.wrap].forEach((w) => { w.style.marginBottom = '0'; w.style.flex = '1 1 220px'; });
  saring.append(fCari.wrap, fJenis.wrap);
  body.appendChild(saring);

  const wadahLog = buatEl('div', 'studio-list');
  body.appendChild(wadahLog);

  const gambarLog = () => {
    kosongkan(wadahLog);
    const q = fCari.input.value.trim().toLowerCase();
    const j = fJenis.select.value;
    const baris = log.filter((r) => (!j || r.jenis_materi === j)
      && (!q || `${r.akun?.nama || ''} ${r.judul || ''}`.toLowerCase().includes(q)));
    if (!baris.length) {
      wadahLog.appendChild(pesanKosong(log.length ? 'Tidak ada yang cocok dengan penyaring.' : 'Belum ada materi yang dibuka.'));
      return;
    }
    baris.forEach((r) => {
      const item = buatEl('div', 'studio-list-item');
      const main = buatEl('div', 'studio-list-item-main');
      main.appendChild(buatEl('div', 'studio-list-item-judul', `${r.akun?.nama || 'Akun dihapus'} • ${r.judul || '-'}`));
      main.appendChild(buatEl('div', 'studio-list-item-meta', [
        NAMA_JENIS_MATERI[r.jenis_materi] || r.jenis_materi,
        NAMA_JENIS_AKUN[r.akun?.jenis] || r.akun?.jenis || '',
        waktuLengkap(r.dibuat_at),
      ].filter(Boolean).join(' • ')));
      item.appendChild(main);
      wadahLog.appendChild(item);
    });
  };
  fCari.input.addEventListener('input', gambarLog);
  fJenis.select.addEventListener('change', gambarLog);
  gambarLog();

  const judulAudit = buatEl('h3', 'studio-h3', 'Jejak tindakan');
  judulAudit.style.marginTop = '28px';
  body.appendChild(judulAudit);
  body.appendChild(buatEl('div', 'studio-field-hint',
    'Persetujuan akun, izin materi, permintaan kelas, dan perubahan data lain (200 terakhir).'));
  const listAudit = buatEl('div', 'studio-list');
  listAudit.style.marginTop = '12px';
  if (!audit.length) listAudit.appendChild(pesanKosong('Belum ada catatan.'));
  audit.forEach((a) => {
    const item = buatEl('div', 'studio-list-item');
    const main = buatEl('div', 'studio-list-item-main');
    const pelaku = a.actor_type === 'system' ? 'Sistem' : (namaAkun.get(a.actor_id) || a.actor_type);
    const sasaran = a.target_id ? (namaAkun.get(a.target_id) || a.detail?.nama || '') : '';
    main.appendChild(buatEl('div', 'studio-list-item-judul',
      `${pelaku} • ${NAMA_AKSI_AUDIT[a.aksi] || a.aksi.replace(/_/g, ' ')}${sasaran ? ` • ${sasaran}` : ''}`));
    main.appendChild(buatEl('div', 'studio-list-item-meta', waktuLengkap(a.created_at)));
    item.appendChild(main);
    listAudit.appendChild(item);
  });
  body.appendChild(listAudit);
}

/* ========================================================= IZIN MATERI GURU */

/**
 * Isian alasan DI DALAM baris, menggantikan window.prompt (1 Des 2026).
 * Tombol-tombol di `wadah` diganti sementara oleh kotak alasan + Kirim +
 * Batal; Batal mengembalikan tombol semula. Pop-up bawaan peramban dulu
 * menutupi barisnya sendiri — Umi tidak lagi melihat SIAPA yang ditolak
 * sambil menulis alasannya — dan di HP tampil sebagai kotak kecil kaku.
 *
 * @param {HTMLElement} wadah
 * @param {{judul:string, tombol:string, minimal?:number, onKirim:(alasan:string)=>Promise<void>}} opsi
 */
function formAlasanDiBaris(wadah, { judul, tombol, minimal = 0, onKirim }) {
  const asli = [...wadah.childNodes];
  const form = buatEl('div', 'panel-alasan');
  const label = buatEl('label', 'panel-alasan-label', judul);
  const isian = document.createElement('textarea');
  isian.className = 'studio-input';
  isian.rows = 2;
  isian.maxLength = 300;
  label.appendChild(isian);
  const baris = buatEl('div', 'panel-alasan-aksi');
  const btnKirim = buatEl('button', 'studio-btn-danger', tombol);
  btnKirim.type = 'button';
  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  baris.append(btnKirim, btnBatal);
  form.append(label, baris);

  btnBatal.addEventListener('click', () => wadah.replaceChildren(...asli));
  btnKirim.addEventListener('click', () => jalankan(async () => {
    const alasan = isian.value.trim();
    if (alasan.length < minimal) {
      showToast(`Tuliskan alasannya (minimal ${minimal} karakter).`);
      isian.focus();
      return;
    }
    btnKirim.disabled = true;
    try {
      await onKirim(alasan);
    } finally {
      btnKirim.disabled = false;
    }
  }, 'Gagal menyimpan.'));
  isian.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') wadah.replaceChildren(...asli);
  });

  wadah.replaceChildren(form);
  isian.focus();
}

/**
 * Pemilih tanggal berakhir opsional di samping tombol Setujui (1 Des 2026).
 * Dulu lewat window.prompt yang meminta Umi MENGETIK "TTTT-BB-HH" —
 * gampang salah, dan tidak ada kalender. Kosong = tanpa batas.
 */
function bidangTanggalBerakhir(label) {
  const wrap = buatEl('label', 'panel-tanggal');
  const input = document.createElement('input');
  input.type = 'date';
  input.className = 'studio-input';
  input.min = hariIniWib();
  wrap.append(document.createTextNode(label), input);
  return { wrap, nilai: () => input.value || null };
}

/** Antrean "guru minta akses materi" (Tahap 2b) — di atas daftar guru. */
async function bagianPermintaanIzin(body) {
  const daftar = await daftarPermintaanIzin('menunggu');
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', `Permintaan akses materi (${daftar.length})`));
  body.appendChild(rowHeader);
  const ket = buatEl('div', 'studio-field-hint',
    'Guru meminta akses ke modul tertentu dari Dashboard Guru. Menyetujui membuka modul itu untuk guru tersebut; '
    + 'izinnya tampil di "Izin Materi" dan bisa dicabut kapan saja.');
  ket.style.marginBottom = '12px';
  body.appendChild(ket);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Tidak ada permintaan akses yang menunggu.'));
    return;
  }
  const list = buatEl('div', 'studio-list');
  daftar.forEach((p) => {
    const item = buatEl('div', 'studio-list-item');
    const main = buatEl('div', 'studio-list-item-main');
    main.appendChild(buatEl('div', 'studio-list-item-judul',
      `${p.akun?.nama || 'Guru'} → ${p.modul ? `${NAMA_JENJANG[p.modul.jenjang]} ${p.modul.kode} — ${p.modul.judul}` : 'modul'}`));
    main.appendChild(buatEl('div', 'studio-list-item-meta', `Diminta ${formatTanggalPendek(p.dibuat_at)}`));
    if (p.pesan) main.appendChild(buatEl('div', 'studio-field-hint', `Pesan: ${p.pesan}`));
    item.appendChild(main);

    const aksi = buatEl('div', 'studio-list-item-aksi');
    const tanggal = bidangTanggalBerakhir('Berlaku sampai (opsional)');
    const btnSetuju = buatEl('button', 'studio-btn-primary', 'Setujui');
    btnSetuju.type = 'button';
    btnSetuju.addEventListener('click', () => jalankan(async () => {
      btnSetuju.disabled = true;
      await putuskanPermintaanIzin(p.id, 'setujui', tanggal.nilai());
      showToast(`Akses ${p.modul?.kode || 'modul'} dibuka untuk ${p.akun?.nama || 'guru'}.`);
      render();
    }, 'Gagal menyetujui permintaan.'));
    const btnTolak = buatEl('button', 'studio-btn-secondary', 'Tolak');
    btnTolak.type = 'button';
    btnTolak.addEventListener('click', () => formAlasanDiBaris(aksi, {
      judul: `Alasan penolakan (opsional, dibaca ${p.akun?.nama || 'gurunya'})`,
      tombol: 'Tolak',
      onKirim: async (alasan) => {
        await putuskanPermintaanIzin(p.id, 'tolak', null, alasan);
        showToast('Permintaan ditolak.');
        render();
      },
    }));
    aksi.append(tanggal.wrap, btnSetuju, btnTolak);
    item.appendChild(aksi);
    list.appendChild(item);
  });
  body.appendChild(list);
}

const NAMA_JENIS_IZIN = {
  akses_materi: 'Akses materi',
  publikasi: 'Publikasi',
};

function formatTanggalPendek(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function hariIniWib() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function izinMasihBerlaku(i) {
  return !i.dicabut_at && (!i.berlaku_sampai || i.berlaku_sampai >= hariIniWib());
}

function labelCakupan(i, modulPerId) {
  if (i.sasaran_tipe === 'semua') return 'Semua materi';
  if (i.sasaran_tipe === 'jenjang') return `Semua materi ${NAMA_JENJANG[i.sasaran_jenjang] || i.sasaran_jenjang}`;
  const m = modulPerId.get(i.sasaran_modul_id);
  return m ? `Modul ${NAMA_JENJANG[m.jenjang]} ${m.kode} — ${m.judul}` : 'Satu modul (sudah dihapus)';
}

/**
 * Izin satu guru (Tahap 2, 30 Nov 2026).
 *
 * Akses materi = boleh membuka & mengajarkan. Publikasi = boleh menyusun dan
 * menerbitkan di Studio Kurikulum (sekaligus membuka). Izin yang dicabut
 * TIDAK dihapus — tetap tampil di riwayat, supaya Umi bisa menjawab "sejak
 * kapan guru ini tidak boleh membuka modul itu?".
 */
async function renderIzinGuru(body, guru) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', `Izin Materi — ${guru.nama}`));
  const btnKembali = buatEl('button', 'studio-btn-text', '← Kembali ke daftar guru');
  btnKembali.type = 'button';
  btnKembali.addEventListener('click', () => {
    STATE.subLayar = null;
    STATE.guruIzin = null;
    render();
  });
  rowHeader.appendChild(btnKembali);
  body.appendChild(rowHeader);

  const ket = buatEl('div', 'studio-field-hint',
    'Akses materi: guru boleh membuka dan mengajarkan materinya. Publikasi: guru boleh menyusun, '
    + 'mengubah, dan menerbitkan materi di Studio Kurikulum. Guru tanpa izin tidak melihat materi apa pun. '
    + 'Izin yang dicabut berlaku seketika.');
  ket.style.marginBottom = '16px';
  body.appendChild(ket);

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const [daftar, modul] = await Promise.all([daftarIzinGuru(guru.id), daftarModulRingkas()]);
  body.removeChild(wrapMuat);
  const modulPerId = new Map(modul.map((m) => [m.id, m]));

  const aktif = daftar.filter(izinMasihBerlaku);
  const riwayat = daftar.filter((i) => !izinMasihBerlaku(i));

  body.appendChild(buatEl('h3', 'studio-h3', `Izin aktif (${aktif.length})`));
  if (!aktif.length) {
    body.appendChild(pesanKosong('Guru ini belum punya izin — ia tidak bisa membuka materi apa pun.'));
  } else {
    const list = buatEl('div', 'studio-list');
    aktif.forEach((i) => {
      const item = buatEl('div', 'studio-list-item');
      const main = buatEl('div', 'studio-list-item-main');
      main.appendChild(buatEl('div', 'studio-list-item-judul', `${NAMA_JENIS_IZIN[i.jenis]} • ${labelCakupan(i, modulPerId)}`));
      main.appendChild(buatEl('div', 'studio-list-item-meta', [
        `Diberikan ${formatTanggalPendek(i.diberikan_at)}`,
        i.berlaku_sampai ? `berlaku sampai ${formatTanggalPendek(i.berlaku_sampai)}` : 'tanpa batas waktu',
      ].join(' • ')));
      if (i.catatan) main.appendChild(buatEl('div', 'studio-field-hint', i.catatan));
      item.appendChild(main);

      const aksi = buatEl('div', 'studio-list-item-aksi');
      const btnCabut = buatEl('button', 'studio-btn-secondary', 'Cabut');
      btnCabut.type = 'button';
      btnCabut.addEventListener('click', () =>
        jalankan(async () => {
          if (!window.confirm(`Cabut izin "${NAMA_JENIS_IZIN[i.jenis]} • ${labelCakupan(i, modulPerId)}" dari ${guru.nama}? Berlaku seketika.`)) return;
          btnCabut.disabled = true;
          await cabutIzin(i.id);
          showToast('Izin dicabut.');
          render();
        }, 'Gagal mencabut izin.'),
      );
      aksi.appendChild(btnCabut);
      item.appendChild(aksi);
      list.appendChild(item);
    });
    body.appendChild(list);
  }

  // ---- formulir beri izin
  const form = buatEl('div', 'studio-form');
  form.style.marginTop = '24px';
  form.appendChild(buatEl('h3', 'studio-h3', 'Beri izin baru'));

  const fJenis = fieldSelect('Jenis izin', [
    { value: 'akses_materi', label: 'Akses materi — membuka & mengajarkan' },
    { value: 'publikasi', label: 'Publikasi — menyusun & menerbitkan' },
  ]);
  const fTipe = fieldSelect('Cakupan', [
    { value: 'modul', label: 'Satu modul' },
    { value: 'jenjang', label: 'Semua modul satu jenjang' },
    { value: 'semua', label: 'Semua materi' },
  ]);
  const fJenjang = fieldSelect('Jenjang', pilihanJenjang());
  const fModul = fieldSelect('Modul', modul.map((m) => ({
    value: m.id,
    label: `${NAMA_JENJANG[m.jenjang]} • ${m.kode} — ${m.judul}${m.status === 'terbit' ? '' : ` (${m.status})`}`,
  })));
  const fSampai = fieldTeks('Berlaku sampai (opsional)', 'date', '');
  fSampai.input.min = hariIniWib();
  fSampai.wrap.appendChild(buatEl('div', 'studio-field-hint', 'Kosongkan bila tanpa batas waktu.'));
  const fCatatan = fieldTeks('Catatan (opsional)', 'text', 'mis. pengganti Ustazah Afida semester ini');

  const aturTampil = () => {
    fJenjang.wrap.style.display = fTipe.select.value === 'jenjang' ? '' : 'none';
    fModul.wrap.style.display = fTipe.select.value === 'modul' ? '' : 'none';
  };
  fTipe.select.addEventListener('change', aturTampil);
  if (!modul.length) fTipe.select.value = 'jenjang';
  aturTampil();

  form.append(fJenis.wrap, fTipe.wrap, fJenjang.wrap, fModul.wrap, fSampai.wrap, fCatatan.wrap);

  const actions = buatEl('div', 'studio-form-actions');
  const btnBeri = buatEl('button', 'studio-btn-primary', 'Beri Izin');
  btnBeri.type = 'button';
  actions.appendChild(btnBeri);
  form.appendChild(actions);
  body.appendChild(form);

  btnBeri.addEventListener('click', () =>
    jalankan(async () => {
      if (fTipe.select.value === 'modul' && !fModul.select.value) {
        showToast('Pilih modulnya dulu.');
        return;
      }
      btnBeri.disabled = true;
      try {
        await beriIzin({
          akunId: guru.id,
          jenis: fJenis.select.value,
          tipe: fTipe.select.value,
          jenjang: fJenjang.select.value,
          modulId: fModul.select.value,
          sampai: fSampai.input.value || null,
          catatan: fCatatan.input.value.trim(),
        });
        playTone(620, 'sine', 0.12, 0.08);
        showToast(`Izin diberikan ke ${guru.nama}.`);
        render();
      } finally {
        btnBeri.disabled = false;
      }
    }, 'Gagal memberi izin.'),
  );

  if (riwayat.length) {
    const judul = buatEl('h3', 'studio-h3', `Riwayat (${riwayat.length})`);
    judul.style.marginTop = '28px';
    body.appendChild(judul);
    const list = buatEl('div', 'studio-list');
    riwayat.forEach((i) => {
      const item = buatEl('div', 'studio-list-item');
      const main = buatEl('div', 'studio-list-item-main');
      main.appendChild(buatEl('div', 'studio-list-item-judul', `${NAMA_JENIS_IZIN[i.jenis]} • ${labelCakupan(i, modulPerId)}`));
      main.appendChild(buatEl('div', 'studio-list-item-meta', i.dicabut_at
        ? `Dicabut ${formatTanggalPendek(i.dicabut_at)}`
        : `Berakhir ${formatTanggalPendek(i.berlaku_sampai)}`));
      item.appendChild(main);
      list.appendChild(item);
    });
    body.appendChild(list);
  }
}

function renderFormGuru(body) {
  const form = buatEl('div', 'studio-form');
  form.appendChild(buatEl('h3', 'studio-h3', 'Daftarkan Guru'));
  const ket = buatEl('div', 'studio-field-hint',
    'Akun yang dibuat di sini selalu berperan Pengajar. Akun Super Admin dibuat terpisah oleh pengembang.');
  ket.style.marginBottom = '14px';
  form.appendChild(ket);

  const fNama = fieldTeks('Nama Guru', 'text', 'mis. Ustazah Afida');
  const fWa = fieldTeks('Nomor WhatsApp', 'tel', '0812xxxxxxx');
  fWa.input.inputMode = 'tel';
  fWa.wrap.appendChild(buatEl('div', 'studio-field-hint', 'Dipakai guru sekali saja untuk mengaktifkan akunnya. Satu nomor hanya untuk satu akun.'));

  const fPin = fieldTeks('PIN Awal (6–12 angka)', 'text', 'mis. 482913');
  fPin.input.inputMode = 'numeric';
  fPin.input.maxLength = 12;
  fPin.input.autocomplete = 'off';
  fPin.wrap.appendChild(buatEl('div', 'studio-field-hint',
    'Sampaikan langsung ke guru, jangan lewat pesan yang bisa diteruskan. Guru mengaktifkan akunnya lewat "Punya akun lama? Aktifkan di sini", lalu masuk dengan email dan password.'));

  const fKategori = fieldSelect('Kategori', [
    { value: 'internal', label: 'Internal — kelas, santri, absensi & materi' },
    { value: 'eksternal', label: 'Mitra — materi ajar saja' },
  ]);

  form.append(fNama.wrap, fWa.wrap, fPin.wrap, fKategori.wrap);

  const actions = buatEl('div', 'studio-form-actions');
  const btnSimpan = buatEl('button', 'studio-btn-primary', 'Daftarkan Guru');
  btnSimpan.type = 'button';
  const btnBatal = buatEl('button', 'studio-btn-text', 'Batal');
  btnBatal.type = 'button';
  btnBatal.addEventListener('click', () => {
    STATE.subLayar = null;
    render();
  });
  actions.append(btnSimpan, btnBatal);
  form.appendChild(actions);
  body.appendChild(form);

  btnSimpan.addEventListener('click', () =>
    jalankan(async () => {
      if (!fNama.input.value.trim() || !fWa.input.value.trim() || !fPin.input.value.trim()) {
        showToast('Nama, nomor WhatsApp, dan PIN awal wajib diisi.');
        return;
      }
      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Mendaftarkan…';
      try {
        const hasil = await daftarkanGuru({
          nama: fNama.input.value,
          nomorWa: fWa.input.value,
          pin: fPin.input.value.trim(),
          kategori: fKategori.select.value,
        });
        playTone(620, 'sine', 0.12, 0.08);
        showToast(`${hasil.staff.nama} terdaftar sebagai guru. Tugaskan ke kelasnya di tab Kelas.`);
        STATE.subLayar = null;
        render();
      } finally {
        btnSimpan.disabled = false;
        btnSimpan.textContent = 'Daftarkan Guru';
      }
    }, 'Gagal mendaftarkan guru.'),
  );
}

/* ================================================================ KELAS */

async function renderKelas(body) {
  if (STATE.subLayar === 'santri-kelas-form' && STATE.kelasUntukRombongan) {
    renderFormSantriKelas(body);
    return;
  }
  if (STATE.subLayar === 'kelas-materi' && STATE.kelasMateri) {
    await renderMateriKelas(body, STATE.kelasMateri);
    return;
  }

  await bagianPermintaanKelas(body);

  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.style.marginTop = '28px';
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Kelas'));
  body.appendChild(rowHeader);

  const form = buatEl('div', 'studio-form');
  form.style.cssText = 'max-width:none; display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; margin-bottom:20px;';
  const fNama = fieldTeks('Nama Kelas', 'text', 'mis. SD-1A');
  const fJenjang = fieldSelect('Jenjang', pilihanJenjang());
  const fTahun = fieldTeks('Tahun Ajaran', 'text', '2026/2027');
  [fNama.wrap, fJenjang.wrap, fTahun.wrap].forEach((w) => (w.style.marginBottom = '0'));
  const btnBuat = buatEl('button', 'studio-btn-primary', '+ Buat Kelas');
  btnBuat.type = 'button';
  form.append(fNama.wrap, fJenjang.wrap, fTahun.wrap, btnBuat);
  body.appendChild(form);

  btnBuat.addEventListener('click', () =>
    jalankan(async () => {
      if (!fNama.input.value.trim() || !fTahun.input.value.trim()) {
        showToast('Nama kelas dan tahun ajaran wajib diisi.');
        return;
      }
      await buatKelas({ nama: fNama.input.value.trim(), jenjang: fJenjang.select.value, tahunAjaran: fTahun.input.value.trim() });
      showToast('Kelas berhasil dibuat.');
      render();
    }, 'Gagal membuat kelas.'),
  );

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const [daftar, staff] = await Promise.all([daftarKelas(), daftarStaff()]);
  body.removeChild(wrapMuat);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Belum ada kelas dibuat.'));
    return;
  }

  const pengajar = staff.filter((s) => s.peran === 'pengajar' && s.aktif);

  const list = buatEl('div', 'studio-list');
  daftar.forEach((k) => {
    const item = buatEl('div', 'studio-list-item');
    const main = buatEl('div', 'studio-list-item-main');
    main.appendChild(buatEl('div', 'studio-list-item-judul', k.nama));
    main.appendChild(buatEl('div', 'studio-list-item-meta', `Jenjang ${NAMA_JENJANG[k.jenjang]} • Tahun Ajaran ${k.tahun_ajaran}`));
    item.appendChild(main);

    item.appendChild(pilihPengajar(k, pengajar));
    item.appendChild(saklarTerbuka(k));

    const btnMateri = buatEl('button', 'studio-btn-secondary', 'Materi Kelas');
    btnMateri.type = 'button';
    btnMateri.addEventListener('click', () => {
      STATE.subLayar = 'kelas-materi';
      STATE.kelasMateri = k;
      render();
    });
    item.appendChild(btnMateri);

    const btnIsi = buatEl('button', 'studio-btn-secondary', '+ Daftarkan Santri');
    btnIsi.type = 'button';
    btnIsi.addEventListener('click', () => {
      STATE.subLayar = 'santri-kelas-form';
      STATE.kelasUntukRombongan = k;
      render();
    });
    item.appendChild(btnIsi);

    list.appendChild(item);
  });
  body.appendChild(list);
}

/* -------------------------------------- PERMINTAAN & MATERI KELAS (Tahap 2) */

/** Kelas terbuka = tampil di daftar "Minta masuk kelas" santri/wali sejenjang. */
function saklarTerbuka(kelas) {
  const label = buatEl('label', 'studio-field-hint');
  label.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:pointer;';
  const cek = document.createElement('input');
  cek.type = 'checkbox';
  cek.checked = !!kelas.terbuka;
  label.append(cek, document.createTextNode('Terima permintaan masuk'));
  cek.addEventListener('change', () =>
    jalankan(async () => {
      cek.disabled = true;
      try {
        await aturKelasTerbuka(kelas.id, cek.checked);
        kelas.terbuka = cek.checked;
        showToast(cek.checked
          ? `${kelas.nama} terbuka: santri ${NAMA_JENJANG[kelas.jenjang]} bisa meminta masuk.`
          : `${kelas.nama} ditutup untuk permintaan baru.`);
      } catch (e) {
        cek.checked = !cek.checked;
        throw e;
      } finally {
        cek.disabled = false;
      }
    }, 'Gagal mengubah kelas.'),
  );
  return label;
}

async function bagianPermintaanKelas(body) {
  const daftar = await daftarPermintaanKelas('menunggu');
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', `Permintaan masuk kelas (${daftar.length})`));
  body.appendChild(rowHeader);

  const ket = buatEl('div', 'studio-field-hint',
    'Santri (atau walinya) meminta masuk ke kelas yang terbuka. Menyetujui memindahkan santri ke kelas itu; '
    + 'materinya terbuka selama keanggotaan berlaku.');
  ket.style.marginBottom = '12px';
  body.appendChild(ket);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Tidak ada permintaan yang menunggu.'));
    return;
  }

  const list = buatEl('div', 'studio-list');
  daftar.forEach((p) => {
    const item = buatEl('div', 'studio-list-item');
    const main = buatEl('div', 'studio-list-item-main');
    main.appendChild(buatEl('div', 'studio-list-item-judul', `${p.santri?.nama || 'Santri'} → ${p.kelas?.nama || 'Kelas'}`));
    main.appendChild(buatEl('div', 'studio-list-item-meta', [
      `Jenjang ${NAMA_JENJANG[p.santri?.jenjang] || '-'}`,
      p.santri?.kelas_id ? 'sudah punya kelas lain (akan dipindah)' : 'belum punya kelas',
      `diminta ${formatTanggalPendek(p.dibuat_at)}`,
    ].join(' • ')));
    item.appendChild(main);

    const aksi = buatEl('div', 'studio-list-item-aksi');
    const tanggal = bidangTanggalBerakhir('Anggota sampai (opsional)');
    const btnSetuju = buatEl('button', 'studio-btn-primary', 'Setujui');
    btnSetuju.type = 'button';
    btnSetuju.addEventListener('click', () =>
      jalankan(async () => {
        btnSetuju.disabled = true;
        await putuskanPermintaanKelas(p.id, 'setujui', tanggal.nilai());
        showToast(`${p.santri?.nama || 'Santri'} masuk ${p.kelas?.nama || 'kelas'}.`);
        render();
      }, 'Gagal menyetujui permintaan.'),
    );
    const btnTolak = buatEl('button', 'studio-btn-secondary', 'Tolak');
    btnTolak.type = 'button';
    btnTolak.addEventListener('click', () => formAlasanDiBaris(aksi, {
      judul: `Alasan penolakan (opsional, dibaca ${p.santri?.nama || 'santri'} & walinya)`,
      tombol: 'Tolak',
      onKirim: async (alasan) => {
        await putuskanPermintaanKelas(p.id, 'tolak', null, alasan);
        showToast('Permintaan ditolak.');
        render();
      },
    }));
    aksi.append(tanggal.wrap, btnSetuju, btnTolak);
    item.appendChild(aksi);
    list.appendChild(item);
  });
  body.appendChild(list);
}

/**
 * Modul yang dipelajari satu kelas. Hanya modul sejenjang yang ditawarkan;
 * santri tetap hanya melihat yang berstatus terbit, jadi menghubungkan
 * modul draf aman — ia muncul begitu diterbitkan.
 */
async function renderMateriKelas(body, kelas) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', `Materi Kelas — ${kelas.nama}`));
  const btnKembali = buatEl('button', 'studio-btn-text', '← Kembali ke daftar kelas');
  btnKembali.type = 'button';
  btnKembali.addEventListener('click', () => {
    STATE.subLayar = null;
    STATE.kelasMateri = null;
    render();
  });
  rowHeader.appendChild(btnKembali);
  body.appendChild(rowHeader);

  const ket = buatEl('div', 'studio-field-hint',
    'Centang modul yang dipelajari kelas ini. Santri di kelas ini hanya melihat modul yang dicentang '
    + 'dan sudah terbit. Perubahan tersimpan seketika.');
  ket.style.marginBottom = '16px';
  body.appendChild(ket);

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const [semuaModul, terhubung] = await Promise.all([daftarModulRingkas(), daftarMateriKelas(kelas.id)]);
  body.removeChild(wrapMuat);

  const modul = semuaModul.filter((m) => m.jenjang === kelas.jenjang);
  if (!modul.length) {
    body.appendChild(pesanKosong(`Belum ada modul ${NAMA_JENJANG[kelas.jenjang]}. Susun dulu di Studio Kurikulum.`));
    return;
  }

  const tercentang = new Set(terhubung);
  const list = buatEl('div', 'studio-list');
  modul.forEach((m) => {
    const item = buatEl('label', 'studio-list-item');
    item.style.cursor = 'pointer';
    const cek = document.createElement('input');
    cek.type = 'checkbox';
    cek.checked = tercentang.has(m.id);
    cek.setAttribute('aria-label', `${m.kode} ${m.judul}`);
    const main = buatEl('div', 'studio-list-item-main');
    main.appendChild(buatEl('div', 'studio-list-item-judul', `${m.kode} — ${m.judul}`));
    main.appendChild(buatEl('div', 'studio-list-item-meta',
      `Tahap ${m.tahap} • ${m.status === 'terbit' ? 'Terbit' : `Belum terbit (${m.status})`}`));
    item.append(cek, main);
    cek.addEventListener('change', () =>
      jalankan(async () => {
        cek.disabled = true;
        try {
          await aturMateriKelas(kelas.id, m.id, cek.checked);
          showToast(cek.checked ? `${m.kode} ditambahkan ke ${kelas.nama}.` : `${m.kode} dilepas dari ${kelas.nama}.`);
        } catch (e) {
          cek.checked = !cek.checked;
          throw e;
        } finally {
          cek.disabled = false;
        }
      }, 'Gagal mengubah materi kelas.'),
    );
    list.appendChild(item);
  });
  body.appendChild(list);
}

/**
 * Pemilih pengajar untuk satu kelas.
 *
 * KATEGORI DITULIS DI LABELNYA, dan guru mitra yang terpilih diberi
 * peringatan. Menugaskan guru eksternal ke sebuah kelas TIDAK membuatnya
 * melihat kelas itu — auth_kelas_diampu() mengembalikan kosong untuk mereka
 * (migrasi 20260913000003). Tanpa peringatan ini, pengurus menugaskan,
 * melihat tersimpan, lalu ditelepon gurunya yang layarnya kosong; dugaan
 * pertamanya pasti "aplikasinya rusak", dan ia akan menugaskan ulang
 * berkali-kali. Batas yang disengaja harus terbaca sebagai disengaja.
 */
function pilihPengajar(kelas, pengajar) {
  const wrap = buatEl('div', 'studio-list-item-aksi');

  const select = document.createElement('select');
  select.className = 'studio-input';
  select.style.minWidth = '210px';
  select.setAttribute('aria-label', `Pengajar untuk ${kelas.nama}`);

  const kosong = document.createElement('option');
  kosong.value = '';
  kosong.textContent = '— Belum ditugaskan —';
  select.appendChild(kosong);

  pengajar.forEach((g) => {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.nama}${g.kategori === 'eksternal' ? ' (mitra)' : ''}`;
    if (g.id === kelas.pengajar_id) opt.selected = true;
    select.appendChild(opt);
  });
  wrap.appendChild(select);

  const catatan = buatEl('div', 'studio-field-hint', '');
  wrap.appendChild(catatan);

  const perbaruiCatatan = () => {
    const g = pengajar.find((x) => x.id === select.value);
    catatan.textContent = g && g.kategori === 'eksternal'
      ? 'Guru mitra hanya memegang materi — kelas ini tidak akan tampil di dashboard-nya.'
      : '';
  };
  perbaruiCatatan();

  select.addEventListener('change', () =>
    jalankan(async () => {
      const sebelum = kelas.pengajar_id;
      select.disabled = true;
      try {
        await tugaskanPengajarKelas(kelas.id, select.value);
        kelas.pengajar_id = select.value || null;
        perbaruiCatatan();
        const g = pengajar.find((x) => x.id === select.value);
        showToast(g ? `${kelas.nama} diampu ${g.nama}.` : `Pengajar ${kelas.nama} dilepas.`);
      } catch (e) {
        // Kembalikan pilihannya ke keadaan sebenarnya. Select yang tetap
        // menampilkan nama guru baru setelah penyimpanan gagal adalah
        // kebohongan yang baru ketahuan berminggu-minggu kemudian.
        select.value = sebelum || '';
        perbaruiCatatan();
        throw e;
      } finally {
        select.disabled = false;
      }
    }, 'Gagal menugaskan pengajar.'),
  );

  return wrap;
}

/**
 * Isi daftar hadir satu kelas sekaligus — satu nama per baris.
 *
 * SATU KOTAK TEKS, bukan formulir per anak. Pengurus menyalin daftar yang
 * sudah ada (dari buku absen, pesan WhatsApp, atau spreadsheet); memaksanya
 * menekan "+ tambah baris" dua puluh lima kali adalah cara tercepat membuat
 * daftar hadir tidak pernah selesai diisi.
 *
 * Santri di sini sengaja TANPA WALI. Akun wali belum dipakai di fase ini,
 * dan membuat 25 baris wali kosong hanya untuk memenuhi kolom wajib berarti
 * 25 baris sampah yang tidak bisa dibedakan dari wali sungguhan yang datanya
 * belum lengkap (lihat migrasi 20260913000002_santri_tanpa_wali.sql).
 */
function renderFormSantriKelas(body) {
  const k = STATE.kelasUntukRombongan;

  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', `Daftarkan Santri — ${k.nama}`));
  const kembali = buatEl('button', 'studio-btn-text', '← Kembali ke Kelas');
  kembali.type = 'button';
  kembali.addEventListener('click', () => {
    STATE.subLayar = null;
    STATE.kelasUntukRombongan = null;
    render();
  });
  rowHeader.appendChild(kembali);
  body.appendChild(rowHeader);

  const form = buatEl('div', 'studio-form');

  const field = buatEl('div', 'studio-field');
  const area = document.createElement('textarea');
  field.appendChild(labelUntuk(area, 'Nama santri — satu nama per baris'));
  area.className = 'studio-input';
  area.rows = 10;
  area.placeholder = 'Aisyah Zahra\nMuhammad Fauzan\nKhadijah Salma';
  field.appendChild(area);
  field.appendChild(buatEl('div', 'studio-field-hint',
    `Jenjang mengikuti kelasnya (${NAMA_JENJANG[k.jenjang]}), tidak perlu diisi. `
    + 'Nama yang sudah ada di kelas ini dilewati, bukan didaftarkan dua kali. '
    + 'Wali bisa disambungkan nanti saat kelas online dibuka.'));
  form.appendChild(field);

  const aksi = buatEl('div', 'studio-form-actions');
  const simpan = buatEl('button', 'studio-btn-primary', 'Daftarkan ke Kelas');
  simpan.type = 'button';
  simpan.addEventListener('click', () =>
    jalankan(async () => {
      // \r?\n: daftar yang ditempel dari Excel atau Notepad di Windows
      // datang dengan CRLF, dan \r yang tertinggal akan ikut tersimpan
      // sebagai bagian dari nama anak.
      const nama = area.value
        .split(/\r?\n/)
        .map((b) => b.trim())
        .filter(Boolean);

      if (!nama.length) {
        showToast('Isi dulu minimal satu nama santri.');
        return;
      }

      simpan.disabled = true;
      simpan.textContent = 'Mendaftarkan…';
      try {
        const hasil = await daftarkanSantriKelas(k.id, nama.map((n) => ({ nama: n })));
        const baru = (hasil.santri || []).filter((x) => !x.sudah_ada).length;
        const lama = (hasil.santri || []).length - baru;
        // Dilaporkan apa adanya, termasuk yang dilewati — pengurus yang
        // menempelkan daftar dua kali berhak tahu mana yang benar-benar baru.
        showToast(
          lama
            ? `${baru} santri didaftarkan, ${lama} sudah ada sebelumnya.`
            : `${baru} santri berhasil didaftarkan.`,
        );
        STATE.subLayar = null;
        STATE.kelasUntukRombongan = null;
        render();
      } finally {
        simpan.disabled = false;
        simpan.textContent = 'Daftarkan ke Kelas';
      }
    }, 'Gagal mendaftarkan santri.'),
  );
  aksi.appendChild(simpan);
  form.appendChild(aksi);
  body.appendChild(form);
}

/* ================================================================ INFAQ */

async function renderInfaq(body) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Infaq'));
  body.appendChild(rowHeader);

  const form = buatEl('div', 'studio-form');
  form.style.cssText = 'max-width:none; display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; margin-bottom:20px;';
  const fWaWali = fieldTeks('Nomor WhatsApp Wali', 'tel', '0812xxxxxxxx');
  const fJumlah = fieldTeks('Jumlah (Rp)', 'number', '100000');
  const fKeterangan = fieldTeks('Keterangan (opsional)', 'text', 'mis. Infaq bulan September');
  [fWaWali.wrap, fJumlah.wrap, fKeterangan.wrap].forEach((w) => (w.style.marginBottom = '0'));
  const btnCatat = buatEl('button', 'studio-btn-primary', '+ Catat Infaq');
  btnCatat.type = 'button';
  form.append(fWaWali.wrap, fJumlah.wrap, fKeterangan.wrap, btnCatat);
  body.appendChild(form);

  btnCatat.addEventListener('click', () =>
    jalankan(async () => {
      const jumlah = Number(fJumlah.input.value);
      if (!fWaWali.input.value.trim() || !jumlah || jumlah <= 0) {
        showToast('Nomor WA wali dan jumlah (lebih dari 0) wajib diisi.');
        return;
      }
      const waliId = await cariWaliIdLewatNomor(fWaWali.input.value);
      if (!waliId) {
        showToast('Nomor WhatsApp wali tidak ditemukan. Daftarkan wali lewat tab Santri & Wali terlebih dahulu.');
        return;
      }
      await catatInfaq({ waliId, jumlah, keterangan: fKeterangan.input.value.trim() });
      showToast('Infaq berhasil dicatat (status: menunggu verifikasi).');
      render();
    }, 'Gagal mencatat infaq.'),
  );

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const daftar = await daftarInfaq();
  body.removeChild(wrapMuat);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Belum ada catatan infaq.'));
    return;
  }

  // AUDIT DESAIN 5 Sep 2026: dulu <table> lima kolom, dan kolom "Aksi"
  // terpotong di laptop sempit — tombol Verifikasi (fungsi INTI tab ini)
  // tidak bisa diklik sama sekali. Sekarang kartu, sama seperti daftar santri.
  const wrap = buatEl('div', 'pengurus-daftar');

  daftar.forEach((i) => {
    const kartu = buatEl('div', 'pengurus-kartu');

    const identitas = buatEl('div', 'pengurus-identitas');
    identitas.appendChild(buatEl('div', 'pengurus-avatar', inisialDari(i.wali?.nama || '?')));
    const teksId = document.createElement('div');
    teksId.style.minWidth = '0';
    const namaWali = buatEl('div', 'pengurus-nama', i.wali?.nama || '—');
    namaWali.title = i.wali?.nama || '';
    teksId.append(namaWali, buatEl('div', 'pengurus-meta', i.wali ? formatNomorWa(i.wali.nomor_wa) : ''));
    identitas.appendChild(teksId);
    kartu.appendChild(identitas);

    const sekunder = buatEl('div', 'pengurus-sekunder');
    const jumlah = buatEl('div', 'pengurus-nama', `Rp ${Number(i.jumlah).toLocaleString('id-ID')}`);
    jumlah.style.fontSize = '14px';
    const ket = buatEl(
      'div',
      'pengurus-meta',
      `${i.keterangan || 'Tanpa keterangan'} • ${new Date(i.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}`,
    );
    ket.title = i.keterangan || '';
    sekunder.append(jumlah, ket);
    kartu.appendChild(sekunder);

    const kontrol = buatEl('div', 'pengurus-kontrol');
    kontrol.appendChild(
      buatEl(
        'span',
        `studio-chip studio-chip--${i.status === 'terverifikasi' ? 'terbit' : 'ditinjau'}`,
        i.status === 'terverifikasi' ? 'Terverifikasi' : 'Menunggu Verifikasi',
      ),
    );

    if (i.status === 'pending') {
      const btn = buatEl('button', 'studio-btn-secondary', 'Verifikasi');
      btn.type = 'button';
      btn.style.cssText = 'padding:6px 14px; font-size:11.5px;';
      btn.title = 'Tandai infaq ini sudah benar-benar diterima yayasan';
      btn.addEventListener('click', () =>
        jalankan(async () => {
          await verifikasiInfaq(i.id);
          showToast('Infaq diverifikasi.');
          render();
        }, 'Gagal memverifikasi infaq.'),
      );
      kontrol.appendChild(btn);
    }

    kartu.appendChild(kontrol);
    wrap.appendChild(kartu);
  });

  body.appendChild(wrap);
}

/* =========================================================== SERTIFIKAT */

/**
 * Isi <select> santri, dikelompokkan per kelas (<optgroup>) dan urut nama.
 * Satu kelas ~25 anak, satu yayasan beberapa kelas — daftar datar ratusan
 * nama tanpa kelompok membuat dua "Ahmad" di kelas berbeda tak bisa
 * dibedakan. NISN ikut di label kalau ada, untuk nama kembar di kelas yang
 * sama.
 */
function isiPilihanSantri(select, santri) {
  const perKelas = new Map();
  santri.forEach((x) => {
    const kunci = x.kelas?.nama || 'Belum ditempatkan di kelas';
    if (!perKelas.has(kunci)) perKelas.set(kunci, []);
    perKelas.get(kunci).push(x);
  });
  [...perKelas.keys()].sort((a, b) => a.localeCompare(b, 'id')).forEach((namaKelas) => {
    const grup = document.createElement('optgroup');
    grup.label = namaKelas;
    perKelas.get(namaKelas)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
      .forEach((x) => {
        const opt = document.createElement('option');
        opt.value = x.id;
        opt.textContent = x.nisn ? `${x.nama} (NISN ${x.nisn})` : x.nama;
        grup.appendChild(opt);
      });
    select.appendChild(grup);
  });
}

async function renderSertifikatTab(body) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Sertifikat'));
  body.appendChild(rowHeader);

  // 24 Sep 2026 — santri DIPILIH, bukan dicari lewat nomor WA wali + nama
  // yang diketik persis. Sejak Fase B1 santri didaftarkan per kelas TANPA
  // wali, jadi formulir lama tidak bisa menerbitkan sertifikat untuk
  // sebagian besar santri sama sekali — padahal Edge Function
  // terbitkan-sertifikat sejak awal hanya butuh santri_id.
  const santriAktif = (await daftarSantriAdmin()).filter((x) => x.status === 'aktif');

  const form = buatEl('div', 'studio-form');
  form.style.cssText = 'max-width:none; display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; margin-bottom:20px;';
  const fSantri = fieldSelect('Santri', [{ value: '', label: santriAktif.length ? 'Pilih santri…' : 'Belum ada santri aktif' }]);
  isiPilihanSantri(fSantri.select, santriAktif);
  fSantri.wrap.style.minWidth = '260px';
  const fJudul = fieldTeks('Judul Sertifikat', 'text', 'mis. Kelulusan Buku 1');
  // 12 level, satu per buku (rapat 12 Sep: berjenjang seperti IELTS).
  // Boleh dikosongkan — sertifikat kelulusan yang bukan bagian dari 12 buku
  // tetap ada tempatnya, dan memaksa level di situ akan membuat pengurus
  // mengarang angka supaya formulirnya mau jalan.
  const fLevel = fieldSelect('Level', [
    { value: '', label: 'Tanpa level' },
    ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Level ${i + 1}` })),
  ]);
  [fSantri.wrap, fJudul.wrap, fLevel.wrap].forEach((w) => (w.style.marginBottom = '0'));
  const btnTerbit = buatEl('button', 'studio-btn-primary', 'Terbitkan');
  btnTerbit.type = 'button';
  form.append(fSantri.wrap, fJudul.wrap, fLevel.wrap, btnTerbit);
  body.appendChild(form);

  const catatan = buatEl('p', 'studio-note',
    'Sertifikat dirangkai jadi PDF di peramban Anda dan diunggah otomatis — proses beberapa detik, jangan tutup halaman. '
    + 'Kelulusan level ditentukan guru dari buku latihan cetak; platform mencatat keputusan itu, tidak menghitungnya sendiri.');
  body.appendChild(catatan);

  btnTerbit.addEventListener('click', () =>
    jalankan(async () => {
      const santriId = fSantri.select.value;
      if (!santriId || !fJudul.input.value.trim()) {
        showToast('Pilih santri dan isi judul sertifikat.');
        return;
      }
      btnTerbit.disabled = true;
      btnTerbit.textContent = 'Merangkai PDF…';
      try {
        const hasil = await terbitkanDanUnggahSertifikat({
          santriId,
          judul: fJudul.input.value.trim(),
          level: fLevel.select.value ? Number(fLevel.select.value) : undefined,
        });
        playTone(660, 'sine', 0.14, 0.08);
        showToast(`Sertifikat ${hasil.nomorSeri} berhasil diterbitkan.`);
        unduhBlob(hasil.blob, hasil.namaBerkas);
        render();
      } finally {
        btnTerbit.disabled = false;
        btnTerbit.textContent = 'Terbitkan';
      }
    }, 'Gagal menerbitkan sertifikat.'),
  );

  const wrapMuat = pesanMemuat();
  body.appendChild(wrapMuat);
  const daftar = await daftarSertifikat();
  body.removeChild(wrapMuat);

  if (!daftar.length) {
    body.appendChild(pesanKosong('Belum ada sertifikat diterbitkan.'));
    return;
  }

  const list = buatEl('div', 'studio-list');
  daftar.forEach((c) => {
    const item = buatEl('div', 'studio-list-item');
    const main = buatEl('div', 'studio-list-item-main');
    main.appendChild(buatEl('div', 'studio-list-item-judul',
      `${c.santri?.nama || '—'} — ${c.level ? `Level ${c.level}: ` : ''}${c.judul}`));
    const tanggal = new Date(c.diterbitkan_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    main.appendChild(buatEl('div', 'studio-list-item-meta', `Nomor Seri ${c.nomor_seri} • Diterbitkan ${tanggal}`));
    item.appendChild(main);

    if (c.pdf_url) {
      const link = document.createElement('a');
      link.href = c.pdf_url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.className = 'studio-btn-icon';
      link.title = 'Buka PDF';
      link.innerHTML = '<i class="ph ph-file-pdf"></i>';
      item.appendChild(link);
    }
    const linkVerif = document.createElement('a');
    linkVerif.href = `verifikasi.html?kode=${encodeURIComponent(c.kode_verifikasi)}`;
    linkVerif.target = '_blank';
    linkVerif.rel = 'noopener';
    linkVerif.className = 'studio-btn-icon';
    linkVerif.title = 'Buka halaman verifikasi';
    linkVerif.innerHTML = '<i class="ph ph-qr-code"></i>';
    item.appendChild(linkVerif);

    list.appendChild(item);
  });
  body.appendChild(list);
}

/* ============================================================== LAPORAN */

async function renderLaporan(body) {
  const rowHeader = buatEl('div', 'studio-row-header');
  rowHeader.appendChild(buatEl('h3', 'studio-h3', 'Laporan Kehadiran & Progres per Kelas'));
  body.appendChild(rowHeader);

  if (!STATE.kelasList.length) {
    STATE.kelasList = await daftarKelas();
  }
  if (!STATE.kelasList.length) {
    body.appendChild(pesanKosong('Belum ada kelas dibuat — buat kelas dulu di tab Kelas.'));
    return;
  }

  const pemilih = buatEl('div', 'studio-form');
  // flex-wrap:wrap seperti tiga baris sejenis di tab lain. Tanpa itu, di
  // layar 375px tombol "Ekspor CSV" terdorong 5px keluar layar dan tidak
  // bisa disentuh sama sekali — dan karena gaya ini inline, media query
  // di studio.css tidak bisa menolongnya (audit 14 Sep 2026).
  pemilih.style.cssText = 'max-width:none; display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; margin-bottom:20px;';
  const fKelas = fieldSelect(
    'Pilih Kelas',
    STATE.kelasList.map((k) => ({ value: k.id, label: `${k.nama} (${NAMA_JENJANG[k.jenjang]})` })),
  );
  fKelas.wrap.style.marginBottom = '0';
  fKelas.wrap.style.minWidth = '260px';
  const btnEkspor = buatEl('button', 'studio-btn-secondary', '⬇ Ekspor CSV');
  btnEkspor.type = 'button';
  pemilih.append(fKelas.wrap, btnEkspor);
  body.appendChild(pemilih);

  const hasilWrap = document.createElement('div');
  body.appendChild(hasilWrap);

  // Kolom XP & pelajaran selesai hanya berarti kalau santri memakai
  // aplikasinya sendiri. Selama kelas online dikunci (fase guru-first),
  // keduanya selalu nol — ditampilkan hanya akan terbaca "tidak ada yang
  // belajar". Kolomnya kembali sendiri begitu kunci 'kelas-online' dibuka.
  const tampilkanXp = !fiturTerkunci('kelas-online');
  const KOLOM = [
    { judul: 'Nama', nilai: (b) => b.nama },
    { judul: 'NISN', nilai: (b) => b.nisn },
    { judul: 'Hadir', nilai: (b) => b.hadir },
    { judul: 'Izin', nilai: (b) => b.izin },
    { judul: 'Sakit', nilai: (b) => b.sakit },
    { judul: 'Alfa', nilai: (b) => b.alfa },
    { judul: '% Hadir', nilai: (b) => (b.persenHadir === null ? '-' : `${b.persenHadir}%`) },
    ...(tampilkanXp
      ? [
        { judul: 'Total XP', nilai: (b) => b.totalXp },
        { judul: 'Pelajaran Selesai', nilai: (b) => b.pelajaranSelesai },
      ]
      : []),
  ];

  async function muatLaporan() {
    kosongkan(hasilWrap);
    hasilWrap.appendChild(pesanMemuat());
    const laporan = await laporanProgresKelas(fKelas.select.value);
    STATE.laporanBaris = laporan.baris;
    kosongkan(hasilWrap);

    if (laporan.galat) {
      hasilWrap.appendChild(pesanKosong(laporan.galat));
      return;
    }
    if (!laporan.baris.length) {
      hasilWrap.appendChild(pesanKosong('Belum ada santri aktif di kelas ini.'));
      return;
    }

    const ringkas = laporan.jumlahPertemuan
      ? `${laporan.jumlahPertemuan} pertemuan tercatat • terakhir ${new Date(`${laporan.pertemuanTerakhir}T00:00:00`)
        .toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`
      : 'Belum ada pertemuan dicatat untuk kelas ini. Guru mencatatnya lewat Dashboard Guru → Catat Pertemuan.';
    const catatanRingkas = buatEl('p', 'studio-note', ringkas);
    catatanRingkas.style.marginBottom = '12px';
    hasilWrap.appendChild(catatanRingkas);

    const wrap = document.createElement('div');
    wrap.style.cssText = 'background:#FFFFFF; border:1px solid var(--border-color); border-radius:var(--radius-lg); overflow-x:auto; padding:6px;';
    const table = document.createElement('table');
    table.style.cssText = 'width:100%; border-collapse:collapse; font-size:12.5px; text-align:left;';
    const thead = document.createElement('thead');
    const trKepala = document.createElement('tr');
    trKepala.style.cssText = 'border-bottom:1px solid var(--border-color); color:var(--text-muted);';
    KOLOM.forEach((k) => {
      const th = buatEl('th', null, k.judul);
      th.style.padding = '10px';
      th.style.whiteSpace = 'nowrap';
      trKepala.appendChild(th);
    });
    thead.appendChild(trKepala);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    laporan.baris.forEach((b) => {
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid var(--border-subtle)';
      KOLOM.forEach((k) => tr.appendChild(sel(String(k.nilai(b)))));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    hasilWrap.appendChild(wrap);
  }

  fKelas.select.addEventListener('change', () => jalankan(muatLaporan, 'Gagal memuat laporan.'));
  btnEkspor.addEventListener('click', () => {
    if (!STATE.laporanBaris.length) {
      showToast('Belum ada data untuk diekspor.');
      return;
    }
    const csv = buatCsv(
      KOLOM.map((k) => k.judul),
      STATE.laporanBaris.map((b) => KOLOM.map((k) => k.nilai(b))),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const namaKelas = STATE.kelasList.find((k) => k.id === fKelas.select.value)?.nama || 'kelas';
    unduhBlob(blob, `laporan-${namaKelas}.csv`);
  });

  await jalankan(muatLaporan, 'Gagal memuat laporan.');
}
