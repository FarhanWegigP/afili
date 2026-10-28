-- Jatah pemakaian AI (Edge Function `llm`). Kunci OpenAI pindah dari app ke
-- server, jadi tiap panggilan sekarang dihitung di sini — tanpa ini, siapa pun
-- yang login bisa nembak ribuan panggilan dan tagihannya ke kita.
--
-- Cara pakai: buka SQL Editor di dashboard Supabase, tempel semua, Run.
--
-- Sengaja tabel sendiri, bukan numpang `chat_kuota`: chatbot dan generator
-- script itu dua anggaran beda. Digabung = satu fitur bisa ngabisin jatah
-- fitur lain tanpa ketahuan.

-- ---------------------------------------------------------------------------
-- 1. Per user per hari, plus satu rem global per hari
-- ---------------------------------------------------------------------------
create table if not exists public.ai_kuota (
  user_id uuid not null references auth.users on delete cascade,
  hari    date not null default current_date,
  jumlah  int  not null default 0,
  primary key (user_id, hari)
);

-- Rem darurat. Jatah per user nggak cukup sendirian: akun tamu (anonim) bisa
-- dibikin terus-terusan, dan tiap akun baru dapet jatah baru. Angka ini yang
-- jadi batas atas tagihan harian, apa pun yang terjadi.
create table if not exists public.ai_kuota_global (
  hari   date primary key default current_date,
  jumlah int  not null default 0
);

-- Dikunci rapat, nol kebijakan — sama kayak chat_kuota. Cuma Edge Function
-- (service role) yang nyentuh.
alter table public.ai_kuota        enable row level security;
alter table public.ai_kuota_global enable row level security;
revoke all on public.ai_kuota, public.ai_kuota_global from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Naikin + cek, SEKALI JALAN
-- ---------------------------------------------------------------------------
-- Satu fungsi biar nggak bisa disela: "baca dulu, baru tulis" bikin dua
-- permintaan barengan sama-sama baca angka lama dan sama-sama lolos — dan
-- generator emang nembak 4 panggilan barengan.
--
-- Balikin: 'ok' | 'user' (jatah user habis) | 'global' (rem darurat kena).
-- Jatah user dicek DULUAN: user yang udah habis jatahnya nggak ikut makan
-- jatah global.
create or replace function public.pakai_ai(uid uuid, batas int, batas_global int)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  insert into public.ai_kuota (user_id, hari, jumlah)
  values (uid, current_date, 1)
  on conflict (user_id, hari)
    do update set jumlah = public.ai_kuota.jumlah + 1
  returning jumlah into n;
  if n > batas then return 'user'; end if;

  insert into public.ai_kuota_global (hari, jumlah)
  values (current_date, 1)
  on conflict (hari)
    do update set jumlah = public.ai_kuota_global.jumlah + 1
  returning jumlah into n;
  if n > batas_global then return 'global'; end if;

  return 'ok';
end $$;

revoke all on function public.pakai_ai(uuid, int, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Sapu baris lama
-- ---------------------------------------------------------------------------
-- 1 baris per user per hari numpuk selamanya kalau nggak disapu. Dipanggil
-- sesekali dari Edge Function.
create or replace function public.sapu_ai()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.ai_kuota        where hari < current_date - 7;
  delete from public.ai_kuota_global where hari < current_date - 30;
$$;

revoke all on function public.sapu_ai() from public, anon, authenticated;
