import { Target, Zap, Palette, ShoppingCart } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Reveal } from "@/components/ui/Reveal";

const FITUR = [
  {
    icon: Target,
    emoji: "🎯",
    judul: "Ngerti bahasa TikTok Indonesia",
    body: "Bukan hasil translate. Gaul, natural, sesuai cara afiliator lokal ngomong.",
    span: "sm:col-span-3",
    tint: "from-pink-500/10 to-purple/10",
  },
  {
    icon: Zap,
    emoji: "⚡",
    judul: "2-3 variasi sekali klik",
    body: "Tiap script beda angle. Tinggal pilih atau A/B test mana yang laku.",
    span: "sm:col-span-2",
    tint: "from-cyan/15 to-purple/10",
  },
  {
    icon: Palette,
    emoji: "🎨",
    judul: "Atur gaya sesukamu",
    body: "Fun, profesional, hard-sell, storytelling. Sesuain sama produk & brand kamu.",
    span: "sm:col-span-2",
    tint: "from-purple/10 to-pink-400/10",
  },
  {
    icon: ShoppingCart,
    emoji: "🛒",
    judul: "Fokus konversi, bukan cuma views",
    body: "Struktur hook, reveal, CTA yang diarahin buat bikin orang checkout.",
    span: "sm:col-span-3",
    tint: "from-pink-400/10 to-cyan/10",
  },
];

export function Features() {
  return (
    <Section id="fitur">
      <Reveal>
        <h2 className="max-w-2xl font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl">
          Kenapa beda dari AI generator biasa?
        </h2>
      </Reveal>

      {/* Bento asimetris: 4 item -> 4 sel (3/2, 2/3), bukan 3 kartu identik. */}
      <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-5">
        {FITUR.map((f, i) => {
          const Icon = f.icon;
          return (
            <Reveal key={f.judul} delay={i * 0.06} className={f.span}>
              <div
                className={`h-full rounded-3xl border border-line bg-gradient-to-br ${f.tint} p-6 transition-shadow hover:shadow-pink`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm">
                  <Icon className="h-6 w-6 text-pink-500" strokeWidth={2.2} />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-ink">
                  {f.emoji} {f.judul}
                </h3>
                <p className="mt-2 leading-relaxed text-slate">{f.body}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}
