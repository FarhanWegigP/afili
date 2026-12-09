-- Audit keamanan 2026-12 (laporan M, K-1): rem global AI dipisah per jenis akun.
--
-- Dulu satu rem global dipakai bareng semua orang: 84 tamu anonim x 60
-- panggilan cukup buat ngabisin rem 5000/hari, dan sesudahnya akun Apple/Google
-- ikut kena 503. Sekarang `llm` nolak tamu sama sekali, dan sisa akun dibagi:
--   'akun' = akun Apple/Google umur >= 24 jam
--   'baru' = akun Apple/Google umur < 24 jam (jatah kecil, rem sendiri)
--   'tamu' = cadangan kalau suatu saat tamu dibuka lagi
-- Akun baru yang dibikin massal cuma bisa ngabisin rem 'baru', bukan rem
-- pengguna lama.
--
-- Urutan deploy: migrasi ini DULU, baru fungsi `llm`. Fungsi lama tetap jalan
-- di tengah-tengah karena pakai_ai(uid, batas, batas_global) versi lama
-- dibikin ulang di bawah dan diarahkan ke jenis 'akun'.

alter table public.ai_kuota_global
  add column if not exists jenis text not null default 'akun';

alter table public.ai_kuota_global drop constraint if exists ai_kuota_global_jenis_sah;
alter table public.ai_kuota_global
  add constraint ai_kuota_global_jenis_sah check (jenis in ('akun', 'baru', 'tamu'));

-- Kunci utama (hari) -> (hari, jenis). Baris lama otomatis jadi 'akun'.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'ai_kuota_global_pkey'
      and conrelid = 'public.ai_kuota_global'::regclass
      and array_length(conkey, 1) = 1
  ) then
    alter table public.ai_kuota_global drop constraint ai_kuota_global_pkey;
    alter table public.ai_kuota_global add constraint ai_kuota_global_pkey primary key (hari, jenis);
  end if;
end $$;

-- Naikin + cek, SEKALI JALAN (sama kayak 0005, cuma rem global-nya per jenis).
-- Balikin: 'ok' | 'user' | 'global'.
create or replace function public.pakai_ai(uid uuid, jenis_akun text, batas int, batas_global int)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  if jenis_akun is null or jenis_akun not in ('akun', 'baru', 'tamu') then
    raise exception 'jenis tidak dikenal: %', jenis_akun using errcode = '22023';
  end if;

  insert into public.ai_kuota (user_id, hari, jumlah)
  values (uid, current_date, 1)
  on conflict (user_id, hari)
    do update set jumlah = public.ai_kuota.jumlah + 1
  returning jumlah into n;
  if n > batas then return 'user'; end if;

  insert into public.ai_kuota_global (hari, jenis, jumlah)
  values (current_date, jenis_akun, 1)
  on conflict (hari, jenis)
    do update set jumlah = public.ai_kuota_global.jumlah + 1
  returning jumlah into n;
  if n > batas_global then return 'global'; end if;

  return 'ok';
end $$;

-- Versi lama (dipanggil fungsi `llm` yang belum di-deploy ulang). Tanpa ini,
-- `on conflict (hari)` di versi lama error begitu kunci utamanya berubah.
create or replace function public.pakai_ai(uid uuid, batas int, batas_global int)
returns text
language sql
security definer
set search_path = ''
as $$
  select public.pakai_ai(uid, 'akun', batas, batas_global);
$$;

revoke all on function public.pakai_ai(uuid, text, int, int) from public, anon, authenticated;
revoke all on function public.pakai_ai(uuid, int, int) from public, anon, authenticated;
grant execute on function public.pakai_ai(uuid, text, int, int) to service_role;
grant execute on function public.pakai_ai(uuid, int, int) to service_role;
