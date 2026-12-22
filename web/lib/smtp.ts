import "server-only";
import nodemailer from "nodemailer";
import { CONTACT_EMAIL } from "./chat/config";
import { hasLeadSmtpCredentials, readLeadSmtpPassword, readLeadSmtpUser } from "./chat/secrets";
import { assertServerOnly } from "./chat/server-guard";

assertServerOnly("lib/smtp");

export const MAIL_FROM_NAME = "Axtra Labs Website";
export const EMAIL_OK = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

export type OutboundMail = {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
};

const mockOutbox: OutboundMail[] = [];
let forceSmtpFailure = false;

export function headerHasInjection(value: string): boolean {
  return /[\r\n\0]/.test(value);
}

export function headerSafe(value: string, max: number): string {
  return value.replace(/[\r\n\0]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function isMailMock(): boolean {
  return process.env.LEAD_MOCK === "1" || process.env.CHAT_MOCK === "1";
}

export function mailDestination(): string {
  const fromEnv = process.env.LEAD_TO_EMAIL?.trim() || CONTACT_EMAIL;
  if (headerHasInjection(fromEnv) || !EMAIL_OK.test(fromEnv)) return CONTACT_EMAIL;
  return fromEnv.toLowerCase();
}

export function isMailConfigured(): boolean {
  if (isMailMock()) return true;
  const user = readLeadSmtpUser();
  if (!user || headerHasInjection(user) || !EMAIL_OK.test(user)) return false;
  return hasLeadSmtpCredentials();
}

export function getMockOutbox(): OutboundMail[] {
  return mockOutbox;
}

export function clearMockOutbox() {
  mockOutbox.length = 0;
}

/** Test-only switch. Production never sets this. */
export function setSmtpFailureForTests(fail: boolean) {
  forceSmtpFailure = fail;
}

export async function sendSmtpMail(
  mail: OutboundMail,
): Promise<{ ok: true } | { ok: false; transportFailed: boolean }> {
  if (
    headerHasInjection(mail.to) ||
    headerHasInjection(mail.subject) ||
    headerHasInjection(mail.from) ||
    (mail.replyTo && headerHasInjection(mail.replyTo))
  ) {
    return { ok: false, transportFailed: false };
  }

  if (isMailMock()) {
    if (forceSmtpFailure) return { ok: false, transportFailed: true };
    mockOutbox.push(mail);
    return { ok: true };
  }

  const user = readLeadSmtpUser();
  const pass = readLeadSmtpPassword();
  if (!user || !pass || forceSmtpFailure) return { ok: false, transportFailed: forceSmtpFailure };

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    await transporter.sendMail({
      from: { name: MAIL_FROM_NAME, address: user },
      to: mail.to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
      envelope: {
        from: user,
        to: mail.to,
      },
    });
    return { ok: true };
  } catch {
    return { ok: false, transportFailed: true };
  }
}
