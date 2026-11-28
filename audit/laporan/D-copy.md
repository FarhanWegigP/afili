# D — Audit copy and UX flow (Affili mobile)

Scope: `mobile/screens/*`, `mobile/components/*`, `mobile/App.tsx`, user-facing errors in `mobile/lib/*` (auth, llm, agenda, video, image, notify, script, dashboard, date, options), `mobile/app.json`, and `mobile/ios/Affili/Info.plist`. Read-only audit; no repo files were changed.
Skills applied: `better-writing` (voice, verb-first buttons, errors that say how to fix, empty states, consistent terms, severity scale), `ux-copy` (CTA, error, empty-state and confirmation patterns), `design-critique` (per-screen usability and first-run review).
Note: `components/IzinAI.tsx` and `lib/devJalan.ts` are untracked work in progress. IzinAI was audited because it is user-facing. devJalan is dev-only demo data and was skipped.

Severity (from better-writing): **HIGH** = misleads the user, hides how to recover, or risks App Review. **MEDIUM** = breaks voice, terms, or consistency. **LOW** = polish.

Verdict: **Block.** The HIGH items below are still open.

---

## 0. Voice reference (what to keep)

The established voice is casual Jakarta Indonesian: "kamu", "-mu", "nggak", "udah", "bikin", "yuk", "kok". Most screens already sound like a helpful friend. The checkbox and IzinAI use "aku" in the user's own voice ("Aku setuju…", "aku tulis sendiri"). That is acceptable, because it is the user talking. Problems come from:

- **Drift into formal register:** IzinAI ("mengirim", "Kami", "tidak"), Preview "Pratinjau".
- **Drift into the plural:** "kalian" in onboarding.
- **English UI leftovers:** "Let's go Scripting!", "Custom", "Take ulang", "Settings HP", "Login".
- **Developer jargon leaking into errors:** "JSON", "Model", "AI error 500", "Server belum disetel".

---

## 1. Terminology decisions (pick one, list of variants found)

| Concept | Decision | Variants found (file:line) |
|---|---|---|
| Script | **script** (keep; "naskah" appears nowhere in UI) | Consistent. Hyphenation is mixed: AkunScreen:184 and :305 `Script-mu`, CreateScript:522 `scriptmu`. Use **scriptmu** (no hyphen), the same as "rekamanmu" (Login:215). |
| Create (verb) | **Bikin** | "Buat script" CreateScript:776, "Buat akun" Login:211, "Buat ${n} script" lib/script.ts:232, vs "Bikin script baru" Home:156, "Bikin ${n} script" script.ts:164, "Bikin script" Dashboard:307, Record:781 |
| Shoot session | **syuting** | "shooting": CreateScript:723 `Jadwal shooting`, Calendar:349 marquee `Jangan lupa Shooting`, notify.ts:44 channel `Pengingat shooting`, agenda.ts:49 event title `Shooting: …`, app.json:69 + Info.plist:63/65 `jadwal shooting`. "syuting": Home:347/389, Dashboard:254/282, Akun:314/317, notify.ts:132, script.ts:234, Calendar:575 |
| Record | **rekam** (verb) / **rekaman** (noun). Drop "take". | Record:826 `Mau di-take ulang?`, :829 `Take ulang`, Preview:173 `Take ini…` |
| What gets recorded | **video** | script.ts:233 `Rekam ${n} konten` vs script.ts:170 `Rekam ${n} video`, Dashboard:237 `Video direkam` |
| Recorded state | **Direkam / Udah direkam** | Quest:128 `BERES`, :141 `beres`; Calendar:776 `Tandai selesai` (sets `shot`, i.e. "direkam"); Record:1324 `Udah direkam`; ChipStatus `Direkam`; Record:1424 `script ditandai selesai` |
| Sign in / up | **Masuk / Daftar** (never "Login") | auth.ts:152 `terus login lagi`, :248 `Login Google…`, :264 `Login Google gagal`, :465 `Coba login aja` |
| No-account mode | **tanpa akun** (never "Lewati" as the button for it, never "tamu" in UI) | Login:206 `Lewati` (creates a guest account), Akun:46 `Tanpa akun`, Akun:184 `Script akun tanpa akun`, llm.ts:151 `jatah… buat tamu` |
| Skip onboarding | **Lewati** (only here) | Onboarding:288. The same word on Login:206 means something different. |
| iOS Settings app | **Pengaturan** (the Indonesian iOS name) | video.ts:40 + agenda.ts:72 `Settings HP`; Record:795/798 `Pengaturan` (correct) |
| In-app settings | **setelan** | Home:111 `akun & setelan` (OK) |
| Photos app | **Galeri** (capitalized, no "HP") | Preview:300 `Galeri`, VideoBox:66 `Galeri HP ini`, Record:967 `galeri`, :991 `Galeri`, :1424 `galeri`, app.json:62 `galeri` |
| Device calendar vs tab | **Kalender HP** (device) / **Kalender** (tab) | Consistent, keep. |
| Copied state | **Tersalin** | Calendar:730 `Kesalin` vs CreateScript:844 `Tersalin` |
| Edit text mode | **Edit → Selesai** | Calendar:695 `Edit/Selesai`, CreateScript:883 `Selesai ngedit`, :830 a11y `Selesai edit`, Record:1263 a11y `Ubah teks script`/`Selesai ubah teks`, Record:1669 `Lagi ngedit teks` |
| Custom option | **Lainnya** | CreateScript:620/672 `Lainnya` vs Record:1515 `Custom` |
| Delete | **Hapus [benda]** in buttons. Use **Buang** only for an unsaved take. | Calendar:319 and CreateScript:389 `Hapus` (bare), Calendar:791 `Hapus` (bare tool button) |
| Pronoun | **kamu / -mu** | Onboarding:131 `kalian`; IzinAI:51 `Kami` |
| Script sections | Hook / Alur / **Reveal** / CTA | script.ts:70 `Product Reveal` (the only two-word English section label; "Alur" is Indonesian) |

