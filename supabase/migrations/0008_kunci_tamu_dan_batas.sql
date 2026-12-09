-- Audit keamanan 2026-12 (laporan M, K-2): tamu & akun gratis nggak boleh bisa
-- ngegembungin DB/Storage tanpa batas. Plus dua bersih-bersih kecil
-- (handle_new_user, pakai_kuota).
--
-- Cara pakai: SQL Editor di dashboard Supabase, tempel semua, Run — atau
-- `supabase db push`. Aman dijalankan ulang (idempoten).

-- ---------------------------------------------------------------------------
-- 1. Tamu (sesi anonim) nggak boleh nulis apa pun
-- ---------------------------------------------------------------------------
-- Sesi dari signInAnonymously itu role `authenticated` biasa, cuma JWT-nya
-- bawa `is_anonymous: true`. Policy lama ("... sendiri") cuma ngecek
-- kepemilikan, jadi tamu bisa insert ribuan baris. Policy RESTRICTIVE di-AND
-- dengan policy permissive yang udah ada: dua-duanya harus lolos.
--
-- Dibaca dari klaim JWT (bukan join ke auth.users) biar murah; (select ...)
-- biar dihitung sekali per query. Klaim nggak ada = dianggap bukan tamu
-- (token service_role / token lama).
drop policy if exists "bukan tamu" on public.script;
create policy "bukan tamu" on public.script
  as restrictive for all to authenticated
  using      ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);

drop policy if exists "bukan tamu" on public.simpanan;
create policy "bukan tamu" on public.simpanan
  as restrictive for all to authenticated
  using      ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);

-- Profil: tamu tetap boleh BACA baris profilnya sendiri (dibikin otomatis oleh
-- handle_new_user), tapi nggak boleh nulis. Satu policy per perintah, karena
-- RESTRICTIVE `for all` juga bakal ngunci SELECT.
drop policy if exists "bukan tamu insert" on public.profil;
create policy "bukan tamu insert" on public.profil
  as restrictive for insert to authenticated
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);
drop policy if exists "bukan tamu update" on public.profil;
create policy "bukan tamu update" on public.profil
  as restrictive for update to authenticated
  using      ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);
drop policy if exists "bukan tamu delete" on public.profil;
create policy "bukan tamu delete" on public.profil
  as restrictive for delete to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);

-- ---------------------------------------------------------------------------
-- 2. Storage `foto`: tutup dulu
-- ---------------------------------------------------------------------------
-- App belum pernah upload ke Storage (foto produk masih lokal, lihat
-- mobile/lib/syncMap.ts LOKAL_SAJA). Policy yang kebuka cuma jadi hosting
-- gratis lewat signed URL. Begitu fitur upload dibikin: bikin policy per
-- operasi (insert/select/delete), plus RESTRICTIVE "bukan tamu" kayak di atas,
-- plus batas jumlah file.
drop policy if exists "foto sendiri" on storage.objects;

-- ---------------------------------------------------------------------------
-- 3. `simpanan` belum dipakai app sama sekali
-- ---------------------------------------------------------------------------
-- grep mobile/: nggak ada .from('simpanan'). Hak dicabut sampai fiturnya ada;
-- tabel & policy dibiarkan biar nanti tinggal grant lagi:
--   grant select, insert, update, delete on public.simpanan to authenticated;
revoke all on public.simpanan from authenticated;

