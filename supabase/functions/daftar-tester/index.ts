// Form "Jadi tester" di affili.id.
//
// 1. (Opsional) verifikasi Cloudflare Turnstile — aktif HANYA kalau secret
//    TURNSTILE_SECRET di-set. Token dikirim web sebagai `turnstile`.
// 2. Simpan email ke tabel `tester` lewat RPC `daftar_tester` (migrasi 0010):
//    cek batas per IP + batas simpan harian + jatah kirim email + insert, dalam
//    SATU transaksi berkunci. Dulu cek-lalu-upsert terpisah, jadi request
//    paralel bisa lolos semua (audit K-3).
// 3. Kalau dapat jatah kirim dan SMTP + link TestFlight sudah diset, langsung
//    kirim email berisi link TestFlight dari info@affili.id. Kalau nggak, status
//    tetap `baru` dan bisa dikirim belakangan (aksi `kirim-tertunda`).
//
// Secrets (supabase secrets set ...), tidak pernah ada di repo:
//   SMTP_HOST (smtp.hostinger.com), SMTP_PORT (465 atau 587), SMTP_USER (info@affili.id),
//   SMTP_PASS, TESTFLIGHT_LINK (https://testflight.apple.com/join/...),
//   TESTER_ADMIN_TOKEN (acak, MINIMAL 32 karakter, buat aksi kirim-tertunda;
//                       lebih pendek = aksi admin ditolak),
//   TURNSTILE_SECRET (opsional), TESTER_BATAS_HARIAN (batas simpan, default 50),
//   TESTER_BATAS_KIRIM (email per 24 jam, default 30), TESTER_IP_SUMBER (lihat ipKlien)
//
// verify_jwt dimatikan: form publik, tanpa login.
import { createClient } from 'npm:@supabase/supabase-js@2.111.0';
import nodemailer from 'npm:nodemailer@10.6.5';
import { kunciAdmin, samaRahasia } from '../_shared/kunci.ts';

const ASAL_BOLEH = ['https://affili.id', 'https://www.affili.id', 'https://affili-sandy.vercel.app', 'http://localhost:4173'];
const BATAS_PER_IP = 5; // per 10 menit
const angka = (nama: string, bawaan: number) => {
  const n = Number(Deno.env.get(nama));
  return Number.isInteger(n) && n > 0 ? n : bawaan;
};
// Batas SIMPAN: total pendaftar baru per 24 jam (semua orang).
const BATAS_HARIAN = angka('TESTER_BATAS_HARIAN', 50);
// Batas KIRIM: email yang boleh keluar per 24 jam. Dipisah dari batas simpan:
// pendaftar di atas ini tetap tersimpan (`baru`) dan dikirim belakangan lewat
// kirim-tertunda — kotak surat info@affili.id nggak bisa dijadiin mesin spam.
const BATAS_KIRIM = angka('TESTER_BATAS_KIRIM', 30);
/** Token admin lebih pendek dari ini = aksi admin mati (fail-closed, L7). */
const MIN_TOKEN_ADMIN = 32;

/**
 * IP klien, dari header yang DIPASANG PROXY, bukan yang dikirim browser.
 *
 * - `cf-connecting-ip`: gateway Supabase ada di belakang Cloudflare, dan
 *   Cloudflare MENIMPA header ini dengan IP yang dia lihat — nilai kiriman
 *   klien nggak lolos. Ini pilihan pertama.
 * - `x-forwarded-for` elemen PALING KANAN: ditambahkan proxy terdekat. Elemen
 *   paling kiri (yang dulu dipakai) bisa diisi bebas sama klien (QA ISSUE-012).
 *
 * TESTER_IP_SUMBER = 'cf' (bawaan: cf, lalu xff-kanan) | 'xff-kanan' | 'xff-kiri'.
 * Belum dicek di server live: lihat log `ip-sumber` sekali setelah deploy. Kalau
 * xff-kanan ternyata selalu IP proxy yang sama, batas per IP jadi batas
 * bersama — batas simpan/kirim harian & Turnstile tetap jalan.
 */