**English policy proposal:**
- **Keep** the creator jargon the audience actually uses: Hook, CTA, Caption, Hashtag, Tone, Quest, Streak, Dashboard, Storytelling, F&B, Skincare, Fashion, Gadget.
- **Translate** generic UI words: "Let's go Scripting!", "Custom", "Detail", "Take", "Home" (category), "Hard-sell" (→ "Racun" or "Jualan langsung"), and the onboarding headings "Scripting/Scheduling/Record/All in one app".
- **Change** "Pratinjau" (→ "Cek rekaman"). It is formal rather than English, but it is off-voice.

---

## 2. Full findings table

Format: Severity | Location | Current | Problem | Proposed

### 2a. App Store / trust risks

| Sev | Location | Current | Problem | Proposed |
|---|---|---|---|---|
| HIGH | screens/AkunScreen.tsx:126 (+ :375, :377, :381 `segera={!LINK.…}`) | `Segera` next to "Kebijakan privasi", "Syarat & ketentuan", "Hubungi kami" when the env URL is empty | This is "coming soon" placeholder text (Guideline 2.1). A missing in-app privacy URL also fails 5.1.1. One missing prod env var ships a dead row. | Never render "Segera". Fail the build (or hide the row) when `LINK.*` is empty. Copy stays the same once links exist. |
| HIGH | screens/QuestScreen.tsx:192 | `Tiap 7 hari beruntun dapet 1 kupon, bisa dituker pas paket Pro rilis.` | It promises a reward redeemable in an unreleased paid feature. That is a coming-soon promise (2.1) and implies a future IAP (3.1.1). | `Tiap 7 hari beruntun, kamu dapet 1 kupon.` Or drop coupons entirely: section `Target streak`, note `Jaga streak 7 hari berturut-turut.` |
| HIGH | components/IzinAI.tsx:68 | `Izin ini bisa kamu cabut kapan saja di Akun.` | AkunScreen has no AI-consent toggle. A false claim in a consent sheet is a 5.1.2 risk. | Add a toggle in Akun (`Bikin script pakai AI` switch, section `Privasi`), or remove the sentence until the toggle exists. |
| HIGH | components/KartuSegera.tsx:26–60 | `SEGERA HADIR`, `PRO PLAN`, `News`, `Master Class` | Hidden behind `EXPO_PUBLIC_KARTU_SEGERA`. One wrong env value ships 2.1 and 3.1 violations. | Remove the component from release builds, or assert the flag is off in production. |
| MEDIUM | ios/Affili/Info.plist:66–67 / app.json:47 + :56 | Camera: `Affili pakai kamera buat ngerekam video sambil kamu baca script.` | Two plugins set `cameraPermission`, and only one survives. The survivor doesn't cover "Motret" (product photo, CreateScript:576). Purpose strings must cover every use (5.1.1). | `Affili pakai kamera buat ngerekam videomu sambil baca script, dan buat motret produk yang mau dibikinin script.` |
| MEDIUM | ios/Affili/Info.plist:76–79 | `Allow $(PRODUCT_NAME) to access your reminders` | English default text, for a Reminders feature the app doesn't use. | Set `remindersPermission: false` in the expo-calendar plugin so the keys go away. |
| MEDIUM | ios/Affili/Info.plist:68–69 | `Expo Dev Launcher uses the local network…` | Dev-client string. It must not ship. | Make sure the production prebuild excludes expo-dev-client. |
| MEDIUM | app.json:55 vs IzinAI.tsx:23 | Photos: `…buat bikin scriptnya lebih nyambung sama barangnya.` / IzinAI lists `Foto produk` under "Yang tidak dikirim" | The two contradict each other (the CreateScript:182 comment says the photo goes to the AI). | Check the actual behavior and make both strings agree. If the photo is only a reminder: `Affili pakai foto produkmu sebagai pengingat pas syuting.` |
| LOW | all UI copy | No "TikTok" anywhere in UI copy | Good: nothing implies official affiliation. "keranjang kuning" in generated CTAs is a generic reference. Keep TikTok out of the name, icon and screenshots too. | (none) |

