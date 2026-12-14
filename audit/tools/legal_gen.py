import re
import os
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web') + '/'
EMAIL = 'info@affili.id'
M = f'<a href="mailto:{EMAIL}">{EMAIL}</a>'

IKON = {
 'tameng': '<path d="M12 3l7 3v5c0 4.4-3 8.3-7 9.5C8 19.3 5 15.4 5 11V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
 'hp': '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
 'kilau': '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"/>',
 'hapus': '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
 'orang': '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.8-3.6 3.4-5.5 6.5-5.5 1.4 0 2.7.4 3.8 1.1"/><path d="M15.5 18l2 2 4-4"/>',
 'cek': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 10"/>',
 'dok': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
 'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/>',
}
def ikon(n): return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{IKON[n]}</svg>'

SKRIP = r'''  <script>
    /* Arah geser antar halaman: urutan tab Bantuan → Privasi → Syarat. */
    (function () {
      var u = ['bantuan', 'kebijakan-privasi', 'syarat-ketentuan'];
      var ke = function (url) { var h = new URL(url, location.href).pathname.replace(/^\/|\.html$/g, ''); return u.indexOf(h); };
      var simpan = function (url) {
        var a = ke(location.href), b = ke(url);
        if (a > -1 && b > -1 && a !== b) sessionStorage.setItem('arah', b > a ? 'maju' : 'mundur');
      };
      var arah = sessionStorage.getItem('arah');
      if (arah) { document.documentElement.dataset.arah = arah; sessionStorage.removeItem('arah'); }
      addEventListener('pageswap', function (e) { var t = e.activation && e.activation.entry; if (t) simpan(t.url); });
      addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a) simpan(a.href); }, true);
    })();
  </script>
'''

def halaman(slug, judul, judul_tab, deskripsi, pengantar, ringkas, pasal, tgl='28 November 2026', kontak=('Ada pertanyaan?', 'Email kami, dibalas paling lambat 3 x 24 jam kerja.'), og='article'):
    urutan = [('bantuan', 'Bantuan'), ('kebijakan-privasi', 'Privasi'), ('syarat-ketentuan', 'Syarat')]
    tab = ''.join(
        f'<a href="{s}"{" aria-current=\"page\"" if s == slug else ""}>'
        + ('<span class="tab-pill" aria-hidden="true"></span>' if s == slug else '')
        + f'<span class="tab-teks" style="view-transition-name: tab-{n}">{t}</span></a>'
        for n, (s, t) in enumerate(urutan))
    rk = ''.join(f'<li>{ikon(i)}<div><strong>{a}</strong><span>{b}</span></div></li>' for i, a, b in (ringkas or []))
    toc, isi = [], []
    for n, (id_, h, body) in enumerate(pasal, 1):
        toc.append(f'<li><a href="#{id_}" data-nav="{id_}"><span>{n}</span>{h}</a></li>')
        isi.append(f'<section class="pasal" id="{id_}" aria-labelledby="j-{id_}">\n<h2 id="j-{id_}"><span>{n}</span>{h}</h2>\n{body.strip()}\n</section>')
    return f'''<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{judul_tab} — Affili</title>
  <meta name="description" content="{deskripsi}">
  <meta name="theme-color" content="#F5F2EC">
  <link rel="canonical" href="https://affili.id/{slug}">
  <meta property="og:title" content="{judul_tab} — Affili">
  <meta property="og:description" content="{deskripsi}">
  <meta property="og:url" content="https://affili.id/{slug}">
  <meta property="og:image" content="https://affili.id/assets/og.png">
  <meta property="og:type" content="{og}">
  <link rel="icon" href="assets/favicon.png">
  <link rel="preload" href="fonts/plus-jakarta-sans-800.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="legal.css">
{SKRIP}</head>
<body>
  <header class="nav-wadah">
    <nav class="nav" aria-label="Utama">
      <a class="merek" href="/" aria-label="Affili, ke beranda">
        <img src="assets/logo.svg" alt="" width="32" height="32"><span>affili</span>
      </a>
      <div class="nav-tautan">
        <a href="/#fitur">Fitur</a>
        <a href="/#cara-kerja">Cara kerja</a>
        <a href="bantuan"{" class=\"aktif\" aria-current=\"page\"" if slug == "bantuan" else ""}>Bantuan</a>
      </div>
      <a class="tombol tombol-gelap nav-unduh" href="/#daftar">Jadi tester</a>
    </nav>
  </header>

  <main class="legal">
    <div class="wadah">
      <div class="legal-kepala">
        <nav class="legal-tab" aria-label="Bantuan dan dokumen">{tab}</nav>
      </div>
      <div class="legal-geser">
      <div class="legal-kepala">
        <h1>{judul}</h1>
        {f'<p class="legal-tgl">Berlaku sejak {tgl}</p>' if tgl else ''}
        <p class="legal-pengantar">{pengantar}</p>
      </div>

      {f'<section class="ringkas" aria-labelledby="judul-ringkas"><h2 id="judul-ringkas">Singkatnya</h2><ul>{rk}</ul></section>' if ringkas else ''}

      <div class="legal-badan">
        <nav class="daftar-isi" aria-label="Daftar isi">
          <p>Daftar isi</p>
          <ol>{''.join(toc)}</ol>
        </nav>
        <div class="legal-isi">
{chr(10).join(isi)}
          <section class="legal-kontak" aria-labelledby="judul-kontak">
            <div>
              <h2 id="judul-kontak">{kontak[0]}</h2>
              <p>{kontak[1]}</p>
            </div>
            <a class="tombol" href="mailto:{EMAIL}?subject={judul_tab.replace(' ', '%20').replace('&amp;', '%26')}">{EMAIL}</a>
          </section>
        </div>
      </div>
      </div>
    </div>
  </main>

  <footer class="kaki">
    <div class="wadah kaki-isi">
      <div class="kaki-merek"><img src="assets/logo.svg" alt="" width="28" height="28"><span>© 2026 Affili · Indonesia</span></div>
      <nav class="kaki-tautan" aria-label="Kaki halaman">
        <a href="kebijakan-privasi">Kebijakan Privasi</a>
        <a href="syarat-ketentuan">Syarat &amp; Ketentuan</a>
        <a href="bantuan">Bantuan</a>
      </nav>
    </div>
  </footer>
  <script src="app.js" defer></script>
</body>
</html>
'''

