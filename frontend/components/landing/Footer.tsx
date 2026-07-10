import { Sparkles } from "lucide-react";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 px-5 py-10 text-center sm:px-8">
        <span className="flex items-center gap-1.5 font-display text-lg font-extrabold text-ink">
          <Sparkles className="h-4 w-4 text-pink-500" strokeWidth={2.5} />
          {APP_NAME}
        </span>
        <p className="text-sm text-slate">{APP_TAGLINE}</p>
        <p className="mt-2 text-xs text-slate">
          &copy; {new Date().getFullYear()} {APP_NAME}. Dibuat buat afiliator TikTok Indonesia.
        </p>
      </div>
    </footer>
  );
}