-- ---------------------------------------------------------------------------
-- 4. Batas panjang kolom yang kelewat di 0004
-- ---------------------------------------------------------------------------
-- NOT VALID: baris LAMA nggak dicek waktu migrasi ini jalan (jadi satu baris
-- aneh di data lama nggak bikin migrasi gagal dan nggak ngunci tabel lama-lama),
-- tapi semua INSERT/UPDATE sejak sekarang tetap dicek. Catatan: baris lama yang
-- melanggar bakal ditolak kalau di-UPDATE. Setelah yakin data lama bersih,
-- jalankan (opsional):
--   alter table public.script   validate constraint script_id_panjang;   -- dst.
--
-- Angka disamain dengan mobile/lib/syncMap.ts BATAS (id 64, sasaran 300,
-- fotoPath 200, hashtag 30 x tagPanjang 100).
-- hashtag: array_length(...,1) di 0004 cuma ngitung dimensi pertama; array 2
-- dimensi (30 x 100000) lolos. ndims = 1 + total isi dibatasi.
alter table public.script drop constraint if exists script_id_panjang;
alter table public.script drop constraint if exists script_sasaran_panjang;
alter table public.script drop constraint if exists script_foto_path_panjang;
alter table public.script drop constraint if exists script_hashtag_bentuk;
alter table public.script
  add constraint script_id_panjang check (char_length(id) between 1 and 64) not valid,
  add constraint script_sasaran_panjang check (char_length(coalesce(sasaran, '')) <= 300) not valid,
  add constraint script_foto_path_panjang check (char_length(coalesce(foto_path, '')) <= 200) not valid,
  add constraint script_hashtag_bentuk check (
    hashtag is null
    or (coalesce(array_ndims(hashtag), 1) = 1
        and char_length(array_to_string(hashtag, '')) <= 3000)
  ) not valid;

alter table public.simpanan drop constraint if exists simpanan_id_panjang;
alter table public.simpanan
  add constraint simpanan_id_panjang check (char_length(id) between 1 and 64) not valid;

-- ---------------------------------------------------------------------------
-- 5. Batas jumlah baris per user
-- ---------------------------------------------------------------------------
-- CHECK cuma per baris; tanpa ini satu akun bisa nulis jutaan script.
-- Trigger AFTER INSERT per STATEMENT dengan transition table: dihitung sekali
-- per statement per user (bukan per baris), dan baris yang lewat jalur
-- upsert-konflik (jadi UPDATE) nggak ikut dihitung — sinkron app pakai upsert.
--
-- Yang dihitung SEMUA baris user, termasuk yang dihapus lunak (deleted_at):
-- batu nisan juga makan tempat, dan kalau nggak dihitung orang bisa
-- insert-hapus-insert terus.
--
-- Advisory lock per user bikin dua statement barengan antre: yang kedua baru
-- ngitung setelah yang pertama commit, jadi nggak bisa dua-duanya lolos.
-- Lewat batas = seluruh statement dibatalkan (errcode 53400 / check_violation
-- biar gampang dibedain di app).
create index if not exists script_user on public.script (user_id);
create index if not exists simpanan_user_semua on public.simpanan (user_id);

create or replace function public.batas_baris()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  batas int := tg_argv[0]::int;
  r record;
  n int;
begin
  for r in select distinct b.user_id from baru b loop
    perform pg_advisory_xact_lock(hashtextextended(tg_table_name || ':' || r.user_id::text, 0));
    execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name)
      into n using r.user_id;
    if n > batas then
      raise exception 'batas_baris: maksimal % baris di % per akun', batas, tg_table_name
        using errcode = '23514';
    end if;
  end loop;
  return null;
end $$;

revoke all on function public.batas_baris() from public, anon, authenticated;

drop trigger if exists script_batas_baris on public.script;
create trigger script_batas_baris
  after insert on public.script
  referencing new table as baru
  for each statement execute function public.batas_baris('5000');

drop trigger if exists simpanan_batas_baris on public.simpanan;
create trigger simpanan_batas_baris
  after insert on public.simpanan
  referencing new table as baru
  for each statement execute function public.batas_baris('5000');

-- ---------------------------------------------------------------------------
-- 6. handle_new_user: nama kepanjangan dipotong, bukan bikin signup gagal
-- ---------------------------------------------------------------------------
-- Dulu nama Google/Apple > 60 karakter nabrak CHECK profil_nama_panjang dan
-- signup-nya 500. Karakter kontrol sekalian dibuang.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profil (id, nama)
  values (
    new.id,
    left(regexp_replace(coalesce(new.raw_user_meta_data->>'name', ''), '[[:cntrl:]]', '', 'g'), 60)
  )
  on conflict (id) do nothing;
  return new;
end $$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Buang fungsi yang nggak dipanggil siapa pun
-- ---------------------------------------------------------------------------
-- pakai_kuota (chatbot lama, 0001): grep supabase/functions + mobile/ = nol
-- pemanggil. `llm` pakai pakai_ai. Tabel chat_kuota & sapu_kuota dibiarkan
-- (nggak bisa diakses klien, nggak berbahaya).
drop function if exists public.pakai_kuota(uuid, int);
