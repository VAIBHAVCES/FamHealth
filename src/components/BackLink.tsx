import { ChevronLeft } from "lucide-react";
import Link from "next/link";

/** "Back to …" link above a page title; full 44px tap height. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl pl-1 pr-3 text-sm font-medium text-muted hover:bg-subtle hover:text-ink">
      <ChevronLeft size={18} aria-hidden />
      {children}
    </Link>
  );
}
