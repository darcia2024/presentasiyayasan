/**
 * Mode — APA YANG HILANG?
 *
 * Beberapa kartu diperlihatkan dan diucapkan satu per satu. Anak menghafalnya,
 * kartu ditutup sebentar, lalu satu menghilang. Tulisan di kartu lain ikut
 * disembunyikan, jadi menjawabnya berarti mengingat kata Arabnya, bukan
 * mencocokkan huruf. Tiap ronde kartunya bertambah.
 *
 * Bisa juga dimainkan sekelas lewat proyektor: anak-anak menyebut jawabannya
 * bersama-sama, guru yang menekan.
 */

import { bintangDariNyawa } from './logika.js';
import { siapkanHilang } from './ingatan.js';
import { elemen, bilahMode, gambarNyawa, ledakan, mainkan, masuk, mukaKata } from './umum.js';
import { kartun } from './kartun.js';

const KARTU_PER_RONDE = [3, 3, 4, 5, 6];
const JEDA_UCAP = 1700;
const LAMA_TUTUP = 1100;

export function mulaiHilang({ kata, pilih, poin, nyawaAwal, wadah, karakter, suara, selesai, keluar }) {
  const sasaran = pilih(kata, KARTU_PER_RONDE.length);
  let nomor = 0;
  let nyawa = nyawaAwal;
  let soal = null;
  let kunci = true;
  let salahDiSoal = false;
  let berhenti = false;
  let pewaktu = 0;
  const ringkas = [];

  const { bilah, info, nyawa: wadahNyawa } = bilahMode({ judul: 'Apa yang Hilang?', onKeluar: keluar, poin });
  const tokoh = kartun(karakter, 'pg-tokoh');
  const pesan = elemen('p', { atribut: { role: 'status' } });
  const sapa = elemen('div', { kelas: 'pg-sapa' }, [tokoh, elemen('div', { kelas: 'pg-gelembung' }, [pesan])]);
  const meja = elemen('div', { kelas: 'pg-meja' });
  const pilihan = elemen('div', { kelas: 'pg-pilihan', atribut: { role: 'group', 'aria-label': 'Pilih kata yang hilang' } });
  const lanjut = elemen('button', { kelas: 'pg-btn pg-btn--utama', atribut: { type: 'button' } });
  const aksi = elemen('div', { kelas: 'pg-aksi pg-aksi--tengah' }, [lanjut]);
  wadah.replaceChildren(bilah, sapa, meja, pilihan, aksi);

  let saatLanjut = () => {};
  lanjut.addEventListener('click', () => { if (!berhenti) saatLanjut(); });
  const nanti = (fn, ms) => { clearTimeout(pewaktu); pewaktu = setTimeout(() => { if (!berhenti) fn(); }, ms); };
  const tulisArab = (k) => elemen('span', { teks: k.arab, atribut: { lang: 'ar', dir: 'rtl' } });

  function kartu(k) {
    return elemen('div', { kelas: 'pg-meja-kartu' }, [
      elemen('div', { kelas: 'pg-meja-muka' }, [mukaKata(k)]),
      elemen('p', { kelas: 'pg-meja-arab' }, [tulisArab(k)]),
    ]);
  }

  function muatRonde() {
    soal = siapkanHilang([sasaran[nomor]], kata, KARTU_PER_RONDE[nomor]);
    poin.mulaiSoal();
    salahDiSoal = false;
    kunci = true;
    info.textContent = `Ronde ${nomor + 1}/${sasaran.length}`;
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
    pesan.textContent = 'Hafalkan kartu-kartu ini!';
    pilihan.replaceChildren();
    meja.dataset.jumlah = String(soal.meja.length);
    meja.classList.remove('is-tutup');
    meja.replaceChildren(...soal.meja.map(kartu));
    masuk(meja.children, { jarak: 80 });
    lanjut.textContent = 'Aku sudah hafal!';
    aksi.hidden = false;
    saatLanjut = tutupMeja;
    ucapkanBergilir(0);
  }

  /** Kartu disorot dan diucapkan satu per satu; anak boleh menekan "sudah hafal" kapan saja. */
  function ucapkanBergilir(i) {
    [...meja.children].forEach((el, n) => el.classList.toggle('is-sorot', n === i));
    if (i >= soal.meja.length) return;
    suara.ucap(soal.meja[i]);
    nanti(() => ucapkanBergilir(i + 1), JEDA_UCAP);
  }

  function tutupMeja() {
    aksi.hidden = true;
    pesan.textContent = 'Siap-siap… satu kartu akan hilang!';
    meja.classList.add('is-tutup');
    suara.nada(440, 0.12, 0.05);
    nanti(tanya, LAMA_TUTUP);
  }

  function tanya() {
    meja.classList.remove('is-tutup');
    meja.replaceChildren(...soal.meja.map((k) => {
      if (k !== soal.hilang) {
        const el = kartu(k);
        el.classList.add('is-polos');
        return el;
      }
      return elemen('div', { kelas: 'pg-meja-kartu is-hilang' }, [kartun('tanya')]);
    }));
    pesan.textContent = 'Apa yang hilang?';
    suara.nada(660, 0.15, 0.06);
    pilihan.replaceChildren(...soal.pilihan.map((k) => {
      const b = elemen('button', { kelas: 'pg-pilih pg-pilih--arab', atribut: { type: 'button' } }, [tulisArab(k)]);
      b.dataset.benar = k === soal.hilang ? '1' : '';
      b.addEventListener('click', () => jawab(k, b));
      return b;
    }));
    masuk(pilihan.children);
    kunci = false;
  }

  function jawab(k, b) {
    if (kunci || berhenti) return;
    suara.ucap(k);
    if (k === soal.hilang) {
      suara.nada(880, 0.2, 0.08);
      ledakan(b);
      poin.benar(b, !salahDiSoal);
      mainkan(tokoh, 'is-lompat');
      tutupRonde(!salahDiSoal, `Benar! Yang hilang: ${k.arti}.`);
      return;
    }
    b.disabled = true;
    b.classList.add('salah');
    salahDiSoal = true;
    poin.salah();
    nyawa--;
    suara.nada(250, 0.18, 0.06);
    gambarNyawa(wadahNyawa, nyawa, nyawaAwal);
    if (nyawa <= 0) tutupRonde(false, `Yang hilang: ${soal.hilang.arti}.`);
    else pesan.textContent = `Itu "${k.arti}", masih ada di meja. Coba lagi!`;
  }

  function tutupRonde(benar, teks) {
    kunci = true;
    ringkas.push({ kata: soal.hilang, benar });
    pesan.textContent = teks;
    pilihan.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (b.dataset.benar) b.classList.add('benar');
    });
    meja.replaceChildren(...soal.meja.map((k) => {
      const el = kartu(k);
      if (k === soal.hilang) el.classList.add('is-kembali');
      return el;
    }));
    const habis = nyawa <= 0 || nomor === sasaran.length - 1;
    lanjut.textContent = habis ? 'Selesai' : 'Lanjut';
    aksi.hidden = false;
    lanjut.focus({ preventScroll: true });
    saatLanjut = () => {
      if (!habis) { nomor++; muatRonde(); return; }
      hentikan();
      selesai({
        bintang: bintangDariNyawa(nyawa, nyawaAwal),
        ringkas,
        catatan: nyawa <= 0 ? 'Nyawa habis. Coba lagi, ya!' : `Sisa nyawa ${nyawa} dari ${nyawaAwal}.`,
      });
    };
  }

  function hentikan() {
    berhenti = true;
    clearTimeout(pewaktu);
  }

  muatRonde();
  return { hentikan };
}
