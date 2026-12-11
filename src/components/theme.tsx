"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { Tip } from "./Tip";

export type ThemePref = "system" | "light" | "dark";
const KEY = "fh_theme";
const EVENT = "fh-theme";

function systemDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readPref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" ? v : "system";
}

function apply(pref: ThemePref) {
  document.documentElement.dataset.theme = pref === "system" ? (systemDark() ? "dark" : "light") : pref;
}

export function setThemePref(pref: ThemePref) {
  if (pref === "system") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, pref);
  apply(pref);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readPref() === "system") apply("system");
    cb();
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onSystem);
  return () => {
    mq.removeEventListener("change", onSystem);
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onSystem);
  };
}

/** The user's choice (system, light or dark) and the theme actually showing. */
export function useTheme() {
  const pref = useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);
  const resolved = useSyncExternalStore<"light" | "dark">(
    subscribe,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light",
  );
  // Keep the attribute in step if the page was restored from cache with a stale value.
  useEffect(() => apply(pref), [pref]);
  return { pref, resolved, setPref: setThemePref };
}

/** Header control: one tap flips between light and dark. */
export function ThemeToggle() {
  const { resolved, setPref } = useTheme();
  const next = resolved === "dark" ? "light" : "dark";
  const label = next === "dark" ? "Switch to dark mode" : "Switch to light mode";
  return (
    <Tip label={label}>
      <button type="button" className="btn-icon" aria-label={label} onClick={() => setPref(next)}>
        {resolved === "dark" ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
      </button>
    </Tip>
  );
}

const OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "Match device", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

/** Profile page control: system default, or always light / dark. */
export function ThemeChooser() {
  const { pref, setPref } = useTheme();
  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-subtle p-1">
      {OPTIONS.map(({ value, label, Icon }) => {
        const on = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setPref(value)}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium ${on ? "bg-surface text-ink shadow-soft ring-1 ring-line" : "text-muted hover:text-ink"}`}
          >
            <Icon size={16} aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}
