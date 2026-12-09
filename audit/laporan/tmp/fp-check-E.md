# fp-check batch E — sync.ts / llm.ts:88 / auth.ts / daftar-tester

Metode: skill Trail of Bits **fp-check 1.0.5** (SKILL.md + standard/deep-verification, gate-reviews, false-positive-patterns, bug-class-verification, evidence-templates). Step 0 dulu buat semua kandidat, lalu rute per bug. Fase deep dikerjain inline (tanpa spawn agen plugin).

Aturan: read-only di kode app. Nggak ada OpenAI, nggak ada request ke Supabase live / affili.id, nggak ada Simulator. PoC executable cuma node lokal pakai mock di `/private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-E/`.

_(Sedang dikerjakan — diperbarui per bug.)_
