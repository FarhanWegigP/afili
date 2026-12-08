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
