import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { APP_NAME } from "@/lib/constants";

// Sticky frosted nav (satu baris, tinggi < 80px). ponytail: frosted permanen,
// bukan scroll-listener transparan->solid (taste 5.D larang window scroll listener).
export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/80 backdrop-blur-md">
      <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <span className="flex items-center gap-1.5 font-display text-xl font-extrabold text-ink">
          <Sparkles className="h-5 w-5 text-pink-500" strokeWidth={2.5} />
          {APP_NAME}
        </span>
        <Button href="/generate" className="px-5 py-2.5 text-sm">
          Buat Script
        </Button>
      </nav>
    </header>
  );
}
