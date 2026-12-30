/**
 * PERISA AZHARIYAH — Petualangan Kata (permainan.html)
 *
 * Permainan kosakata untuk dimainkan anak SETELAH belajar: sepuluh mode
 * sendiri + satu lomba sekelas, tokoh kartun orisinal, kata diambil dari mufrodat pelajaran yang sudah
 * terbit. Berkas ini hanya kerangka: gerbang masuk, menu, pemilihan sumber
 * kata, layar hasil, dan simpanan. Aturan main ada di logika.js; tiap mode
 * ada di mode-*.js.
 *
 * GURU SEBAGAI OPERATOR (akun staff). Permainan ditampilkan ke sekelas: tiap
 * soal milik satu anak, bergiliran menurut daftar kelas; anak menjawab dari
 * tempatnya dan guru yang menekan. Poin masuk ke anak itu, sedangkan bintang
 * dan ingatan kata milik kelas (disimpan atas akun guru).
 *
 * SATU PERANGKAT, BANYAK ANAK (akun santri dan wali). Selain pemilik akun, nama anak lain bisa
 * ditambahkan; masing-masing punya poin, bintang, dan ingatan kata sendiri
 * (aturan poin di skor.js). Nama itu juga tidak pernah dikirim ke server.
 *
 * BINTANG DISIMPAN DI PERANGKAT INI SAJA. Penilaian terjadi di peramban, jadi
 * server tidak punya dasar memercayainya — XP kuis sengaja dihitung server
 * (js/core/kuis-client.js) dan permainan ini tidak menyentuhnya. Layar
 * menyebutkan hal itu supaya orang tua tidak mengira bintang masuk rapor.
 */

import { bacaSesi } from '../core/supabase-client.js';
import { SUPABASE_TERKONFIGURASI } from '../config.js';
import { playTone } from '../core/feedback.js';
import { putarMufrodat } from '../core/speech.js';
import { jenjangAktif } from '../ui/fase.js';
import { daftarPelajaranGame, muatKata, FOLDER_SUARA } from './kosakata.js';
import { MODE, KARAKTER, bersihkanSimpanan, catatHasil, totalBintang } from './logika.js';
import { elemen, gambarBintang, konfeti, mainkan } from './umum.js';
import { daftarKelasSaya, daftarSantriKelas } from '../core/guru-client.js';
import { buatPoin, buatPoinKelas, hitungNaik, masuk, masukLayar } from './gerak.js';
import { bacaAnggota, bersihkanPemain, giliranBerikut, hapusPemain, peringkat, tambahBanyak } from './skor.js';
import { NAMA_TOKOH } from './gambar-tokoh.js';
import { kartun } from './kartun.js';
import { musik } from './musik.js';
import { bersihkanIngatan, catatIngatan, hariKe, jumlahHafal, pilihKata } from './ingatan.js';
import { mulaiLatihan } from './mode-latihan.js';
import { mulaiBalon } from './mode-balon.js';
import { mulaiHilang } from './mode-hilang.js';
import { mulaiDengar } from './mode-dengar.js';
import { mulaiPasangan } from './mode-pasangan.js';
import { mulaiSusun, jumlahKataSusun, MINIMAL_SUSUN } from './mode-susun.js';
import { mulaiHujan } from './mode-hujan.js';
import { mulaiSambung } from './mode-sambung.js';
import { mulaiAcak } from './mode-acak.js';
import { mulaiKalimat } from './mode-kalimat.js';
import { mulaiLomba } from './mode-lomba.js';

const KUNCI_SIMPAN = 'perisa.permainan.v1';
const KUNCI_SUARA = 'perisa.permainan.suara';
const KUNCI_PEMAIN = 'perisa.permainan.pemain';

const INFO_MODE = {
  latihan: {
    judul: 'Latihan Hari Ini',
    mulai: mulaiLatihan,
  },
  sambung: {
    judul: 'Sambung Kata',
    gambar: 'sambung',
    teks: 'Tarik garis dari kata Arab ke gambar atau artinya.',
    mulai: mulaiSambung,
  },
  acak: {
    judul: 'Huruf Acak',
    gambar: 'acak',
    teks: 'Hurufnya tertukar! Betulkan katanya dengan menukar dua huruf.',
    mulai: mulaiAcak,
  },
  kalimat: {
    judul: 'Susun Kalimat',
    gambar: 'kalimat',
    teks: 'Susun kata-kata Arab jadi satu kalimat. Awas, ada satu pengecoh!',
    mulai: mulaiKalimat,
  },
  balon: {
    judul: 'Balon Kata',
    gambar: 'balon',
    teks: 'Dengarkan katanya, lalu pecahkan balon yang benar!',
    mulai: mulaiBalon,
  },
  hilang: {
    judul: 'Apa yang Hilang?',
    gambar: 'hilang',
    teks: 'Hafalkan kartunya. Satu akan menghilang, yang mana?',
    mulai: mulaiHilang,
  },
  dengar: {
    judul: 'Dengar & Pilih Gambar',
    gambar: 'k-apel',
    teks: 'Dengarkan kata Arab, lalu pilih gambar yang benar.',
    mulai: mulaiDengar,
  },
  pasangan: {
    judul: 'Kartu Pasangan',
    gambar: 'kartu',
    teks: 'Buka kartu dan cocokkan kata Arab dengan artinya.',
    mulai: mulaiPasangan,
  },
  susun: {
    judul: 'Susun Menara Kata',
    gambar: 'menara',
    teks: 'Susun huruf Arab jadi kata yang benar, blok demi blok.',
    mulai: mulaiSusun,
  },
  hujan: {
    judul: 'Hujan Blok',
    gambar: 'hujan',
    teks: 'Pilih arti yang benar sebelum blok kata jatuh ke tanah!',
    mulai: mulaiHujan,
  },
};

