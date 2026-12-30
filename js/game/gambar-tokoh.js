/**
 * PERISA AZHARIYAH — Tokoh "Petualangan Kata" (data SVG murni, tanpa DOM)
 *
 * Domba, Kucing, Unta, dan Hud-hud digambar sendiri di sini: garis
 * tipis, wajah sederhana; gelap-terangnya ditambahkan kartun.js. Tidak ada berkas gambar dan tidak ada tokoh
 * milik pihak lain.
 *
 * Setiap tokoh punya empat pose:
 *   intip  kepala + dua tangan, untuk mengintip dari balik garis
 *   diam   badan penuh
 *   tarik  badan penuh, dua tangan memegang tali di sebelah KANAN
 *   sorak  badan penuh, dua tangan ke atas
 */

const T = '#231c17'; // tinta garis
const GARIS = `stroke="${T}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;

/** Gumpalan bulu: lingkaran tinta, lalu lingkaran warna yang sedikit lebih kecil. */
const gumpal = (bulat, warna) => bulat.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 1.5}" fill="${T}"/>`).join('')
  + bulat.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.5}" fill="${warna}"/>`).join('');

const mata = (x1, x2, y, r = 4.6) => `<g class="k-mata"><circle cx="${x1}" cy="${y}" r="${r}" fill="${T}"/><circle cx="${x2}" cy="${y}" r="${r}" fill="${T}"/></g>`;
const pipi = (x1, x2, y) => `<ellipse cx="${x1}" cy="${y}" rx="6.5" ry="4" fill="#f79d8f" opacity=".75"/><ellipse cx="${x2}" cy="${y}" rx="6.5" ry="4" fill="#f79d8f" opacity=".75"/>`;

const TOKOH = {
  domba: {
    kulit: '#ffffff',
    kepala: `
      ${gumpal([[30, 46, 18], [44, 27, 18], [62, 20, 18], [80, 28, 18], [92, 46, 18], [94, 67, 17], [84, 84, 16], [36, 84, 16], [26, 67, 17], [60, 56, 40]], '#ffffff')}
      <ellipse cx="22" cy="62" rx="8" ry="15" transform="rotate(38 22 62)" fill="#ffd3c4" ${GARIS}/>
      <ellipse cx="98" cy="62" rx="8" ry="15" transform="rotate(-38 98 62)" fill="#ffd3c4" ${GARIS}/>
      <ellipse cx="60" cy="66" rx="29" ry="27" fill="#ffe9da" ${GARIS}/>
      ${pipi(41, 79, 74)}${mata(49, 71, 62)}
      <path d="M53 72 Q60 68 67 72 Q66 79 60 80 Q54 79 53 72Z" fill="${T}"/>
      <path d="M60 80 V83 M53 84 Q60 90 67 84" fill="none" stroke="${T}" stroke-width="2.6" stroke-linecap="round"/>`,
    badan: gumpal([[38, 112, 16], [82, 112, 16], [38, 128, 16], [82, 128, 16], [60, 120, 30]], '#ffffff'),
    kaki: '#4a3c35',
  },
  kucing: {
    kulit: '#ffa552',
    kepala: `
      <path d="M22 14 Q30 18 44 31 Q60 26 76 31 Q90 18 98 14 Q106 34 103 60 Q103 98 60 98 Q17 98 17 60 Q14 34 22 14Z" fill="#ffa552" ${GARIS}/>
      <path d="M27 24 L38 34 L25 43Z M93 24 L82 34 L95 43Z" fill="#ffd0c2"/>
      <path d="M60 30 V44 M49 32 V41 M71 32 V41" fill="none" stroke="#c9641b" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="60" cy="78" rx="23" ry="16" fill="#fff4e6"/>
      ${pipi(31, 89, 73)}
      <g class="k-mata"><path d="M33 58 H51 A9 9 0 0 1 33 58Z M69 58 H87 A9 9 0 0 1 69 58Z" fill="#fff" stroke="${T}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="43" cy="61" r="3.6" fill="${T}"/><circle cx="79" cy="61" r="3.6" fill="${T}"/></g>
      <path d="M54 70 H66 L60 77Z" fill="${T}" stroke="${T}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M60 77 Q58 85 50 83 M60 77 Q62 85 70 83" fill="none" stroke="${T}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M10 70 L26 72 M12 82 L27 79 M110 70 L94 72 M108 82 L93 79" stroke="${T}" stroke-width="2.2" stroke-linecap="round"/>`,
    badan: `<path d="M32 100 Q24 142 40 146 H80 Q96 142 88 100Z" fill="#ffa552" ${GARIS}/><path d="M44 104 Q38 142 60 142 Q82 142 76 104Z" fill="#fff4e6"/>`,
    kaki: '#ffa552',
  },
  unta: {
    kulit: '#e3b36c',
    kepala: `
      <ellipse cx="26" cy="38" rx="7" ry="13" transform="rotate(-50 26 38)" fill="#e3b36c" ${GARIS}/>
      <ellipse cx="94" cy="38" rx="7" ry="13" transform="rotate(50 94 38)" fill="#e3b36c" ${GARIS}/>
      <path d="M33 42 Q33 16 60 16 Q87 16 87 42 Q87 52 93 64 Q102 98 60 98 Q18 98 27 64 Q33 52 33 42Z" fill="#e3b36c" ${GARIS}/>
      <path d="M30 72 Q32 60 60 60 Q88 60 90 72 Q94 94 60 94 Q26 94 30 72Z" fill="#fbe3bb"/>
      <path d="M36 24 L40 2 Q60 -6 80 2 L84 24 Q60 32 36 24Z" fill="#2f6fd6" ${GARIS}/>
      <path d="M38 16 Q60 24 82 16" fill="none" stroke="#ffd34d" stroke-width="5"/>
      ${pipi(35, 85, 66)}
      <g class="k-mata"><circle cx="46" cy="47" r="8" fill="#fff" stroke="${T}" stroke-width="2.6"/><circle cx="74" cy="47" r="8" fill="#fff" stroke="${T}" stroke-width="2.6"/><path d="M37 46 A9 9 0 0 1 55 46Z M65 46 A9 9 0 0 1 83 46Z" fill="#c8924a" stroke="${T}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="47" cy="50" r="3.4" fill="${T}"/><circle cx="73" cy="50" r="3.4" fill="${T}"/></g>
      <path d="M51 70 L55 73 M69 70 L65 73" stroke="${T}" stroke-width="3" stroke-linecap="round"/>
      <path d="M46 81 Q53 88 60 82 Q67 88 74 81" fill="none" stroke="${T}" stroke-width="3" stroke-linecap="round"/>`,
    badan: `<path d="M30 146 Q22 112 36 98 H84 Q98 112 90 146Z" fill="#e3b36c" ${GARIS}/><ellipse cx="60" cy="126" rx="18" ry="17" fill="#fbe3bb"/>`,
    kaki: '#c8924a',
  },
  hudhud: {
    kulit: '#ff8f6b',
    kepala: `
      ${[-52, -27, 0, 27, 52].map((d) => `<g transform="rotate(${d} 60 58)"><path d="M52 34 Q50 4 60 -4 Q70 4 68 34Z" fill="#ff8f6b" ${GARIS}/><path d="M54 8 Q56 0 60 -4 Q64 0 66 8Z" fill="${T}"/></g>`).join('')}
      <path d="M60 24 Q97 24 97 62 Q97 98 60 98 Q23 98 23 62 Q23 24 60 24Z" fill="#ff8f6b" ${GARIS}/>
      <path d="M34 72 Q34 52 47 52 Q56 52 60 60 Q64 52 73 52 Q86 52 86 72 Q86 94 60 94 Q34 94 34 72Z" fill="#ffe2cf"/>
      ${pipi(39, 81, 74)}${mata(46, 74, 62)}
      <path d="M52 68 Q60 62 68 68 Q67 82 57 91 Q58 80 52 68Z" fill="#ffc531" stroke="${T}" stroke-width="3" stroke-linejoin="round"/>`,
    badan: `<path d="M34 98 Q24 146 60 146 Q96 146 86 98Z" fill="#ff8f6b" ${GARIS}/><path d="M44 104 Q40 141 60 141 Q80 141 76 104Z" fill="#ffe2cf"/>`,
    kaki: '#ffc531',
  },
};

