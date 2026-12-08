# Langkah 4 — Supply chain (supply-chain-risk-auditor 2.0.4)

Collector dan renderer resmi plugin (`collect.py`, `render.py`) dijalankan tiga kali:
1. `mobile/` (package.json + package-lock.json): 37 dependensi langsung, 556 paket transitif dicek advisory-nya.
2. Edge Functions, manifest sintetis `^2`/`^6`. Hasil ini **tidak dipakai** karena collector jatuh ke versi terbaru (nodemailer 10.6.4), bukan versi yang dipakai kode.
3. Edge Functions, manifest sintetis dengan pin versi yang benar-benar diresolve `npm:nodemailer@6` dan `npm:@supabase/supabase-js@2` per 2026-12-08: `nodemailer 6.10.1`, `@supabase/supabase-js 2.120.0` (dari `npm view`).

Tidak ada `npm audit fix`, install, atau upgrade. `gh` sudah login, jadi kriteria repo bisa dinilai.

## Ringkasan yang perlu ditindaklanjuti

| ID | Tingkat | Temuan | Ikut ke mana |
|---|---|---|---|
| SC-1 | Sedang | `nodemailer@6` (diresolve ke 6.10.1) di `supabase/functions/daftar-tester/index.ts:15` kena **22 advisory**, 5 di antaranya HIGH. Semua perbaikan baru ada di 7.x–10.x; versi aman terkecil yang menutup semuanya adalah **10.1.4** (major bump). | Server (Edge Function), bukan iPhone |
| SC-2 | Rendah | Edge Functions tidak punya `deno.lock`. `npm:@supabase/supabase-js@2` dan `npm:nodemailer@6` diresolve ulang tiap deploy, jadi versi yang jalan di server bisa berubah tanpa review. Advisory transitif dua paket ini juga tidak bisa diaudit. | Server |
| SC-3 | Info | 6 paket transitif di `mobile/package-lock.json` kena advisory (`cross-spawn`, `minimatch`, `shell-quote`, `terser`, `ws`, `uuid`). Collector menandai 5 sebagai "production" karena jalurnya lewat dependensi runtime (`expo`, `react-native`). Hasil `npm ls` menunjukkan semuanya cuma alat CLI/Metro/devtools di Mac (lihat tabel di bawah). Tidak ada yang masuk bundle JS di iPhone. | Mac (build/dev) |
| SC-4 | Info | `@expo/ngrok` 4.1.3 (devDependency) tidak di-push 3 tahun, dan membawa `uuid@3.4.0` yang kena advisory. | Mac (dev) |

37 dependensi langsung di `mobile/`: **tidak ada advisory yang diketahui** di versi lockfile.

### SC-1: analisis keterjangkauan (penilaian, bukan pengukuran)
- Data pengguna yang masuk ke nodemailer cuma alamat `to` (`daftar-tester/index.ts:96`), dan sudah disaring `POLA_EMAIL` (`:46`), yang menolak spasi, `@` ganda, `< > ( ) [ ] \ , ; : "`, plus maksimal 254 karakter (`:144`). Karena itu advisory `addressparser` yang butuh komentar, kutip, angle-addr, grup, atau nesting (GHSA-rcmh-qjqh-p98v, -2x7j-588g-ccc2, -v53p-9fqp-m79j, -85x2-q946-cp5h, -8c8m-p3m8-cjg8, -m943-m63m-w62w, -g73g-hqqh-jr95, -cc9r-2j5m-2m83, -mm7p-fcc7-pg87, -8vvx-rff5-p5rq) **praktis tidak terjangkau** dari form publik. IDN/punycode (GHSA-wmmp-3585-3rmp) hanya relevan untuk allow-list domain, yang tidak dipakai di sini.
- Fitur yang tidak dipakai kode (`raw`, `jsonTransport`, `resolveContent`, OAuth2, DKIM, `List-*` header, `envelope.size`, opsi `name`): advisory terkait tidak terjangkau.
- Yang masih tersisa: parsing balasan SMTP (GHSA-4g23-2xm8-66gc) dan regex AUTH (GHSA-4ffr-jq9g-5ffx). Keduanya cuma bisa dipicu oleh server SMTP jahat atau MITM, dan koneksinya sudah TLS di port 465. Ada juga cache DNS/servername (GHSA-6vj9-mwq6-2f5v), yang tidak relevan karena cuma ada satu transport.
- Kesimpulan: risiko nyata rendah, tapi pin major yang sudah ketinggalan 4 versi bikin setiap perubahan kode email ke depan rawan. **Saran:** ganti ke `npm:nodemailer@^10.1.4` (atau pin persis), tes kirim satu email ke alamat sendiri, lalu commit `deno.lock`.

