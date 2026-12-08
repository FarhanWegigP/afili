# M. Audit keamanan lengkap Affili (plugin Trail of Bits)

> **DRAF, belum final.** Bagian 1 dan 2 sudah diisi. Bagian 3–5 menunggu vonis fp-check (langkah 7) dan hasil variant-analysis (langkah 6).

Branch `audit/ui-ux`, dikerjakan 2026-12-08. Semua hasil mentah ada di `audit-context/` dan `audit/laporan/tmp/`.

## 1. Tabel cakupan

Singkatan plugin: **ACB** audit-context-building · **ID** insecure-defaults · **SE** sharp-edges · **SC** supply-chain-risk-auditor · **SG** Semgrep · **CQ** CodeQL · **VA** variant-analysis · **FP** fp-check · **GL** gitleaks (tambahan, bukan plugin ToB) · **MAN** dibaca manual, bukan plugin.

| File / folder | Diperiksa oleh | Catatan |
|---|---|---|
| `mobile/App.tsx` | ACB, ID, SE (L290–367), SG, CQ, FP-C | Gate `__DEV__` + deep link dev |
| `mobile/navigation.ts`, `mobile/index.ts`, `mobile/theme.ts` | ID, SG, CQ | Tidak ada logika keamanan. Tidak dianalisis per fungsi oleh ACB |
| `mobile/lib/**` (41 file) | ACB, ID, SE, SG, CQ, VA, FP-A/B/C | SE membaca modul non-keamanan (agenda, notify, video, motion, …) cuma lewat grep |
| `mobile/screens/**`, `mobile/components/**` (35 file) | ID, SG, CQ, VA (sweep) | **SE dan ACB tidak membaca baris per baris** (di luar target SE yang diminta prompt) |
| `mobile/scripts/` (loadenv.js, setup-mac.sh, sync-prompt.mjs) | ID, SG, CQ, FP-D | Alat dev di Mac |
| `mobile/modules/video-tools/` (index.ts, src/*.ts) | ID, SG, CQ | `VideoTools.potong/sambung/ekspor` masuk daftar "notAnalyzed" ACB |
| `mobile/modules/video-tools/ios/*.swift` | ID, SG (p/swift) | **CodeQL Swift TIDAK dijalankan**: butuh build Xcode, dan prompt melarang Xcode/Simulator |
| `mobile/app.json`, `mobile/eas.json` | ID, SE, FP-C | |
| `mobile/package.json`, `package-lock.json` | SC, ID | 37 dependensi langsung + 556 transitif |
| `mobile/metro.config.js` | ID, SG, CQ | |
| `mobile/ios/Affili/` (Info.plist, entitlements, xcprivacy, AppDelegate.swift, SceneDelegate.swift, Supporting/Expo.plist) | MAN (`tmp/manual-ios-izin.md`), SG (swift) | Tidak ada plugin ToB untuk plist/entitlements |
| `supabase/functions/llm`, `hapus-akun`, `daftar-tester`, `_shared/**` | ACB, ID, SE, SC, SG, CQ (+ model Deno), VA, FP-A/C/D | Inti audit |
| `supabase/migrations/0001–0007` | ACB, ID, SE, VA, FP-B | Semgrep/CodeQL tidak menganalisis SQL. **0001_chatbot.sql dan 0007_tester.sql** cuma tersentuh lewat ID/SE, tidak dianalisis per fungsi oleh ACB |
| `web/**` (html, app.js, css, vercel.json) | ID, SG, CQ, FP-D | |
| `generate.py` | ID, SG (p/python) | Skrip lokal, tidak di-deploy |
| `.gitignore` | ID, SG | |
| Riwayat git (137 commit) | GL | 4 hit, semuanya nama kunci AsyncStorage (alarm palsu) |
| `.github/workflows/render-video.yml` | SG (p/github-actions), FP-D | Di luar cakupan prompt, tapi ikut ter-scan |

**TIDAK DICEK:**
- Konfigurasi live Supabase (anonymous sign-in, provider Email/autoconfirm, "Skip nonce check" Google, Redirect URL, ACL fungsi yang ter-deploy, policy Storage tambahan). Repo tidak punya `config.toml`, dan aturan melarang menembak server live. Perintah ceknya ada di bagian 5.
- Perilaku runtime di iPhone (Keychain/file protection, dialog izin, build produksi tanpa dev-client). Aturan melarang Simulator/Xcode/build.
- CodeQL untuk Swift (alasan di atas).
- Semgrep p/yaml (gagal: konflik include/exclude). Sebagian aturan elttam gagal dikompilasi.

## 2. Plugin yang benar-benar jalan

| Langkah | Plugin | Status | Catatan jujur |
|---|---|---|---|
| 1 | audit-context-building | ✅ Sukses | 14 agen. 12 fungsi dianalisis ke `audit-context/functions/`. 25 fungsi tercatat "notAnalyzed" (lihat DOSSIER) |
| 2 | insecure-defaults | ✅ Sukses | 1.363 file, 6 kategori, 76 pola. 25 kandidat: 1 terkonfirmasi, 24 dibantah. Beberapa bantahan memakai asumsi "anonymous sign-in mati", padahal app memakainya, jadi diuji ulang di fp-check D |
| 3 | sharp-edges | ✅ Sukses | Agen `sharp-edges-analyzer`, 4 fase. 21 temuan |
| 4 | supply-chain-risk-auditor | ✅ Sukses | `collect.py`/`render.py` resmi. Edge Functions diaudit lewat manifest sintetis dengan versi yang diresolve (`nodemailer 6.10.1`, `supabase-js 2.120.0`). Run pertama (`^6`) memeriksa versi terbaru, jadi tidak dipakai |
| 5a | Semgrep 1.188.0 | ⚠️ Sebagian | 13 ruleset sukses, **p/yaml gagal**, **elttam sebagian**. Tanpa Semgrep Pro |
| 5b | CodeQL 2.27.6 (JS/TS) | ✅ Sukses (percobaan ke-2) | Percobaan 1 OOM. Percobaan 2: `--ram=3072`, 245 query (resmi + community pack yang dipasang dengan izin), model Deno buatan sendiri. **Swift tidak dijalankan** |
| 6 | variant-analysis | ⏳ Berjalan | 3 kelas akar masalah. Run kelas 1 sempat kena limit 5 jam (12/23 agen gagal) lalu di-resume |
| 7 | fp-check | ⏳ Berjalan | 4 batch (A: llm/kuota, B: RLS/DB/Storage, C: auth/hapus akun/lokal, D: form tester/web/dependensi/hasil scanner). Sempat kena limit, lalu di-resume |
| + | gitleaks 8.30.1 | ✅ Sukses | Dipasang dengan izin. Bukan plugin ToB |

## 3. Daftar temuan

_Menunggu vonis fp-check._

## 4. Status L1–L8

_Menunggu vonis fp-check._

## 5. Urutan perbaikan

_Menunggu vonis fp-check._
