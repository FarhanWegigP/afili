# Nyalain akun beneran (Supabase)

Supabase dipakai buat dua hal: **akun** yang bisa dipakai lintas device, dan
**AI** (bikin script) — kunci OpenAI cuma ada di server, jadi tanpa Supabase
fitur AI mati. Fitur lain tetap jalan: tombol **"Lewati"** bikin akun tamu di
HP, dan "Tulis sendiri" nggak butuh AI.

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

## AI lewat server (Edge Function `llm`)

App nggak pegang kunci OpenAI. Tiap panggilan AI lewat
`supabase/functions/llm`, yang ngecek sesi user, ngitung jatah harian, baru
nerusin ke OpenAI. Tamu ("Lewati") otomatis dibikinin sesi **anonim** cuma
buat ini — script tamu tetap di HP, nggak ikut sinkron.

Sekali setup (jalanin dari folder root repo, bukan `mobile/`):

1. **Tabel jatah.** SQL Editor → tempel `supabase/migrations/0005_ai_kuota.sql` → Run.
2. **Login anonim.** Authentication → Sign In / Providers →
   **Allow anonymous sign-ins = on**. Tanpa ini, tamu dapet pesan "butuh akun".
3. **CLI** (sekali per komputer):
   ```
   npx supabase login
   npx supabase link --project-ref <ref-project>
   ```
   `<ref-project>` = bagian depan URL project, `xxxx` di `https://xxxx.supabase.co`.
4. **Kunci OpenAI jadi secret** (boleh beberapa, pisah koma):
   ```
   npx supabase secrets set OPENAI_API_KEY=sk-proj-...
   ```
5. **Deploy** (dua-duanya pakai `--no-verify-jwt`; token dicek sendiri di dalam
   function — pengecekan bawaan platform cuma ngerti kunci lama):
   ```
   npx supabase functions deploy llm --no-verify-jwt
   npx supabase functions deploy hapus-akun --no-verify-jwt
   ```
   Prompt AI disusun di server dari salinan `mobile/lib` di
   `supabase/functions/_shared/ai/`. Habis ngubah `prompt.ts`, `analyze.ts`,
   `permintaanAI.ts`, atau file `.md` prompt: jalanin `npm run sync-prompt`
   di `mobile/` dulu, baru deploy `llm` (`npm test` gagal kalau lupa).
   Server cuma nerima isian form, jadi **app versi lama (yang ngirim
   `messages`) nggak bisa pakai AI lagi** setelah `llm` versi ini di-deploy.

Setelan opsional (secret, semua punya nilai bawaan):

| Secret | Bawaan | Artinya |
|---|---|---|
| `OPENAI_MODEL` | `gpt-4.1` | model yang dipakai |
| `OPENAI_TEMPERATURE` | `1` | suhu |
| `OPENAI_MAX_TOKENS` | `2500` | batas panjang jawaban (satu script / satu analisa) |
| `AI_BATAS_AKUN` | `200` | panggilan/hari per akun (1 batch 10 variasi ≈ 21) |
| `AI_BATAS_TAMU` | `60` | panggilan/hari per tamu |
| `AI_BATAS_GLOBAL` | `5000` | rem darurat semua user per hari — batas atas tagihan |

Ngecek error: Dashboard → Edge Functions → `llm` → Logs.

**Belum dikerjain:** CAPTCHA buat login anonim. Sekarang yang nahan pembuatan
akun tamu massal cuma rate-limit bawaan Supabase per IP plus `AI_BATAS_GLOBAL`.
Pasang sebelum user rame. Akun anonim lama juga perlu disapu sesekali.

## Sinkronisasi

Script akun beneran disinkron dua arah lewat `lib/sync.ts` (tabel di
`supabase/migrations/0002_data.sql`) — offline-first, editan terakhir yang
menang. Akun tamu nggak ikut sinkron sama sekali.
