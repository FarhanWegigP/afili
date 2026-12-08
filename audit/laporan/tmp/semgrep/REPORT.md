# Ringkasan Scan Semgrep (mode: run-all)

**Total temuan: 17.** Angka ini dihitung langsung dari SARIF hasil merge (`jq '[.runs[].results[]] | length'`), bukan dengan menjumlahkan hitungan per scan. Merge selesai dengan exit 0 dan file-nya JSON yang valid.

- Hasil merge: `/Users/wegig/afili/audit/laporan/tmp/semgrep/results/results.sarif`
- Output mentah per scan: `/Users/wegig/afili/audit/laporan/tmp/semgrep/raw/`
- Metadata scan: `/Users/wegig/afili/audit/laporan/tmp/semgrep/scans.json`
- Repo aturan hasil clone (`repos/`) sudah dihapus.

Output merge yang perlu dicatat:
- `excluding 1 SARIF file(s) from failed scans: yaml-yaml.sarif`
- Tidak ada baris "unparseable". Semua SARIF dari scan yang berhasil terbaca dan masuk ke merge.

## Per severity (dari defaultConfiguration.level aturannya)
| Severity | Jumlah |
|---|---|
| error | 1 |
| warning | 3 |
| note | 13 |

Field `level` di tiap hasil kosong, jadi severity di atas diambil dari level default aturannya.

## Per aturan / kategori
| Ruleset | Aturan | Severity | Jumlah | Lokasi |
|---|---|---|---|---|
| apiiro malicious-code | `generic-one-liners` | note | 13 | `mobile/lib/analyze.ts:87,94`, `mobile/lib/promptData.ts:3,5,7`, `supabase/functions/_shared/ai/analyze.ts:88,95`, `supabase/functions/_shared/ai/promptData.ts:4,6,8`, `video/src/AffiliVideo.tsx:232,341`, `audit/tools/legal_gen.py:236` |
| apiiro malicious-code | `dynamic_execution.bash.bash-dynamic-execution-exec-eval` | error | 1 | `mobile/scripts/setup-mac.sh:23` |
| p/github-actions | `github-actions-mutable-action-tag` | warning | 3 | `.github/workflows/render-video.yml:20,21,38` |

Menurut kategori:
- Pola kode berbahaya (apiiro): 14 temuan. Ini heuristik dengan noise tinggi, jadi perlu dicek manual.
- CI/CD supply-chain, yaitu tag action yang bisa berubah dan belum di-pin ke SHA: 3 temuan.

Ruleset lain yang jalan sampai selesai dan tidak menemukan apa pun: p/secrets, p/security-audit, trailofbits, akabe1, p/javascript, p/nodejs, p/react, p/typescript, p/python, p/swift.

## Tidak Jalan
- **p/yaml (bahasa yaml): GAGAL.** Error: "Paths that match both --include and --exclude will be skipped by Semgrep." Output SARIF-nya (`yaml-yaml.sarif`) sengaja tidak dimasukkan ke merge. Akibatnya file YAML belum dicek oleh aturan YAML umum. Workflow GitHub Actions tetap tercakup lewat p/github-actions.
- Skipped: tidak ada.

## Jalan Sebagian
- **https://github.com/elttam/semgrep-rules** (partial=true). Sebagian aturannya gagal dikompilasi. Hasilnya 0 temuan, tapi aturan yang gagal kompilasi memang tidak pernah jalan. Jadi angka 0 itu tidak berarti bersih untuk aturan-aturan tersebut.

## Catatan Cakupan
- **Pola exclude:** `audit/laporan/tmp/semgrep` dilewati oleh semua scan. Semgrep mencocokkan pola ini di mana pun di pohon direktori, jadi direktori lain dengan path yang sama juga ikut terlewat.
- Unscoped: tidak ada.
- alsoShared: tidak ada.
- coveredNothing: tidak ada. Setiap ruleset yang dibatasi per bahasa membuka paling tidak satu file.
- Oversized: tidak ada. Tidak ada file di atas batas maxTargetBytes (20.000.000 byte).