### SC-3: jalur paket transitif (dari `npm ls`)

| Paket | Versi | Jalur | Masuk bundle iPhone? |
|---|---|---|---|
| cross-spawn | 7.0.6 | expo → @expo/cli, expo-asset → @expo/image-utils → @expo/spawn-async | Tidak (CLI Node) |
| minimatch | 10.2.6 | expo → @expo/fingerprint | Tidak (build) |
| shell-quote | 1.10.0 | react-native → react-devtools-core | Tidak (devtools di Mac) |
| terser | 5.49.0 | @expo/metro → metro-minify-terser | Tidak (minifier di Mac) |
| ws | 7.5.13 | metro, @react-native/dev-middleware, react-devtools-core | Tidak (dev server; di app iOS WebSocket pakai yang native) |
| uuid | 3.4.0 | @expo/ngrok | Tidak (devDependency) |

Saran: tidak perlu tindakan darurat. Kalau upgrade Expo SDK berikutnya, cek lagi.

### Install script
Tidak ada dependensi langsung yang punya install script (37/37 dinilai). `npm ci --ignore-scripts` tidak dinilai untuk proyek ini, karena build Expo/CocoaPods butuh langkah lain dan itu di luar cakupan.

---

## Lampiran A — laporan mentah collector: `mobile/`

# Supply Chain Risk Report — `mobile`

**Scanned:** `/Users/wegig/afili/mobile`  
**Manifests read:** `package.json`, `package-lock.json`  
**Scanned at:** 2026-12-08T10:19:14+00:00  
**Direct dependencies:** 37 (npm 37)

## Summary

- **No known advisory affects any of the 37 direct dependencies**, checked at the versions this project resolves.
- **6 transitive packages carry known advisories** at the locked versions — see Transitive advisories.
- 28 of 37 dependencies carry at least one finding, 25 of which reach production.
- Weakest coverage: **Publisher concentration**, established for 6 of 37; the Coverage section lists every criterion.

## Production dependencies

33 dependencies are declared as runtime dependencies and ship in the built artifact. Advisory status is given for every one, clean or not.

| Dependency | Version | Advisories | Other findings |
|---|---|---|---|
| `@expo-google-fonts/plus-jakarta-sans` | 0.4.2 | none known | — |
| `@expo/metro-runtime` | 58.0.17 | none known | — |
| `@react-native-async-storage/async-storage` | 2.2.0 | none known | — |
| `@react-native-google-signin/google-signin` | 17.0.0 | none known | — |
| `@supabase/supabase-js` | 2.111.0 | none known | — |
| `expo` | 58.1.0 | none known | — |
| `expo-apple-authentication` | 58.0.3 | none known | — |
| `expo-asset` | 58.0.21 | none known | — |
| `expo-calendar` | 58.0.8 | none known | — |
| `expo-camera` | 58.0.14 | none known | — |
| `expo-clipboard` | 58.0.4 | none known | — |
| `expo-constants` | 58.0.16 | none known | — |
| `expo-crypto` | 58.0.9 | none known | — |
| `expo-dev-client` | 58.0.22 | none known | — |
| `expo-font` | 58.0.12 | none known | — |
| `expo-haptics` | 58.0.8 | none known | — |
| `expo-image` | 58.0.19 | none known | — |
| `expo-image-manipulator` | 58.0.16 | none known | — |
| `expo-image-picker` | 58.0.10 | none known | — |
| `expo-linear-gradient` | 58.0.4 | none known | — |
| `expo-linking` | 58.0.17 | none known | — |
| `expo-media-library` | 58.0.14 | none known | — |
| `expo-notifications` | 58.1.10 | none known | — |
| `expo-splash-screen` | 58.0.15 | none known | — |
| `expo-status-bar` | 58.0.5 | none known | — |
| `expo-video` | 58.0.14 | none known | — |
| `expo-web-browser` | 58.1.0 | none known | — |
| `react` | 19.3.0 | none known | — |
| `react-dom` | 19.3.0 | none known | — |
| `react-native` | 0.88.1 | none known | — |
| `react-native-safe-area-context` | 5.11.1 | none known | — |
| `react-native-svg` | 15.16.0 | none known | — |
| `react-native-web` | 0.21.4 | none known | — |