const layar = document.getElementById('layar');
const elBintang = document.getElementById('pgTotalBintang');
const tombolSuara = document.getElementById('pgSuara');

const S = {
  profil: null,
  simpanan: null,
  pemain: bersihkanPemain(null),
  /** Guru sebagai operator, anak bergiliran. */
  kelas: false,
  daftarKelas: [],
  kelasId: '',
  pelajaran: [],
  terpilih: '',
  kata: [],
  dasar: false,
  suaraAktif: true,
  mode: null,
};

/* ------------------------------------------------------------- Simpanan */

function bacaSemua(kunci = KUNCI_SIMPAN) {
  try {
    const mentah = JSON.parse(localStorage.getItem(kunci) || '{}');
    return mentah && typeof mentah === 'object' ? mentah : {};
  } catch (_) {
    return {};
  }
}

/** Pemilik akun memakai kunci lamanya, jadi bintang yang sudah ada tidak hilang. */
const kunciPemain = (id) => (id ? `${kunciDaftar()}:${id}` : S.profil.kunci);
/** Tiap kelas punya daftar dan papan skornya sendiri. */
const kunciDaftar = () => (S.kelasId ? `${S.profil.kunci}/${S.kelasId}` : S.profil.kunci);
/** Bintang dan ingatan milik siapa: di mode kelas selalu milik akun guru. */
const pemilikSimpanan = () => (S.kelas ? '' : S.pemain.aktif);
const namaPemilik = () => S.profil.nama.split(' ')[0];
const namaAktif = () => S.pemain.daftar.find((p) => p.id === S.pemain.aktif)?.nama || namaPemilik();

function tulisPemain(pemain, buang = '') {
  S.pemain = S.kelas && !pemain.aktif ? giliranBerikut(pemain) : pemain;
  try {
    localStorage.setItem(KUNCI_PEMAIN, JSON.stringify({ ...bacaSemua(KUNCI_PEMAIN), [kunciDaftar()]: S.pemain }));
    if (buang) {
      const semua = bacaSemua();
      delete semua[kunciPemain(buang)];
      localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(semua));
    }
  } catch (_) { /* tak tersimpan: daftar tetap berlaku selama halaman terbuka */ }
  muatSimpanan();
}

/** Semua anak di perangkat ini, dari poin terbanyak. */
function daftarSkor() {
  const semua = bacaSemua();
  return peringkat([...(S.kelas ? [] : [{ id: '', nama: namaPemilik() }]), ...S.pemain.daftar].map((p) => {
    const s = p.id === pemilikSimpanan() ? S.simpanan : bersihkanSimpanan(semua[kunciPemain(p.id)]);
    return { ...p, poin: s.poin, karakter: p.id ? tokohAnak(p.id) : s.karakter };
  }));
}

/** Tokoh digilir menurut urutan daftar supaya anak mudah dibedakan di papan skor. */
function tokohAnak(id) {
  const s = bacaSemua()[kunciPemain(id)];
  return KARAKTER.includes(s?.karakter) && !S.kelas ? s.karakter : KARAKTER[Number(id.slice(1)) % KARAKTER.length];
}

function tambahPoinAnak(id, n) {
  const semua = bacaSemua();
  const s = bersihkanSimpanan(semua[kunciPemain(id)]);
  s.poin += n;
  semua[kunciPemain(id)] = s;
  try { localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(semua)); } catch (_) { /* tak tersimpan: permainan tetap jalan */ }
}

