import Link from "next/link";
import { clsx } from "@/lib/clsx";

type Variant = "gradient" | "ghost";

type Props = {
  variant?: Variant;
  className?: string;
  href?: string;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>;

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-display font-bold " +
  "px-7 py-3.5 text-base min-h-[48px] transition-all duration-200 " +
  "active:scale-[0.97] disabled:opacity-60 disabled:pointer-events-none " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple focus-visible:ring-offset-2";

const variants: Record<Variant, string> = {
  gradient:
    "bg-grad-main text-white shadow-pink hover:shadow-pink-lg hover:scale-[1.03]",
  ghost:
    "bg-white text-ink border-2 border-line hover:border-pink-400 hover:text-pink-500",
};

export function Button({
  variant = "gradient",
  className,
  href,
  children,
  ...props
}: Props) {
  const cls = clsx(base, variants[variant], className);
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button className={cls} {...props}>
      {children}
    </button>
  );
}
