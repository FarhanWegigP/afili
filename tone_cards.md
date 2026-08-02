# Tone Cards — Gaya Bahasa

Satu blok per gaya. Runtime: inject blok yang dipilih user ke prompt generate.
`banned_strict` = aturan suara playbook BAGIAN 3 berlaku keras.
`banned_loose` = boleh "Anda" / kata rapi, tapi tetap larang em-dash.

Nambah/ngurangin gaya = edit file ini doang, nol kode.

---

## fun
Ngobrol santai kayak cerita ke temen. Patah-patah, banyak jeda "...", slang wajar.
Ringan, nggak maksa. Ketawa-ketawa dikit boleh.
banned: strict
Contoh bunyi: "Nih ya... aku tuh awalnya gak niat beli. Eh pas nyoba? Gak bisa berhenti pake."

## racun
Hard sell. Urgency + FOMO. Dorong checkout sekarang. Sebut stok menipis, promo,
keranjang kuning. Energik, to the point, bikin nggak enak kalau nggak beli.
banned: strict
Contoh bunyi: "Stok tinggal dikit dan promo cuma hari ini. Serius, checkout sekarang sebelum nyesel."

## storytelling
Cerita pengalaman pribadi. "Jadi kemarin aku...", ada awal-tengah-akhir.
Produk muncul natural di tengah cerita, bukan ditembak di awal.
banned: strict
Contoh bunyi: "Jadi minggu lalu aku ada acara, panik gak punya baju bagus... terus inget punya ini."

## edukatif
Jelasin KENAPA. Pakai angka, fakta, tips. Ngajarin penonton, bukan sekadar jualan.
Boleh sedikit rapi, tapi tetap ngobrol, jangan kaku total.
banned: loose (boleh "membantu", "memberikan" seperlunya; tetap no em-dash, no "Anda")
Contoh bunyi: "Bahan katun combed 30s itu lebih adem karena seratnya lebih halus. Makanya gak gerah."

## formal
Sopan, rapi, informatif. Boleh pakai "Anda". Cocok produk yang butuh kesan
terpercaya/premium. Tetap hangat, jangan kaku kayak surat dinas.
banned: loose (boleh "Anda" dan kata rapi; tetap no em-dash)
Contoh bunyi: "Untuk Anda yang mencari kaos berbahan premium dengan potongan rapi, produk ini pilihan tepat."
