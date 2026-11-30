/**
 * PERISA AZHARIYAH — Navigasi layar untuk /presentasi-update (1 Des 2026).
 *
 * Halaman tetap utuh tanpa skrip (gulir biasa). Skrip ini hanya menambah:
 * tombol sebelum/berikutnya + nomor layar di pojok, panah kiri/kanan &
 * atas/bawah untuk berpindah layar saat presentasi, dan efek muncul halus
 * saat sebuah layar masuk pandangan (CSS menghormati reduced-motion).
 */
(() => {
  const layar = [...document.querySelectorAll('.layar')];
  if (!layar.length) return;
  document.documentElement.classList.add('js');

  let kini = 0;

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
  nav.append(sebelum, nomor, berikut);
  document.body.appendChild(nav);

  const perbarui = () => {
    nomor.textContent = `${kini + 1} / ${layar.length}`;
    sebelum.disabled = kini === 0;
    berikut.disabled = kini === layar.length - 1;
  };

  const ke = (i) => {
    const tujuan = Math.max(0, Math.min(layar.length - 1, i));
    layar[tujuan].scrollIntoView({ block: 'start' });
  };

  sebelum.addEventListener('click', () => ke(kini - 1));
  berikut.addEventListener('click', () => ke(kini + 1));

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
