// ponytail: mini classnames joiner. Ganti clsx/tailwind-merge kalau butuh dedup nanti.
export function clsx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
