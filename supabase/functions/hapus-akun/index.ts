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
import { createClient } from 'npm:@supabase/supabase-js@2';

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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, kunciAdmin(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  const uid = data.user.id;

  // Foto produk di Storage nggak ikut kehapus sama ON DELETE CASCADE (itu
  // cuma buat baris tabel), jadi dibersihin manual. Folder = id user.
  // Diulang sampai foldernya kosong: list() maksimal 1000 per panggilan, dan
  // dulu sisanya nyangkut di server (QA ISSUE-016). Gagal di tengah = berhenti,
  // tapi akunnya tetap dihapus.
  for (let putaran = 0; putaran < 100; putaran++) {
    const { data: files, error: errList } = await admin.storage.from('foto').list(uid, { limit: 1000 });
    if (errList || !files?.length) break;
    const { error: errHapus } = await admin.storage.from('foto').remove(files.map((f) => `${uid}/${f.name}`));
    if (errHapus) {
      console.error('hapus foto', errHapus.message);
      break;
    }
  }

  // Baris di profil / script / simpanan / chat_kuota ikut kehapus lewat
  // ON DELETE CASCADE. laporan di-set null (laporannya tetap, pelapornya anonim).
  const hapus = await admin.auth.admin.deleteUser(uid);
  if (hapus.error) return json({ error: 'gagal' }, 500);

  return json({ ok: true });
});
