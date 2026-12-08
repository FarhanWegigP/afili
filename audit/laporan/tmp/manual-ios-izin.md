# Pengecekan MANUAL (bukan plugin): izin iOS, entitlements, privacy manifest

Tidak ada plugin Trail of Bits yang menganalisis Info.plist, entitlements, atau xcprivacy. Semgrep p/swift cuma menyentuh 2 file .swift. Jadi area ini dibaca manual dan dilabeli begitu di laporan akhir. Belum lewat fp-check penuh.

File: `mobile/ios/Affili/Info.plist`, `Affili.entitlements`, `PrivacyInfo.xcprivacy`.

| ID | Tingkat | Temuan | Bukti |
|---|---|---|---|
| IOS-1 | Info | ATS aman: `NSAllowsArbitraryLoads=false`. `NSAllowsLocalNetworking=true` cuma membuka jaringan lokal (bawaan Expo dev). | Info.plist NSAppTransportSecurity |
| IOS-2 | Rendah (review App Store) | `NSRemindersUsageDescription`/`NSRemindersFullAccessUsageDescription` masih teks default Inggris "Allow $(PRODUCT_NAME) to access your reminders". Grep menunjukkan app tidak memakai Reminders (`syncReminders` di lib/notify.ts itu notifikasi lokal). String ini datang dari plugin expo-calendar. Kalau suatu saat izinnya diminta, teks generik ini bisa ditolak reviewer (5.1.1). | Info.plist; lib/notify.ts:85 |
| IOS-3 | Info | `NSBonjourServices=_expo._tcp` + `NSLocalNetworkUsageDescription` dari expo-dev-client masih ada di Info.plist hasil prebuild. Perlu dipastikan build produksi EAS tidak menyertakan dev launcher dan tidak memunculkan dialog "Local Network". Belum diverifikasi karena aturan melarang build/Simulator. | Info.plist; mobile/package.json (expo-dev-client di dependencies) |
| IOS-4 | Info | `aps-environment=development` di entitlements. Normalnya diganti otomatis saat signing distribusi EAS. Cek di build produksi. | Affili.entitlements |
| IOS-5 | Rendah (privasi/kepatuhan) | `PrivacyInfo.xcprivacy` menulis `NSPrivacyCollectedDataTypes: []`, padahal app mengumpulkan email/ID user (login Apple/Google), konten user (script, isian form) yang disimpan di Supabase dan dikirim ke OpenAI. Yang dinilai Apple adalah label App Privacy di App Store Connect, jadi pastikan label itu mencantumkan: Contact Info (email), Identifiers (user ID), User Content, dan pengiriman ke pihak ketiga (OpenAI). | PrivacyInfo.xcprivacy |
| IOS-6 | Info | Entitlements minimal: cuma push + Sign in with Apple. Tidak ada associated domains, app groups, atau keychain sharing. | Affili.entitlements |
| IOS-7 | Info | URL scheme: `affili`, `com.affili.app`, `exp+affili`. Lihat SE-17 (deep link dev) di fp-check batch C. | Info.plist CFBundleURLTypes |
