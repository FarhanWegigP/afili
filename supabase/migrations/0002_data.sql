-- Rumah buat data yang sekarang masih numpuk di HP.
--
-- PENTING: bikin tabel ini NGGAK bikin data langsung kesinkron. Ini cuma
-- nyiapin tempatnya. Kode yang mindahin data nyusul belakangan, bertahap.
-- Yang dikerjain sekarang cuma yang mahal diubah nanti: BENTUKNYA.

-- ---------------------------------------------------------------------------
-- Cap waktu terakhir diubah, diisi otomatis
-- ---------------------------------------------------------------------------
-- Ini wasit buat nentuin versi mana yang menang kalau nanti dua HP sama-sama
-- ngedit. Diisi trigger, BUKAN sama app — app bisa lupa, dan jam HP bisa
-- disetel ngawur sama usernya sendiri.
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Profil — nama + setelan yang layak ikut pindah HP
-- ---------------------------------------------------------------------------
create table if not exists public.profil (
  id         uuid primary key references auth.users on delete cascade,
  nama       text not null default '',
  -- Setelan prompter (ukuran kotak, kecepatan, cermin) ditaruh di satu kolom
  -- bebas, bukan satu kolom per setelan. Alasannya: setelan bakal nambah terus,
  -- dan tiap tambahan nggak layak bikin ubahan bentuk tabel.
  setelan    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Profil dibikin otomatis pas ada yang daftar. Tanpa ini app harus inget bikin
-- profil sendiri, dan yang lupa bakal punya user tanpa profil.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profil (id, nama)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Script — yang paling penting
-- ---------------------------------------------------------------------------
create table if not exists public.script (
  -- id-nya TEKS, bukan uuid. Sengaja: app udah punya id sendiri buat tiap
  -- script yang kesimpen di HP. Pakai id yang sama = data lama tinggal disalin
  -- apa adanya, nggak perlu tabel penerjemah id lama ke id baru.
  id          text primary key,
  user_id     uuid not null references auth.users on delete cascade,

  -- isi scriptnya
  premis      text not null default '',
  sasaran     text,
  hook        text not null default '',
  body        text not null default '',
  reveal      text not null default '',
  visual      text,
  cta         text not null default '',
  -- script yang ditulis bebas, tanpa bagian hook/alur/reveal/cta
  teks        text,
  caption     text,
  hashtag     text[],

  -- konteksnya
  produk      text not null default '',
  kategori    text not null default '',
  tone        text not null default '',
  durasi      int  not null default 0,
  manual      boolean not null default false,

  -- jadwal syuting
  tanggal     date not null,
  jam         time,
  jam_selesai time,

  -- status rekaman
  shot        boolean not null default false,
  shot_at     timestamptz,
  trim_start  real,
  trim_end    real,

  -- foto produk: yang disimpen cuma ALAMATnya di Storage, bukan fotonya.
  -- Naruh foto di dalam tabel bikin tiap baca script ikut narik foto, dan
  -- bikin database gendut buat barang yang bukan tulisan.
  foto_path   text,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  -- HAPUS LUNAK, bukan hapus beneran.
  --
  -- Ini yang paling gampang kelewat dan paling bikin bingung kalau kelupaan:
  -- kalau baris langsung dibuang, HP yang lagi offline nggak pernah tau script
  -- itu dihapus — pas nyambung lagi dia malah ngirim balik script yang tadi
  -- kamu hapus, dan dia idup lagi sendiri. Batu nisan ini yang bikin hapus
  -- bisa nyebar ke HP lain.
  deleted_at  timestamptz
);

-- Yang paling sering ditanya app: "punya si A, di bulan ini, yang belum dihapus".
create index if not exists script_user_tanggal
  on public.script (user_id, tanggal) where deleted_at is null;

drop trigger if exists script_updated on public.script;
create trigger script_updated before update on public.script
  for each row execute function public.set_updated_at();

-- YANG SENGAJA NGGAK DITARUH DI SINI:
--   eventId   — id acara di Kalender HP. Cuma berlaku di HP itu.
--   assetId   — id video di Galeri HP. Sama, cuma berlaku di HP itu.
--   videoUri  — alamat file di cache app. Bahkan di HP yang sama bisa hilang.
-- Tiga-tiganya tetap di HP. Dipaksa sinkron cuma bikin HP baru nunjuk ke
-- video yang nggak ada di situ.

-- ---------------------------------------------------------------------------
-- 3. Simpanan chatbot — laci sendiri, format bebas
-- ---------------------------------------------------------------------------
-- Sengaja NGGAK numpang di tabel script: chatbot nggak tau kategori, tone,
-- durasi, atau tanggal syuting. Kalau dipaksa masuk ke script, semua itu harus
-- diisi karangan.
create table if not exists public.simpanan (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  teks       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists simpanan_user
  on public.simpanan (user_id, created_at desc) where deleted_at is null;

drop trigger if exists simpanan_updated on public.simpanan;
create trigger simpanan_updated before update on public.simpanan
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Keamanan: tiap orang cuma bisa nyentuh barangnya sendiri
-- ---------------------------------------------------------------------------
-- Beda dari chat_kuota & laporan yang dikunci total: tiga tabel ini emang
-- diakses app langsung, jadi harus dibukain — tapi dibatesin ke baris miliknya.
alter table public.profil   enable row level security;
alter table public.script   enable row level security;
alter table public.simpanan enable row level security;

drop policy if exists "profil sendiri" on public.profil;
create policy "profil sendiri" on public.profil
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "script sendiri" on public.script;
create policy "script sendiri" on public.script
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "simpanan sendiri" on public.simpanan;
create policy "simpanan sendiri" on public.simpanan
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Waktu bikin project, "Automatically expose new tables" dimatiin — artinya
-- tabel baru lahir tertutup dan harus dibukain satu-satu. Ini yang bukain.
-- Tanpa baris ini app bakal kena "permission denied" walau policy di atas udah
-- bener, dan itu salah yang bikin bingung berjam-jam.
grant select, insert, update, delete on public.profil   to authenticated;
grant select, insert, update, delete on public.script   to authenticated;
grant select, insert, update, delete on public.simpanan to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Foto produk — di Storage, bukan di tabel
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('foto', 'foto', false)
on conflict (id) do nothing;

-- Alamat filenya: <user_id>/<id_foto>.jpg
-- Aturan di bawah baca nama folder paling depan buat mastiin orang cuma bisa
-- nyentuh folder namanya sendiri.
drop policy if exists "foto sendiri" on storage.objects;
create policy "foto sendiri" on storage.objects
  for all
  using      (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text);