### 2b. Errors (what happened + what to do)

| Sev | Location | Current | Problem | Proposed |
|---|---|---|---|---|
| HIGH | lib/llm.ts:163 | `AI error ${status}: ${sebab}` | Raw status code plus English provider text. No next step. | `Script belum jadi. Coba lagi sebentar, atau pakai Tulis sendiri.` (keep `sebab` for logs) |
| HIGH | lib/llm.ts:169 | `Server AI error ${status}. Coba lagi.` | Jargon plus a status code. | `Script belum jadi karena server lagi bermasalah. Coba lagi beberapa menit lagi.` |
| HIGH | lib/llm.ts:240, :288, :423 | `Jawaban AI bukan JSON yang valid.` / `Model balikin script yang nggak lengkap.` | Dev jargon. It reaches the user through `gagal` (llm.ts:448 → CreateScript:302). | `Script-nya kepotong di tengah jalan. Coba bikin lagi.` |
| HIGH | lib/llm.ts:448–450 | `Baru ${n} dari ${m} script yang jadi. ${msg}` / fallback `Gagal generate.` | The appended message is jargon or English. | `${n} dari ${m} script udah jadi dan kesimpen. Sisanya gagal, coba bikin lagi.` |
| HIGH | lib/auth.ts:468 (`return msg`) | Untranslated Supabase message passes through ("Email rate limit exceeded", etc.) | English technical text with no fix. | Default: `Belum bisa masuk. Cek koneksimu, lalu coba lagi.` Also map `rate limit` → `Kebanyakan percobaan. Tunggu beberapa menit, lalu coba lagi.` |
| MEDIUM | lib/auth.ts:178, :248, :298 | `… butuh akun online. Server belum disetel.` | Developer state the user can't act on. | `Fitur ini lagi nggak bisa dipakai. Coba lagi nanti, atau pakai tanpa akun dulu.` |
| MEDIUM | lib/auth.ts:229, :427 | `Nggak bisa nyambung ke server.` | No next step. | `Nggak bisa nyambung ke server. Cek koneksimu, lalu coba lagi.` |
| MEDIUM | lib/auth.ts:152 | `Cek emailmu buat konfirmasi, terus login lagi ya.` | Says "login". | `Cek emailmu buat konfirmasi akun, lalu masuk lagi.` |
| MEDIUM | lib/auth.ts:248 / :264 | `Login Google…` / `Login Google gagal. Coba lagi.` | Says "login", and doesn't match Login:145. | `Gagal masuk dengan Google. Coba lagi.` |
| MEDIUM | lib/auth.ts:465 | `Email ini udah kedaftar. Coba login aja.` | Says "login". | `Email ini udah terdaftar. Masuk aja pakai email ini.` |
| MEDIUM | screens/LoginScreen.tsx:123 | `Gagal masuk. Coba lagi.` (also used for sign-up) | Wrong verb in Daftar mode. No cause. | Daftar: `Gagal daftar. Cek koneksimu, lalu coba lagi.` / Masuk: `Gagal masuk. Cek koneksimu, lalu coba lagi.` |
| MEDIUM | screens/LoginScreen.tsx:106 / lib/auth.ts:115 | Masuk mode: `Password minimal 6 karakter.` | Reads like a sign-up rule on the sign-in form. | `Password-nya kependekan. Cek lagi ketikanmu.` |
| MEDIUM | lib/video.ts:40, lib/agenda.ts:72 | `…Nyalain lagi lewat Settings HP.` | English, and there is no way to get to Settings. | `Izin … lagi dimatiin. Nyalain lagi di Pengaturan > Affili.` + a `Buka Pengaturan` button (as Record:798 does) |
| MEDIUM | screens/CreateScriptScreen.tsx:307 | `Gagal generate. Coba lagi.` | Mixed English. | `Script belum jadi. Cek koneksimu, lalu coba lagi.` |
| MEDIUM | screens/RecordScreen.tsx:869 | `Rekaman batal, nggak ada file yang jadi.` | "file" jargon, no next step. | `Rekamannya nggak kesimpen. Coba rekam lagi.` |
| MEDIUM | screens/RecordScreen.tsx:991 | `Videonya kerekam, tapi gagal masuk Galeri. Rekamannya tetap bisa diputar dari jadwal. Cek ruang penyimpanan HP kalau ini kejadian lagi.` | About 150 chars over the camera view. Wraps badly on an SE. | `Video gagal masuk Galeri, tapi masih bisa diputar dari Kalender. Cek sisa memori HP-mu.` |
| MEDIUM | screens/RecordScreen.tsx:967 | `Video kerekam, tapi nggak bisa disimpan ke galeri tanpa izin.` | No next step. | `Video kerekam, tapi belum masuk Galeri. Kasih izin Galeri di Pengaturan > Affili.` |
| MEDIUM | screens/CalendarScreen.tsx:254 | `Jadwal di app udah pindah, tapi acara di Kalender HP gagal diubah: ${e.message}` | A second sentence is appended after a colon. No fix. | `Jadwal di Affili udah pindah, tapi Kalender HP masih pakai jadwal lama. Ubah manual di Kalender HP.` |
| LOW | lib/llm.ts:159 | `Server AI lagi lambat. Coba lagi sebentar lagi.` | "lagi" repeated. | `Server AI lagi lambat. Tunggu sebentar, lalu coba lagi.` |
| LOW | lib/auth.ts:140 / :399 / LoginScreen.tsx:103 | `Namanya diisi dulu ya.` / `Namanya nggak boleh kosong.` / `Nama masih kosong.` | Three phrasings of one rule. | All: `Isi namamu dulu.` |
| LOW | lib/image.ts:63 | `Gagal baca fotonya.` | No next step. | `Foto ini nggak bisa dibuka. Coba pilih foto lain.` |
| LOW | screens/RecordScreen.tsx:908 | `Kameranya nggak bisa dijeda di HP ini.` | No next step. | `Jeda nggak bisa di HP ini. Berhenti, lalu rekam lagi.` |
| LOW | App.tsx:296 | `Reset password gagal` / fallback `Coba minta link baru.` | The fallback lacks the "what happened" part. | `Link reset nggak bisa dipakai. Minta link baru dari layar Masuk.` |
| LOW | screens/AkunScreen.tsx:166, :177, :208 | Fallback `Coba lagi sebentar.` | No cause. | `Cek koneksimu, lalu coba lagi.` |
| LOW | lib/agenda.ts:36 | `Nggak nemu kalender yang bisa ditulis di HP ini.` | No fix. | `Nggak ada kalender di HP ini yang bisa diisi. Cek akun kalender di Pengaturan.` |

