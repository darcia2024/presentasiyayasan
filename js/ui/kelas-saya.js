/**
 * PERISA AZHARIYAH — Halaman "Kelas Saya" (Tahap 2, 30 Nov 2026).
 *
 * Materi tidak lagi terbuka untuk semua santri: santri belajar modul yang
 * dihubungkan ke KELASNYA, dan masuk kelas lewat permintaan yang disetujui
 * Super Admin. Halaman ini satu-satunya tempat santri (atau walinya, atas
 * nama anaknya) melihat kelasnya, meminta masuk, dan melihat jawabannya.
 *
 * Dibangun dengan elemen()/textContent — nama kelas & catatan penolakan
 * diketik manusia, tidak pernah ditempel ke innerHTML.
 */

import { bacaSesi } from '../core/supabase-client.js';
import { showToast, playTone } from '../core/feedback.js';
import { elemen, ikon, kosongkan } from '../core/html.js';
import {
  muatSantriDanKelas,
  daftarKelasTerbuka,
  daftarPermintaanSaya,
  mintaMasukKelas,
  batalkanPermintaan,
} from '../core/kelas-client.js';

const NAMA_JENJANG = { sd: 'SD', smp: 'SMP', sma: 'SMA' };
let giliran = 0;

function tanggal(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function hariIni() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function kartu(anak) {
  return elemen('section', { kelas: 'studio-form', gaya: 'max-width:none; margin-bottom:18px;' }, anak);
}

function petunjuk(teks) {
  return elemen('div', { kelas: 'studio-field-hint', teks });
}

/** Panggil saat rute kelas-saya dibuka. */
export async function bukaKelasSaya() {
  const root = document.getElementById('kelasSayaBody');
  if (!root) return;
  const saya = ++giliran;
  kosongkan(root);

  root.appendChild(elemen('div', { kelas: 'studio-header-row', gaya: 'padding:24px 32px 0;' }, [
    elemen('div', {}, [
      elemen('h2', { kelas: 'studio-h3', teks: 'Kelas Saya' }),
      elemen('p', {
        gaya: 'font-size:12px; color:var(--text-muted); margin-top:2px;',
        teks: 'Materi terbuka lewat kelas. Minta masuk ke kelas yang sesuai; Super Admin yayasan yang menyetujui.',
      }),
    ]),
  ]));

  const body = elemen('div', { gaya: 'padding:20px 32px 32px;' });
  root.appendChild(body);

  const sesi = bacaSesi();
  const santriSesi = Array.isArray(sesi?.santri) ? sesi.santri : [];
  if (!sesi || !['santri', 'wali'].includes(sesi.akun?.akun_jenis)) {
    body.appendChild(petunjuk('Halaman ini untuk santri dan wali.'));
    return;
  }
  if (!santriSesi.length) {
    body.appendChild(petunjuk('Belum ada data santri di akun ini. Hubungi pengurus yayasan.'));
    return;
  }

  body.appendChild(elemen('div', { kelas: 'studio-note', teks: 'Memuat…' }));

  let santri;
  let kelasTerbuka;
  let permintaan;
  try {
    [santri, kelasTerbuka, permintaan] = await Promise.all([
      muatSantriDanKelas(santriSesi.map((s) => s.id)),
      daftarKelasTerbuka(),
      daftarPermintaanSaya(),
    ]);
  } catch (e) {
    if (saya !== giliran) return;
    kosongkan(body);
    body.appendChild(petunjuk(e.message || 'Gagal memuat data kelas.'));
    return;
  }
  if (saya !== giliran) return;
  kosongkan(body);

  santri.forEach((s) => body.appendChild(kartuSantri(s, kelasTerbuka, permintaan, santri.length > 1)));
}

function kartuSantri(s, kelasTerbuka, permintaan, tampilkanNama) {
  const isi = [];
  if (tampilkanNama) isi.push(elemen('h3', { kelas: 'studio-h3', teks: s.nama }));

  // ---- kelas sekarang
  const kedaluwarsa = s.kelas_berlaku_sampai && s.kelas_berlaku_sampai < hariIni();
  if (s.kelas_id && s.kelas && !kedaluwarsa) {
    isi.push(elemen('div', { kelas: 'studio-list-item' }, [
      ikon('ph-chalkboard'),
      elemen('div', { kelas: 'studio-list-item-main' }, [
        elemen('div', { kelas: 'studio-list-item-judul', teks: s.kelas.nama }),
        elemen('div', {
          kelas: 'studio-list-item-meta',
          teks: [
            `Jenjang ${NAMA_JENJANG[s.jenjang] || s.jenjang}`,
            s.kelas.tahun_ajaran ? `Tahun ajaran ${s.kelas.tahun_ajaran}` : '',
            s.kelas_berlaku_sampai ? `berlaku sampai ${tanggal(s.kelas_berlaku_sampai)}` : '',
          ].filter(Boolean).join(' • '),
        }),
      ]),
    ]));
    const btnBelajar = elemen('button', { kelas: 'studio-btn-primary', teks: 'Buka Materi', atribut: { type: 'button' } });
    btnBelajar.addEventListener('click', () => window.PrototypeApp?.switchMainView?.('kurikulum'));
    isi.push(elemen('div', { kelas: 'studio-form-actions' }, [btnBelajar]));
  } else {
    isi.push(petunjuk(kedaluwarsa
      ? `Keanggotaan kelas ${s.kelas?.nama || ''} sudah berakhir ${tanggal(s.kelas_berlaku_sampai)}. Minta masuk lagi di bawah.`
      : 'Belum masuk kelas mana pun, jadi materi belum terbuka. Minta masuk ke kelas di bawah.'));
  }

  // ---- permintaan
  const milikSantri = permintaan.filter((p) => p.santri_id === s.id);
  const menunggu = milikSantri.find((p) => p.status === 'menunggu');
  const terakhirDiputus = milikSantri.find((p) => p.status !== 'menunggu');

  if (menunggu) {
    const btnBatal = elemen('button', { kelas: 'studio-btn-secondary', teks: 'Batalkan', atribut: { type: 'button' } });
    btnBatal.addEventListener('click', async () => {
      btnBatal.disabled = true;
      try {
        await batalkanPermintaan(menunggu.id);
        showToast('Permintaan dibatalkan.');
        bukaKelasSaya();
      } catch (e) {
        showToast(e.message);
        btnBatal.disabled = false;
      }
    });
    isi.push(elemen('div', { kelas: 'studio-list-item', gaya: 'margin-top:12px;' }, [
      ikon('ph-hourglass-medium'),
      elemen('div', { kelas: 'studio-list-item-main' }, [
        elemen('div', { kelas: 'studio-list-item-judul', teks: `Menunggu persetujuan: ${menunggu.kelas?.nama || 'kelas'}` }),
        elemen('div', { kelas: 'studio-list-item-meta', teks: `Diminta ${tanggal(menunggu.dibuat_at)}` }),
      ]),
      elemen('div', { kelas: 'studio-list-item-aksi' }, [btnBatal]),
    ]));
  } else if (terakhirDiputus && terakhirDiputus.status === 'ditolak') {
    isi.push(petunjuk(`Permintaan ke ${terakhirDiputus.kelas?.nama || 'kelas'} tidak disetujui`
      + `${terakhirDiputus.catatan ? `: "${terakhirDiputus.catatan}"` : '.'}`));
  }

  // ---- kelas terbuka
  const punyaKelas = !!(s.kelas_id && s.kelas && !kedaluwarsa);
  const pilihan = kelasTerbuka.filter((k) => k.jenjang === s.jenjang && k.id !== s.kelas_id);
  // Santri yang sudah berkelas hanya diberi tahu soal kelas lain bila memang ada.
  if (!menunggu && (!punyaKelas || pilihan.length)) {
    isi.push(elemen('h3', {
      kelas: 'studio-h3',
      gaya: 'margin-top:18px;',
      teks: punyaKelas ? 'Pindah ke kelas lain' : 'Kelas yang menerima santri baru',
    }));
    if (!pilihan.length) {
      isi.push(petunjuk(`Belum ada kelas ${NAMA_JENJANG[s.jenjang] || ''} yang dibuka. Tanyakan ke pengurus yayasan.`));
    } else {
      const list = elemen('div', { kelas: 'studio-list' });
      pilihan.forEach((k) => {
        const btn = elemen('button', { kelas: 'studio-btn-primary', teks: 'Minta Masuk', atribut: { type: 'button' } });
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await mintaMasukKelas(s.id, k.id);
            playTone(620, 'sine', 0.12, 0.08);
            showToast(`Permintaan masuk ${k.nama} terkirim. Tunggu persetujuan Super Admin.`);
            bukaKelasSaya();
          } catch (e) {
            showToast(e.message);
            btn.disabled = false;
          }
        });
        list.appendChild(elemen('div', { kelas: 'studio-list-item' }, [
          elemen('div', { kelas: 'studio-list-item-main' }, [
            elemen('div', { kelas: 'studio-list-item-judul', teks: k.nama }),
            elemen('div', {
              kelas: 'studio-list-item-meta',
              teks: [`Jenjang ${NAMA_JENJANG[k.jenjang]}`, k.tahun_ajaran ? `Tahun ajaran ${k.tahun_ajaran}` : ''].filter(Boolean).join(' • '),
            }),
            ...(k.deskripsi ? [petunjuk(k.deskripsi)] : []),
          ]),
          elemen('div', { kelas: 'studio-list-item-aksi' }, [btn]),
        ]));
      });
      isi.push(list);
    }
  }

  return kartu(isi);
}
