import { clsx } from "@/lib/clsx";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={clsx(
        "rounded-3xl border border-line bg-white p-6 shadow-[0_8px_30px_-12px_rgba(123,47,247,0.18)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
