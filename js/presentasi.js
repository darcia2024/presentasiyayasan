/**
 * PERISA AZHARIYAH — Navigasi layar untuk /presentasi-update (1 Des 2026).
 *
 * Halaman tetap utuh tanpa skrip (gulir biasa). Skrip ini menambah:
 *  - tombol sebelum/berikutnya + nomor layar + tombol layar penuh di pojok;
 *  - panah, spasi, PageUp/PageDown, Home/End untuk berpindah layar;
 *  - F = layar penuh (mode presentasi: kepala halaman disembunyikan);
 *  - bar kemajuan di atas dan titik navigasi di kanan;
 *  - "Mulai presentasi" di layar pertama = layar penuh + lanjut ke layar 2;
 *  - efek muncul halus saat sebuah layar masuk pandangan (CSS menghormati
 *    reduced-motion).
 */
(() => {
  const layar = [...document.querySelectorAll('.layar')];
  if (!layar.length) return;
  document.documentElement.classList.add('js');

  let kini = 0;
  const judulLayar = (l) => (l.querySelector('h1, h2')?.textContent || '').replace(/\s+/g, ' ').trim();

  /* ---------------------------------------------------- tombol pojok */
  const nav = document.createElement('nav');
  nav.className = 'navlayar';
  nav.setAttribute('aria-label', 'Pindah layar');
  const sebelum = document.createElement('button');
  sebelum.type = 'button';
  sebelum.setAttribute('aria-label', 'Layar sebelumnya');
  sebelum.textContent = '↑';
  const nomor = document.createElement('output');
  nomor.setAttribute('aria-live', 'polite');
  const berikut = document.createElement('button');
  berikut.type = 'button';
  berikut.setAttribute('aria-label', 'Layar berikutnya');
  berikut.textContent = '↓';
  const penuh = document.createElement('button');
  penuh.type = 'button';
  penuh.className = 'tombol-penuh';
  penuh.textContent = 'Layar penuh';
  nav.append(sebelum, nomor, berikut, penuh);
  document.body.appendChild(nav);

  /* ---------------------------------------------------- bar & titik */
  const kemajuan = document.createElement('div');
  kemajuan.className = 'kemajuan';
  kemajuan.setAttribute('aria-hidden', 'true');
  kemajuan.appendChild(document.createElement('span'));
  document.body.appendChild(kemajuan);

  const titik = document.createElement('nav');
  titik.className = 'titik';
  titik.setAttribute('aria-label', 'Daftar layar');
  const tombolTitik = layar.map((l, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `Layar ${i + 1}: ${judulLayar(l)}`);
    b.title = `${i + 1}. ${judulLayar(l)}`;
    b.addEventListener('click', () => ke(i));
    titik.appendChild(b);
    return b;
  });
  document.body.appendChild(titik);

  const perbarui = () => {
    nomor.textContent = `${kini + 1} / ${layar.length}`;
    sebelum.disabled = kini === 0;
    berikut.disabled = kini === layar.length - 1;
    kemajuan.style.setProperty('--maju', String(layar.length > 1 ? kini / (layar.length - 1) : 1));
    tombolTitik.forEach((b, i) => b.setAttribute('aria-current', i === kini ? 'true' : 'false'));
  };

  const ke = (i) => {
    const tujuan = Math.max(0, Math.min(layar.length - 1, i));
    layar[tujuan].scrollIntoView({ block: 'start' });
  };

  /* ---------------------------------------------------- layar penuh */
  const sedangPenuh = () => !!document.fullscreenElement;
  const aturPenuh = async (nyala) => {
    try {
      if (nyala && !sedangPenuh()) await document.documentElement.requestFullscreen();
      if (!nyala && sedangPenuh()) await document.exitFullscreen();
    } catch (_) { /* peramban menolak: tetap jalan tanpa layar penuh */ }
  };
  document.addEventListener('fullscreenchange', () => {
    document.documentElement.classList.toggle('mode-presentasi', sedangPenuh());
    penuh.textContent = sedangPenuh() ? 'Keluar layar penuh' : 'Layar penuh';
    // Tata letak berubah (kepala hilang/muncul): kembali ke awal layar ini.
    requestAnimationFrame(() => layar[kini].scrollIntoView({ block: 'start' }));
  });
  if (!document.fullscreenEnabled) penuh.hidden = true;

  sebelum.addEventListener('click', () => ke(kini - 1));
  berikut.addEventListener('click', () => ke(kini + 1));
  penuh.addEventListener('click', () => aturPenuh(!sedangPenuh()));

  document.querySelectorAll('[data-mulai]').forEach((a) => {
    a.addEventListener('click', async (e) => {
      e.preventDefault();
      await aturPenuh(true);
      setTimeout(() => ke(1), 120);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) {
      e.preventDefault();
      ke(kini + 1);
    } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey)) {
      e.preventDefault();
      ke(kini - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      ke(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      ke(layar.length - 1);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      aturPenuh(!sedangPenuh());
    }
  });

  const amati = new IntersectionObserver((entri) => {
    entri.forEach((en) => {
      if (en.isIntersecting) en.target.classList.add('tampak');
      if (en.intersectionRatio >= 0.5) {
        kini = layar.indexOf(en.target);
        perbarui();
      }
    });
  }, { threshold: [0.15, 0.5] });
  layar.forEach((l) => amati.observe(l));

  perbarui();
})();
