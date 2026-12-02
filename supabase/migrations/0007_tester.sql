-- Pendaftar tester (form "Jadi tester" di affili.id).
--
-- Diisi HANYA lewat Edge Function `daftar-tester` (kunci admin). RLS nyala
-- tanpa policy: pengunjung web/app nggak bisa baca atau nulis langsung,
-- jadi daftar email nggak bisa diintip siapa pun.
--
-- status: baru      = tersimpan, email link TestFlight belum terkirim
--         terkirim  = email berisi link TestFlight sudah dikirim
--         gagal     = kirim email gagal (lihat `catatan`), bisa dikirim ulang

create table if not exists public.tester (
  id          bigint generated always as identity primary key,
  email       text not null check (char_length(email) between 5 and 254 and email = lower(email)),
  status      text not null default 'baru' check (status in ('baru', 'terkirim', 'gagal')),
  sumber      text,
  ip_hash     text,
  dibuat      timestamptz not null default now(),
  terkirim    timestamptz,
  catatan     text
);

create unique index if not exists tester_email_unik on public.tester (email);
create index if not exists tester_ip_waktu on public.tester (ip_hash, dibuat);

alter table public.tester enable row level security;
revoke all on public.tester from anon, authenticated;
grant all on public.tester to service_role;
