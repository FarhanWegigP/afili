# Nyalain akun beneran (Supabase)

Tanpa langkah ini app tetap jalan penuh — tombol **"Coba dulu tanpa akun"** bikin
akun lokal di HP, dan semua fitur hidup. Ini cuma buat akun yang bisa dipakai
lintas device.

1. Bikin project di https://supabase.com (gratis).
2. **Settings → API**, salin `Project URL` dan `anon public` key.
3. Tambahin ke `mobile/.env`:

```
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```

4. Restart Expo (`npm start`). Layar login otomatis pindah ke mode Supabase.

## Konfirmasi email

Default-nya Supabase minta konfirmasi email sebelum bisa login. Buat demo,
matiin dulu: **Authentication → Providers → Email → Confirm email = off**.
Kalau nggak, habis daftar user dapat pesan "cek emailmu buat konfirmasi".

## Tabel profil (opsional)

Auth-nya sendiri udah cukup — nama user disimpan di `user_metadata`. Kalau mau
tabel profil sendiri, jalanin di SQL Editor:

```sql
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profil sendiri: baca"  on public.profiles
  for select using (auth.uid() = id);
create policy "profil sendiri: tulis" on public.profiles
  for update using (auth.uid() = id);

-- isi otomatis pas ada user baru daftar
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

## Yang BELUM disinkronkan

Script, jadwal, dan progres quest masih di HP (AsyncStorage, dipisah per user
id). Login di device lain = mulai kosong. Sinkronisasi script perlu tabel
sendiri + penanganan konflik; sengaja belum dikerjakan supaya nggak ada data
yang diam-diam ketimpa.
