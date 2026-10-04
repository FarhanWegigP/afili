-- Dua tabel buat chatbot. Dua-duanya BUKAN data pribadi user, dan dua-duanya
-- cuma disentuh Edge Function — app nggak pernah nyolok langsung ke sini.
--
-- Cara pakai: buka SQL Editor di dashboard Supabase, tempel semua, Run.

-- ---------------------------------------------------------------------------
-- 1. Jatah pemakaian harian
-- ---------------------------------------------------------------------------
-- Kenapa di server, bukan di HP: kalau catatannya di HP, user tinggal
-- hapus-install app buat nol-in jatahnya, dan tagihan OpenAI-nya ke kita.
create table if not exists public.chat_kuota (
  user_id uuid not null references auth.users on delete cascade,
  hari    date not null default current_date,
  jumlah  int  not null default 0,
  primary key (user_id, hari)
);

-- ---------------------------------------------------------------------------
-- 2. Laporan konten
-- ---------------------------------------------------------------------------
-- Diminta App Store Guideline 1.2: app yang nampilin konten bebas WAJIB punya
-- mekanisme lapor.
create table if not exists public.laporan (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users on delete set null,
  isi        text not null,
  alasan     text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Keamanan: dikunci rapat, NOL kebijakan
-- ---------------------------------------------------------------------------
-- RLS nyala tanpa satu pun policy = nggak ada yang bisa baca/tulis lewat Data
-- API, termasuk user yang udah login. Yang tembus cuma service_role, dan itu
-- cuma dipegang Edge Function di server.
--
-- Ini disengaja: app NGGAK PERNAH nyentuh dua tabel ini langsung. Semua lewat
-- Edge Function. Jadi nggak ada yang perlu dibuka.
alter table public.chat_kuota enable row level security;
alter table public.laporan    enable row level security;

-- ---------------------------------------------------------------------------
-- Naikin pemakaian + cek jatah, SEKALI JALAN
-- ---------------------------------------------------------------------------
-- Digabung jadi satu karena kalau dipisah ("baca dulu, baru tulis") dua
-- permintaan yang datang barengan bisa dua-duanya baca angka lama dan
-- dua-duanya lolos. Di sini naik dan ceknya nggak bisa disela.
--
-- Balikin: true = masih boleh, false = jatah hari ini habis.
create or replace function public.pakai_kuota(uid uuid, batas int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  insert into public.chat_kuota (user_id, hari, jumlah)
  values (uid, current_date, 1)
  on conflict (user_id, hari)
    do update set jumlah = public.chat_kuota.jumlah + 1
  returning jumlah into n;
  return n <= batas;
end $$;

-- Nggak ada yang boleh manggil ini dari app. Cuma Edge Function.
revoke all on function public.pakai_kuota(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sapu baris lama
-- ---------------------------------------------------------------------------
-- Tanpa ini tabel kuota numpuk selamanya: 1 baris per user per hari. Yang
-- kepakai cuma hari ini, sisanya sampah. Dipanggil sesekali dari Edge Function.
create or replace function public.sapu_kuota()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.chat_kuota where hari < current_date - 7;
$$;

revoke all on function public.sapu_kuota() from public, anon, authenticated;
