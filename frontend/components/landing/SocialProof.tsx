import { Reveal } from "@/components/ui/Reveal";

// PLACEHOLDER: metrik & avatar dummy. Ganti dengan data asli nanti.
const AVATARS = ["#FF0050", "#7B2FF7", "#25F4EE", "#FF2D78", "#EC1E63"];

export function SocialProof() {
  return (
    <div className="border-y border-line bg-white">
      <Reveal className="mx-auto flex w-full max-w-6xl flex-col items-center gap-4 px-5 py-6 sm:flex-row sm:justify-between sm:px-8">
        <p className="text-sm font-medium text-slate">
          Dipakai afiliator dari berbagai niche
        </p>
        <div className="flex items-center gap-4">
          <div className="flex -space-x-2">
            {AVATARS.map((c, i) => (
              <span
                key={i}
                className="h-8 w-8 rounded-full border-2 border-white"
                style={{ background: c }}
              />
            ))}
          </div>
          {/* PLACEHOLDER: metrik dummy */}
          <span className="font-display text-sm font-bold text-ink">
            1.200+ script dibuat
          </span>
        </div>
      </Reveal>
    </div>
  );
}
