"use client";

import { useEffect, useState } from "react";
import { LOADING_TEKS } from "@/lib/constants";

// Skeleton kartu + teks acak berganti (brief). Shape ngikut ResultCard.
export function LoadingSkeleton() {
  const [teks, setTeks] = useState(LOADING_TEKS[0]);

  useEffect(() => {
    let i = 0;
    const id = setInterval(() => {
      i = (i + 1) % LOADING_TEKS.length;
      setTeks(LOADING_TEKS[i]);
    }, 1400);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="space-y-5">
      <p className="text-center font-display font-bold text-magenta">{teks}</p>
      {[0, 1].map((i) => (
        <div
          key={i}
          className="overflow-hidden rounded-3xl border border-line bg-white p-6"
        >
          <div className="mb-4 h-6 w-28 rounded-full bg-line" />
          <div className="space-y-2.5">
            <div className="h-3.5 w-full rounded bg-line" />
            <div className="h-3.5 w-11/12 rounded bg-line" />
            <div className="h-3.5 w-4/5 rounded bg-line" />
            <div className="h-3.5 w-full rounded bg-line" />
          </div>
        </div>
      ))}
    </div>
  );
}
