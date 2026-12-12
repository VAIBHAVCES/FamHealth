"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Confirmation for a destructive action. Names the exact thing affected, puts the destructive
 * verb on the confirm button, focuses Cancel first, and closes on Escape without acting.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  body?: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown> | void;
  onCancel: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cancel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
      if (e.key === "Tab") {
        const els = [...(panel.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [])];
        const i = els.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      opener?.focus?.();
    };
  }, [onCancel]);
  return (
    <div className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-4 sm:items-center" onClick={onCancel}>
      <div
        ref={panel}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={body ? "confirm-body" : undefined}
        className="animate-sheet w-full max-w-md rounded-3xl border border-line bg-overlay p-6 shadow-overlay"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-title" className="text-xl">
          {title}
        </h2>
        {body && (
          <p id="confirm-body" className="mt-2 text-ink-2">
            {body}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button ref={cancel} className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn bg-danger text-surface hover:opacity-90"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