### 2c. Buttons, CTAs and confirmations

| Sev | Location | Current | Problem | Proposed |
|---|---|---|---|---|
| HIGH | screens/LoginScreen.tsx:206 | `Lewati` (top right; creates a guest account named "Kreator") | Same word as the onboarding skip, but a different outcome. It doesn't say the work stays only on this phone. | `Coba tanpa akun`. On first tap: `Script cuma disimpan di HP ini.` |
| HIGH | screens/CalendarScreen.tsx:316–319, screens/CreateScriptScreen.tsx:386–389 | `Hapus script?` / `"${premis}" bakal ilang dari jadwal.` / button `Hapus` | Bare "Hapus". It doesn't say the delete is permanent, or that the Kalender HP event and the video are NOT deleted (`removeScript` doesn't touch `eventId`), which leaves an orphan calendar event. | Title `Hapus script "${premis}"?`. Body `Script ini hilang permanen. Video di Galeri dan acara di Kalender HP nggak ikut kehapus.` (or delete the event in code and say so). Button `Hapus script`. |
| MEDIUM | screens/RecordScreen.tsx:825–829 | `Udah pernah direkam` / `"${produk}" udah kerekam. Mau di-take ulang?` / `Take ulang` | English "take". Doesn't say what happens to the old video. | `Rekam ulang "${produk}"?` / `Video lama tetap ada di Galeri.` (verify) / `Rekam ulang` |
| MEDIUM | components/Preview.tsx:173–175 | `Buang rekaman ini?` / `Take ini belum disimpan dan bakal ilang.` | "Take". | `Rekaman ini belum disimpan dan bakal hilang.` (button `Buang rekaman` is good) |
| MEDIUM | components/Preview.tsx:314 | `Simpan` | Doesn't say it saves to Galeri and marks the script as recorded. | `Simpan video` |
| MEDIUM | screens/CalendarScreen.tsx:776 | `Tandai selesai` / `Batal tandai` | "Selesai" is vague. The button actually sets "direkam". | `Tandai udah direkam` / `Tandai belum direkam` |
| MEDIUM | screens/CalendarScreen.tsx:791 | `Hapus` | Bare verb. | `Hapus script` |
| MEDIUM | screens/CreateScriptScreen.tsx:776 | `Buat script` (AI) vs `Simpan script` (manual) | "Buat" breaks "Bikin", and the label doesn't say how many scripts it makes. | `Bikin ${variasi} script` (or `Bikin script` if 1) |
| MEDIUM | screens/AkunScreen.tsx:183–187 | Guest body `Script akun tanpa akun tetap ada di HP ini.` | Garbled sentence. | Guest: `Script yang kamu bikin tanpa akun tetap ada di HP ini.` Account: `Script-mu tetap aman di akunmu. Masuk lagi buat buka.` |
| MEDIUM | screens/QuestScreen.tsx:128 | `BERES` | All caps, and a different term. | `Selesai` |
| LOW | screens/CalendarScreen.tsx:408 | `Perkecil` / `Sebulan` | The labels describe state, not outcome. | `Lihat seminggu` / `Lihat sebulan` |
| LOW | screens/HomeScreen.tsx:326 | `Detail` | English and vague. | `Lihat semua` |
| LOW | screens/CreateScriptScreen.tsx:574/578 | `Dari galeri` / `Motret` | Pair mismatch. | `Dari Galeri` / `Foto sekarang` |
| LOW | screens/CreateScriptScreen.tsx:555 | `Ganti` | Ambiguous. | `Ganti foto` |
| LOW | components/IzinAI.tsx:82/85 | `Setuju dan bikin script` / `Nggak dulu, aku tulis sendiri` | Good outcome verbs. | Keep. |

