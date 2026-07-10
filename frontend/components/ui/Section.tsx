import { clsx } from "@/lib/clsx";

export function Section({
  id,
  soft = false,
  className,
  children,
}: {
  id?: string;
  soft?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={clsx(soft && "bg-bg-soft", "py-16 sm:py-24", className)}
    >
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">{children}</div>
    </section>
  );
}
