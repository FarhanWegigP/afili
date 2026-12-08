// Form "Jadi tester" di affili.id.
//
// 1. Simpan email ke tabel `tester` (tanpa dobel, dibatasi per IP).
// 2. Kalau SMTP + link TestFlight sudah diset di secrets, langsung kirim email
//    berisi link publik TestFlight dari info@affili.id. Kalau belum, status
//    tetap `baru` dan bisa dikirim belakangan (aksi `kirim-tertunda`).
//
// Secrets (supabase secrets set ...), tidak pernah ada di repo:
//   SMTP_HOST (smtp.hostinger.com), SMTP_PORT (465), SMTP_USER (info@affili.id),
//   SMTP_PASS, TESTFLIGHT_LINK (https://testflight.apple.com/join/...),
//   TESTER_ADMIN_TOKEN (acak, buat aksi kirim-tertunda)
//
// verify_jwt dimatikan: form publik, tanpa login.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

const ASAL_BOLEH = ['https://affili.id', 'https://www.affili.id', 'https://affili-sandy.vercel.app', 'http://localhost:4173'];
const BATAS_PER_IP = 5; // per 10 menit
// Total pendaftar baru per 24 jam. IP diambil dari x-forwarded-for yang mungkin
// bisa dipalsukan (QA ISSUE-012); tiap alamat memang cuma dikirimi sekali, tapi
// tanpa batas total orang iseng bisa nyuruh server ngirim ke ribuan alamat.
const BATAS_HARIAN = Number(Deno.env.get('TESTER_BATAS_HARIAN')) || 50;

const kunciAdmin = () => {
  const baru = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (baru) {
    try {
      const k = JSON.parse(baru)?.default;
      if (k) return k as string;
    } catch {
      // jatuh ke kunci lama
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
};

const cors = (asal: string | null) => ({
  'Access-Control-Allow-Origin': asal && ASAL_BOLEH.includes(asal) ? asal : ASAL_BOLEH[0],
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  Vary: 'Origin',
});

// Tanda kurung sudut, koma, kutip dll. bukan bagian alamat email biasa. Dulu
// '<script>@x.com' lolos, masuk tabel, lalu dicoba dikirimi email (QA 2026-12-06).
const POLA_EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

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
  const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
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
    const token = Deno.env.get('TESTER_ADMIN_TOKEN');
    const dari = (req.headers.get('x-admin-token') ?? '').trim();
    if (!token || dari !== token) return json({ error: 'unauthorized' }, 401);
    if (!kirim) return json({ error: 'smtp-belum-diset' }, 500);
    const { data } = await admin.from('tester').select('id,email').in('status', ['baru', 'gagal']).limit(200);
    let ok = 0;
    for (const r of data ?? []) {
      try {
        await kirim(r.email);
        await admin.from('tester').update({ status: 'terkirim', terkirim: new Date().toISOString(), catatan: null }).eq('id', r.id);
        ok++;
      } catch (e) {
        await admin.from('tester').update({ status: 'gagal', catatan: String(e).slice(0, 300) }).eq('id', r.id);
      }
    }
    return json({ ok: true, terkirim: ok, total: data?.length ?? 0 });
  }

  // --- Pendaftaran publik
  // Jebakan bot: kolom tersembunyi harus kosong. Bot dapat "ok" palsu.
  if (typeof body.situs === 'string' && body.situs.trim() !== '') return json({ ok: true });

  const email = String(body.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !POLA_EMAIL.test(email)) return json({ error: 'email-tidak-valid' }, 400);

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'tanpa-ip';
  const ipHash = await sha256(`${ip}:affili-tester`);
  const sejak = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await admin.from('tester').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('dibuat', sejak);
  if ((count ?? 0) >= BATAS_PER_IP) return json({ error: 'terlalu-sering' }, 429);
  const sehari = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: harian, error: errHarian } = await admin
    .from('tester')
    .select('id', { count: 'exact', head: true })
    .gte('dibuat', sehari);
  if (errHarian) return json({ error: 'gagal-simpan' }, 500);
  if ((harian ?? 0) >= BATAS_HARIAN) return json({ error: 'terlalu-sering' }, 429);

  const sumber = typeof body.sumber === 'string' ? body.sumber.slice(0, 40) : 'web';
  const { data: baris, error } = await admin
    .from('tester')
    .upsert({ email, sumber, ip_hash: ipHash }, { onConflict: 'email', ignoreDuplicates: true })
    .select('id')
    .maybeSingle();
  if (error) return json({ error: 'gagal-simpan' }, 500);

  // Sudah pernah daftar: jawab sama (nggak membocorkan siapa yang terdaftar), tanpa kirim ulang.
  if (!baris) return json({ ok: true });

  if (kirim) {
    try {
      await kirim(email);
      await admin.from('tester').update({ status: 'terkirim', terkirim: new Date().toISOString() }).eq('id', baris.id);
    } catch (e) {
      await admin.from('tester').update({ status: 'gagal', catatan: String(e).slice(0, 300) }).eq('id', baris.id);
    }
  }
  return json({ ok: true });
});
