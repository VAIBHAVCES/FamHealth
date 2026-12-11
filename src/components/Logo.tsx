/** FamHealth mark: a pulse line on the accent tile. Follows the theme. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="16" className="fill-accent" />
      <path d="M14 34h9l4-10 6 18 5-12 3 4h9" fill="none" className="stroke-on-accent" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