function ipKlien(req: Request): { ip: string; sumber: string } {
  const mode = (Deno.env.get('TESTER_IP_SUMBER') || 'cf').toLowerCase();
  const xff = (req.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (mode === 'xff-kiri' && xff.length) return { ip: xff[0], sumber: 'xff-kiri' };
  if (mode === 'cf') {
    const cf = (req.headers.get('cf-connecting-ip') ?? '').trim();
    if (cf) return { ip: cf, sumber: 'cf' };
  }
  if (xff.length) return { ip: xff[xff.length - 1], sumber: 'xff-kanan' };
  return { ip: 'tanpa-ip', sumber: 'kosong' };
}

/**
 * Cloudflare Turnstile, sisi server. Aktif cuma kalau TURNSTILE_SECRET ada.
 * Balikin true = lolos (atau Turnstile mati).
 */
async function lolosTurnstile(token: unknown, ip: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET');
  if (!secret) return true;
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const form = new URLSearchParams({ secret, response: token });
    if (ip !== 'tanpa-ip') form.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
      signal: ctrl.signal,
    });
    const d = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!d?.success) {
      console.warn('turnstile ditolak', JSON.stringify(d?.['error-codes'] ?? []));
      return false;
    }
    // Token dari widget lain (action beda) nggak diterima.
    if (d.action && d.action !== 'daftar-tester') return false;
    return true;
  } catch (e) {
    // Fail-closed: Cloudflare nggak kejangkau = tolak, bukan loloskan.
    console.error('turnstile error', e instanceof Error ? e.message : e);
    return false;
  } finally {
    clearTimeout(t);
  }
}

const cors = (asal: string | null) => ({
  'Access-Control-Allow-Origin': asal && ASAL_BOLEH.includes(asal) ? asal : ASAL_BOLEH[0],
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  Vary: 'Origin',
});

// Tanda kurung sudut, koma, kutip dll. bukan bagian alamat email biasa. Dulu
// '<script>@x.com' lolos, masuk tabel, lalu dicoba dikirimi email (QA 2026-12-06).
const POLA_EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

/** Yang disimpan dari error SMTP cuma kodenya (mis. `EAUTH 535`), bukan teks lengkap. */
function kodeGalat(e: unknown): string {
  const o = (e ?? {}) as { code?: unknown; responseCode?: unknown };
  const bagian = [o.code, o.responseCode].filter((x) => typeof x === 'string' || typeof x === 'number');
  return (bagian.length ? bagian.join(' ') : 'error').slice(0, 60);
}