### 2d. Empty states

| Sev | Location | Current | Problem | Proposed |
|---|---|---|---|---|
| MEDIUM | screens/CalendarScreen.tsx:575 | `Belum ada jadwal syuting.` | No next action. The disabled "Rekam" next to it is a dead end, and the "+" has no label. | `Belum ada script di hari ini. Ketuk + buat bikin script.` Hide the disabled Rekam. |
| MEDIUM | screens/HomeScreen.tsx:389 | `Belum ada jadwal syuting hari ini` | No action. | `Hari ini kosong. Bikin script buat diisi.` (tap → Create) |
| MEDIUM | screens/HomeScreen.tsx:372, DashboardScreen.tsx:246 | `Belum ada aktivitas` | No value or action. | `Belum ada aktivitas. Bikin script pertamamu buat mulai ngisi grafik ini.` |
| MEDIUM | screens/CalendarScreen.tsx:758 | `Belum ada caption.` | No way forward from here. | `Belum ada caption. Ketuk Edit buat nulis.` |
| LOW | screens/HomeScreen.tsx:125 | `yuk bikin script pertamamu` | Lowercase start. | `Yuk, bikin script pertamamu` |
| LOW | screens/HomeScreen.tsx:292 | `Bikin dulu` | Reads like a button, but it is a label. | `Bikin script` |
| LOW | screens/RecordScreen.tsx:780–781 | `Belum ada script buat direkam` / `Script yang kamu bikin bakal muncul di sini.` / `Bikin script` | A good pattern. | Keep. |
| LOW | screens/RecordScreen.tsx:1288–1293 | `Nggak ada script di ${tanggal}.` / `Ketuk judul buat ganti hari.` | Good. | Keep. |
| LOW | screens/DashboardScreen.tsx:282 | `Belum ada jadwal syuting di periode ini.` | OK; a CTA follows. | Keep. |
| LOW | screens/QuestScreen.tsx:165 | `belum ada kupon` | Lowercase, and tied to the coupon promise. | See 2a. |

### 2e. Labels, headings, consistency, mixed language

