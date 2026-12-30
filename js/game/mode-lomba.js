/**
 * TARIK TAMBANG KATA — lomba dua tim untuk dimainkan di depan kelas
 *
 * Ditampilkan di proyektor, TV, atau papan sentuh. Dua anak maju, satu dari
 * tiap tim, lalu berebut menjawab: lewat keyboard (A S D lawan J K L) atau
 * menyentuh layar di sisi timnya. Jawaban benar pertama menarik tambang.
 *
 * SIAPA YANG MENEKAN. "Guru": kedua tim angkat tangan dari tempat duduk, guru
 * menekan jawaban di sisi tim yang ditunjuk; tanpa batas waktu dan tanpa adu
 * tarik, karena satu operator tidak bisa memencet untuk dua tim. "Anak maju":
 * dua anak di depan berebut sendiri, dengan waktu dan adu tarik.
 *
 * SUPAYA TEGANG SAMPAI AKHIR
 *   Soal emas  bernilai dua tarikan, jadi tim yang tertinggal masih bisa mengejar.
 *   Adu tarik  di tengah lomba kedua tim memencet secepatnya; hasilnya satu
 *              tarikan. Dipakai juga sebagai penentu bila skor akhirnya seri.
 *
 * GURU MEMEGANG IRAMA. Setelah tiap soal, kata dan artinya tampil besar untuk
 * ditirukan sekelas; soal berikutnya baru keluar saat guru menekan Lanjut
 * (atau spasi). Ada jeda, dan kata yang dimainkan bisa diputar ulang di akhir.
 *
 * SKOR TIM DAN SKOR ANAK. Satu tarikan bernilai 10 poin untuk tim. Bila guru
 * mengisi nama anak, mereka maju bergilir dan poin soal itu juga dicatat atas
 * namanya. Nama tim dan anak diingat di perangkat ini supaya tidak diketik ulang.
 *
 * Tidak memberi bintang: ini milik sekelas, bukan simpanan satu anak.
 */

import {
  kocok, siapkanPilihan, siapkanPilihanGambar, urutanLomba, soalEmas, tarikLomba, pemenangAdu,
  lombaBaru, jawabLomba, lombaSelesai, soalLombaBerikut, pemenangLomba,
} from './logika.js';
import { bacaAnggota, bersihkanLomba, giliranKe, peringkat, POIN_TARIKAN } from './skor.js';
import { hitungNaik, terbangkan, denyut, masuk } from './gerak.js';
import { elemen, ledakan, konfeti, mainkan } from './umum.js';
import { kartun } from './kartun.js';
import { adaSuaraArab, siapkanKata, gambarUntuk } from './mode-dengar.js';

const JUMLAH_PILIHAN = 3;
const WAKTU = { soal: 20, 'adu-siap': 3, adu: 6 };
const TOMBOL = [['A', 'S', 'D'], ['J', 'K', 'L']];
const TOKOH = ['domba', 'kucing'];
const NAMA_AWAL = ['Tim Domba', 'Tim Kucing'];
const JENIS = [['campur', 'Campur'], ['gambar', 'Dengar, pilih gambar'], ['arti', 'Baca, pilih arti']];
const CARA = [['guru', 'Guru'], ['anak', 'Anak yang maju']];
const PENJELASAN = {
  guru: 'Tim yang angkat tangan lebih dulu boleh menjawab. Guru menekan jawabannya di sisi tim itu. Benar, tambangnya tertarik!',
  anak: 'Tiap soal, satu anak dari setiap tim maju dan berebut menekan. Yang benar lebih dulu menarik tambang!',
};
const RONDE = [['6', '6 soal'], ['10', '10 soal'], ['15', '15 soal']];

const KUNCI_LOMBA = 'perisa.permainan.lomba';
function bacaTim() {
  try { return bersihkanLomba(JSON.parse(localStorage.getItem(KUNCI_LOMBA) || 'null'), NAMA_AWAL); } catch (_) { return bersihkanLomba(null, NAMA_AWAL); }
}