privasi = halaman('kebijakan-privasi', 'Kebijakan Privasi', 'Kebijakan Privasi',
  'Data apa yang disimpan Affili, untuk apa, ke mana dikirim, dan cara menghapusnya.',
  'Affili adalah aplikasi untuk membantu kamu bikin script, menjadwalkan, dan merekam konten affiliate. Halaman ini menjelaskan data apa yang kami simpan, kenapa, ke mana data itu dikirim, dan cara menghapusnya. Kebijakan ini disusun mengikuti Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi. Pengelola: Tim Affili, Indonesia.',
  [('tameng', 'Tanpa iklan dan pelacak', 'Kami tidak memakai analitik pihak ketiga dan tidak menjual data siapa pun.'),
   ('hp', 'Video tetap di HP-mu', 'Hasil rekaman hanya disimpan di Galeri, tidak pernah dikirim ke server.'),
   ('kilau', 'AI cuma tahu soal produk', 'Yang dikirim ke OpenAI: info produk yang kamu isi. Email dan namamu tidak.'),
   ('hapus', 'Hapus akun, data ikut hilang', 'Data di server langsung dihapus permanen dari menu Akun.')],
  [('data', 'Data yang kami simpan', f'''
<table class="tabel-data">
  <thead><tr><th scope="col">Data</th><th scope="col">Untuk apa</th><th scope="col">Disimpan di</th></tr></thead>
  <tbody>
  <tr><td>Email dan nama</td><td>Membuat dan masuk ke akun. Kalau masuk pakai Google, kami menerima email dan nama dari akun Google-mu.</td><td>Server (Supabase, Singapura)</td></tr>
  <tr><td>Script, nama produk, catatan, jadwal syuting, caption, hashtag</td><td>Fitur utama aplikasi, dan supaya bisa dibuka di HP lain.</td><td>HP-mu dan server</td></tr>
  <tr><td>Foto produk</td><td>Pengingat saat syuting.</td><td>HP-mu</td></tr>
  <tr><td>Video rekaman</td><td>Hasil rekamanmu.</td><td>Hanya Galeri HP-mu. Video tidak pernah dikirim ke server kami.</td></tr>
  <tr><td>Setelan (pengingat, default script, posisi prompter)</td><td>Menyimpan pilihanmu.</td><td>HP-mu</td></tr>
  <tr><td>Email pendaftar tester (form di affili.id)</td><td>Mengirim link undangan TestFlight dan kabar soal uji coba Affili. Alamat IP disimpan dalam bentuk acak (hash) untuk mencegah spam.</td><td>Server (Supabase, Singapura). Bisa dihapus kapan saja atas permintaanmu.</td></tr>
  <tr><td>Data teknis (alamat IP, waktu akses)</td><td>Keamanan dan mencatat percobaan login yang mencurigakan.</td><td>Log server, dihapus otomatis oleh penyedia server</td></tr>
  </tbody>
</table>
<p class="catatan">Kami <strong>tidak</strong> memakai iklan, pelacak, atau analitik pihak ketiga, dan <strong>tidak</strong> menjual data siapa pun.</p>'''),
   ('izin', 'Izin di HP', '''
<ul>
  <li><strong>Kamera dan mikrofon</strong>: merekam video sambil membaca script, dan memotret produk.</li>
  <li><strong>Foto</strong>: memilih foto produk, dan menyimpan hasil rekaman ke Galeri.</li>
  <li><strong>Kalender</strong>: hanya kalau kamu mencentang "Simpan ke Kalender HP".</li>
  <li><strong>Notifikasi</strong>: pengingat sebelum jadwal syuting. Bisa dimatikan di layar Akun.</li>
</ul>
<p>Semua izin bisa kamu cabut kapan saja lewat Pengaturan iPhone.</p>'''),
   ('pihak-lain', 'Pihak lain yang ikut memproses data', '''
<ul>
  <li><strong>Supabase</strong> (server di Singapura): menyimpan akun dan script.</li>
  <li><strong>OpenAI</strong> (Amerika Serikat): saat kamu memakai "Bikin pakai AI", nama produk, catatan, kategori, dan gaya bahasa yang kamu isi dikirim ke OpenAI untuk dibuatkan script. Email dan namamu tidak ikut dikirim. Sesuai kebijakan OpenAI untuk layanan API, data ini tidak dipakai untuk melatih model mereka.</li>
  <li><strong>Google</strong>: hanya kalau kamu memilih masuk dengan Google.</li>
  <li><strong>Hostinger</strong> (layanan email): mengirim dan menerima email dari info@affili.id, termasuk email link tester.</li>
  <li><strong>Apple TestFlight</strong>: kalau kamu ikut uji coba, pemasangan versi tester diatur oleh Apple sesuai kebijakan privasi Apple.</li>
</ul>
<p>Karena sebagian penyedia berada di luar Indonesia, datamu dapat ditransfer ke luar negeri. Kami hanya memakai penyedia yang menerapkan standar keamanan setara.</p>'''),
   ('lama-simpan', 'Berapa lama disimpan', '''
<p>Data akun dan script disimpan selama akunmu ada. Kalau kamu menghapus akun, data di server dihapus saat itu juga, dan salinan cadangan penyedia server ikut terhapus sesuai siklus cadangan mereka.</p>'''),
   ('hapus-akun', 'Menghapus akun dan data', f'''
<p>Buka <strong>Akun → Hapus akun</strong> di aplikasi. Akun, semua script, dan foto produk di server langsung dihapus permanen. Video di Galeri HP-mu tidak ikut terhapus karena itu file milikmu. Kalau tidak bisa membuka aplikasi, kirim permintaan ke {M}.</p>'''),
   ('hak', 'Hak kamu', f'''
<p>Kamu berhak meminta salinan datamu, memperbaiki data yang salah, menarik persetujuan, dan meminta penghapusan. Hubungi {M}. Kami membalas paling lambat 3 x 24 jam kerja.</p>'''),
   ('keamanan', 'Keamanan', '''
<p>Koneksi ke server selalu terenkripsi (HTTPS). Setiap akun hanya bisa membaca datanya sendiri. Kunci admin server tidak pernah disimpan di aplikasi.</p>'''),
   ('usia', 'Usia', '''
<p>Affili ditujukan untuk pengguna berusia 18 tahun ke atas. Kami tidak sengaja mengumpulkan data anak. Kalau kamu tahu ada akun milik anak di bawah 18 tahun, kabari kami supaya bisa dihapus.</p>'''),
   ('perubahan', 'Perubahan kebijakan', '''
<p>Kalau kebijakan ini berubah, tanggal di atas ikut berubah, dan perubahan besar kami umumkan di aplikasi sebelum berlaku.</p>'''),
  ], tgl='2 Desember 2026')

