/**
 * PERISA AZHARIYAH — Musik latar Petualangan Kata
 *
 * Dua lagu instrumental tanpa vokal, dibuat dengan ElevenLabs Music
 * (eleven_music_v2_5, 31 Des 2026): "ceria" untuk menu dan main sendiri,
 * "lomba" untuk Tarik Tambang.
 *
 * SUARA KATA SELALU MENANG. Setiap kata Arab diucapkan, musik mengecil dulu
 * (redam) lalu naik lagi; anak datang untuk mendengar katanya, bukan lagunya.
 *
 * Web Audio, bukan <audio loop>: pemutar biasa menyisakan jeda sunyi di setiap
 * putaran. Peramban baru mengizinkan bunyi setelah layar disentuh, jadi musik
 * mulai pada sentuhan pertama. Tab disembunyikan: musik ikut berhenti.
 */

import { elemen } from './umum.js';
import { konteksSuara } from '../core/feedback.js';

const FOLDER = '/permainan-assets/musik';
const KUNCI = 'perisa.permainan.musik';
const KERAS = 0.3;
const PELAN = 0.06;
const LAMA_REDAM = 2300;

let nyala = true;
let ctx = null;
let induk = null;
let tersentuh = false;
let lagu = 'ceria';
let berputar = null; // { nama, sumber, gain }
let permintaan = 0;
let pewaktuRedam = null;
const penyangga = new Map();
const tombolTombol = new Set();

try { nyala = localStorage.getItem(KUNCI) !== '0'; } catch (_) { /* abaikan */ }

function muat(nama) {
  if (!penyangga.has(nama)) {
    const janji = fetch(`${FOLDER}/${nama}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(`musik ${r.status}`); return r.arrayBuffer(); })
      .then((b) => ctx.decodeAudioData(b));
    janji.catch(() => penyangga.delete(nama)); // boleh dicoba lagi nanti
    penyangga.set(nama, janji);
  }
  return penyangga.get(nama);
}

function siapkanKonteks() {
  if (ctx) return true;
  ctx = konteksSuara();
  if (!ctx) return false;
  induk = ctx.createGain();
  induk.gain.value = KERAS;
  induk.connect(ctx.destination);
  return true;
}

function hentikanLagu() {
  if (!berputar) return;
  const { sumber, gain } = berputar;
  berputar = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  sumber.stop(ctx.currentTime + 0.8);
}

async function selaraskan() {
  const nomor = ++permintaan;
  if (!tersentuh) return;
  if (!nyala) { if (ctx) hentikanLagu(); return; }
  if (!siapkanKonteks()) return;

  if (!document.hidden) ctx.resume().catch(() => {});
  if (berputar?.nama === lagu) return;
  try {
    const nama = lagu;
    const data = await muat(nama);
    if (nomor !== permintaan) return; // lagu sudah diganti atau dimatikan selagi memuat
    hentikanLagu();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.25);
    const sumber = ctx.createBufferSource();
    sumber.buffer = data;
    sumber.loop = true;
    sumber.connect(gain).connect(induk);
    sumber.start();
    berputar = { nama, sumber, gain };
  } catch (_) { /* musik hanya hiasan: gagal dimuat pun permainan tetap jalan */ }
}

function sentuhanPertama() {
  tersentuh = true;
  document.removeEventListener('pointerdown', sentuhanPertama, true);
  document.removeEventListener('keydown', sentuhanPertama, true);
  selaraskan();
}
document.addEventListener('pointerdown', sentuhanPertama, true);
document.addEventListener('keydown', sentuhanPertama, true);
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else if (nyala) ctx.resume().catch(() => {});
});

function gambarTombol(b) {
  b.setAttribute('aria-pressed', String(!nyala));
  b.setAttribute('aria-label', nyala ? 'Matikan musik' : 'Nyalakan musik');
  b.title = nyala ? 'Matikan musik' : 'Nyalakan musik';
}

export const musik = {
  /** Siapkan perangkat suara dan lagu selagi halaman dimuat, supaya tombol pertama tidak tersendat. */
  siapkan() {
    setTimeout(() => { if (siapkanKonteks() && nyala) muat(lagu).catch(() => {}); }, 60);
  },
  /** Ganti lagu; lagu yang sama tidak diulang dari awal. */
  putar(nama) {
    if (nama === lagu && berputar) return;
    lagu = nama;
    selaraskan();
  },
  /** Kecilkan sebentar karena sebuah kata sedang diucapkan. */
  redam() {
    if (!ctx) return;
    induk.gain.setTargetAtTime(PELAN, ctx.currentTime, 0.05);
    clearTimeout(pewaktuRedam);
    pewaktuRedam = setTimeout(() => induk.gain.setTargetAtTime(KERAS, ctx.currentTime, 0.35), LAMA_REDAM);
  },
  /** Tombol nyala/mati; semua tombol yang masih terpasang ikut berubah. */
  tombol() {
    const b = elemen('button', { kelas: 'pg-btn pg-btn--kecil pg-ikon-btn pg-musik', atribut: { type: 'button' } },
      [elemen('i', { kelas: 'ph ph-music-notes', atribut: { 'aria-hidden': 'true' } })]);
    gambarTombol(b);
    for (const lama of tombolTombol) if (!lama.isConnected) tombolTombol.delete(lama);
    tombolTombol.add(b);
    b.addEventListener('click', () => {
      nyala = !nyala;
      try { localStorage.setItem(KUNCI, nyala ? '1' : '0'); } catch (_) { /* abaikan */ }
      tombolTombol.add(b);
      tombolTombol.forEach(gambarTombol);
      selaraskan();
    });
    return b;
  },
  /** Untuk pengujian. */
  keadaan: () => ({ nyala, lagu: berputar?.nama || null, volume: induk?.gain.value ?? null, konteks: ctx?.state || null }),
};
