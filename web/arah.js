// Dipindah dari skrip inline halaman legal biar CSP tanpa 'unsafe-inline'.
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