/** Buka daftar satu kelas: yang tersimpan dulu, lalu santri dari server ditambahkan. */
async function bukaKelas(id) {
  S.kelasId = id;
  const simpan = bacaSemua(KUNCI_PEMAIN);
  tulisPemain(bersihkanPemain(simpan[kunciDaftar()]));
  try { localStorage.setItem(KUNCI_PEMAIN, JSON.stringify({ ...bacaSemua(KUNCI_PEMAIN), [`${S.profil.kunci}#kelas`]: id })); } catch (_) { /* abaikan */ }
  if (!id) return;
  const santri = await daftarSantriKelas(id);
  if (S.kelasId === id) tulisPemain(tambahBanyak(S.pemain, santri.map((s) => s.nama)));
}

function muatSimpanan() {
  S.simpanan = bersihkanSimpanan(bacaSemua()[kunciPemain(pemilikSimpanan())]);
  S.simpanan.ingatan = bersihkanIngatan(S.simpanan.ingatan);
  try { S.suaraAktif = localStorage.getItem(KUNCI_SUARA) !== '0'; } catch (_) { /* abaikan */ }
}

function tulisSimpanan() {
  try {
    const semua = bacaSemua();
    semua[kunciPemain(pemilikSimpanan())] = S.simpanan;
    localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(semua));
  } catch (_) { /* penyimpanan penuh/dimatikan: permainan tetap jalan, bintang tak tersimpan */ }
}

/* ---------------------------------------------------------------- Suara */

const suara = {
  nada: (frek, dur, vol) => { if (S.suaraAktif) playTone(frek, 'square', dur, vol); },
  ucap: (k) => { musik.redam(); putarMufrodat({ arab: k.arab, latin: k.latin, audioUrl: k.audioUrl }); },
  /** Seruan pendek: 'hayya' (ayo!) atau 'mumtaz' (hebat!). Hiasan, jadi ikut tombol suara. */
  seru: (nama) => { if (S.suaraAktif) { musik.redam(); new Audio(`${FOLDER_SUARA}/${nama}.mp3`).play().catch(() => {}); } },
};

/** Muat rekaman lebih awal supaya kata langsung berbunyi saat soalnya keluar. */
let rekamanSiap = [];
function siapkanRekaman(kata) {
  rekamanSiap = kata.filter((k) => k.audioUrl).slice(0, 30).map((k) => {
    const a = new Audio();
    a.preload = 'auto';
    a.src = k.audioUrl;
    return a;
  });
}

function gambarTombolSuara() {
  tombolSuara.replaceChildren(
    elemen('i', { kelas: `ph ${S.suaraAktif ? 'ph-speaker-high' : 'ph-speaker-slash'}`, atribut: { 'aria-hidden': 'true' } }),
  );
  tombolSuara.setAttribute('aria-pressed', String(!S.suaraAktif));
  tombolSuara.setAttribute('aria-label', S.suaraAktif ? 'Matikan suara efek' : 'Nyalakan suara efek');
}
tombolSuara.addEventListener('click', () => {
  S.suaraAktif = !S.suaraAktif;
  try { localStorage.setItem(KUNCI_SUARA, S.suaraAktif ? '1' : '0'); } catch (_) { /* abaikan */ }
  gambarTombolSuara();
});

function perbaruiTotal() {
  elBintang.textContent = S.simpanan ? String(totalBintang(S.simpanan)) : '0';
}

/* --------------------------------------------------------------- Layar */

function tampil(...anak) {
  if (S.mode) {
    S.mode.hentikan();
    S.mode = null;
  }
  document.body.dataset.layar = '';
  musik.putar('ceria');
  layar.replaceChildren(...anak);
  masukLayar(layar.children);
  window.scrollTo({ top: 0 });
}

function layarPesan(judul, teks, tautan) {
  tampil(elemen('section', { kelas: 'pg-kartu pg-pesan' }, [
    elemen('h2', { teks: judul }),
    elemen('p', { teks }),
    ...(tautan ? [elemen('a', { kelas: 'pg-btn pg-btn--utama', teks: tautan.teks, atribut: { href: tautan.href } })] : []),
  ]));
}

function tentukanProfil(sesi) {
  const santri = Array.isArray(sesi.santri) ? sesi.santri.find((s) => s.id === sesi.santriAktifId) : null;
  return {
    kunci: santri?.id || sesi.akun?.id || 'tamu',
    nama: santri?.nama || sesi.akun?.nama || 'Teman',
    jenjang: santri?.jenjang || jenjangAktif()[0],
  };
}

async function muatSumber() {
  tampil(elemen('section', { kelas: 'pg-kartu pg-pesan' }, [elemen('p', { teks: 'Menyiapkan kata-kata…' })]));
  const hasil = await muatKata(S.terpilih ? [S.terpilih] : [], S.pelajaran);
  S.kata = hasil.kata;
  S.dasar = hasil.dasar;
  siapkanRekaman(S.kata);
}

/* ----------------------------------------------------------------- Menu */