/** Pilihan terakhir diingat, supaya "Main lagi" cepat. */
const atur = { ...bacaTim(), cara: 'guru', jenis: 'campur', ronde: '10' };

const ikon = (nama) => elemen('i', { kelas: `ph ${nama}`, atribut: { 'aria-hidden': 'true' } });
const tombol = (teks, kelas, klik) => {
  const b = elemen('button', { kelas: `pg-btn ${kelas}`, atribut: { type: 'button' } }, Array.isArray(teks) ? teks : [teks]);
  b.addEventListener('click', klik);
  return b;
};

export function mulaiLomba({ kata, wadah, suara, keluar, tombolMusik, daftar = [], catat = () => {} }) {
  let berhenti = false;
  let bersihkan = () => {};
  const jeda = (fn, ms) => setTimeout(() => { if (!berhenti) fn(); }, ms);
  const melodi = (nada, jarak = 110) => nada.forEach((f, i) => jeda(() => suara.nada(f, 0.14, 0.07), i * jarak));

  wadah.className = 'lb';
  layarAtur();

  /* ------------------------------------------------------------- Persiapan */

  function pilihan(judul, daftar, kunci, sesudah = () => {}) {
    const grup = elemen('div', { kelas: 'lb-segmen', atribut: { role: 'group', 'aria-label': judul } });
    daftar.forEach(([id, teks]) => {
      const b = elemen('button', { teks, atribut: { type: 'button', 'aria-pressed': String(atur[kunci] === id) } });
      b.addEventListener('click', () => {
        atur[kunci] = id;
        grup.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sesudah();
      });
      grup.appendChild(b);
    });
    return elemen('div', { kelas: 'lb-atur-baris' }, [elemen('h2', { teks: judul }), grup]);
  }

  function layarAtur() {
    bersihkan();
    bersihkan = () => {};
    const cara = elemen('p', { kelas: 'lb-cara', teks: PENJELASAN[atur.cara] });
    const isianAnak = [];
    const tim = TOKOH.map((tokoh, i) => {
      const input = elemen('input', { atribut: { type: 'text', maxlength: '16', 'aria-label': `Nama tim ${i + 1}`, autocomplete: 'off' } });
      input.value = atur.nama[i];
      input.addEventListener('input', () => { atur.nama[i] = input.value; });
      const anak = elemen('textarea', { atribut: { rows: '2', maxlength: '700', placeholder: 'Ali, Aisyah, Umar', autocomplete: 'off' } });
      isianAnak.push(anak);
      anak.value = atur.anggota[i];
      anak.addEventListener('input', () => { atur.anggota[i] = anak.value; });
      return elemen('div', { kelas: `lb-tim-atur lb-tim-${i}` }, [
        kartun(tokoh, 'lb-atur-tokoh', 'sorak'),
        input,
        elemen('label', { kelas: 'lb-anak-isian', teks: 'Nama anak (boleh kosong)' }, [anak]),
        elemen('p', { kelas: 'lb-tuts-baris' }, TOMBOL[i].map((t) => elemen('kbd', { teks: t }))),
      ]);
    });
    const bagi = tombol('Bagi tim dari daftar anak', 'pg-btn--kecil', () => {
      const acak = kocok(daftar);
      isianAnak.forEach((el, i) => {
        atur.anggota[i] = acak.filter((_, n) => n % 2 === i).join(', ');
        el.value = atur.anggota[i];
      });
    });
    bagi.hidden = daftar.length < 2;
    const mulai = tombol('Mulai lomba', 'pg-btn--utama pg-btn--besar', async () => {
      mulai.disabled = true;
      mulai.textContent = 'Menyiapkan…';
      atur.nama = atur.nama.map((n, i) => n.trim() || NAMA_AWAL[i]);
      try { localStorage.setItem(KUNCI_LOMBA, JSON.stringify({ nama: atur.nama, anggota: atur.anggota })); } catch (_) { /* tak tersimpan: tetap jalan */ }
      // Layar penuh hanya bonus: ditolak peramban pun lomba tetap jalan.
      document.documentElement.requestFullscreen?.().catch(() => {});
      const [bergambar, arab] = await Promise.all([siapkanKata(kata), adaSuaraArab()]);
      if (!berhenti) hitungMundur(() => arena(bergambar.kata, arab));
    });
    wadah.replaceChildren(elemen('div', { kelas: 'lb-atur' }, [
      elemen('div', { kelas: 'lb-atur-atas' }, [
        tombol('Kembali', 'pg-btn--kecil', keluar),
        elemen('h1', { teks: 'Tarik Tambang Kata' }),
        tombolMusik(),
      ]),
      cara,
      elemen('div', { kelas: 'lb-tim-dua' }, tim),
      bagi,
      pilihan('Yang menekan', CARA, 'cara', () => { cara.textContent = PENJELASAN[atur.cara]; }),
      pilihan('Jenis soal', JENIS, 'jenis'),
      pilihan('Panjang lomba', RONDE, 'ronde'),
      mulai,
      elemen('p', { kelas: 'lb-kecil', teks: 'Jawab dengan tombol keyboard di atas, atau sentuh jawaban di sisi timmu.' }),
    ]));
  }

  function hitungMundur(lalu) {
    const angka = elemen('p', { kelas: 'lb-angka', atribut: { role: 'status' } });
    wadah.replaceChildren(elemen('div', { kelas: 'lb-mundur' }, [
      elemen('p', { teks: 'Bersiap!' }), angka,
      elemen('div', { kelas: 'lb-mundur-tokoh' }, ['domba', 'unta', 'hudhud', 'kucing'].map((t) => kartun(t, '', 'intip'))),
    ]));
    let n = 3;
    const langkah = () => {
      if (n === 0) { lalu(); return; }
      angka.replaceChildren(elemen('span', { teks: String(n) }));
      suara.nada(n === 1 ? 660 : 440, 0.15, 0.07);
      if (n === 1) suara.seru('hayya');
      n--;
      jeda(langkah, 800);
    };
    langkah();
  }

  /* ----------------------------------------------------------------- Arena */

  function arena(kataGambar, suaraArab) {
    const jumlah = Number(atur.ronde);
    const olehGuru = atur.cara === 'guru';
    const lamaFase = (f) => (f === 'soal' && olehGuru ? 0 : WAKTU[f] || 0);
    const aduSetelah = Math.floor(jumlah / 2) - 1;
    let lomba = lombaBaru(jumlah);
    /** Per tim: anak-anaknya beserta poin masing-masing. */
    const anak = atur.anggota.map((teks) => bacaAnggota(teks).map((nama) => ({ nama, poin: 0 })));
    const maju = (tim) => anak[tim][giliranKe(anak[tim].length, lomba.soalKe)] || null;
    const wakil = (tim) => maju(tim)?.nama || atur.nama[tim];
    const urutan = { gambar: urutanLomba(kataGambar, jumlah), arti: urutanLomba(kata, jumlah) };
    const dimainkan = [];
    let soal = null;
    let sisa = 0;
    let dijeda = false;
    /** soal -> tutup -> (adu-siap -> adu -> adu-tutup) -> soal … -> selesai */
    let fase = '';
    let penentu = false;
    let sudahAdu = false;
    let tekanan = [0, 0];
    let duluan = null;

    const ronde = elemen('span', { kelas: 'lb-ronde' });
    const isiWaktu = elemen('span', { kelas: 'lb-waktu-isi' });
    const waktu = elemen('div', { kelas: `lb-waktu${olehGuru ? ' is-tanpa' : ''}`, atribut: { 'aria-hidden': 'true' } }, [isiWaktu]);
    const tombolJeda = tombol('Jeda', 'pg-btn--kecil', () => aturJeda(!dijeda));
    tombolJeda.hidden = olehGuru; // tidak ada waktu yang perlu dihentikan
    const atas = elemen('div', { kelas: 'lb-atas' }, [tombol('Keluar', 'pg-btn--kecil', keluar), ronde, waktu, tombolMusik(), tombolJeda]);

    const perintah = elemen('p', { kelas: 'lb-perintah', atribut: { role: 'status' } });
    const arab = elemen('p', { kelas: 'lb-arab', atribut: { lang: 'ar', dir: 'rtl' } });
    const arti = elemen('p', { kelas: 'lb-arti' });
    const dengar = tombol([ikon('ph-speaker-high'), 'Dengar'], 'pg-btn--kecil', () => ucapkan());
    const lihat = tombol('Lihat tulisan', 'pg-btn--kecil', () => tampilkanArab());
    const lanjut = tombol('Lanjut', 'pg-btn--kecil pg-btn--utama', () => berikut());
    const bukaJawaban = tombol('Buka jawaban', 'pg-btn--kecil', () => { if (fase === 'soal') tutupSoal('Ini jawabannya.'); });
    bukaJawaban.hidden = !olehGuru;
    const papan = elemen('div', { kelas: 'lb-papan' }, [
      perintah,
      elemen('div', { kelas: 'lb-kata' }, [arab, arti]),
      elemen('div', { kelas: 'lb-aksi' }, [dengar, lihat, bukaJawaban, lanjut]),
    ]);

    // Regu kanan adalah cermin regu kiri (scaleX di CSS), jadi satu pose cukup.
    const regu = TOKOH.map((tokoh, i) => elemen('div', { kelas: `lb-regu lb-regu-${i}` }, [0, 1, 2].map(() => kartun(tokoh, '', 'tarik'))));
    const tarikan = elemen('div', { kelas: 'lb-tarikan' }, [regu[0], elemen('div', { kelas: 'lb-tali' }, [elemen('span', { kelas: 'lb-pita' })]), regu[1]]);
    const penonton = elemen('div', { kelas: 'lb-penonton' }, [kartun('unta', '', 'intip'), kartun('hudhud', '', 'intip')]);
    const lapangan = elemen('div', { kelas: 'lb-lapangan', atribut: { role: 'img', 'aria-label': 'Tarik tambang dua tim' } }, [
      penonton, elemen('div', { kelas: 'lb-padang' }),
      elemen('span', { kelas: 'lb-garis lb-garis-0' }), elemen('span', { kelas: 'lb-garis lb-garis-tengah' }), elemen('span', { kelas: 'lb-garis lb-garis-1' }),
      tarikan,
    ]);

    const sisi = TOKOH.map((_, i) => {
      const skor = elemen('span', { kelas: 'lb-skor', teks: '0', atribut: { 'aria-live': 'off' } });
      const giliran = elemen('p', { kelas: 'lb-giliran' });
      giliran.hidden = !anak[i].length;
      const status = elemen('span', { kelas: 'lb-status' });
      const kotak = elemen('div', { kelas: 'lb-jawab' });
      const el = elemen('section', { kelas: `lb-sisi lb-tim-${i}`, atribut: { 'aria-label': atur.nama[i] } }, [
        elemen('div', { kelas: 'lb-sisi-atas' }, [elemen('div', { kelas: 'lb-nama' }, [elemen('h2', { teks: atur.nama[i] }), giliran]), status, skor]),
        kotak,
      ]);
      return { el, skor, status, kotak, giliran };
    });
    const tirai = elemen('div', { kelas: 'lb-tirai' }, [
      kartun('unta', 'lb-tirai-tokoh'), elemen('p', { teks: 'Jeda' }), tombol('Lanjutkan', 'pg-btn--utama pg-btn--besar', () => aturJeda(false)),
    ]);
    tirai.hidden = true;
    const el = elemen('div', { kelas: 'lb-arena' }, [atas, papan, lapangan, elemen('div', { kelas: 'lb-dua-sisi' }, sisi.map((s) => s.el)), tirai]);
    wadah.replaceChildren(el);

    function ucapkan() { if (soal) suara.ucap(soal.kata); }
    function tampilkanArab() {
      arab.textContent = soal.kata.arab;
      lihat.hidden = true;
    }
    function aturJeda(v) {
      if (fase === 'selesai') return;
      dijeda = v;
      tirai.hidden = !v;
      tombolJeda.textContent = v ? 'Lanjutkan' : 'Jeda';
    }
    function mulaiFase(baru) {
      fase = baru;
      sisa = lamaFase(baru);
      el.dataset.fase = baru;
    }

    /** Tulisan besar yang melintas sebentar di atas lapangan. */
    function serukan(teks, kelas = '') {
      lapangan.querySelector('.lb-seru')?.remove();
      const s = elemen('p', { kelas: `lb-seru ${kelas}`, teks, atribut: { 'aria-hidden': 'true' } });
      lapangan.appendChild(s);
      jeda(() => s.remove(), 1400);
    }

    function geserTambang(tim) {
      tarikan.style.setProperty('--tarik', String(lomba.tarikan / lomba.batasTarik));
      mainkan(regu[tim], 'is-tarik');
      mainkan(regu[1 - tim], 'is-terseret');
      mainkan(penonton, 'is-sorak');
      mainkan(el, 'is-guncang');
    }

    /** Poin tarikan terbang dari `asal` ke papan tim, dan dicatat atas nama anak yang maju. */
    function beriPoin(tim, tarikanBaru, asal) {
      const dapat = tarikanBaru * POIN_TARIKAN;
      const ke = lomba.skor[tim] * POIN_TARIKAN;
      const a = maju(tim);
      if (a) a.poin += dapat;
      const { skor } = sisi[tim];
      terbangkan(asal, skor, `+${dapat}`, () => {
        hitungNaik(skor, ke - dapat, ke, 450);
        denyut(skor);
      }, 'is-besar');
    }

    /* ---- Soal ---- */

    function muatSoal() {
      const n = lomba.soalKe;
      const emas = soalEmas(n, jumlah);
      const jenis = atur.jenis === 'campur' ? (n % 2 ? 'arti' : 'gambar') : atur.jenis;
      // Mode Campur memakai dua urutan; dahulukan kata yang belum keluar sama sekali.
      const k = urutan[jenis].find((x) => !dimainkan.some((d) => d.arab === x.arab)) || urutan[jenis][n];
      const opsi = jenis === 'gambar'
        ? siapkanPilihanGambar(k, kataGambar, JUMLAH_PILIHAN).map((p) => ({ benar: p.id === k.id, label: p.arti, isi: () => gambarUntuk(p) }))
        : siapkanPilihan(k, kata, JUMLAH_PILIHAN).pilihan.map((t) => ({ benar: t === k.arti, label: t, isi: () => elemen('span', { kelas: 'lb-opsi-teks', teks: t }) }));
      soal = { kata: k, nilai: emas ? 2 : 1, opsi };
      if (!dimainkan.some((d) => d.arab === k.arab)) dimainkan.push(k);
      mulaiFase('soal');

      el.classList.toggle('is-emas', emas);
      ronde.textContent = `Soal ${n + 1}/${jumlah}`;
      arab.textContent = '';
      arti.textContent = '';
      dengar.hidden = false;
      lihat.hidden = false;
      lanjut.hidden = true;
      bukaJawaban.hidden = !olehGuru;
      const awalan = emas ? 'Soal emas, dua tarikan! ' : '';
      let tanya = jenis === 'gambar' ? 'Dengarkan! Mana gambarnya?' : 'Apa artinya?';
      if (jenis === 'arti' || (!k.audioUrl && !suaraArab)) {
        if (jenis === 'gambar') tanya = 'Baca katanya! Mana gambarnya?';
        tampilkanArab();
      }
      perintah.textContent = awalan + tanya;
      papan.classList.remove('is-jawab');
      sisi.forEach((s, tim) => {
        s.el.classList.remove('is-menang', 'is-kunci');
        if (maju(tim)) {
          s.giliran.textContent = `Giliran ${maju(tim).nama}`;
          masuk([s.giliran]);
        }
        s.status.textContent = lomba.beruntun[tim] >= 2 ? `${lomba.beruntun[tim]}x beruntun` : '';
        s.kotak.replaceChildren(...opsi.map((o, i) => {
          const b = elemen('button', { kelas: 'lb-opsi', atribut: { type: 'button', 'aria-label': `${atur.nama[tim]}: ${o.label}` } }, [
            elemen('kbd', { teks: TOMBOL[tim][i], atribut: { 'aria-hidden': 'true' } }), o.isi(),
          ]);
          // pointerdown, bukan click: di lomba, sentuhan pertamalah yang dihitung.
          b.addEventListener('pointerdown', (e) => { e.preventDefault(); jawab(tim, i); });
          b.addEventListener('click', () => jawab(tim, i)); // keyboard & pembaca layar
          return b;
        }));
      });
      if (emas) {
        serukan('Soal emas!', 'is-emas');
        melodi([784, 988, 1175], 90);
        jeda(ucapkan, 700);
      } else ucapkan();
    }

    function jawab(tim, i) {
      if (berhenti || dijeda || fase !== 'soal') return;
      const benar = soal.opsi[i].benar;
      const { lomba: baru, hasil } = jawabLomba(lomba, tim, benar, soal.nilai);
      if (hasil === 'abaikan') return;
      lomba = baru;
      const s = sisi[tim];
      const b = s.kotak.children[i];
      if (!benar) {
        b.classList.add('salah');
        s.el.classList.add('is-kunci');
        s.status.textContent = 'Belum tepat';
        suara.nada(220, 0.22, 0.07);
        if (hasil === 'buntu') tutupSoal('Belum ada yang tepat.');
        return;
      }
      const beruntun = lomba.beruntun[tim];
      s.el.classList.add('is-menang');
      s.status.textContent = beruntun >= 2 ? `${beruntun}x beruntun!` : 'Benar!';
      beriPoin(tim, soal.nilai, b);
      ledakan(b, soal.nilai * 12);
      serukan(beruntun >= 2 ? `${beruntun}x beruntun!` : `+${soal.nilai} tarikan!`, `is-tim-${tim}`);
      melodi(beruntun >= 2 ? [660, 880, 1100, 1320] : [660, 880, 1100]);
      geserTambang(tim);
      tutupSoal(`${wakil(tim)} menarik tambang!`);
    }

    function tutupSoal(pesan) {
      lomba = { ...lomba, terjawab: true };
      mulaiFase('tutup');
      perintah.textContent = `${pesan} Tirukan bersama:`;
      tampilkanArab();
      arti.textContent = soal.kata.arti;
      papan.classList.add('is-jawab');
      sisi.forEach((s) => [...s.kotak.children].forEach((b, i) => {
        b.disabled = true;
        if (soal.opsi[i].benar) b.classList.add('benar');
      }));
      const akhir = lombaSelesai(lomba);
      bukaJawaban.hidden = true;
      if (akhir && !olehGuru && pemenangLomba(lomba) === null) lanjut.textContent = 'Adu penentu!';
      else if (akhir) lanjut.textContent = 'Lihat pemenang';
      else lanjut.textContent = saatnyaAdu() ? 'Adu tarik!' : 'Lanjut';
      lanjut.hidden = false;
      jeda(ucapkan, 500);
    }

    /* ---- Adu tarik ---- */

    const saatnyaAdu = () => !olehGuru && !sudahAdu && lomba.soalKe === aduSetelah;

    function mulaiAdu(sebagaiPenentu) {
      penentu = sebagaiPenentu;
      sudahAdu = true;
      tekanan = [0, 0];
      duluan = null;
      mulaiFase('adu-siap');
      el.classList.remove('is-emas');
      ronde.textContent = penentu ? 'Penentu!' : 'Adu tarik!';
      perintah.textContent = 'Siap-siap pencet secepatnya!';
      arab.textContent = '';
      arti.textContent = '3';
      papan.classList.remove('is-jawab');
      dengar.hidden = true;
      lihat.hidden = true;
      lanjut.hidden = true;
      sisi.forEach((s, tim) => {
        s.el.classList.remove('is-menang', 'is-kunci');
        s.status.textContent = '';
        const hitung = elemen('span', { kelas: 'lb-pencet-angka', teks: '0' });
        const b = elemen('button', { kelas: 'lb-pencet', atribut: { type: 'button', 'aria-label': `${atur.nama[tim]}: pencet secepatnya` } }, [kartun(TOKOH[tim], '', 'intip'), hitung]);
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); pencet(tim); });
        s.kotak.replaceChildren(elemen('div', { kelas: 'lb-adu' }, [
          b, elemen('p', { kelas: 'lb-tuts-baris', atribut: { 'aria-hidden': 'true' } }, TOMBOL[tim].map((t) => elemen('kbd', { teks: t }))),
        ]));
      });
      suara.nada(440, 0.15, 0.07);
    }

    function pencet(tim) {
      if (berhenti || dijeda || fase !== 'adu') return;
      tekanan[tim]++;
      if (tekanan[tim] > tekanan[1 - tim]) duluan = tim;
      const b = sisi[tim].kotak.querySelector('.lb-pencet');
      b.querySelector('.lb-pencet-angka').textContent = String(tekanan[tim]);
      mainkan(b, 'is-tekan');
      // Tambang bergoyang mengikuti selisih, tetapi baru benar-benar bergeser di akhir.
      const goyang = Math.max(-0.16, Math.min(0.16, (tekanan[1] - tekanan[0]) * 0.02));
      tarikan.style.setProperty('--tarik', String(lomba.tarikan / lomba.batasTarik + goyang));
      if (tekanan[tim] % 3 === 0) suara.nada(300 + Math.min(tekanan[tim], 60) * 12, 0.05, 0.04);
    }

    function tutupAdu() {
      const juara = pemenangAdu(tekanan, duluan);
      mulaiFase('adu-tutup');
      sisi.forEach((s) => { s.kotak.querySelector('.lb-pencet').disabled = true; });
      arti.textContent = `${tekanan[0]} – ${tekanan[1]}`;
      if (juara === null) {
        perintah.textContent = 'Belum ada yang memencet.';
        tarikan.style.setProperty('--tarik', String(lomba.tarikan / lomba.batasTarik));
      } else {
        // Ikut dihitung di skor, supaya angka akhirnya selalu cocok dengan pemenangnya.
        lomba = { ...tarikLomba(lomba, juara), skor: lomba.skor.map((n, i) => (i === juara ? n + 1 : n)) };
        beriPoin(juara, 1, sisi[juara].kotak);
        sisi[juara].el.classList.add('is-menang');
        perintah.textContent = `${wakil(juara)} paling kuat!`;
        serukan('+1 tarikan!', `is-tim-${juara}`);
        ledakan(sisi[juara].kotak, 18);
        melodi([523, 784, 1047]);
        geserTambang(juara);
      }
      lanjut.textContent = penentu || lombaSelesai({ ...lomba, terjawab: false }) ? 'Lihat pemenang' : 'Lanjut';
      lanjut.hidden = false;
    }

    /* ---- Alur ---- */

    function berikut() {
      if (dijeda || !['tutup', 'adu-tutup'].includes(fase)) return;
      if (lombaSelesai(lomba)) {
        if (fase === 'tutup' && !olehGuru && pemenangLomba(lomba) === null) { mulaiAdu(true); return; }
        mulaiFase('selesai');
        layarMenang(lomba, dimainkan, anak);
        return;
      }
      if (fase === 'tutup' && saatnyaAdu()) { mulaiAdu(false); return; }
      lomba = soalLombaBerikut(lomba);
      muatSoal();
    }

    let terakhir = performance.now();
    const detak = setInterval(() => {
      const kini = performance.now();
      const dt = (kini - terakhir) / 1000;
      terakhir = kini;
      if (dijeda || !lamaFase(fase)) return;
      const sebelum = Math.ceil(sisa);
      sisa = Math.max(0, sisa - dt);
      isiWaktu.style.transform = `scaleX(${sisa / WAKTU[fase]})`;
      waktu.classList.toggle('is-genting', fase !== 'adu-siap' && sisa <= 5);
      const detikBaru = sisa > 0 && Math.ceil(sisa) !== sebelum;
      if (detikBaru && fase !== 'soal') arti.textContent = String(Math.ceil(sisa));
      if (detikBaru && (fase === 'adu-siap' || sisa <= 5)) suara.nada(fase === 'adu-siap' ? 440 : 520, 0.06, 0.04);
      if (sisa > 0) return;
      if (fase === 'soal') {
        suara.nada(180, 0.35, 0.07);
        tutupSoal('Waktu habis!');
      } else if (fase === 'adu-siap') {
        mulaiFase('adu');
        perintah.textContent = 'Pencet! Pencet! Pencet!';
        arti.textContent = String(WAKTU.adu);
        serukan('TARIK!');
        suara.nada(880, 0.3, 0.08);
      } else tutupAdu();
    }, 100);

    // e.code: letak tombolnya, jadi tetap benar walau Caps Lock atau tata letak lain.
    function tekan(e) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      for (let tim = 0; tim < 2; tim++) {
        const i = TOMBOL[tim].findIndex((t) => e.code === `Key${t}`);
        if (i >= 0) {
          e.preventDefault();
          if (fase === 'adu') pencet(tim);
          else jawab(tim, i);
          return;
        }
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !e.target.closest?.('button')) {
        e.preventDefault();
        berikut();
      }
    }
    document.addEventListener('keydown', tekan);
    bersihkan = () => {
      clearInterval(detak);
      document.removeEventListener('keydown', tekan);
    };
    muatSoal();
  }

  /* --------------------------------------------------------------- Pemenang */

  function layarMenang(lomba, dimainkan, anak) {
    bersihkan();
    bersihkan = () => {};
    const juara = pemenangLomba(lomba);
    anak.flat().forEach((a) => catat(a.nama, a.poin));
    const tokoh = (juara === null ? [0, 1] : [juara, juara, juara]).map((i) => kartun(TOKOH[i], '', 'sorak'));
    const angka = [0, 1].map(() => elemen('span', { kelas: 'lb-akhir-angka', teks: '0', atribut: { 'aria-live': 'off' } }));
    const papan = elemen('div', { kelas: 'lb-akhir' }, [0, 1].map((i) => elemen('section', { kelas: `lb-akhir-tim lb-tim-${i}` }, [
      elemen('h2', { teks: atur.nama[i] }),
      elemen('p', {}, [angka[i], ' poin']),
      anak[i].length ? elemen('ol', {}, peringkat(anak[i]).map((a) => elemen('li', {}, [
        elemen('span', { teks: a.nama }), elemen('b', { teks: String(a.poin) }),
      ]))) : null,
    ].filter(Boolean))));
    wadah.replaceChildren(elemen('div', { kelas: `lb-menang${juara === null ? '' : ` lb-tim-${juara}`}` }, [
      konfeti(60),
      elemen('div', { kelas: 'lb-juara' }, tokoh),
      elemen('h1', { teks: juara === null ? 'Seri! Dua-duanya hebat!' : `${atur.nama[juara]} menang!`, atribut: { role: 'status' } }),
      papan,
      elemen('h2', { teks: 'Ulangi bersama. Tekan katanya:' }),
      elemen('div', { kelas: 'lb-ulang' }, dimainkan.map((k) => tombol([
        elemen('span', { kelas: 'lb-ulang-arab', teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } }), elemen('span', { teks: k.arti }),
      ], 'pg-btn--kecil', () => suara.ucap(k)))),
      elemen('div', { kelas: 'lb-aksi' }, [
        tombol('Main lagi', 'pg-btn--utama', layarAtur),
        tombol('Selesai', '', keluar),
      ]),
    ]));
    masuk(papan.children, { jarak: 140, tunda: 200 });
    masuk(papan.querySelectorAll('li'), { jarak: 60, tunda: 550 });
    angka.forEach((el, i) => hitungNaik(el, 0, lomba.skor[i] * POIN_TARIKAN, 1300));
    melodi([523, 659, 784, 1047, 784, 1047], 160);
    jeda(() => suara.seru('mumtaz'), 1100);
  }

  return {
    hentikan() {
      berhenti = true;
      bersihkan();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
  };
}