## Findings

### Build-time only

Declared as development dependencies. A compromise here reaches build and CI hosts rather than users of the shipped artifact.

| Dependency | Version | Weekly downloads | Findings |
|---|---|---|---|
| `@expo/ngrok` | 4.1.3 | 1,031,616/wk | no push in 3 years (last 2023-11-17) |
| `@types/node` | 26.4.1 | 720,837,898/wk | single human publisher (types) of 1 listed |
| `@types/react` | 19.3.0 | 262,161,694/wk | single human publisher (types) of 1 listed |

## Upstream repository and CI hygiene — OpenSSF Scorecard

These criteria describe each dependency's own repository, not the audited
project. Remediation, where any exists, is upstream.

### Reaches production

| Dependency | Version | Weekly downloads | Findings |
|---|---|---|---|
| `@expo/metro-runtime` | 58.0.17 | 14,168,791/wk | Binary-Artifacts scores 0/10 (below 10) |
| `@react-native-async-storage/async-storage` | 2.2.0 | 11,714,332/wk | Binary-Artifacts scores 8/10 (below 10) |
| `@react-native-google-signin/google-signin` | 17.0.0 | 2,058,573/wk | Binary-Artifacts scores 9/10 (below 10) |
| `expo` | 58.1.0 | 18,859,271/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-apple-authentication` | 58.0.3 | 4,141,147/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-asset` | 58.0.21 | 18,608,500/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-calendar` | 58.0.8 | 1,293,389/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-camera` | 58.0.14 | 5,301,790/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-clipboard` | 58.0.4 | 8,260,721/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-constants` | 58.0.16 | 20,015,176/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-crypto` | 58.0.9 | 10,663,460/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-dev-client` | 58.0.22 | 9,931,096/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-font` | 58.0.12 | 18,507,002/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-haptics` | 58.0.8 | 9,611,367/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-image` | 58.0.19 | 8,518,729/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-image-manipulator` | 58.0.16 | 5,610,334/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-image-picker` | 58.0.10 | 10,067,711/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-linear-gradient` | 58.0.4 | 5,761,105/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-linking` | 58.0.17 | 14,904,582/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-media-library` | 58.0.14 | 2,469,731/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-notifications` | 58.1.10 | 11,102,296/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-splash-screen` | 58.0.15 | 12,693,191/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-status-bar` | 58.0.5 | 15,093,926/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-video` | 58.0.14 | 4,652,597/wk | Binary-Artifacts scores 0/10 (below 10) |
| `expo-web-browser` | 58.1.0 | 11,735,382/wk | Binary-Artifacts scores 0/10 (below 10) |

### Build-time only

Declared as development dependencies. A compromise here reaches build and CI hosts rather than users of the shipped artifact.

| Dependency | Version | Weekly downloads | Findings |
|---|---|---|---|
| `@expo/ngrok` | 4.1.3 | 1,031,616/wk | Binary-Artifacts scores 0/10 (below 10) |

## Transitive advisories

6 packages of the 556 registry-verified packages beyond the direct set (resolved by `package-lock.json`) carry known advisories at the locked versions. Only advisories were checked at this depth.

| Package | Version | Reaches | Advisories |
|---|---|---|---|
| `cross-spawn` (npm) | 7.0.6 | production | GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f |
| `minimatch` (npm) | 10.2.6 | production | GHSA-c859-jr93-m5j4, GHSA-g3hv-75wg-m249 |
| `shell-quote` (npm) | 1.10.0 | production | GHSA-pqg4-j6r4-53mv |
| `terser` (npm) | 5.49.0 | production | GHSA-6jpm-p5cq-9q44 |
| `uuid` (npm) | 3.4.0 | build-time only | GHSA-w5hq-g745-h8pq |
| `ws` (npm) | 7.5.13 | production | GHSA-37g9-w4hg-h9qr |

## Informational

Measured, not flagged.