function kartuMode(nama) {
  const info = INFO_MODE[nama];
  const nonaktif = (nama === 'susun' || nama === 'acak') && jumlahKataSusun(S.kata) < MINIMAL_SUSUN;
  const bintang = elemen('span', { kelas: 'pg-bintang-baris' });
  gambarBintang(bintang, S.simpanan.bintang[nama]);

  const rekor = S.simpanan.rekor[nama];

  const tombol = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } }, [nonaktif ? 'Belum bisa' : 'Main']);
  tombol.disabled = nonaktif;
  tombol.addEventListener('click', () => mulaiMode(nama));

  return elemen('article', { kelas: `pg-mode pg-mode--${nama}` }, [
    elemen('div', { kelas: 'pg-mode-ikon' }, [kartun(info.gambar)]),
    elemen('div', { kelas: 'pg-mode-isi' }, [
      elemen('h3', { teks: info.judul }),
      elemen('p', { teks: nonaktif ? 'Butuh sedikitnya 3 kata pendek (maks. 7 huruf) dari pelajaran yang dipilih.' : info.teks }),
      elemen('div', { kelas: 'pg-mode-capaian' }, [bintang, rekor ? elemen('span', { teks: `Rekor ${rekor}` }) : null].filter(Boolean)),
    ]),
    tombol,
  ]);
}

/** Ajakan utama untuk main sendiri: sesi pendek yang mengingat kata mana yang perlu diulang. */
function kartuLatihan() {
  const hafal = jumlahHafal(S.kata, S.simpanan.ingatan);
  const bintang = elemen('span', { kelas: 'pg-bintang-baris' });
  gambarBintang(bintang, S.simpanan.bintang.latihan);
  const isi = elemen('span', { kelas: 'pg-maju-isi' });
  isi.style.transform = `scaleX(${S.kata.length ? hafal / S.kata.length : 0})`;
  const tombol = elemen('button', { kelas: 'pg-btn pg-btn--utama pg-btn--besar', atribut: { type: 'button' } }, ['Mulai latihan']);
  tombol.addEventListener('click', () => mulaiMode('latihan'));
  return elemen('article', { kelas: 'pg-latihan' }, [
    kartun(S.simpanan.karakter, 'pg-latihan-tokoh', 'sorak'),
    elemen('div', { kelas: 'pg-latihan-isi' }, [
      elemen('h3', { teks: 'Latihan Hari Ini' }),
      elemen('p', { teks: 'Lima kata, kira-kira tiga menit. Kata yang belum hafal muncul lebih sering.' }),
      elemen('div', { kelas: 'pg-maju', atribut: { 'aria-hidden': 'true' } }, [isi]),
      elemen('p', { kelas: 'pg-latihan-hafal' }, [`${hafal} dari ${S.kata.length} kata sudah hafal`, bintang]),
    ]),
    tombol,
  ]);
}

/** Lomba sekelas: di luar MODE karena tidak memberi bintang ke satu anak. */
function bagianLomba() {
  const tombol = elemen('button', { kelas: 'pg-btn pg-btn--utama pg-btn--besar', atribut: { type: 'button' } }, ['Main di kelas']);
  tombol.addEventListener('click', () => {
    const wadah = elemen('section', { atribut: { 'aria-label': 'Tarik Tambang Kata' } });
    tampil(wadah);
    musik.putar('lomba');
    S.mode = mulaiLomba({
      kata: S.kata, wadah, suara, keluar: tampilMenu, tombolMusik: musik.tombol,
      daftar: S.pemain.daftar.map((p) => p.nama),
      // Poin lomba ikut ke papan skor untuk anak yang namanya ada di daftar.
      catat: (nama, n) => {
        const p = S.pemain.daftar.find((x) => x.nama.toLowerCase() === nama.toLowerCase());
        if (p && n) tambahPoinAnak(p.id, n);
      },
    });
  });
  return elemen('section', { kelas: 'pg-unggulan' }, [
    elemen('div', { kelas: 'pg-unggulan-isi' }, [
      elemen('h2', { teks: 'Tarik Tambang Kata' }),
      elemen('p', { teks: 'Lomba dua tim di depan kelas. Tampilkan di proyektor, lalu rebutan menjawab!' }),
      tombol,
    ]),
    elemen('div', { kelas: 'pg-cuplik', atribut: { 'aria-hidden': 'true' } }, [
      elemen('div', { kelas: 'pg-cuplik-tim' }, [kartun('domba', '', 'tarik'), kartun('domba', '', 'tarik')]),
      elemen('div', { kelas: 'pg-cuplik-tali' }),
      elemen('div', { kelas: 'pg-cuplik-tim is-balik' }, [kartun('kucing', '', 'tarik'), kartun('kucing', '', 'tarik')]),
    ]),
  ]);
}