| Sev | Location | Current | Problem | Proposed |
|---|---|---|---|---|
| MEDIUM | screens/HomeScreen.tsx:150 | `Let's go\nScripting!` | English main headline. | `Yuk,\nbikin script!` |
| MEDIUM | assets/onboarding/text2–5.webp + OnboardingScreen.tsx:93/105/117/127 | `Scripting`, `Scheduling`, `Record`, `All in one app. Anytime, anywhere.` | English headings baked into images. They can't be localized or edited. | `Bikin script` / `Atur jadwal` / `Rekam` / `Semua di satu app`, ideally as `<Text>`. |
| MEDIUM | OnboardingScreen.tsx:131 (+ text6.webp) | `Mulai petualangan kalian` | "kalian" breaks "kamu". | `Yuk, mulai!` |
| MEDIUM | OnboardingScreen.tsx:105 (+ text3.webp) | `…masa iya, 2026 masih ngonten pas lagi mood doang.` | The hard-coded year dates the slide on 1 Jan 2027. The image also has a lowercase "masa" after a period. | `Masa iya masih ngonten pas lagi mood doang?` |
| MEDIUM | components/IzinAI.tsx:47–68 | `Affili mengirim…`, `Kami minta izinmu…`, `Yang tidak dikirim`, `data ini tidak dipakai…` | Formal register. | `Affili ngirim isian formulirmu ke OpenAI lewat server Affili. Izinnya cuma diminta sekali.` / `Yang nggak dikirim` / `…data ini nggak dipakai buat melatih model mereka.` |
| MEDIUM | screens/RecordScreen.tsx:1515 | `Custom` | English. Create uses "Lainnya". | `Lainnya` |
| MEDIUM | lib/options.ts:9 | Category `Home` | English, and clashes with the home screen. | `Rumah tangga` |
| MEDIUM | lib/options.ts:18 | Tone `Hard-sell` | English. | `Racun` or `Jualan langsung` |
| MEDIUM | lib/script.ts:70 | Section `Product Reveal` | Odd one out. | `Reveal` |
| MEDIUM | lib/script.ts:232–234 | `Buat ${n} script` / `Rekam ${n} konten` | Doesn't match the daily quests (script.ts:164/170). | `Bikin ${n} script` / `Rekam ${n} video` |
| MEDIUM | screens/CreateScriptScreen.tsx:723 | `Jadwal shooting` | Term. | `Jadwal syuting` |
| MEDIUM | screens/CalendarScreen.tsx:349 | `Jangan lupa Shooting` | Term and capitalization. | `Jangan lupa syuting` |
| MEDIUM | lib/notify.ts:44 / lib/agenda.ts:49 | `Pengingat shooting` / `Shooting: ${produk}` | Term (shown in iOS Settings and Calendar). | `Pengingat syuting` / `Syuting: ${produk}` |
| MEDIUM | screens/CalendarScreen.tsx:730 | `Kesalin` | Create uses "Tersalin". | `Tersalin` |
| MEDIUM | screens/CalendarScreen.tsx:564 | Timeline label `Hook` | Manual scripts have an empty `hook`, so the label shows over nothing. | For manual scripts, show the first line of `teks` without a label. |
| MEDIUM | components/Preview.tsx:209 | `Pratinjau` | Formal, and doesn't say what to do. | `Cek rekaman` |
| LOW | screens/CreateScriptScreen.tsx:883 | `Selesai ngedit` | Calendar uses `Selesai`. | `Selesai` |
| LOW | screens/CreateScriptScreen.tsx:505 | Placeholder `Opsional` | Other fields use an `opsional` tag. | Use the tag, and make the placeholder an example: `Misal: Kaos adem buat kondangan` |
| LOW | screens/CreateScriptScreen.tsx:710, RecordScreen chips | `${d}s` | English shorthand. Akun:350 uses `${d} detik`. | `${d} detik` (or `dtk`) everywhere |
| LOW | screens/AkunScreen.tsx:57 | `${m} mnt` | Abbreviation used only here. | `${m} menit` |
| LOW | components/ScriptSections.tsx:124 | Placeholder `Maksimal 2 kalimat, jangan ngulang hook…` | A rule inside a placeholder disappears on typing. | Move the rule to a helper line, and make the placeholder an example. |
| LOW | screens/LoginScreen.tsx:270, PasswordBaru.tsx:67 | `Sembunyi` / `Lihat` | Truncated verb. | `Sembunyikan` / `Lihat` |
| LOW | screens/LoginScreen.tsx:289 | a11y `Setuju syarat` | Truncated. | `Setuju Syarat & Ketentuan dan Kebijakan Privasi` |
| LOW | screens/AkunScreen.tsx:375/377 vs Login:296 | `Kebijakan privasi` / `Syarat & ketentuan` vs `Syarat & Ketentuan` | Capitalization differs. | Use `Syarat & Ketentuan` and `Kebijakan Privasi` as proper names everywhere. |
| LOW | screens/RecordScreen.tsx:1424 | `Tersimpan ke galeri, script ditandai selesai.` | Term. | `Tersimpan ke Galeri. Script ditandai udah direkam.` |

