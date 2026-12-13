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

## Setelan Auth yang wajib (keamanan)

App cuma pakai login **Apple** dan **Google**. Login email/password nggak
dipakai di mana pun, jadi provider Email **harus mati**. Kalau Email nyala
(apalagi dengan "Confirm email" off), orang bisa daftarin email calon user
duluan pakai password buatannya, terus ikut masuk ke akun yang sama begitu
korban login Google/Apple (pre-account takeover, temuan audit K-4).

Dashboard → **Authentication → Sign In / Providers**:

| Setelan | Nilai |
|---|---|
| **Email** (provider) | **OFF** |
| **Allow anonymous sign-ins** | **OFF** (AI wajib login Apple/Google, temuan K-1) |
| **Google** | ON (Client ID iOS + web). "Skip nonce check" ON, karena google-signin v17 nggak ngirim nonce (risiko diterima, audit L6) |
| **Apple** | ON |
| **CAPTCHA** (Auth → Attack Protection) | nyalain kalau nanti ada form daftar/login di web atau jalur publik lain |

Jangan pernah matiin **Confirm email**. Kalau suatu saat provider Email
dinyalain lagi, "Confirm email" wajib ON plus CAPTCHA.

### Bersihin akun yang mungkin udah kena (sekali, di SQL Editor)

1. Lihat user yang punya identitas `email` **dan** juga `google`/`apple`:

```sql
select u.id, u.email, u.created_at,
       array_agg(i.provider order by i.created_at) as providers
from auth.users u
join auth.identities i on i.user_id = u.id
group by u.id
having bool_or(i.provider = 'email')
   and bool_or(i.provider in ('google', 'apple'))
order by u.created_at;
```

2. Kalau ada, anggap kemungkinan takeover: hapus identitas `email`-nya dan
   buang password-nya (app nggak punya login password, jadi user aslinya
   nggak kehilangan apa-apa):

```sql
begin;
with target as (
  select i.user_id
  from auth.identities i
  group by i.user_id
  having bool_or(i.provider = 'email')
     and bool_or(i.provider in ('google', 'apple'))
)
delete from auth.identities
where provider = 'email' and user_id in (select user_id from target);

update auth.users set encrypted_password = null
where id in (
  select user_id from auth.identities
  group by user_id
  having bool_or(provider in ('google', 'apple'))
) and encrypted_password is not null;
commit;
```

3. User yang **cuma** punya identitas `email` (nggak ada google/apple) itu
   akun sisa demo atau bikinan orang luar. Cek dulu:
   `select u.id, u.email, u.created_at from auth.users u where not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email');`
   lalu hapus lewat Dashboard → Authentication → Users kalau memang bukan punyamu.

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
nerusin ke OpenAI. AI cuma jalan buat akun Apple/Google; tamu ("Lewati")
nggak dapat AI, dan script tamu tetap di HP, nggak ikut sinkron.

Sekali setup (jalanin dari folder root repo, bukan `mobile/`):

1. **Tabel jatah.** SQL Editor → tempel `supabase/migrations/0005_ai_kuota.sql` → Run.
2. **Login anonim tetap OFF.** AI cuma buat akun Apple/Google (lihat
   "Setelan Auth yang wajib" di atas). Tamu ("Lewati") tetap bisa pakai app
   dan "Tulis sendiri", tapi diminta login dulu kalau mau pakai AI.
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

Script dibikin per kelompok 2-3 sekali panggilan (tugas `batch`, app build
berikutnya setelah build 5). App lama tetap jalan lewat tugas `script` (satu per
panggilan) — server nerima dua-duanya.

Setelan opsional (secret, semua punya nilai bawaan):

