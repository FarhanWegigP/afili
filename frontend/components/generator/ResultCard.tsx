"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Copy, Check } from "lucide-react";
import type { Variasi } from "@/lib/api";

const BAGIAN = [
  { key: "hook", label: "Hook" },
  { key: "alur", label: "Alur" },
  { key: "product_reveal", label: "Product Reveal" },
  { key: "cta", label: "CTA" },
] as const;

export function ResultCard({ v, index }: { v: Variasi; index: number }) {
  const reduce = useReducedMotion();
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(v.full_script);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.1, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-3xl border border-line bg-white p-6 shadow-[0_8px_30px_-12px_rgba(255,0,80,0.25)]"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full bg-grad-main px-3.5 py-1.5 text-xs font-bold text-white">
          {v.angle_label}
        </span>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-line px-3.5 py-1.5 text-sm font-semibold text-slate transition-colors hover:border-pink-400 hover:text-pink-500 active:scale-[0.96]"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-success" /> Tersalin
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" /> Copy
            </>
          )}
        </button>
      </div>

      {/* Bagian dipisah sub-label kecil biar kebaca terstruktur (brief opsional). */}
      <div className="mt-5 space-y-4">
        {BAGIAN.map((b) => (
          <div key={b.key}>
            <span className="text-xs font-bold uppercase tracking-wide text-pink-500">
              {b.label}
            </span>
            <p className="mt-1 leading-relaxed text-ink">{v[b.key]}</p>
          </div>
        ))}
      </div>
    </motion.article>
  );
}