syarat = halaman('syarat-ketentuan', 'Syarat &amp; Ketentuan', 'Syarat &amp; Ketentuan',
  'Aturan memakai Affili: akun, script buatan AI, yang tidak boleh, dan batas tanggung jawab.',
  'Dengan membuat akun atau memakai Affili, kamu setuju dengan syarat berikut. Affili dikelola oleh Tim Affili, Indonesia.',
  [('orang', 'Khusus 18 tahun ke atas', 'Sama seperti syarat program affiliate di marketplace.'),
   ('cek', 'Cek dulu script AI-nya', 'Hasil AI bisa keliru. Klaim di videomu tetap tanggung jawabmu.'),
   ('dok', 'Script-mu milikmu', 'Semua script yang kamu buat di Affili adalah milikmu.'),
   ('info', 'Bukan bagian dari TikTok', 'Affili aplikasi independen, tidak berafiliasi dengan TikTok atau ByteDance.')],
  [('pengguna', 'Siapa yang boleh memakai', '''
<p>Kamu harus berusia minimal 18 tahun. Program affiliate di marketplace pada umumnya juga mensyaratkan usia ini.</p>'''),
   ('akun', 'Akun', '''
<ul>
  <li>Jaga kerahasiaan password-mu. Aktivitas di akunmu menjadi tanggung jawabmu.</li>
  <li>Kamu bisa menghapus akun kapan saja lewat <strong>Akun → Hapus akun</strong>.</li>
</ul>'''),
   ('script-ai', 'Script buatan AI', '''
<p class="peringatan">Script dibuat oleh AI berdasarkan informasi yang kamu isi. Hasilnya bisa keliru. <strong>Periksa dulu sebelum dipakai.</strong></p>
<ul>
  <li>Kamu bertanggung jawab atas setiap klaim yang kamu ucapkan di video, termasuk klaim kesehatan, kecantikan, dan harga. Jangan mengucapkan klaim yang tidak benar tentang produk.</li>
  <li>Patuhi aturan platform tempat kamu memposting, termasuk aturan konten dan affiliate.</li>
  <li>Script yang kamu buat adalah milikmu.</li>
</ul>'''),
   ('larangan', 'Yang tidak boleh', '''
<ul>
  <li>Memakai Affili untuk konten yang menipu, melanggar hukum, atau melanggar hak orang lain.</li>
  <li>Mencoba membobol, mengganggu, atau membebani sistem Affili secara berlebihan.</li>
  <li>Menjual kembali atau menyalin layanan Affili tanpa izin.</li>
</ul>
<p>Akun yang melanggar dapat kami batasi atau tutup.</p>'''),
   ('bukan-tiktok', 'Bukan bagian dari TikTok', '''
<p>Affili adalah aplikasi independen. Affili tidak berafiliasi dengan, tidak didukung oleh, dan tidak disponsori oleh TikTok atau ByteDance. Nama dan merek platform lain milik pemiliknya masing-masing.</p>'''),
   ('berbayar', 'Paket berbayar', '''
<p>Saat paket berbayar tersedia, pembayaran dan pembatalan langganan diproses lewat App Store, dan permintaan refund diajukan ke Apple sesuai kebijakan mereka. Harga selalu ditampilkan sebelum kamu membayar. Tidak ada biaya tersembunyi.</p>'''),
   ('tanggung-jawab', 'Batas tanggung jawab', '''
<p>Affili disediakan apa adanya. Kami berusaha menjaga layanan tetap berjalan dan datamu aman, tapi kami tidak menjamin layanan selalu tersedia atau bebas dari kesalahan. Kami tidak bertanggung jawab atas hasil penjualan, keputusan platform terhadap kontenmu, maupun kerugian dari pemakaian script tanpa diperiksa.</p>'''),
   ('perubahan', 'Perubahan', '''
<p>Syarat ini bisa berubah. Perubahan besar kami umumkan di aplikasi sebelum berlaku.</p>'''),
   ('hukum', 'Hukum yang berlaku', '''
<p>Syarat ini tunduk pada hukum Republik Indonesia.</p>'''),
   ('kontak', 'Kontak', f'''
<p>Untuk pertanyaan soal syarat ini, email {M}.</p>'''),
  ])