| Secret | Bawaan | Artinya |
|---|---|---|
| `OPENAI_MODEL` | `gpt-5.4-mini` | model yang dipakai (diganti dari gpt-4.1 2026-12-13, ±50% lebih murah) |
| `OPENAI_REASONING` | `low` | seberapa lama model "mikir dulu" (gpt-5.x / o-series); suhu nggak dikirim ke model ini |
| `OPENAI_TEMPERATURE` | `1` | suhu (cuma buat model non-"mikir", mis. gpt-4.1) |
| `OPENAI_MAX_TOKENS` | `2500` | batas panjang jawaban PER SCRIPT; tugas `batch` dapet kelipatannya |
| `AI_BATAS_AKUN` | `200` | jatah/hari per akun, dihitung PER SCRIPT (+1 per analisa produk). 30 script/hari ≈ 40 |
| `AI_BATAS_BARU` | `40` | sama, buat akun umur < 24 jam |
| `AI_BATAS_TAMU` | `60` | panggilan/hari per tamu anonim (nggak kepakai selama anonim OFF) |
| `AI_BATAS_GLOBAL` | `5000` | rem darurat semua user per hari — batas atas tagihan |

Ngecek error: Dashboard → Edge Functions → `llm` → Logs.

Akun anonim lama (dari versi yang masih pakai login tamu) sebaiknya disapu:
Dashboard → Authentication → Users → filter anonymous → hapus.

## Sinkronisasi

Script akun beneran disinkron dua arah lewat `lib/sync.ts` (tabel di
`supabase/migrations/0002_data.sql`) — offline-first, editan terakhir yang
menang. Akun tamu nggak ikut sinkron sama sekali.

## Checklist pra-submit App Store

Langkah yang harus kamu lakuin sendiri (Dashboard / deploy / App Store
Connect). Urutan dari laporan audit `audit/laporan/M-keamanan-lengkap.md`
bagian 5.

**Supabase Dashboard → Authentication**
- [ ] Provider **Email = OFF** (K-4). Jangan nyalain lagi tanpa Confirm email + CAPTCHA.
- [ ] **Allow anonymous sign-ins = OFF** (K-1). Wajib bareng Email OFF; kalau cuma salah satu, celahnya pindah ke jalur lain.
- [ ] Google + Apple ON; cek **Redirect URLs** cuma berisi skema app (`affili://...`) dan domain resmi.
- [ ] Jalanin query "Bersihin akun yang mungkin udah kena" di atas.
- [ ] Sapu akun anonim lama.

**Supabase database & function (deploy)**
- [ ] Jalanin migrasi baru dari folder `supabase/migrations/` (policy RLS/Storage K-2, RPC atomik daftar tester K-3).
- [ ] Bandingin policy Storage/RLS yang terpasang di live dengan migrasi (daftar cek: `audit/laporan/tmp/fp-check-B.md`).
- [ ] Deploy ulang `llm`, `hapus-akun`, dan function daftar tester (`--no-verify-jwt`).
- [ ] `hapus-akun` harus nyabut token Sign in with Apple (C-3). Set secret Apple yang dibutuhin function itu.
- [ ] Kalau pakai Cloudflare Turnstile di form tester web: `npx supabase secrets set TURNSTILE_SECRET=...`, lalu isi site key di `web/app.js` (`TURNSTILE_SITE_KEY`) dan deploy web.

**Build & App Store Connect**
- [ ] Build produksi lewat EAS (`eas build -p ios --profile production`). Folder `mobile/ios` di-gitignore, jadi Info.plist, entitlements, dan PrivacyInfo dibikin ulang dari `app.json`.
- [ ] Cek build produksi di iPhone: nggak ada dev launcher / dialog "Local Network" (IOS-3), dan `aps-environment` = production (IOS-4).
- [ ] Label **App Privacy** di App Store Connect sesuai privacy manifest (IOS-5): Contact Info (email, nama), Identifiers (user ID), User Content (script & isian form). Semua "linked to user", tidak dipakai tracking, tujuan App Functionality. Sebutin juga di kebijakan privasi bahwa isian form dikirim ke OpenAI buat bikin script.
- [ ] Izin yang muncul cuma kamera, mikrofon, foto, kalender (bahasa Indonesia). Izin Reminders udah dimatikan (IOS-2).
- [ ] Tes di HP: hapus akun beneran ngehapus akun yang lagi login (K-5), dan "Keluar" pas offline beneran keluar (K-6).
