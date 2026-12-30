/**
 * PERISA AZHARIYAH — Warna turunan (logika murni)
 *
 * Dari satu warna utama dibuat nada terang dan nada gelap. Nada gelap tidak
 * sekadar dicampur hitam: ronanya digeser ke arah biru-ungu lewat jalan
 * terdekat, seperti bayangan sungguhan. Kuning jadi jingga, hijau jadi hijau
 * tua kebiruan, merah jadi merah tua.
 */

const RONA_BAYANGAN = 250;

function keHsl(hex) {
  const h6 = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h6.slice(i, i + 2), 16) / 255);
  const maks = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (maks + min) / 2;
  const d = maks - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = maks === r ? ((g - b) / d + 6) % 6 : maks === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

const jepit = (v) => Math.max(0, Math.min(100, v));
const hsl = (h, s, l) => `hsl(${Math.round((h + 360) % 360)},${Math.round(jepit(s))}%,${Math.round(jepit(l))}%)`;

/** @returns {{terang:string, gelap:string}} */
export function warnaTurunan(hex) {
  const [h, s, l] = keHsl(hex);
  if (s < 4) return { terang: hsl(0, 0, l + 8), gelap: hsl(255, 26, l - 12) }; // putih dan abu: bayangan keunguan
  const selisih = ((RONA_BAYANGAN - h + 540) % 360) - 180;
  const geser = Math.sign(selisih) * Math.min(9, Math.abs(selisih));
  return { terang: hsl(h - geser * 0.5, s, l + (100 - l) * 0.38), gelap: hsl(h + geser, s * 0.84, l - 11) };
}
