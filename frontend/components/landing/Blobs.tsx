// Blob gradient blur melayang di background (brief: kesan hidup, jangan ganggu keterbacaan).
// pointer-events-none + di belakang konten. Float dimatikan saat prefers-reduced-motion.
export function Blobs() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="animate-float absolute -left-24 -top-24 h-72 w-72 rounded-full bg-pink-400/30 blur-3xl" />
      <div className="animate-float-slow absolute -right-20 top-10 h-64 w-64 rounded-full bg-cyan/25 blur-3xl" />
      <div className="animate-float absolute left-1/3 top-72 h-72 w-72 rounded-full bg-purple/20 blur-3xl" />
    </div>
  );
}
