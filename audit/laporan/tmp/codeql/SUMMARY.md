# CodeQL — ringkasan (langkah 5b)

- **Database:** `codeql.db` (javascript/typescript, interpreted extraction). 106 file proyek, 17.543 LoC, error extractor 0%. `check_db_quality.py` lulus. DB-nya ada di scratchpad (tidak di-commit karena besar).
- **Suite:** run-all: `codeql/javascript-queries@2.5.2` (security-and-quality + security-experimental) ditambah `githubsecuritylab/codeql-javascript-queries@0.9.2` (community pack, dipasang setelah user mengizinkan). Total 245 query. `verify_query_suite.py` lulus (dipanggil oleh generate_suite.sh).
- **Model pack:** `affili/deno-models` (dibikin khusus untuk audit ini). Isinya: `Deno.serve` Request, `.json()`, `.text()`, dan `.headers.get()` diperlakukan sebagai sumber remote, karena CodeQL tidak memodelkan Deno.
- **Threat model:** remote + local.
- **Percobaan 1:** gagal karena OOM (heap 729 MiB). **Percobaan 2:** `--ram=3072 --threads=2`, 0 query gagal.
- **Cakupan file:** seluruh `.js/.ts/.tsx/.html` di repo di luar node_modules (mobile, supabase/functions, web, audit/tools, video, legal).

## Hasil: 179 total

| Rule | Jumlah | Penilaian awal (difinalkan di fp-check) |
|---|---|---|
| js/debugging/sinks, js/debugging/sources | 130 | Bukan temuan. Query debug community pack yang cuma mendaftar sink dan source. |
| githubsecuritylab/audit/using-eval + audit/code-injection | 30 | FP. Semua lokasinya `setTimeout(fn, ms)` dengan callback fungsi, bukan string. |
| js/request-forgery + javascript/ssrf (`mobile/lib/llm.ts:57`) | 2 | FP. URL berasal dari `process.env` di `mobile/lib/config.ts:38,122` (konstanta build), bukan input user. |
| js/resource-exhaustion (`mobile/lib/llm.ts:53`) | 1 | FP. Durasi timer dari env build (`config.ts:28`). |
| js/user-controlled-bypass (`mobile/lib/labCek.ts:21`) | 1 | FP. Skrip lab di Mac (argv dev), tidak ikut ke app. |
| js/remote-property-injection (`mobile/scripts/loadenv.js:12`) | 1 | FP. Membaca `.env` lokal developer. |
| js/reflected-xss (`audit/tools/devserver.js:7`) | 1 | Info. Server dev lokal untuk alat audit, tidak di-deploy. |
| js/log-injection-more-sources | 5 | Lihat fp-check. Yang relevan di server cuma `supabase/functions/llm/index.ts:178` (log `sebab` dari OpenAI). |
| js/unused-local-variable | 8 | Kualitas kode, bukan keamanan. |

Tidak ada temuan CodeQL di `supabase/functions/daftar-tester`, `hapus-akun`, migrasi SQL (CodeQL tidak menganalisis SQL), atau `web/app.js` selain FP setTimeout.