/** Papan skor sekaligus pemilih: mengetuk sebuah nama berarti anak itu yang main. */
function bagianPemain() {
  const ganti = (pemain, buang) => { tulisPemain(pemain, buang); segarkan(); };
  const segarkan = () => {
    const y = window.scrollY;
    tampilMenu();
    layar.getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSAnimation)) a.finish(); });
    window.scrollTo({ top: y });
    layar.querySelector('.pg-pemain-anak[aria-checked="true"]')?.focus({ preventScroll: true });
  };
  const skor = daftarSkor();
  const daftar = elemen('div', { kelas: 'pg-pemain-daftar', atribut: { role: 'radiogroup', 'aria-label': S.kelas ? 'Giliran berikutnya' : 'Siapa yang main?' } }, skor.map((p) => {
    const b = elemen('button', { kelas: 'pg-pemain-anak', atribut: { type: 'button', role: 'radio', 'aria-checked': String(p.id === S.pemain.aktif) } }, [
      elemen('span', { kelas: `pg-pemain-ke${p.ke === 1 && p.poin ? ' is-juara' : ''}`, teks: p.poin ? String(p.ke) : '–', atribut: { 'aria-label': p.poin ? `Peringkat ${p.ke}` : 'Belum main' } }),
      kartun(p.karakter, 'pg-pemain-tokoh', 'intip'),
      elemen('span', { kelas: 'pg-pemain-nama', teks: p.nama }),
      elemen('span', { kelas: 'pg-pemain-poin', teks: `${p.poin} poin${S.kelas && p.id === S.pemain.aktif ? ', giliran berikutnya' : ''}` }),
    ]);
    b.addEventListener('click', () => { if (p.id !== S.pemain.aktif) ganti({ ...S.pemain, aktif: p.id }); });
    return b;
  }));

  const isian = elemen('input', { kelas: 'pg-pemain-isian', atribut: { type: 'text', maxlength: '700', placeholder: 'Ali, Aisyah, Umar', 'aria-label': 'Nama anak, pisahkan dengan koma', autocomplete: 'off' } });
  const pesan = elemen('p', { kelas: 'pg-catatan', atribut: { role: 'status' } });
  const tambah = elemen('form', { kelas: 'pg-pemain-tambah' }, [
    isian, elemen('button', { kelas: 'pg-btn', atribut: { type: 'submit' } }, ['Tambah anak']),
  ]);
  tambah.addEventListener('submit', (e) => {
    e.preventDefault();
    const baru = tambahBanyak(S.pemain, bacaAnggota(isian.value));
    if (baru.daftar.length === S.pemain.daftar.length) {
      pesan.textContent = isian.value.trim() ? 'Nama itu sudah ada, atau daftarnya sudah penuh.' : 'Tulis namanya dulu, ya.';
      isian.focus();
      return;
    }
    // Main sendiri: yang baru ditambahkan langsung jadi pemain. Mode kelas: giliran tidak bergeser.
    if (!S.kelas) baru.aktif = baru.daftar[baru.daftar.length - 1].id;
    ganti(baru);
  });
  if (S.pemain.aktif) {
    const hapus = elemen('button', { kelas: 'pg-btn', atribut: { type: 'button' } }, [`Hapus ${namaAktif()}`]);
    hapus.addEventListener('click', () => {
      if (window.confirm(`Hapus ${namaAktif()} beserta poin dan bintangnya dari perangkat ini?`)) ganti(hapusPemain(S.pemain, S.pemain.aktif), S.pemain.aktif);
    });
    tambah.append(hapus);
  }
  if (!S.kelas) {
    return elemen('div', { kelas: 'pg-pemain' }, [
      elemen('h3', { teks: 'Siapa yang main?' }),
      elemen('p', { teks: 'Tambahkan nama anak. Poin dan bintangnya dicatat sendiri-sendiri.' }),
      daftar, tambah, pesan,
    ]);
  }

  if (skor.some((p) => p.poin)) {
    const nol = elemen('button', { kelas: 'pg-btn', atribut: { type: 'button' } }, ['Mulai skor dari nol']);
    nol.addEventListener('click', () => {
      if (!window.confirm('Hapus poin semua anak di daftar ini? Namanya tetap ada.')) return;
      const semua = bacaSemua();
      S.pemain.daftar.forEach((p) => { delete semua[kunciPemain(p.id)]; });
      try { localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(semua)); } catch (_) { /* abaikan */ }
      segarkan();
    });
    tambah.append(nol);
  }
  const pilihKelas = elemen('select', { kelas: 'pg-pilih-sumber', atribut: { 'aria-label': 'Daftar anak dari kelas' } },
    [{ id: '', nama: 'Daftar sendiri' }, ...S.daftarKelas].map((k) => elemen('option', { teks: k.nama, atribut: { value: k.id } })));
  pilihKelas.value = S.kelasId;
  pilihKelas.addEventListener('change', async () => {
    pilihKelas.disabled = true;
    pesan.textContent = 'Memuat daftar anak…';
    let gagal = false;
    try { await bukaKelas(pilihKelas.value); } catch (e) { gagal = true; console.error('[permainan] gagal memuat santri:', e); }
    segarkan();
    if (gagal) layar.querySelector('.pg-pemain .pg-catatan').textContent = 'Daftar santri belum bisa dimuat. Periksa internet, atau ketik namanya di sini.';
  });
  return elemen('div', { kelas: 'pg-pemain' }, [
    elemen('div', { kelas: 'pg-pemain-atas' }, [
      elemen('h3', { teks: 'Daftar anak dan papan skor' }),
      S.daftarKelas.length ? pilihKelas : null,
    ].filter(Boolean)),
    elemen('p', {
      teks: skor.length
        ? 'Giliran berjalan urut dan diteruskan ke permainan berikutnya. Ketuk nama untuk memilih siapa yang maju dulu.'
        : 'Isi nama anak supaya game memanggil mereka bergiliran dan mencatat poinnya. Tanpa nama, sekelas bermain bersama.',
    }),
    daftar, tambah, pesan,
  ]);
}