### 2f. Small-screen length (iPhone SE, 320pt)

- `Record:991` (about 150 chars) and `Calendar:254` (with a concatenated `e.message`) are too long. See 2b.
- `Home:125` (`numberOfLines={1}`) truncates once counts reach 3 digits. Use `${n} script · ${n} direkam`.
- `Home:292`: the pill `Kelewat · Sen, 12 Okt · 19:00` sits in a half-width card and truncates. Drop the weekday when the script is overdue.
- Onboarding copy is images, so it scales. OK.

---

## 3. UX flow critique (design-critique framework)

### Onboarding (6 slides)
- **First impression:** strong mascot art. The text is images, so only VoiceOver gets the `bacaan` label, and Dynamic Type doesn't apply.
- **Usability:** `Lewati` jumps to the last slide, which holds Masuk/Daftar. That's fine.
- **Cognitive load:** 6 slides for 3 features. Slide 1 ("Hai, selamat datang") and slide 5 ("All in one app") carry no information. **Rec:** 4 slides (welcome+value, script, jadwal, rekam+CTA).
- **Missing:** no clear "try without an account" path. It shows up only on the next screen, as an unlabeled `Lewati`.

### Login / Daftar
- **Primary action:** clear. Apple sits above Google, as guideline 4.8 requires.
- **Problem (HIGH):** the `Lewati` button means guest mode, and the user can't tell. Replace it with a `Coba tanpa akun` text link under the social buttons.
- **Lupa password:** with an empty email it raises a toast. Better: focus the email field and show the error inline.
- **Good:** the consent line for Apple/Google ("Dengan lanjut pakai…").

### Home (Beranda)
- **Eye goes to:** the English hero "Let's go Scripting!" and two CTAs to the same place (the header "+" and the hero pill). The duplication is acceptable.
- **Cognitive load:** high. About 9 interactive regions: header, hero, week strip with 3 buttons, Quest, Rekam, Streak, and a Dashboard with a period segment, chart and Detail. **Rec:** move the period segment to the Dashboard screen and fix Home to "Minggu ini".
- **Navigation:** Quest, Dashboard and Akun are reachable only from Home cards or the avatar, and the avatar has no visible label. A guest may never find the "Daftar" upsell in Akun.
- **First run:** with zero scripts, three empty cards show (0%, "mulai streak", "Belum ada script") and there is no single "start here". **Rec:** a first-run card, `Bikin script pertamamu — butuh 1 menit` → Create.

### Create script
- **Primary action:** one CTA at the very bottom, after a long form (mode, produk, foto, kategori, tone, catatan, durasi, variasi, jadwal, Kalender HP). On an SE that's 3+ screens of scrolling. **Rec:** make the CTA sticky, or collapse Tone/Durasi/Variasi into `Setelan lanjutan` with defaults from Akun.
- **Mode switch:** `Bikin pakai AI` / `Tulis sendiri` is clear. The AI-unavailable warning offers an alternative. Good.
- **Results:** four icon-only actions plus `Salin`. **Rec:** make `Rekam` a labeled primary button on each result card, since it's the natural next step.
- **IzinAI (WIP):** the sent / not-sent structure is good. Fix the register and the revocation claim.

### Calendar
- **Primary action:** `Rekam` / `Rekam ulang`, which is good. On an empty day, a disabled `Rekam` plus an unlabeled "+" feels like a dead end.
- **Detail:** swiping between scripts is shown with dots (good). The destructive `Hapus` sits in the same row as `Tandai selesai` and `Lihat rekaman`, separated only by color. **Rec:** move it apart or into a "…" menu.
- **`· ubah`:** the change-schedule affordance is subtle but acceptable.
- **Terminology:** banner "Shooting" vs "syuting". Fix.

### Record
- **Permissions:** good pre-prompt and a correct `Buka Pengaturan` fallback.
- **Rekam button:** unmistakable. The re-record confirmation protects good takes, but its copy says "take".
- **Load:** many controls over the camera. The hint row speaks only when something changes, which is good restraint.
- **Preview:** rename to `Cek rekaman` / `Rekam ulang` / `Simpan video`.
- **After saving:** no next step. **Rec:** offer `Salin caption` (the real next task before posting) or `Rekam script berikutnya`.

### Quest
- **Rewards:** the only reward is a coupon tied to an unreleased Pro plan (HIGH). Remove it.
- **Taps:** daily tasks link to Create and Record (good), but weekly goals can't be tapped. Link them too.
- **Labels:** the mix (`Papan target`, `Quest harian`, `Hadiah streak`) is acceptable under the jargon policy. `BERES` → `Selesai`.

