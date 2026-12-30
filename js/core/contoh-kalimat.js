/**
 * PERISA AZHARIYAH — Contoh kalimat mufrodat beserta artinya
 *
 * Kolom `mufrodat.contoh_kalimat` hanya satu. Kalimat Arab dan artinya
 * disimpan bersama dengan pemisah "=", mis. "هٰذَا كِتَابٌ = Ini buku", jadi
 * tidak perlu mengubah basis data dan bentuknya sama untuk Studio maupun CSV.
 * Data lama yang hanya berisi kalimat Arab tetap terbaca (artinya kosong).
 */

export function pisahContoh(nilai) {
  const [arab, ...arti] = String(nilai || '').split('=');
  return { arab: arab.trim(), arti: arti.join('=').trim() };
}

export function gabungContoh(arab, arti) {
  const a = String(arab || '').replace(/=/g, ' ').trim();
  const i = String(arti || '').trim();
  return a && i ? `${a} = ${i}` : a;
}
