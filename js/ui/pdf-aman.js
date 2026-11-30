/**
 * PERISA AZHARIYAH — Penampil PDF ber-watermark (Tahap 3, 30 Nov 2026).
 *
 * Menggantikan <iframe> pembaca PDF bawaan peramban, yang selalu punya
 * tombol unduh & cetak (#toolbar=0 hanya dihormati sebagian peramban).
 * Di sini halaman digambar pdf.js ke <canvas>, lalu nama + email + waktu
 * pembuka DITULIS KE DALAM GAMBAR halamannya — bukan lapisan HTML yang bisa
 * dihapus lewat DevTools. Screenshot tetap mungkin; tetapi setiap salinan
 * membawa identitas akun yang membukanya, dan pembukaannya tercatat di log.
 *
 * pdf.js di-vendor ke vendor/pdfjs/ (Apache-2.0, build legacy supaya jalan
 * di HP santri yang lebih tua) dan dimuat dinamis hanya saat dokumen dibuka.
 * isEvalSupported=false: CSP aplikasi tanpa 'unsafe-eval'.
 */

let pdfjsPromise = null;

function muatPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('../../vendor/pdfjs/pdf.min.js').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
      return lib;
    });
  }
  return pdfjsPromise;
}

function warnaWatermark() {
  // Dari token warna (tokens.css), bukan literal — aturan token-warna.
  const rgb = getComputedStyle(document.documentElement).getPropertyValue('--rgb-hutan').trim() || '16 33 27';
  const [r, g, b] = rgb.split(/\s+/).map(Number);
  return `rgba(${r}, ${g}, ${b}, 0.14)`;
}

function gambarWatermark(ctx, lebar, tinggi, teks) {
  const ukuran = Math.max(12, Math.round(lebar / 38));
  ctx.save();
  ctx.fillStyle = warnaWatermark();
  ctx.font = `600 ${ukuran}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.translate(lebar / 2, tinggi / 2);
  ctx.rotate(-Math.PI / 7);
  const lebarTeks = ctx.measureText(teks).width + ukuran * 4;
  const jarakBaris = ukuran * 5;
  const jangkau = Math.hypot(lebar, tinggi);
  for (let y = -jangkau; y < jangkau; y += jarakBaris) {
    const geser = (Math.round(y / jarakBaris) % 2) * (lebarTeks / 2);
    for (let x = -jangkau; x < jangkau; x += lebarTeks) {
      ctx.fillText(teks, x + geser, y);
    }
  }
  ctx.restore();
}

/**
 * @param {HTMLElement} wadah
 * @param {{url:string, judul:string, watermark:{nama:string, email:string}}} dok
 */
export async function tampilkanPdfAman(wadah, dok) {
  wadah.replaceChildren();
  wadah.classList.add('pdf-aman');
  const status = document.createElement('div');
  status.className = 'pdf-aman-status';
  status.textContent = 'Menyiapkan dokumen…';
  wadah.appendChild(status);

  // Tidak ada menu "Simpan gambar sebagai…" dan tidak ada seret-keluar.
  wadah.addEventListener('contextmenu', (e) => e.preventDefault());
  wadah.addEventListener('dragstart', (e) => e.preventDefault());

  const waktu = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
  const teksWatermark = [dok.watermark?.nama, dok.watermark?.email, waktu].filter(Boolean).join(' • ');

  const pdfjs = await muatPdfjs();
  const pdf = await pdfjs.getDocument({ url: dok.url, isEvalSupported: false, disableAutoFetch: true }).promise;
  status.textContent = `${pdf.numPages} halaman`;

  const lebarWadah = Math.max(280, wadah.clientWidth - 8);
  const rasio = Math.min(window.devicePixelRatio || 1, 2);

  for (let n = 1; n <= pdf.numPages; n += 1) {
    if (!wadah.isConnected) return; // modal ditutup di tengah jalan
    const halaman = await pdf.getPage(n);
    const dasar = halaman.getViewport({ scale: 1 });
    const skala = (lebarWadah / dasar.width) * rasio;
    const vp = halaman.getViewport({ scale: skala });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.style.width = `${Math.floor(vp.width / rasio)}px`;
    canvas.className = 'pdf-aman-halaman';
    canvas.setAttribute('aria-label', `${dok.judul} — halaman ${n}`);
    wadah.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    await halaman.render({ canvasContext: ctx, viewport: vp }).promise;
    gambarWatermark(ctx, canvas.width, canvas.height, teksWatermark);
    halaman.cleanup();
  }
  status.textContent = `${pdf.numPages} halaman • dibuka atas nama ${dok.watermark?.nama || 'akun Anda'}`;
}