- **CI token permissions**: median 0/10 across 32 scored dependencies; 32 score below 6. Not flagged — this measures whether CI workflows declare least-privilege tokens, which tracks project maturity rather than the likelihood of malicious code being published.
- **Changes reviewed by a second person**: median 9/10 across 32 scored dependencies; 4 score below 6. Not flagged — this measures the share of recent commits reviewed by a second person, which is low for most small single-maintainer projects and largely restates publisher concentration.
- **Publish provenance**: 31 of 37 publish with build provenance.
  Without: `@expo-google-fonts/plus-jakarta-sans`, `@expo/ngrok`, `@types/node`, `@types/react`, `react-native-web`, `typescript`
- **Security policy published**: 29 of 37 publish a security policy.
  Without: `@expo-google-fonts/plus-jakarta-sans`, `@expo/ngrok`, `@react-native-async-storage/async-storage`, `@react-native-google-signin/google-signin`, `react-native`, `react-native-safe-area-context`, `react-native-svg`, `react-native-web`
- **Download volume**: established for 37 of 37; median 11,735,382/week. Lowest: `@expo-google-fonts/plus-jakarta-sans` (370,476/wk), `@expo/ngrok` (1,031,616/wk), `expo-calendar` (1,293,389/wk).

## Coverage

What was and was not measured, per criterion.

| Criterion | Tier | Assessed | Flagged | Not assessable |
|---|---|---|---|---|
| Known advisories | A | 37/37 | 0 | 0 |
| Deprecated or yanked | A | 37/37 | 0 | 0 |
| Repository archived | A | 37/37 | 0 | 0 |
| Maintenance activity | A | 37/37 | 1 | 0 |
| Publisher concentration | B | 6/37 | 2 | 31 |
| Install-time script execution | B | 37/37 | 0 | 0 |
| Dangerous CI workflow | scorecard | 32/37 | 0 | 5 |
| CI token permissions | scorecard | 32/37 | 0 | 5 |
| Checked-in binaries | scorecard | 32/37 | 26 | 5 |
| Changes reviewed by a second person | scorecard | 32/37 | 0 | 5 |
| Publish provenance | info | 37/37 | 0 | 0 |
| Security policy published | info | 37/37 | 0 | 0 |
| Download volume | info | 37/37 | 0 | 0 |

## Not assessable

**Checked-in binaries**

- 5 dependencies — OpenSSF Scorecard has no report for this repository: `react`, `react-dom`, `react-native`, `react-native-safe-area-context`, `react-native-svg`

**Changes reviewed by a second person**

- 5 dependencies — OpenSSF Scorecard has no report for this repository: `react`, `react-dom`, `react-native`, `react-native-safe-area-context`, `react-native-svg`

**Dangerous CI workflow**

- 5 dependencies — OpenSSF Scorecard has no report for this repository: `react`, `react-dom`, `react-native`, `react-native-safe-area-context`, `react-native-svg`

**Publisher concentration**

- 31 dependencies — publishes from CI with provenance, so the effective publisher set is whoever can merge to the release branch — not externally observable: `@expo/metro-runtime`, `@react-native-async-storage/async-storage`, `@react-native-google-signin/google-signin`, `@supabase/supabase-js`, `expo`, `expo-apple-authentication` and 25 more

**CI token permissions**

- 5 dependencies — OpenSSF Scorecard has no report for this repository: `react`, `react-dom`, `react-native`, `react-native-safe-area-context`, `react-native-svg`

## Method and caveats

- Repository-level criteria (archived, maintenance activity, security policy, and the Scorecard checks) describe the source repository rather than the package. 37 dependencies resolve to 13 distinct repositories, so one repository can appear as several findings. Shared: github.com/DefinitelyTyped/DefinitelyTyped, github.com/expo/expo, github.com/react/react
- Optional tooling detected: npm. Not installed, so not used: bundler-audit, cargo-audit, osv-scanner, pip-audit.
- Every criterion except advisories applies to direct dependencies only. The 556 registry-verified packages resolved by package-lock.json were checked for known advisories at their locked versions, and for nothing else.
- HTTP sources: 104 fetched, 111 served from cache (oldest 0.0h old), 0 refetched as stale, 0 unavailable offline, 0 errors.


---

## Lampiran B — laporan mentah collector: Edge Functions (pin versi tersolusi)

# Supply Chain Risk Report — `edge-pin`

**Scanned:** `/private/tmp/claude-501/s/425039439954/scratchpad/sc/edge-pin`  
**Manifests read:** `package.json`  
**Scanned at:** 2026-12-08T10:19:47+00:00  
**Direct dependencies:** 2 (npm 2)

