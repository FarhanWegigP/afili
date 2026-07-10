import { Flame, Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { Blobs } from "./Blobs";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <Blobs />
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-14 sm:px-8 sm:pb-24 sm:pt-20 lg:grid-cols-2">
        {/* Kolom teks */}
        <Reveal>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-4 py-1.5 text-sm font-semibold text-magenta shadow-sm backdrop-blur">
            <Flame className="h-4 w-4" strokeWidth={2.5} />
            Buat khusus afiliator TikTok Indonesia
          </span>

          <h1 className="mt-5 font-display text-[34px] font-extrabold leading-[1.1] text-ink sm:text-5xl lg:text-6xl">
            Bikin script jualan yang beneran{" "}
            <span className="text-grad">nembus FYP.</span>
          </h1>

          <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate">
            Masukin produkmu, langsung dapet 2-3 variasi script siap shooting,
            lengkap dari hook sampai CTA. Nggak perlu scroll FYP berjam-jam nyari
            referensi.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="/generate">✨ Buat Script Gratis</Button>
            <Button href="#cara-kerja" variant="ghost">
              <Play className="h-4 w-4" strokeWidth={2.5} />
              Lihat cara kerja
            </Button>
          </div>
        </Reveal>

        {/* Visual: contoh output (komponen kartu asli, bukan screenshot palsu) */}
        <Reveal delay={0.15} className="lg:justify-self-end">
          <HeroScriptMock />
        </Reveal>
      </div>
    </section>
  );
}

// PLACEHOLDER: contoh output statis buat hero. Data dummy, bukan hasil API.
function HeroScriptMock() {
  return (
    <div className="relative">
      <div className="absolute -inset-3 -z-10 rounded-[2rem] bg-grad-accent opacity-20 blur-2xl" />
      <div className="w-full max-w-sm rotate-1 rounded-3xl border border-line bg-white p-6 shadow-pink-lg">
        <div className="mb-4 flex items-center justify-between">
          <span className="rounded-full bg-grad-main px-3 py-1 text-xs font-bold text-white">
            Review Jujur
          </span>
          <span className="text-xs font-medium text-slate">15 detik</span>
        </div>
        <p className="text-sm font-semibold text-ink">
          &quot;Stop beli serum mahal dulu.&quot;
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate">
          Aku udah coba 5 serum lokal, dan yang ini beda. Teksturnya ringan,
          nyerep cepet, nggak lengket. (tunjukin tekstur di tangan)
        </p>
        <div className="mt-4 rounded-2xl bg-bg-soft p-3 text-sm font-semibold text-magenta">
          Keranjang kuning udah aku isi. Cus checkout sebelum kehabisan 🛒
        </div>
      </div>
    </div>
  );
}