async function sha256(teks: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function isiEmail(link: string) {
  const teks = `Halo!

Makasih sudah mau jadi tester Affili. Ini cara pasangnya di iPhone:

1. Pasang app TestFlight dari App Store: https://apps.apple.com/app/testflight/id899247664
2. Buka link ini di iPhone kamu: ${link}
3. Tap "Install", Affili langsung muncul di layar utama.

Nemu bug atau punya ide? Balas saja email ini.

Salam,
Tim Affili
https://affili.id`;

  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F5F2EC;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#3B4553">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fff;border-radius:24px;padding:32px" cellpadding="0" cellspacing="0"><tr><td>
<p style="margin:0 0 20px;font-size:22px;font-weight:800;color:#1F2937">affili</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;color:#1F2937">Kamu resmi jadi tester Affili</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.6">Makasih sudah mau bantu. Ini cara pasangnya di iPhone:</p>
<ol style="margin:0 0 24px;padding-left:20px;font-size:16px;line-height:1.7">
<li>Pasang app <a href="https://apps.apple.com/app/testflight/id899247664" style="color:#2F5FD0;font-weight:600">TestFlight</a> dari App Store.</li>
<li>Buka tombol di bawah <strong>dari iPhone kamu</strong>.</li>
<li>Tap <strong>Install</strong>, Affili langsung muncul di layar utama.</li>
</ol>
<p style="margin:0 0 28px"><a href="${link}" style="display:inline-block;background:#1F2937;color:#fff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 24px;border-radius:999px">Buka undangan TestFlight</a></p>
<p style="margin:0;font-size:15px;line-height:1.6;color:#636B74">Nemu bug atau punya ide? Balas saja email ini.<br>Salam, Tim Affili</p>
</td></tr></table>
<p style="text-align:center;margin:20px 0 0;font-size:13px;color:#636B74">Kamu menerima email ini karena mendaftar sebagai tester di <a href="https://affili.id" style="color:#636B74">affili.id</a>.</p>
</body></html>`;
  return { teks, html };
}

function pengirim() {
  const host = Deno.env.get('SMTP_HOST');
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  const link = Deno.env.get('TESTFLIGHT_LINK');
  if (!host || !user || !pass || !link) return null;
  const port = Number(Deno.env.get('SMTP_PORT') ?? 465);
  // 465 = TLS langsung. Port lain (587) WAJIB naik ke STARTTLS — tanpa
  // requireTLS, server/penyadap yang nggak nawarin STARTTLS bikin password
  // dikirim polos.
  const t = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
  });
  const { teks, html } = isiEmail(link);
  return (ke: string) =>
    t.sendMail({ from: `Affili <${user}>`, to: ke, replyTo: user, subject: 'Link tester Affili kamu', text: teks, html });
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get('Origin'));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'format' }, 400);
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, kunciAdmin(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const kirim = pengirim();

  // --- Aksi admin: kirim ke semua yang masih `baru` / `gagal` (mis. setelah link TestFlight siap).
  if (body.aksi === 'kirim-tertunda') {
    const token = Deno.env.get('TESTER_ADMIN_TOKEN') ?? '';
    const dari = (req.headers.get('x-admin-token') ?? '').trim();
    if (token.length < MIN_TOKEN_ADMIN) {
      console.error('TESTER_ADMIN_TOKEN belum di-set / kurang dari 32 karakter: aksi admin dimatikan');
      return json({ error: 'unauthorized' }, 401);
    }
    if (!(await samaRahasia(dari, token))) return json({ error: 'unauthorized' }, 401);
    if (!kirim) return json({ error: 'smtp-belum-diset' }, 500);
    const { data } = await admin.from('tester').select('id,email').in('status', ['baru', 'gagal']).limit(200);
    let ok = 0;
    for (const r of data ?? []) {
      try {
        await kirim(r.email);
        await admin.from('tester').update({ status: 'terkirim', terkirim: new Date().toISOString(), catatan: null }).eq('id', r.id);
        ok++;
      } catch (e) {
        await admin.from('tester').update({ status: 'gagal', catatan: kodeGalat(e) }).eq('id', r.id);
      }
    }
    return json({ ok: true, terkirim: ok, total: data?.length ?? 0 });
  }

  // --- Pendaftaran publik
  // Jebakan bot: kolom tersembunyi harus kosong. Bot dapat "ok" palsu.
  if (typeof body.situs === 'string' && body.situs.trim() !== '') return json({ ok: true });

  const email = String(body.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !POLA_EMAIL.test(email)) return json({ error: 'email-tidak-valid' }, 400);

  const { ip, sumber: ipSumber } = ipKlien(req);
  console.log('ip-sumber', ipSumber);
  if (!(await lolosTurnstile(body.turnstile, ip))) return json({ error: 'turnstile-gagal' }, 403);

  const ipHash = await sha256(`${ip}:affili-tester`);
  const sumber = typeof body.sumber === 'string' ? body.sumber.slice(0, 40) : 'web';
  const { data: hasil, error } = await admin.rpc('daftar_tester', {
    p_email: email,
    p_sumber: sumber,
    p_ip_hash: ipHash,
    batas_ip: BATAS_PER_IP,
    batas_simpan: BATAS_HARIAN,
    batas_kirim: BATAS_KIRIM,
  });
  if (error || !hasil || typeof hasil !== 'object') {
    console.error('daftar_tester', error?.message);
    return json({ error: 'gagal-simpan' }, 500);
  }
  const hs = hasil as { status?: string; id?: number; kirim?: boolean };
  if (hs.status === 'ip' || hs.status === 'harian') return json({ error: 'terlalu-sering' }, 429);
  // Sudah pernah daftar: jawab sama (nggak membocorkan siapa yang terdaftar), tanpa kirim ulang.
  if (hs.status !== 'baru' || typeof hs.id !== 'number') return json({ ok: true });

  // Cuma yang kebagian jatah kirim (dihitung atomik di RPC) yang langsung dikirimi.
  if (kirim && hs.kirim) {
    try {
      await kirim(email);
      await admin.from('tester').update({ status: 'terkirim', terkirim: new Date().toISOString() }).eq('id', hs.id);
    } catch (e) {
      await admin.from('tester').update({ status: 'gagal', catatan: kodeGalat(e) }).eq('id', hs.id);
    }
  }
  return json({ ok: true });
});