/** Tokoh mengintip dari balik garis; mengetuk salah satunya berarti memilihnya. */
function pilihanKarakter() {
  const wadah = elemen('div', { kelas: 'pg-intip', atribut: { role: 'radiogroup', 'aria-label': 'Pilih temanmu' } });
  const tombol = KARAKTER.map((id) => {
    const b = elemen('button', { kelas: 'pg-intip-tokoh', atribut: { type: 'button', role: 'radio', 'aria-label': NAMA_TOKOH[id] } },
      [kartun(id, '', 'intip'), elemen('span', { kelas: 'pg-intip-nama', teks: NAMA_TOKOH[id] })]);
    b.addEventListener('click', () => {
      S.simpanan.karakter = id;
      tulisSimpanan();
      tandai();
      mainkan(b, 'is-lompat');
      suara.nada(523 + KARAKTER.indexOf(id) * 110, 0.12, 0.05);
    });
    return b;
  });
  const tandai = () => tombol.forEach((b, i) => b.setAttribute('aria-checked', String(KARAKTER[i] === S.simpanan.karakter)));
  tandai();
  wadah.append(...tombol);
  return wadah;
}

function pilihanSumber() {
  const pilih = elemen('select', { kelas: 'pg-pilih-sumber', atribut: { 'aria-label': 'Kata dari pelajaran' } });
  pilih.appendChild(elemen('option', { teks: 'Semua pelajaran', atribut: { value: '' } }));
  S.pelajaran.forEach((p) => pilih.appendChild(elemen('option', { teks: p.nama, atribut: { value: p.id } })));
  pilih.value = S.terpilih;
  pilih.addEventListener('change', async () => {
    S.terpilih = pilih.value;
    await muatSumber();
    tampilMenu();
  });
  return pilih;
}

function tampilMenu() {
  perbaruiTotal();
  const catatan = S.dasar
    ? 'Kata contoh: mufrodat pelajaran ini belum cukup, jadi permainan dilengkapi kosakata dasar. Kata dari pelajaran Umi akan muncul setelah diisi.'
    : `${S.kata.length} kata dari pelajaranmu siap dimainkan.`;

  tampil(
    elemen('section', { kelas: 'pg-sampul' }, [
      elemen('h1', { teks: 'Petualangan Kata' }),
      elemen('p', { teks: S.kelas ? 'Tampilkan ke sekelas. Anak-anak menjawab, guru yang menekan.' : `Halo, ${namaAktif()}! Pilih temanmu, lalu ayo bermain.` }),
      pilihanKarakter(),
    ]),
    bagianLomba(),
    elemen('section', { kelas: 'pg-main-sendiri' }, [
      elemen('h2', { teks: S.kelas ? 'Main bergiliran' : 'Main sendiri' }),
      bagianPemain(),
      elemen('div', { kelas: 'pg-sumber' }, [
        elemen('label', { teks: 'Kata dari:' }, [pilihanSumber()]),
        elemen('p', { kelas: S.dasar ? 'pg-catatan is-dasar' : 'pg-catatan', teks: catatan }),
      ]),
      kartuLatihan(),
      elemen('div', { kelas: 'pg-daftar-mode' }, MODE.filter((m) => m !== 'latihan').map(kartuMode)),
    ]),
    elemen('section', { kelas: 'pg-penutup' }, [
      elemen('div', { kelas: 'pg-penutup-tokoh' }, [kartun('unta', '', 'sorak'), kartun('domba')]),
      elemen('p', { teks: 'Poin, bintang, dan nama anak hanya tersimpan di perangkat ini, tidak masuk nilai atau rapor.' }),
      elemen('div', { kelas: 'pg-penutup-tokoh' }, [kartun('kucing'), kartun('hudhud', '', 'sorak')]),
    ]),
  );
  document.body.dataset.layar = 'menu';
}

