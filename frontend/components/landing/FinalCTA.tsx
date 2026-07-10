import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { Section } from "@/components/ui/Section";

export function FinalCTA() {
  return (
    <Section>
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl bg-grad-main px-6 py-14 text-center shadow-pink-lg sm:px-12 sm:py-20">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-cyan/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-white/20 blur-3xl" />
          <h2 className="relative font-display text-3xl font-extrabold text-white drop-shadow-sm sm:text-5xl">
            Siap bikin script yang jual?
          </h2>
          <p className="relative mx-auto mt-4 max-w-md text-white/90">
            Gratis, tanpa daftar. Tinggal masukin produk, langsung dapet
            scriptnya.
          </p>
          <div className="relative mt-8 flex justify-center">
            <Button
              href="/generate"
              variant="ghost"
              className="border-transparent bg-white text-pink-500 hover:text-magenta"
            >
              Buat Script Sekarang
            </Button>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