def faq(*qa):
    return '<div class="faq">' + ''.join(f'<details><summary>{q}</summary><div class="jawab">{a}</div></details>' for q, a in qa) + '</div>'

bantuan = halaman('bantuan', 'Bantuan', 'Bantuan',
  'Pertanyaan umum soal Affili: mulai tanpa akun, AI, jadwal, rekam, dan menghapus akun.',
  'Jawaban singkat buat pertanyaan yang paling sering. Belum ketemu? Email kami di bagian bawah.',
  None,
  [('mulai', 'Mulai pakai', faq(
     ('Gimana cara jadi tester?', '<p>Affili lagi tahap uji coba lewat TestFlight. Isi email di <a href="/#daftar">beranda</a>, link undangannya kami kirim ke email itu. Buka link-nya dari iPhone, pasang app TestFlight, lalu tap <strong>Install</strong>.</p><p>Belum dapat email? Cek folder Spam, atau email <a href="mailto:info@affili.id">info@affili.id</a>.</p>'),
     ('Harus bikin akun dulu?', '<p>Nggak. Di layar Masuk, tap <strong>Coba tanpa akun</strong>. Script-mu tersimpan di HP itu. Kalau mau aman dan bisa dibuka di HP lain, daftar kapan saja dari menu Akun, script yang sudah ada ikut pindah.</p>'))),
   ('ai', 'Script pakai AI', faq(
     ('Data apa yang dikirim ke AI?', '<p>Saat kamu tap <strong>Bikin script</strong>, nama produk, kategori, catatan, serta pilihan gaya dan durasi dikirim ke OpenAI lewat server Affili. Foto produk, nama, email, dan video rekamanmu tidak dikirim.</p><p>App minta izinmu sekali sebelum yang pertama. Izin itu bisa dicabut di <strong>Akun → Privasi &amp; AI</strong>; kamu tetap bisa nulis script sendiri.</p>'),
     ('Ada batas pakai AI?', '<p>Ada batas harian per akun supaya layanan tetap lancar buat semua orang. Kalau sudah habis, coba lagi besok, atau pakai <strong>Tulis sendiri</strong>.</p>'),
     ('Hasil AI-nya nggak pantas atau salah. Gimana?', '<p>Buka kartu script-nya, tap <strong>Laporkan hasil AI</strong>. Script itu dihapus dari jadwalmu dan laporannya masuk ke kami.</p>'))),
   ('jadwal-rekam', 'Jadwal &amp; rekam', faq(
     ('Jadwalnya bisa masuk Kalender iPhone?', '<p>Bisa. Centang <strong>Simpan ke Kalender HP</strong> waktu bikin script, atau buka script di Kalender lalu tap <strong>Tambah ke Kalender HP</strong>. Hapus script di Affili ikut menghapus acaranya.</p>'),
     ('Videonya tersimpan di mana?', '<p>Di Galeri (Foto) iPhone-mu. Affili nggak nyimpan salinan videomu di server.</p>'))),
   ('akun', 'Akun &amp; data', faq(
     ('Cara menghapus akun?', '<p>Buka <strong>Akun → Hapus akun</strong> di app. Akun dan data di server dihapus permanen saat itu juga. Video di Galeri tetap ada di HP-mu.</p>'),
     ('Data apa saja yang disimpan Affili?', '<p>Ringkasnya: akun, script, dan jadwalmu. Video tetap di HP. Rinciannya ada di <a href="kebijakan-privasi">Kebijakan Privasi</a>.</p>'))),
  ], tgl=False, kontak=('Masih butuh bantuan?', 'Kirim email, sertakan screenshot kalau ada. Kami balas secepatnya.'), og='website')
open(WEB + 'bantuan.html', 'w').write(bantuan)
open(WEB + 'kebijakan-privasi.html', 'w').write(privasi)
open(WEB + 'syarat-ketentuan.html', 'w').write(syarat)
print('ok')