## Summary

- **1 of 2 dependencies have known advisories.** See the findings below.
- Transitive dependencies were **not examined**: no lockfile resolves the transitive tree (package-lock.json, uv.lock, or a go 1.17+ go.mod).
- 1 of 2 dependencies carry at least one finding, 1 of which reaches production.
- Weakest coverage: **Publisher concentration**, established for 0 of 2; the Coverage section lists every criterion.

## Production dependencies

2 dependencies are declared as runtime dependencies and ship in the built artifact. Advisory status is given for every one, clean or not.

| Dependency | Version | Advisories | Other findings |
|---|---|---|---|
| `@supabase/supabase-js` | 2.120.0 | none known | — |
| `nodemailer` | 6.10.1 | **22 advisories affect the pinned 6.10.1** | — |

## Findings

### Reaches production

| Dependency | Version | Weekly downloads | Findings |
|---|---|---|---|
| `nodemailer` | 6.10.1 | 43,542,597/wk | 22 advisories affect the pinned 6.10.1 |

## Upstream repository and CI hygiene — OpenSSF Scorecard

These criteria describe each dependency's own repository, not the audited
project. Remediation, where any exists, is upstream.

No dependency was flagged on these criteria.

## Transitive advisories

Not examined: no lockfile resolves the transitive tree (package-lock.json, uv.lock, or a go 1.17+ go.mod). Commit a lockfile to close this gap.

## Informational

Measured, not flagged.

- **CI token permissions**: median 0/10 across 2 scored dependencies; 2 score below 6. Not flagged — this measures whether CI workflows declare least-privilege tokens, which tracks project maturity rather than the likelihood of malicious code being published.
- **Changes reviewed by a second person**: median 10/10 across 2 scored dependencies; 1 score below 6. Not flagged — this measures the share of recent commits reviewed by a second person, which is low for most small single-maintainer projects and largely restates publisher concentration.
- **Publish provenance**: 2 of 2 publish with build provenance.
- **Security policy published**: 2 of 2 publish a security policy.
- **Download volume**: established for 2 of 2; median 68,470,720/week. Lowest: `nodemailer` (43,542,597/wk), `@supabase/supabase-js` (68,470,720/wk).

## Coverage

What was and was not measured, per criterion.

| Criterion | Tier | Assessed | Flagged | Not assessable |
|---|---|---|---|---|
| Known advisories | A | 2/2 | 1 | 0 |
| Deprecated or yanked | A | 2/2 | 0 | 0 |
| Repository archived | A | 2/2 | 0 | 0 |
| Maintenance activity | A | 2/2 | 0 | 0 |
| Publisher concentration | B | 0/2 | 0 | 2 |
| Install-time script execution | B | 2/2 | 0 | 0 |
| Dangerous CI workflow | scorecard | 2/2 | 0 | 0 |
| CI token permissions | scorecard | 2/2 | 0 | 0 |
| Checked-in binaries | scorecard | 2/2 | 0 | 0 |
| Changes reviewed by a second person | scorecard | 2/2 | 0 | 0 |
| Publish provenance | info | 2/2 | 0 | 0 |
| Security policy published | info | 2/2 | 0 | 0 |
| Download volume | info | 2/2 | 0 | 0 |

## Not assessable

**Publisher concentration**

- 2 dependencies — publishes from CI with provenance, so the effective publisher set is whoever can merge to the release branch — not externally observable: `@supabase/supabase-js`, `nodemailer`

## Method and caveats

- Optional tooling detected: npm. Not installed, so not used: bundler-audit, cargo-audit, osv-scanner, pip-audit.
- Direct dependencies only. Advisories attach to the package that ships the affected code, so an umbrella package can look clean while its components are not — rails 5.0.0 reports 0 advisories where actionpack 5.0.0 reports 10. Transitive dependencies were not examined: no lockfile resolves the transitive tree (package-lock.json, uv.lock, or a go 1.17+ go.mod).
- HTTP sources: 1 fetched, 15 served from cache (oldest 0.0h old), 0 refetched as stale, 0 unavailable offline, 0 errors.


### Daftar advisory nodemailer 6.10.1 (dari api.osv.dev)

