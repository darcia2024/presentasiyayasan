/**
 * PERISA AZHARIYAH — Penampil PDF tanpa tombol unduh/cetak (Tahap 3).
 *
 * Menggantikan <iframe> pembaca PDF bawaan peramban, yang selalu punya
 * tombol unduh & cetak (#toolbar=0 hanya dihormati sebagian peramban).
 * Di sini halaman digambar pdf.js ke <canvas>. Watermark nama + email
 * dihapus 1 Des 2026 atas permintaan pemilik (mengganggu bacaan);
 * pembukaan dokumen tetap tercatat di log akses.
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

/**
 * @param {HTMLElement} wadah
 * @param {{url:string, judul:string}} dok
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
    halaman.cleanup();
  }
}
