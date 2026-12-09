// Hapus akun user yang manggil (App Store 5.1.1(v): akun yang bisa dibikin di
// app wajib bisa dihapus dari app).
//
// Kenapa di server: hapus user butuh kunci admin, dan kunci itu NGGAK BOLEH
// ada di app. HP cuma kirim token sesinya; siapa yang dihapus ditentuin dari
// token itu, bukan dari isi permintaan — jadi nggak ada cara buat ngehapus
// akun orang lain.
//
// verify_jwt dimatiin: pengecekan bawaan platform cuma ngerti kunci lama.
// Tokennya dicek sendiri di bawah lewat auth.getUser.
//
// Badan permintaan (semua opsional, JSON):
//   uid                      id akun yang app KIRA lagi login. Kalau beda sama
//                            pemilik token -> 409 `akun_beda`, nggak ada yang
//                            dihapus (jaga-jaga sesi ketuker, audit K-5).
//   apple_authorization_code authorizationCode SEGAR dari lembar Sign in with
//                            Apple (berlaku 5 menit, sekali pakai). Ditukar ke
//                            refresh token, lalu dicabut di Apple.
//   apple_refresh_token      kalau app nyimpen refresh token Apple sendiri.
//
// Pencabutan token Apple (syarat Apple buat app yang pakai Sign in with Apple)
// cuma jalan kalau secret APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (isi
// file .p8) dan APPLE_CLIENT_ID (bundle id app) di-set DAN app ngirim salah
// satu token di atas. Supabase sendiri NGGAK nyimpen refresh token Apple, jadi
// tanpa kiriman dari app nggak ada yang bisa dicabut. Kalau syaratnya nggak
// lengkap / Apple nolak: dicatat di log, akun tetap dihapus, dan respons
// bawa `apple` = 'dilewati' | 'gagal' biar kelihatan.
//
// Respons:
//   200 {ok:true, apple:'dicabut'|'dilewati'|'gagal'|'bukan_apple'}
//   401 unauthorized · 409 akun_beda
//   500 gagal_storage (foto gagal dibersihin; akun BELUM dihapus, aman diulang)
//   500 gagal (hapus user gagal)
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.111.0';
import { kunciAdmin } from '../_shared/kunci.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// ---------------------------------------------------------------------------
// Storage: hapus SEMUA isi folder <uid>/ di bucket foto, termasuk subfolder
// ---------------------------------------------------------------------------
const BUCKET = 'foto';
const HALAMAN = 1000;
const MAKS_FILE = 100_000;

class GagalStorage extends Error {}

/** Semua path file di bawah `awalan` (rekursif). Folder = entri dengan id null. */
async function daftarFile(admin: SupabaseClient, awalan: string, kumpul: string[], dalam = 0): Promise<void> {
  if (dalam > 20) throw new GagalStorage(`folder kedalaman > 20: ${awalan}`);
  for (let offset = 0; ; offset += HALAMAN) {
    const { data, error } = await admin.storage.from(BUCKET).list(awalan, { limit: HALAMAN, offset });
    if (error) {
      // Bucket belum ada = nggak ada yang perlu dihapus.
      if (/not\s*found/i.test(error.message) && dalam === 0 && offset === 0) return;
      throw new GagalStorage(`list ${awalan}: ${error.message}`);
    }
    for (const f of data ?? []) {
      const path = `${awalan}/${f.name}`;
      if (f.id == null) await daftarFile(admin, path, kumpul, dalam + 1);
      else kumpul.push(path);
      if (kumpul.length > MAKS_FILE) throw new GagalStorage('file kebanyakan');
    }
    if (!data || data.length < HALAMAN) return;
  }
}

async function bersihkanFoto(admin: SupabaseClient, uid: string): Promise<number> {
  const semua: string[] = [];
  await daftarFile(admin, uid, semua);
  for (let i = 0; i < semua.length; i += HALAMAN) {
    const { error } = await admin.storage.from(BUCKET).remove(semua.slice(i, i + HALAMAN));
    if (error) throw new GagalStorage(`remove: ${error.message}`);
  }
  return semua.length;
}

// ---------------------------------------------------------------------------
// Sign in with Apple: cabut token (https://appleid.apple.com/auth/revoke)
// ---------------------------------------------------------------------------
const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function envApple() {
  const teamId = Deno.env.get('APPLE_TEAM_ID');
  const keyId = Deno.env.get('APPLE_KEY_ID');
  const privateKey = Deno.env.get('APPLE_PRIVATE_KEY');
  const clientId = Deno.env.get('APPLE_CLIENT_ID');
  if (!teamId || !keyId || !privateKey || !clientId) return null;
  return { teamId, keyId, privateKey, clientId };
}

