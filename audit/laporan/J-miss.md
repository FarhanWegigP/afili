# J — Tombol mati / kontrol yang kelihatan tapi nggak berguna (30 Nov 2026)

Scan otomatis semua `Tap`/`Pressable`/`TouchableOpacity` di screens/ & components/
(parser sadar kurung kurawal): **0** tombol tanpa `onPress`, **0** `onPress` kosong.

| Temuan | Status | Commit |
|---|---|---|
| Home: tombol "+" ketutup kotak maskot hero (nggak bisa dipencet) & dobel sama "Bikin script baru" | dibuang | b2657aa (afili-e8) |
| Maskot dekoratif absolute nangkep ketukan (Home quest/rekam, Calendar, CreateScript, KartuSegera) | `pointerEvents: 'none'` | b2657aa |
| Akun: Switch iOS 26 meleset nimpa judul seksi | diganti `components/Saklar` | 319b42c |
| Kalender, hari kosong: tombol "Rekam" redup nggak bisa dipencet + "+" tanpa label | jadi satu tombol "+ Bikin script buat tanggal ini" | (commit ini) |
| Disabled yang SAH (dibiarkan): tombol saat sibuk/merekam, tanggal "mati" di MonthGrid, lampu di kamera depan, "Ada di Kalender HP" | — | — |

Sisa yang perlu dicek di HP: elemen yang ketutup view lain (overlay) cuma kelihatan
saat dipencet beneran — tolong laporkan kalau nemu.
