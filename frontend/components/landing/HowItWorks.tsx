import { Section } from "@/components/ui/Section";
import { Reveal } from "@/components/ui/Reveal";

const LANGKAH = [
  {
    no: "1",
    judul: "Masukin produk",
    body: "Tempel nama + deskripsi atau link TikTok Shop.",
  },
  {
    no: "2",
    judul: "Pilih gaya & angle",
    body: "Tentuin tone dan durasi. Atau biarin default.",
  },
  {
    no: "3",
    judul: "Dapet scriptnya",
    body: "Langsung 2-3 variasi siap dibacain depan kamera.",
  },
];

export function HowItWorks() {
  return (
    <Section id="cara-kerja" soft>
      <Reveal>
        <h2 className="font-display text-3xl font-extrabold text-ink sm:text-4xl">
          Cuma 3 langkah.
        </h2>
      </Reveal>

      {/* Timeline: horizontal di desktop, vertikal di mobile. */}
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {LANGKAH.map((l, i) => (
          <Reveal key={l.no} delay={i * 0.08}>
            <div className="relative h-full rounded-3xl border border-line bg-white p-7 shadow-sm">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-grad-main font-display text-xl font-extrabold text-white shadow-pink">
                {l.no}
              </span>
              <h3 className="mt-5 font-display text-xl font-bold text-ink">
                {l.judul}
              </h3>
              <p className="mt-2 leading-relaxed text-slate">{l.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