/* ----------------------------------------------------------------- Main */

function mulaiMode(nama) {
  const info = INFO_MODE[nama];
  const wadah = elemen('section', { kelas: 'pg-kartu pg-arena' });
  const poin = S.kelas && S.pemain.daftar.length
    ? buatPoinKelas({
      kini: () => daftarSkor().find((p) => p.id === S.pemain.aktif),
      lanjut: () => tulisPemain(giliranBerikut(S.pemain)),
      tambah: tambahPoinAnak,
    })
    : buatPoin();
  tampil(wadah);
  S.mode = info.mulai({
    kata: S.kata,
    ingatan: S.simpanan.ingatan,
    pilih: (daftar, jumlah) => pilihKata(daftar, S.simpanan.ingatan, hariKe(), jumlah),
    poin,
    // Bergiliran sekelas: nyawanya dipakai bersama, jadi lebih banyak.
    nyawaAwal: poin.bergilir ? 6 : 3,
    wadah,
    karakter: S.simpanan.karakter,
    suara,
    keluar: tampilMenu,
    selesai: (hasil) => tampilHasil(nama, { ...hasil, poin: poin.nilai(), dapat: poin.dapat() }),
  });
}

const PESAN = {
  0: 'Belum berhasil kali ini. Tidak apa-apa, coba lagi!',
  1: 'Bagus! Kamu sudah mulai hafal.',
  2: 'Hebat sekali! Sedikit lagi sempurna.',
  3: 'Luar biasa! Tiga bintang!',
};

/** Papan skor kecil di layar hasil, hanya bila yang main lebih dari satu anak. */
function papanHasil(dapat) {
  const skor = daftarSkor();
  if (skor.length < 2) return null;
  const disorot = (p) => (S.kelas ? dapat.has(p.id) : p.id === S.pemain.aktif);
  const teratas = Math.max(1, skor[0].poin);
  // Lima teratas, dan anak yang baru main selalu ikut terlihat.
  const tampak = skor.filter((p, i) => i < 5 || disorot(p));
  return elemen('section', { kelas: 'pg-papan' }, [
    elemen('h3', { teks: 'Papan skor' }),
    elemen('ol', {}, tampak.map((p) => {
      const isi = elemen('span', { kelas: 'pg-papan-isi' });
      isi.style.transform = `scaleX(${p.poin / teratas})`;
      return elemen('li', { kelas: disorot(p) ? 'is-aktif' : '' }, [
        elemen('span', { kelas: 'pg-papan-ke', teks: p.poin ? String(p.ke) : '–' }),
        kartun(p.karakter, 'pg-papan-tokoh', 'intip'),
        elemen('span', { kelas: 'pg-papan-nama', teks: dapat.has(p.id) ? `${p.nama} +${dapat.get(p.id)}` : p.nama }),
        elemen('span', { kelas: 'pg-papan-batang', atribut: { 'aria-hidden': 'true' } }, [isi]),
        elemen('span', { kelas: 'pg-papan-poin', teks: String(p.poin) }),
      ]);
    })),
  ]);
}

