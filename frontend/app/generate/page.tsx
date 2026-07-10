import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { OnboardingTour } from "@/components/generator/OnboardingTour";
import { GeneratorForm } from "@/components/generator/GeneratorForm";

export default function GeneratePage() {
  return (
    <>
      <OnboardingTour />

      <header className="sticky top-0 z-40 border-b border-line/70 bg-white/80 backdrop-blur-md">
        <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-1.5 font-display text-xl font-extrabold text-ink"
          >
            <Sparkles className="h-5 w-5 text-pink-500" strokeWidth={2.5} />
            {APP_NAME}
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate hover:text-pink-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <h1 className="font-display text-3xl font-extrabold text-ink sm:text-4xl">
          Buat script <span className="text-grad">jualanmu.</span>
        </h1>
        <p className="mt-2 text-slate">
          Masukin produk, pilih gaya, dapet 2-3 variasi siap shooting.
        </p>

        <div className="mt-8">
          <GeneratorForm />
        </div>
      </main>
    </>
  );
}
