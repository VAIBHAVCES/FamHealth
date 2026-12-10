const IN = "en-IN";

export const fmtDate = (d: string | Date) =>
  new Date(typeof d === "string" && d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString(IN, { day: "numeric", month: "short", year: "numeric" });

export const fmtDateTime = (d: string | Date) =>
  new Date(d).toLocaleString(IN, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString(IN, { hour: "numeric", minute: "2-digit" });

export const fmtMoney = (n: number) => new Intl.NumberFormat(IN, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export const humanize = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** yyyy-mm-dd in the browser's local time zone. */
export const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Value for <input type="datetime-local"> in local time. */
export const localDateTimeValue = (d: Date) => `${localDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export const fmtBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