function tampilHasil(nama, { bintang, ringkas, catatan, poin, dapat }) {
  const rekorLama = S.simpanan.rekor[nama];
  S.simpanan = catatHasil(S.simpanan, nama, bintang, poin);
  S.simpanan.ingatan = catatIngatan(S.simpanan.ingatan, ringkas, hariKe());
  tulisSimpanan();
  if (S.kelas) tulisPemain(giliranBerikut(S.pemain)); // permainan berikutnya dibuka anak berikutnya
  perbaruiTotal();

  const bisa = ringkas.filter((r) => r.benar).map((r) => r.kata);
  const ulang = ringkas.filter((r) => !r.benar).map((r) => r.kata);

  const barisBintang = elemen('div', { kelas: 'pg-bintang-besar' });
  gambarBintang(barisBintang, bintang);

  const daftarKata = (judul, kataKata, kelas) => (kataKata.length
    ? elemen('section', { kelas: `pg-ringkas ${kelas}` }, [
      elemen('h3', { teks: judul }),
      elemen('ul', {}, kataKata.map((k) => {
        const dengar = elemen('button', { kelas: 'pg-btn pg-btn--kecil', atribut: { type: 'button', 'aria-label': `Dengarkan ${k.arab}` } },
          [elemen('i', { kelas: 'ph ph-speaker-high', atribut: { 'aria-hidden': 'true' } })]);
        dengar.addEventListener('click', () => suara.ucap(k));
        return elemen('li', {}, [
          elemen('span', { kelas: 'pg-ringkas-arab', teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } }),
          elemen('span', { kelas: 'pg-ringkas-arti', teks: k.arti }),
          dengar,
        ]);
      })),
    ])
    : null);

  const lagi = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } }, ['Main lagi']);
  lagi.addEventListener('click', () => mulaiMode(nama));
  const menu = elemen('button', { kelas: 'pg-btn', atribut: { type: 'button' } }, ['Pilih permainan']);
  menu.addEventListener('click', tampilMenu);

  // Bergiliran: anak berikutnya langsung memainkan permainan yang sama.
  const urutan = ['', ...S.pemain.daftar.map((p) => p.id)];
  const berikut = urutan[(urutan.indexOf(S.pemain.aktif) + 1) % urutan.length];
  let giliran = null;
  if (!S.kelas && urutan.length > 1) {
    const namaBerikut = S.pemain.daftar.find((p) => p.id === berikut)?.nama || namaPemilik();
    giliran = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } }, [`Giliran ${namaBerikut}`]);
    giliran.addEventListener('click', () => {
      tulisPemain({ ...S.pemain, aktif: berikut });
      perbaruiTotal();
      mulaiMode(nama);
    });
    lagi.classList.remove('pg-btn--utama');
  }

  const angka = elemen('span', { teks: String(poin) });
  const papan = papanHasil(dapat);

  if (bintang === 3) suara.seru('mumtaz');
  tampil(elemen('section', { kelas: 'pg-kartu pg-hasil' }, [
    bintang === 3 ? konfeti() : null,
    kartun(S.simpanan.karakter, 'pg-hasil-tokoh', bintang > 0 ? 'sorak' : 'diam'),
    elemen('p', { kelas: 'pg-label', teks: S.kelas ? INFO_MODE[nama].judul : `${namaAktif()} · ${INFO_MODE[nama].judul}` }),
    barisBintang,
    elemen('p', { kelas: 'pg-hasil-poin', atribut: { 'aria-live': 'off' } }, [angka, S.kelas ? ' poin sekelas' : ' poin',
      ...(rekorLama && poin > rekorLama ? [elemen('span', { kelas: 'pg-rekor', teks: 'Rekor baru!' })] : [])]),
    elemen('h2', { teks: PESAN[bintang] }),
    elemen('p', { kelas: 'pg-catatan', teks: catatan || '' }),
    elemen('div', { kelas: 'pg-aksi pg-aksi--tengah' }, [giliran, lagi, menu].filter(Boolean)),
    papan,
    daftarKata('Sudah bisa', bisa, 'is-bisa'),
    daftarKata('Ayo ulangi', ulang, 'is-ulang'),
  ].filter(Boolean)));
  hitungNaik(angka, 0, poin, 900);
  if (papan) masuk(papan.querySelectorAll('li'), { jarak: 70, tunda: 350 });
  if (bintang > 0) suara.nada(988, 0.3, 0.08);
}

/* ------------------------------------------------------------------ Mulai */

async function mulai() {
  const sesi = bacaSesi();
  if (!SUPABASE_TERKONFIGURASI || !sesi) {
    layarPesan('Masuk dulu, ya', 'Permainan ini dibuka dari portal PERISA setelah masuk.', { href: 'index.html', teks: 'Ke portal' });
    return;
  }
  S.profil = tentukanProfil(sesi);
  S.kelas = sesi.akun?.akun_jenis === 'staff';
  document.body.toggleAttribute('data-kelas', S.kelas);
  S.pemain = bersihkanPemain(bacaSemua(KUNCI_PEMAIN)[S.profil.kunci]);
  muatSimpanan();
  tombolSuara.before(musik.tombol());
  musik.siapkan();
  gambarTombolSuara();
  perbaruiTotal();

  try {
    S.pelajaran = await daftarPelajaranGame(S.profil.jenjang);
    await muatSumber();
  } catch (e) {
    console.error('[permainan] gagal memuat kata:', e);
    layarPesan('Kata belum bisa dimuat', 'Periksa sambungan internet, lalu muat ulang halaman ini.', { href: 'permainan.html', teks: 'Coba lagi' });
    return;
  }
  if (S.kelas) await muatDaftarKelas();
  tampilMenu();
}

/** Kelas guru. Gagal bukan halangan: nama anak tetap bisa diketik sendiri. */
async function muatDaftarKelas() {
  try {
    S.daftarKelas = await daftarKelasSaya();
    const terakhir = bacaSemua(KUNCI_PEMAIN)[`${S.profil.kunci}#kelas`];
    // Belum pernah memilih dan kelasnya cuma satu: langsung dibuka.
    const tuju = terakhir ?? (S.daftarKelas.length === 1 ? S.daftarKelas[0].id : '');
    if (S.daftarKelas.some((k) => k.id === tuju)) await bukaKelas(tuju);
  } catch (e) {
    console.error('[permainan] gagal memuat kelas guru:', e);
  }
}

mulai();
