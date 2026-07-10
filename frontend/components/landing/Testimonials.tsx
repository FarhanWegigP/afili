import { Section } from "@/components/ui/Section";
import { Reveal } from "@/components/ui/Reveal";

/* PLACEHOLDER: ganti dengan testimoni asli */
const TESTI = [
  {
    nama: "Dina Rahmawati",
    niche: "Afiliator Skincare",
    warna: "#FF0050",
    kutipan:
      "Biasanya mikir hook sejam nggak dapet-dapet. Di sini tinggal ketik produk, langsung dapet 3 versi yang nyantol. Views naik.",
  },
  {
    nama: "Bagas Prakoso",
    niche: "Afiliator Gadget",
    warna: "#7B2FF7",
    kutipan:
      "Yang aku suka scriptnya nggak kaku kayak hasil AI. Beneran kayak gaya ngomong orang TikTok. Tinggal baca depan kamera.",
  },
  {
    nama: "Sarah Oktaviani",
    niche: "Afiliator Fashion",
    warna: "#25F4EE",
    kutipan:
      "Tone storytelling-nya juara. Aku pakai buat OOTD, orderan langsung masuk hari itu juga. Racun banget toolnya.",
  },
];

export function Testimonials() {
  return (
    <Section id="testimoni">
      <Reveal>
        <h2 className="font-display text-3xl font-extrabold text-ink sm:text-4xl">
          Kata mereka.
        </h2>
      </Reveal>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {TESTI.map((t, i) => (
          <Reveal key={t.nama} delay={i * 0.08}>
            <figure
              className={`h-full rounded-3xl border border-line bg-white p-6 shadow-sm ${
                i === 1 ? "md:-translate-y-4" : ""
              }`}
            >
              <blockquote className="leading-relaxed text-ink">
                &ldquo;{t.kutipan}&rdquo;
              </blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full font-display text-sm font-bold text-white"
                  style={{ background: t.warna }}
                >
                  {t.nama.charAt(0)}
                </span>
                <span>
                  <span className="block text-sm font-bold text-ink">
                    {t.nama}
                  </span>
                  <span className="block text-xs text-slate">{t.niche}</span>
                </span>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