export const NAMA_TOKOH = { domba: 'Domba', kucing: 'Kucing', unta: 'Unta', hudhud: 'Hud-hud' };
export const POSE = ['intip', 'diam', 'tarik', 'sorak'];

const lengan = (d, warna) => `<path d="${d}" fill="none" stroke="${T}" stroke-width="16" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${warna}" stroke-width="10" stroke-linecap="round"/>`;
const tangan = (x, warna) => `<ellipse cx="${x}" cy="102" rx="17" ry="10" fill="${warna}" ${GARIS}/><path d="M${x - 5} 104 V110 M${x + 5} 104 V110" stroke="${T}" stroke-width="2.2" stroke-linecap="round"/>`;

/** @returns {{kotak:string, isi:string}|null} viewBox dan isi <svg> */
export function gambarTokoh(nama, pose = 'diam') {
  const t = TOKOH[nama];
  if (!t || !POSE.includes(pose)) return null;
  const kepala = `<g class="k-kepala">${t.kepala}</g>`;
  if (pose === 'intip') return { kotak: '0 -14 120 128', isi: `${kepala}${tangan(34, t.kulit)}${tangan(86, t.kulit)}` };

  const kaki = `<ellipse cx="44" cy="148" rx="14" ry="8" fill="${t.kaki}" ${GARIS}/><ellipse cx="76" cy="148" rx="14" ry="8" fill="${t.kaki}" ${GARIS}/>`;
  const depan = {
    diam: lengan('M34 112 Q24 120 26 130', t.kulit) + lengan('M86 112 Q96 120 94 130', t.kulit),
    tarik: lengan('M40 116 Q70 130 104 118', t.kulit) + lengan('M82 110 Q100 112 122 116', t.kulit),
    sorak: '',
  }[pose];
  const belakang = pose === 'sorak' ? lengan('M34 112 Q8 100 6 76', t.kulit) + lengan('M86 112 Q112 100 114 76', t.kulit) : '';
  return { kotak: '-8 -14 144 174', isi: `<ellipse class="k-alas" cx="60" cy="155" rx="46" ry="8" fill="#231c17" opacity=".2"/>${belakang}${kaki}${t.badan}${kepala}${depan}` };
}
