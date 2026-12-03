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

  // 4. Video demo: dua versi terpasang (lebar 16:9 & tegak 9:16). CSS yang memilih mana yang
  //    tampil ngikutin LEBAR BROWSER (batas 720px). Nggak ada muat ulang waktu pindah ukuran,
  //    jadi nggak kedip. JS cuma memutar yang tampil, menjeda yang tersembunyi, dan
  //    menyamakan detiknya. Kurangi Gerakan = dijeda, cuma poster.
  const vLebar = document.querySelector('.versi-lebar');
  const vHp = document.querySelector('.versi-hp');
  if (vLebar && vHp) {
    const sempit = window.matchMedia('(max-width: 720px)');
    let aktif = null;
    const putar = (v) => { if (pelan.matches) v.pause(); else v.play().catch(() => {}); };
    const pilih = () => {
      const baru = sempit.matches ? vHp : vLebar;
      const lama = baru === vHp ? vLebar : vHp;
      if (aktif && aktif !== baru && lama.currentTime) {
        try { baru.currentTime = lama.currentTime % (baru.duration || Infinity); } catch {}
      }
      lama.pause();
      aktif = baru;
      putar(baru);
    };
    pilih();
    sempit.addEventListener('change', pilih);
    pelan.addEventListener('change', () => putar(aktif));
  }

  // 5. Form "Jadi tester": email → Supabase (Edge Function daftar-tester) → link TestFlight via email.
  const URL_TESTER = 'https://qposevsoknyggvirytmp.supabase.co/functions/v1/daftar-tester';
  const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PESAN = {
    'email-tidak-valid': 'Email-nya belum benar. Cek lagi ya.',
    'terlalu-sering': 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
  };
  document.querySelectorAll('.form-tester').forEach((form) => {
    const input = form.querySelector('input[type="email"]');
    const status = form.querySelector('.form-status');
    const salah = (teks) => {
      form.classList.add('is-error');
      status.textContent = teks;
      form.classList.remove('is-goyang'); void form.offsetWidth; form.classList.add('is-goyang');
      input.focus();
    };
    input.addEventListener('input', () => {
      if (!form.classList.contains('is-error')) return;
      form.classList.remove('is-error');
      status.textContent = status.dataset.awal;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.classList.contains('is-kirim')) return;
      const email = input.value.trim().toLowerCase();
      if (!POLA_EMAIL.test(email)) return salah(PESAN['email-tidak-valid']);
      form.classList.remove('is-error');
      form.classList.add('is-kirim');
      status.textContent = 'Mendaftarkan…';
      try {
        const r = await fetch(URL_TESTER, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, situs: form.querySelector('.jebakan').value, sumber: form.dataset.sumber }),
        });
        const d = await r.json().catch(() => ({}));
        form.classList.remove('is-kirim');
        if (!r.ok || !d.ok) return salah(PESAN[d.error] || 'Lagi ada gangguan. Coba lagi sebentar, atau email info@affili.id.');
        form.classList.add('is-sukses');
        form.querySelector('.form-sukses').focus({ preventScroll: true });
      } catch {
        form.classList.remove('is-kirim');
        salah('Koneksi bermasalah. Coba lagi sebentar.');
      }
    });
  });
  // Tombol "Jadi tester" di navbar: gulir ke atas lalu fokus ke kolom email.
  document.querySelectorAll('a[href="#daftar"], a[href="/#daftar"]').forEach((a) => a.addEventListener('click', () => {
    const el = document.getElementById('email-hero');
    if (el) setTimeout(() => el.focus({ preventScroll: true }), pelan.matches ? 0 : 450);
  }));
})();
