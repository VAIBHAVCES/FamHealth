"use client";

import { cloneElement, useId, useState } from "react";

/**
 * Tooltip for icon-only buttons. Shows on hover and on keyboard focus, and is linked with
 * aria-describedby. The child must still carry its own aria-label.
 */
export function Tip({ label, children, side = "bottom", align = "center" }: { label: string; children: React.ReactElement<React.HTMLAttributes<HTMLElement>>; side?: "bottom" | "top"; align?: "center" | "end" }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={(e) => setOpen((e.target as HTMLElement).matches(":focus-visible"))}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none absolute z-50 whitespace-nowrap ${align === "end" ? "right-0" : "left-1/2 -translate-x-1/2"} rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-canvas shadow-overlay ${side === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5"} ${open ? "animate-fade" : "hidden"}`}
      >
        {label}
      </span>
    </span>
  );
}
