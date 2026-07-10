"use client";

import { clsx } from "@/lib/clsx";

// Chip berwarna yang nyala saat dipilih. Ini bagian yang bikin form kerasa playful.
export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-2.5 text-sm font-semibold min-h-[44px]",
        "transition-all duration-150 active:scale-[0.96]",
        active
          ? "bg-grad-main border-transparent text-white shadow-pink"
          : "bg-white border-line text-slate hover:border-pink-400 hover:text-pink-500",
      )}
    >
      {children}
    </button>
  );
}
