import { API_URL } from "./constants";

export type Variasi = {
  angle_label: string;
  hook: string;
  alur: string;
  product_reveal: string;
  cta: string;
  full_script: string;
};

export type GenerateBody = {
  produk: string;
  kategori: string;
  tone: string;
  angle: string;
  durasi: number;
  jumlah_variasi: number;
};

export async function generateScript(
  body: GenerateBody,
): Promise<Variasi[]> {
  const res = await fetch(`${API_URL}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail = "Gagal bikin script. Coba lagi ya.";
    try {
      const err = await res.json();
      if (typeof err.detail === "string") detail = err.detail;
    } catch {
      /* biarkan pesan default */
    }
    throw new Error(detail);
  }

  const data = await res.json();
  return data.variasi as Variasi[];
}