### Dashboard
- **Strong:** KPI tiles with deltas, a tap-to-read chart, an accessible table twin, and the schedule list.
- **Good copy:** `Periodenya belum mulai`, `Sama kayak minggu sebelumnya`, `Ketuk batang buat lihat angkanya`.
- **Empty chart:** needs a next step (2d).

### Akun
- **Guest upsell:** `Script-mu cuma ada di HP ini` + `Daftar` makes the value clear.
- **Settings:** `Ingetin sebelum syuting` describes the ON state. Good.
- **Help rows:** the "Segera" placeholder (HIGH).
- **Hapus akun:** isolated, and the confirmation names exactly what is destroyed and what isn't, with a button that repeats the action. This is the best confirmation in the app. Use it as the template for deleting a script.
- **Missing:** the AI consent toggle that IzinAI promises.

---

## 4. Top 15 copy fixes (ordered)

1. **HIGH** AkunScreen.tsx:126 (+:375/:377/:381): remove the `Segera` placeholder. Hide the row or fail the build when `LINK.*` is empty.
2. **HIGH** QuestScreen.tsx:192: drop `bisa dituker pas paket Pro rilis` → `Tiap 7 hari beruntun, kamu dapet 1 kupon.` (or remove coupons).
3. **HIGH** IzinAI.tsx:68: the revocation claim is false until Akun has the toggle. Add the toggle or remove the sentence. Also reconcile IzinAI:23 with app.json:55 (photo sent or not).
4. **HIGH** llm.ts:163 + :169: `AI error …` / `Server AI error …` → `Script belum jadi. Coba lagi sebentar, atau pakai Tulis sendiri.`
5. **HIGH** llm.ts:240, :288, :423, :450: replace the JSON/Model/"Gagal generate" messages with `Script-nya kepotong di tengah jalan. Coba bikin lagi.` and `${n} dari ${m} script udah jadi dan kesimpen. Sisanya gagal, coba bikin lagi.`
6. **HIGH** auth.ts:468: untranslated Supabase fallthrough → `Belum bisa masuk. Cek koneksimu, lalu coba lagi.` plus a rate-limit mapping.
7. **HIGH** LoginScreen.tsx:206: `Lewati` → `Coba tanpa akun`.
8. **HIGH** CalendarScreen.tsx:316–319 and CreateScriptScreen.tsx:386–389: `Hapus script "${premis}"?` / `Script ini hilang permanen. Video di Galeri dan acara di Kalender HP nggak ikut kehapus.` / `Hapus script`.
9. **MEDIUM** Info.plist:66 / app.json:47+56: one camera string that covers recording and product photos. Remove the English Reminders and LocalNetwork strings (Info.plist:68, :76–79).
10. **MEDIUM** HomeScreen.tsx:150: `Let's go Scripting!` → `Yuk, bikin script!`
11. **MEDIUM** shooting → syuting: CreateScriptScreen.tsx:723, CalendarScreen.tsx:349, notify.ts:44, agenda.ts:49, app.json:69.
12. **MEDIUM** take → rekam ulang (RecordScreen.tsx:826/829, Preview.tsx:173); login → masuk (auth.ts:152, :248, :264, :465); Settings HP → Pengaturan (video.ts:40, agenda.ts:72).
13. **MEDIUM** AkunScreen.tsx:184: `Script akun tanpa akun…` → `Script yang kamu bikin tanpa akun tetap ada di HP ini.`
14. **MEDIUM** CalendarScreen.tsx:776 `Tandai selesai` → `Tandai udah direkam`; QuestScreen.tsx:128 `BERES` → `Selesai`; CalendarScreen.tsx:730 `Kesalin` → `Tersalin`; RecordScreen.tsx:1515 `Custom` → `Lainnya`.
15. **MEDIUM** OnboardingScreen.tsx:131 + :105 (+ text3/text6 images): `kalian` → `Yuk, mulai!`; remove the hard-coded `2026`; translate the English slide headings.

Runners-up:
- CreateScriptScreen.tsx:776 `Buat script` → `Bikin ${n} script`.
- lib/script.ts:232–233: align the weekly quest verbs with the daily ones.
- CalendarScreen.tsx:575 and HomeScreen.tsx:389: empty states with a next action.
- IzinAI.tsx:47–67: switch from formal to casual register.
- Preview.tsx:209/314: `Cek rekaman` / `Simpan video`.
- lib/options.ts:9/18: `Home` / `Hard-sell`.
