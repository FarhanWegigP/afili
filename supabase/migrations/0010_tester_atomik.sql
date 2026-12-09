-- Audit keamanan 2026-12 (laporan M, K-3): form tester affili.id.
--
-- Dulu Edge Function `daftar-tester` ngitung dulu (per IP 10 menit, total 24
-- jam), baru upsert — tanpa lock. 200 request paralel dari satu IP = 200 baris
-- + 200 email dari info@affili.id. Sekarang cek + insert + jatah kirim email
-- jadi SATU fungsi SQL yang dikunci (pola sama kayak pakai_ai).
--
-- Batas simpan dipisah dari batas kirim: pendaftar boleh lebih banyak dari
-- email yang dikirim per hari. Yang nggak kebagian jatah kirim tetap `baru`
-- dan bisa dikirim belakangan lewat aksi admin `kirim-tertunda`.

alter table public.tester add column if not exists jatah_kirim timestamptz;

create index if not exists tester_dibuat on public.tester (dibuat);
create index if not exists tester_jatah_kirim on public.tester (jatah_kirim) where jatah_kirim is not null;

-- Balikin jsonb:
--   {"status":"ip"}                      batas per IP (10 menit) kena
--   {"status":"dobel"}                   email sudah terdaftar (nggak ngapa-ngapain)
--   {"status":"harian"}                  batas simpan 24 jam kena
--   {"status":"baru","id":..,"kirim":b}  tersimpan; kirim=true kalau dapat jatah email
create or replace function public.daftar_tester(
  p_email text,
  p_sumber text,
  p_ip_hash text,
  batas_ip int,
  batas_simpan int,
  batas_kirim int
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
  baru_id bigint;
  dapat_kirim boolean := false;
begin
  if p_email is null or char_length(p_email) not between 5 and 254 or p_email <> lower(p_email) then
    raise exception 'email tidak sah' using errcode = '22023';
  end if;

  -- Satu kunci untuk semua pendaftaran: form ini sepi, jadi antre itu murah,
  -- dan cuma dengan begini batas per IP + batas harian + jatah kirim nggak bisa
  -- dilewati request barengan. Kunci lepas sendiri di akhir transaksi.
  perform pg_advisory_xact_lock(hashtextextended('affili:daftar_tester', 0));

  select count(*) into n from public.tester
   where ip_hash = p_ip_hash and dibuat >= now() - interval '10 minutes';
  if n >= batas_ip then
    return jsonb_build_object('status', 'ip');
  end if;

  if exists (select 1 from public.tester where email = p_email) then
    return jsonb_build_object('status', 'dobel');
  end if;

  select count(*) into n from public.tester where dibuat >= now() - interval '24 hours';
  if n >= batas_simpan then
    return jsonb_build_object('status', 'harian');
  end if;

  select count(*) into n from public.tester where jatah_kirim >= now() - interval '24 hours';
  dapat_kirim := n < batas_kirim;

  insert into public.tester (email, sumber, ip_hash, jatah_kirim)
  values (p_email, left(p_sumber, 40), p_ip_hash, case when dapat_kirim then now() end)
  returning id into baru_id;

  return jsonb_build_object('status', 'baru', 'id', baru_id, 'kirim', dapat_kirim);
end $$;

revoke all on function public.daftar_tester(text, text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.daftar_tester(text, text, text, int, int, int) to service_role;
