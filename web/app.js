// Affili landing page — perilaku kecil, tanpa library.
(() => {
  const root = document.documentElement;
  const pelan = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 1. Navbar dinamis: kapsul mengecil & kacanya lebih pekat begitu halaman digulir.
  let bergulir = false;
  const cekGulir = () => {
    const kini = window.scrollY > 8;
    if (kini !== bergulir) { bergulir = kini; root.classList.toggle('bergulir', kini); }
  };
  cekGulir();
  window.addEventListener('scroll', cekGulir, { passive: true });

  // 2. Muncul saat digulir (sekali per elemen). Tanpa IntersectionObserver = langsung tampil.
  const muncul = document.querySelectorAll('[data-muncul]');
  if (!('IntersectionObserver' in window)) {
    muncul.forEach((el) => el.classList.add('terlihat'));
  } else {
    const io = new IntersectionObserver((entri) => {
      for (const e of entri) {
        if (e.isIntersecting) { e.target.classList.add('terlihat'); io.unobserve(e.target); }
      }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
    muncul.forEach((el) => io.observe(el));
  }

  // 3. Menu aktif ikut bagian yang lagi dilihat.
  const tautan = new Map([...document.querySelectorAll('[data-nav]')].map((a) => [a.dataset.nav, a]));
  if ('IntersectionObserver' in window && tautan.size) {
    const io = new IntersectionObserver((entri) => {
      for (const e of entri) {
        if (!e.isIntersecting) continue;
        tautan.forEach((a, id) => a.classList.toggle('aktif', id === e.target.id));
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    tautan.forEach((_a, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  // 4. Video demo (kalau sudah dipasang): Kurangi Gerakan = jeda, cuma tampil poster.
  const video = document.querySelector('.video-isi');
  if (video) {
    // Poster tegak buat HP (video HP 9:16); poster atribut cuma bisa satu.
    if (window.matchMedia('(max-width: 640px)').matches && video.dataset.posterHp) video.poster = video.dataset.posterHp;
    const atur = () => { if (pelan.matches) video.pause(); else video.play().catch(() => {}); };
    atur();
    pelan.addEventListener('change', atur);
  }
})();
