-- Hak akses sekecil mungkin + batas ukuran data. Audit keamanan 2026-10-04.

-- ---------------------------------------------------------------------------
-- 1. Cabut hak yang nggak dipakai
-- ---------------------------------------------------------------------------
-- Ternyata `anon` (siapa pun, tanpa login) punya SELECT/INSERT/UPDATE/DELETE di
-- semua tabel public — hak bawaan skema public Supabase. Yang nahan selama ini
-- cuma RLS. RLS tetap jalan, tapi satu lapis pengaman doang itu rapuh: satu
-- policy yang kelupaan `to authenticated` langsung kebuka ke internet.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- chat_kuota & laporan cuma disentuh Edge Function (service role). App nggak
-- pernah, jadi user yang login pun nggak butuh hak apa-apa di situ.
revoke all on public.chat_kuota, public.laporan from authenticated;

-- Tiga tabel milik user: cuma empat hak yang emang dipakai app. Sisanya
-- (TRUNCATE, REFERENCES, TRIGGER) dicabut — TRUNCATE nggak lewat RLS sama sekali.
revoke all on public.profil, public.script, public.simpanan from authenticated;
grant select, insert, update, delete on public.profil, public.script, public.simpanan to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Batas ukuran data
-- ---------------------------------------------------------------------------
-- Tanpa batas, satu user bisa nulis baris berukuran megabyte lewat API dan
-- ngabisin kuota database. Batasnya jauh di atas pemakaian wajar; app juga
-- motong di sisi HP (maxLength + syncMap) biar sinkron nggak pernah mentok.
alter table public.script
  add constraint script_produk_panjang check (char_length(produk) <= 500),
  add constraint script_premis_panjang check (char_length(premis) <= 300),
  add constraint script_isi_panjang check (
    char_length(hook) + char_length(body) + char_length(reveal) + char_length(cta)
    + coalesce(char_length(visual), 0) <= 8000),
  add constraint script_teks_panjang check (char_length(coalesce(teks, '')) <= 10000),
  add constraint script_caption_panjang check (char_length(coalesce(caption, '')) <= 4000),
  add constraint script_hashtag_jumlah check (coalesce(array_length(hashtag, 1), 0) <= 30),
  add constraint script_label_panjang check (char_length(kategori) <= 60 and char_length(tone) <= 60);

alter table public.profil
  add constraint profil_nama_panjang check (char_length(nama) <= 60),
  add constraint profil_setelan_ukuran check (pg_column_size(setelan) <= 8192);

alter table public.simpanan
  add constraint simpanan_teks_panjang check (char_length(teks) <= 10000);

alter table public.laporan
  add constraint laporan_panjang check (char_length(isi) <= 10000 and char_length(coalesce(alasan, '')) <= 1000);

-- ---------------------------------------------------------------------------
-- 3. Bucket foto: cuma gambar, maksimal 5 MB
-- ---------------------------------------------------------------------------
-- Tanpa ini bucket nerima file apa pun ukuran berapa pun — video 2 GB atau
-- file .exe yang dinamain .jpg.
update storage.buckets
set file_size_limit = 5 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
where id = 'foto';
