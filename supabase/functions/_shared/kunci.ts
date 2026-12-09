// Helper bersama Edge Function (bukan salinan dari mobile/, boleh diedit di sini).

/**
 * Kunci admin (service role). Format baru (SUPABASE_SECRET_KEYS, JSON) dulu,
 * jatuh ke kunci lama. Kosong = fail-closed: createClient bakal ditolak server,
 * bukan diam-diam jalan tanpa kunci.
 */
export const kunciAdmin = (): string => {
  const baru = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (baru) {
    try {
      const k = JSON.parse(baru)?.default;
      if (typeof k === 'string' && k) return k;
    } catch {
      // jatuh ke kunci lama
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
};

const enc = new TextEncoder();

/**
 * Bandingkan dua rahasia dalam waktu konstan (L7). Dua-duanya di-hash SHA-256
 * dulu supaya panjangnya selalu sama (panjang token nggak bocor lewat waktu),
 * lalu dibandingkan byte per byte tanpa berhenti di beda pertama.
 */
export async function samaRahasia(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let beda = 0;
  for (let i = 0; i < x.length; i++) beda |= x[i] ^ y[i];
  return beda === 0;
}
