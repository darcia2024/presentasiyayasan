/**
 * Link ganti password yang dikirim pengurus lewat WhatsApp.
 *
 * Bentuknya https://situs/#atur-password=<token>, dibuat oleh
 * tools/buat-link-password.js. Token sengaja ditaruh sesudah tanda pagar:
 * bagian itu tidak pernah dikirim ke server, dan pratinjau link WhatsApp
 * tidak menghanguskannya. Token baru dipakai saat password disimpan.
 */
export function bacaTokenPassword(hash) {
  const cocok = /^#atur-password=([A-Za-z0-9_-]{20,200})$/.exec(String(hash || ''));
  return cocok ? cocok[1] : '';
}
