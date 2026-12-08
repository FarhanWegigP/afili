# Supply Chain Risk Report — `edge-proj`

**Scanned:** `/private/tmp/claude-501/s/425039439954/scratchpad/sc/edge-proj`  
**Manifests read:** `package.json`  
**Scanned at:** 2026-12-08T10:19:23+00:00  
**Direct dependencies:** 2 (npm 2)

## Summary

- **No known advisory affects any of the 2 direct dependencies** — but 2 of them were not checked at a project-resolved version (latest-release fallback or go.mod minimum; see Method and caveats).
- Transitive dependencies were **not examined**: no lockfile resolves the transitive tree (package-lock.json, uv.lock, or a go 1.17+ go.mod).
- 0 of 2 dependencies carry at least one finding, 0 of which reach production.
- Weakest coverage: **Publisher concentration**, established for 0 of 2; the Coverage section lists every criterion.

## Production dependencies

2 dependencies are declared as runtime dependencies and ship in the built artifact. Advisory status is given for every one, clean or not.

| Dependency | Version | Advisories | Other findings |
|---|---|---|---|
| `@supabase/supabase-js` | 2.120.0 (latest, not the project's pin) | none known | — |
| `nodemailer` | 10.6.4 (latest, not the project's pin) | none known | — |

## Findings

No dependency was flagged on these criteria.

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
| Known advisories | A | 2/2 | 0 | 0 |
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

- 2 dependencies are specified as a version range with no lockfile, so their advisories were matched against the current latest release rather than against what this project installs — commit a lockfile for an exact answer: @supabase/supabase-js, nodemailer
- Optional tooling detected: npm. Not installed, so not used: bundler-audit, cargo-audit, osv-scanner, pip-audit.
- Direct dependencies only. Advisories attach to the package that ships the affected code, so an umbrella package can look clean while its components are not — rails 5.0.0 reports 0 advisories where actionpack 5.0.0 reports 10. Transitive dependencies were not examined: no lockfile resolves the transitive tree (package-lock.json, uv.lock, or a go 1.17+ go.mod).
- HTTP sources: 6 fetched, 10 served from cache (oldest 0.0h old), 0 refetched as stale, 0 unavailable offline, 0 errors.