/** client_secret Apple = JWT ES256 yang ditandatangani kunci .p8. */
async function rahasiaApple(e: NonNullable<ReturnType<typeof envApple>>): Promise<string> {
  const pem = e.privateKey.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const kunci = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sekarang = Math.floor(Date.now() / 1000);
  const kepala = b64url(JSON.stringify({ alg: 'ES256', kid: e.keyId }));
  const isi = b64url(
    JSON.stringify({ iss: e.teamId, iat: sekarang, exp: sekarang + 300, aud: 'https://appleid.apple.com', sub: e.clientId }),
  );
  // WebCrypto ngeluarin tanda tangan format r||s (P1363) — itu yang diminta JWS.
  const ttd = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kunci, new TextEncoder().encode(`${kepala}.${isi}`));
  return `${kepala}.${isi}.${b64url(ttd)}`;
}

async function postApple(url: string, form: Record<string, string>) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
}

type HasilApple = 'dicabut' | 'dilewati' | 'gagal' | 'bukan_apple';

async function cabutApple(user: User, body: Record<string, unknown>): Promise<HasilApple> {
  const pakaiApple =
    user.app_metadata?.provider === 'apple' ||
    (Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes('apple')) ||
    (user.identities ?? []).some((i) => i.provider === 'apple');
  if (!pakaiApple) return 'bukan_apple';

  const e = envApple();
  const kode = typeof body.apple_authorization_code === 'string' ? body.apple_authorization_code.slice(0, 2000) : '';
  let refresh = typeof body.apple_refresh_token === 'string' ? body.apple_refresh_token.slice(0, 2000) : '';
  if (!e) {
    console.warn('apple revoke dilewati: secret APPLE_* belum lengkap');
    return 'dilewati';
  }
  if (!kode && !refresh) {
    console.warn('apple revoke dilewati: app nggak ngirim authorization code / refresh token');
    return 'dilewati';
  }
  try {
    const secret = await rahasiaApple(e);
    let jenis: 'refresh_token' | 'access_token' = 'refresh_token';
    if (!refresh) {
      const res = await postApple('https://appleid.apple.com/auth/token', {
        client_id: e.clientId,
        client_secret: secret,
        code: kode,
        grant_type: 'authorization_code',
      });
      const tok = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok || !tok) {
        console.error('apple token', res.status, String(tok?.error ?? ''));
        return 'gagal';
      }
      if (typeof tok.refresh_token === 'string') refresh = tok.refresh_token;
      else if (typeof tok.access_token === 'string') {
        refresh = tok.access_token;
        jenis = 'access_token';
      } else return 'gagal';
    }
    const res = await postApple('https://appleid.apple.com/auth/revoke', {
      client_id: e.clientId,
      client_secret: secret,
      token: refresh,
      token_type_hint: jenis,
    });
    if (!res.ok) {
      console.error('apple revoke', res.status, (await res.text().catch(() => '')).slice(0, 200));
      return 'gagal';
    }
    return 'dicabut';
  } catch (err) {
    console.error('apple revoke error', err instanceof Error ? err.message : err);
    return 'gagal';
  }
}

// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);

  let body: Record<string, unknown> = {};
  try {
    const teks = await req.text();
    if (teks.length > 16_000) return json({ error: 'bentuk' }, 400);
    if (teks.trim()) {
      const o = JSON.parse(teks);
      if (o && typeof o === 'object' && !Array.isArray(o)) body = o;
    }
  } catch {
    // badan kosong / bukan JSON = tanpa opsi; tetap boleh hapus
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, kunciAdmin(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  const uid = data.user.id;
  if (typeof body.uid === 'string' && body.uid !== uid) return json({ error: 'akun_beda' }, 409);

  // Foto di Storage nggak ikut ON DELETE CASCADE. Dibersihin DULU; kalau gagal,
  // akun JANGAN dihapus (foto yatim nggak bisa dilacak lagi ke pemiliknya) dan
  // app dikasih tau, bukan dibilang sukses (SE-8). Aman diulang.
  try {
    await bersihkanFoto(admin, uid);
  } catch (e) {
    console.error('hapus foto', e instanceof Error ? e.message : e);
    return json({ error: 'gagal_storage' }, 500);
  }

  // Sebelum user dihapus (setelahnya identitasnya udah nggak kebaca).
  const apple = await cabutApple(data.user, body);

  // Baris di profil / script / simpanan / ai_kuota ikut kehapus lewat
  // ON DELETE CASCADE. laporan di-set null (laporannya tetap, pelapornya anonim).
  try {
    const hapus = await admin.auth.admin.deleteUser(uid);
    if (hapus.error) throw hapus.error;
  } catch (e) {
    console.error('deleteUser', e instanceof Error ? e.message : e);
    return json({ error: 'gagal', apple }, 500);
  }

  return json({ ok: true, apple });
});
