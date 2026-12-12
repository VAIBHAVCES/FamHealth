"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Tip } from "./Tip";

/** Dialog: bottom sheet on phones, centred panel on larger screens. Traps focus and restores it on close. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const focusables = () =>
      [...(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])') ?? [])];
    (focusables().find((el) => el.tagName !== "BUTTON") ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const els = focusables();
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      opener?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="animate-fade fixed inset-0 z-40 flex items-end justify-center bg-(--scrim) sm:items-center sm:p-6" onClick={onClose}>
      <div
        ref={panel}
        className="animate-sheet max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-line bg-overlay px-4 pt-2 shadow-overlay sm:rounded-3xl sm:px-6 sm:pt-4"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-xl">
            {title}
          </h2>
          <Tip label="Close">
            <button onClick={onClose} className="btn-icon -mr-2" aria-label="Close">
              <X size={20} aria-hidden />
            </button>
          </Tip>
        </div>
        {children}
      </div>
    </div>
  );
}