| GHSA | Severity | Fixed in | Ringkasan |
|---|---|---|---|
| GHSA-268h-hp4c-crq3 | MODERATE | 8.0.9 | Nodemailer: CRLF injection in Nodemailer List-* header comments allows arbitrary message header injection |
| GHSA-2x7j-588g-ccc2 | HIGH | 9.1.0 | Nodemailer: Quadratic (O(n²)) time complexity in addressparser allows remote denial of service via a crafted address list |
| GHSA-39m8-27wv-hr27 | MODERATE | 10.0.10 | Nodemailer: Quadratic (O(n^2)) DKIM header unfolding lets a large folded header cause remote denial of service during signing |
| GHSA-4ffr-jq9g-5ffx | MODERATE | 10.0.13 | Nodemailer: Quadratic backtracking in SMTP AUTH mechanism detection regexes allows pre-auth remote denial of service |
| GHSA-4g23-2xm8-66gc | MODERATE | 10.0.10 | Nodemailer: Quadratic (O(n^2)) SMTP client reply parsing lets a malicious server or MITM cause a pre-auth remote denial of service |
| GHSA-6vj9-mwq6-2f5v | MODERATE | 10.0.2 | Nodemailer: Process-global DNS cache reuses TLS `servername` across transports, enabling cross-tenant SMTP credential disclosure |
| GHSA-85x2-q946-cp5h | MODERATE | 10.1.4 | Nodemailer: A ">" inside a quoted local part ends an angle-addr early in addressparser, delivering to a domain the header does not name |
| GHSA-8c8m-p3m8-cjg8 | MODERATE | 10.1.4 | Nodemailer: A nested comment ends early in addressparser, releasing the rest of the comment as a recipient |
| GHSA-8m3c-c648-2xjj | MODERATE | 9.1.1 | Nodemailer: resolveContent() on a MailMessage bypasses disableFileAccess/disableUrlAccess when called with the legacy signature |
| GHSA-8vvx-rff5-p5rq | MODERATE | 10.0.2 | Nodemailer: Nested structured recipient arrays bypass the parser depth limit and cause stack exhaustion DoS |
| GHSA-c7w3-x93f-qmm8 | LOW | 8.0.4 | Nodemailer has SMTP command injection due to unsanitized `envelope.size` parameter |
| GHSA-cc9r-2j5m-2m83 | MODERATE | 9.1.0 | Nodemailer: Recipient-domain validation bypass via RFC 5322 comment mis-parsing leads to email delivery to an attacker-controlled domain |
| GHSA-g73g-hqqh-jr95 | MODERATE | 10.0.13 | Nodemailer: RFC 5322 comment inside an angle-bracket address is never stripped |
| GHSA-m943-m63m-w62w | MODERATE | 10.1.4 | Nodemailer: A ";" inside a quoted string or comment ends an address group early in addressparser, turning display text into a recipient |
| GHSA-mm7p-fcc7-pg87 | MODERATE | 7.0.7 | Nodemailer: Email to an unintended domain can occur due to Interpretation Conflict |
| GHSA-p6gq-j5cr-w38f | HIGH | 9.0.1 | Nodemailer: Message-level raw option bypasses disableFileAccess/disableUrlAccess, enabling arbitrary file read and full-response SSRF in the delivered message |
| GHSA-r7g4-qg5f-qqm2 | HIGH | 8.0.8 | Nodemailer: Improper TLS Certificate Validation in OAuth2 Token Fetch Enables Credential Interception |
| GHSA-rcmh-qjqh-p98v | HIGH | 7.0.11 | Nodemailer’s addressparser is vulnerable to DoS caused by recursive calls |
| GHSA-v53p-9fqp-m79j | HIGH | 10.0.6 | Nodemailer: Quadratic backtracking in the addressparser free-text fallback allows remote denial of service |
| GHSA-vvjj-xcjg-gr5g | MODERATE | 8.0.5 | Nodemailer Vulnerable to SMTP Command Injection via CRLF in Transport name Option (EHLO/HELO)  |
| GHSA-wmmp-3585-3rmp | MODERATE | 9.1.0 | Nodemailer: IDN/Punycode domain allow-list bypass leads to email delivery to an attacker-controlled domain |
| GHSA-wqvq-jvpq-h66f | MODERATE | 8.0.9 | Nodemailer jsonTransport bypasses disableFileAccess and disableUrlAccess during message normalization |
