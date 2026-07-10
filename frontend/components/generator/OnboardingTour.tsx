"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { APP_NAME } from "@/lib/constants";

const STORAGE_KEY = "skripin_onboarded";

const STEPS = [
  {
    emoji: "👋",
    judul: `Selamat datang di ${APP_NAME}`,
    body: "Tool ini bantu kamu bikin script afiliasi TikTok tanpa mikir dari nol. Yuk kenalan bentar.",
  },
  {
    emoji: "✍️",
    judul: "Masukin produk, pilih gaya",
    body: "Kamu cukup kasih info produk dan pilih tone. Sisanya biar kami yang susun.",
  },
  {
    emoji: "🚀",
    judul: "Dapet 2-3 variasi siap pakai",
    body: "Tinggal pilih yang paling nyantol, copy, terus shooting. Gas!",
  },
];

export function OnboardingTour() {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  // Tampil sekali. localStorage aman di Next.js app biasa (brief).
  useEffect(() => {
    if (!localStorage.getItem(STORAGE_KEY)) setOpen(true);
  }, []);

  function close() {
    localStorage.setItem(STORAGE_KEY, "1");
    setOpen(false);
  }

  const last = step === STEPS.length - 1;
  const s = STEPS[step];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Tur perkenalan"
            className="relative w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-pink-lg"
            initial={reduce ? false : { scale: 0.92, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={reduce ? undefined : { scale: 0.92, y: 20 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={close}
              aria-label="Lewati tur"
              className="absolute right-4 top-4 text-slate hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="text-5xl">{s.emoji}</div>
            <h2 className="mt-4 font-display text-2xl font-extrabold text-ink">
              {s.judul}
            </h2>
            <p className="mt-3 leading-relaxed text-slate">{s.body}</p>

            <div className="mt-6 flex justify-center gap-2">
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`h-2 rounded-full transition-all ${
                    i === step ? "w-6 bg-grad-main" : "w-2 bg-line"
                  }`}
                />
              ))}
            </div>

            <div className="mt-6 flex flex-col gap-2">
              <Button
                onClick={() => (last ? close() : setStep(step + 1))}
                className="w-full"
              >
                {last ? "Mulai Buat Script" : "Lanjut"}
              </Button>
              {!last && (
                <button
                  onClick={close}
                  className="text-sm font-semibold text-slate hover:text-ink"
                >
                  Lewati
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
