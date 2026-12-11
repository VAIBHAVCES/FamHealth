/**
 * Outgoing email behind a small interface. Production sends through Resend's HTTP API
 * (no SDK needed). Without RESEND_API_KEY outside production, messages are printed to the
 * server console so sign-up can be tested locally.
 */
export type Mail = { to: string; subject: string; text: string; html: string };

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

class ResendMailer implements Mailer {
  constructor(
    private apiKey: string,
    private from: string,
  ) {}
  async send(mail: Mail) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: this.from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${await res.text()}`);
  }
}

class ConsoleMailer implements Mailer {
  async send(mail: Mail) {
    console.log(`\n[mail] To: ${mail.to}\n[mail] Subject: ${mail.subject}\n${mail.text}\n`);
  }
}

/** Keeps sent messages in memory, for tests. */
export class MemoryMailer implements Mailer {
  sent: Mail[] = [];
  async send(mail: Mail) {
    this.sent.push(mail);
  }
}

let current: Mailer | null = null;
export function setMailer(m: Mailer | null) {
  current = m;
}
export function getMailer(): Mailer {
  if (current) return current;
  const key = process.env.RESEND_API_KEY;
  if (key) {
    current = new ResendMailer(key, process.env.EMAIL_FROM ?? "FamHealth <onboarding@resend.dev>");
  } else {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    current = new ConsoleMailer();
  }
  return current;
}

export function appUrl(path: string) {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A plain message with one button. */
export function linkMail(to: string, subject: string, intro: string, button: string, url: string, outro: string): Mail {
  return {
    to,
    subject,
    text: `${intro}\n\n${button}: ${url}\n\n${outro}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#111">
<h2 style="color:#1d4ed8">FamHealth</h2>
<p>${escape(intro)}</p>
<p><a href="${escape(url)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escape(button)}</a></p>
<p style="color:#555;font-size:13px">${escape(outro)}</p>
</div>`,
  };
}
