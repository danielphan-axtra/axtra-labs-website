import "server-only";
import { createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { CONTACT_EMAIL } from "./config";
import { extractLeadContact, type LeadContact } from "./contact";
import { hasLeadSmtpCredentials, readLeadSmtpPassword, readLeadSmtpUser } from "./secrets";
import { assertServerOnly } from "./server-guard";

assertServerOnly("lib/chat/lead");

export const LEAD_TRANSCRIPT_TURN_CAP = 40;
export const LEAD_TURN_CHAR_CAP = 2000;
export const LEAD_BODY_CHAR_CAP = 16000;
export const LEAD_FROM_NAME = "Axtra Labs Website";

export type TranscriptTurn = { role: "user" | "assistant"; text: string };

export type LeadRecord = {
  contact: LeadContact;
  page: string;
  transcript: TranscriptTurn[];
  truncated: boolean;
  receivedAt: Date;
};

export type LeadMail = {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
};

const EMAIL_OK = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
const recentDeliveries = new Map<string, number>();
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

function headerHasInjection(value: string): boolean {
  return /[\r\n\0]/.test(value);
}

function headerSafe(value: string, max: number): string {
  return value.replace(/[\r\n\0]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanPage(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  const page = raw.replace(/[\r\n\0]/g, "").trim().slice(0, 200);
  if (!page.startsWith("/") || page.startsWith("//")) return "/";
  return page;
}

function cleanTurnText(raw: string): string {
  return raw.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function parseLeadBody(
  input: unknown,
): { ok: true; lead: LeadRecord } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid request." };
  const body = input as Record<string, unknown>;
  if (typeof body.website === "string" && body.website.trim()) {
    return { ok: false, error: "Invalid request." };
  }
  const rawTranscript = body.transcript ?? body.messages;
  if (!Array.isArray(rawTranscript) || rawTranscript.length === 0) {
    return { ok: false, error: "Invalid request." };
  }
  if (rawTranscript.length > 80) {
    return { ok: false, error: "Invalid request." };
  }

  const transcript: TranscriptTurn[] = [];
  for (const item of rawTranscript) {
    if (!item || typeof item !== "object") return { ok: false, error: "Invalid request." };
    const role = (item as { role?: unknown }).role;
    const textRaw = (item as { text?: unknown; content?: unknown }).text ?? (item as { content?: unknown }).content;
    if (role !== "user" && role !== "assistant") return { ok: false, error: "Invalid request." };
    if (typeof textRaw !== "string") return { ok: false, error: "Invalid request." };
    const text = cleanTurnText(textRaw).trim();
    if (!text) continue;
    transcript.push({ role, text });
  }

  if (transcript.length === 0) return { ok: false, error: "Invalid request." };
  if (transcript[transcript.length - 1]?.role !== "user") {
    return { ok: false, error: "Invalid request." };
  }

  const lastUser = transcript[transcript.length - 1]!.text;
  const contact = extractLeadContact(lastUser);
  if (!contact) {
    return { ok: false, error: "Please enter a valid email or phone number." };
  }

  let truncated = false;
  let kept = transcript;
  if (kept.length > LEAD_TRANSCRIPT_TURN_CAP) {
    kept = kept.slice(-LEAD_TRANSCRIPT_TURN_CAP);
    truncated = true;
  }
  kept = kept.map((turn) => {
    if (turn.text.length <= LEAD_TURN_CHAR_CAP) return turn;
    truncated = true;
    return { ...turn, text: `${turn.text.slice(0, LEAD_TURN_CHAR_CAP)}\n[Message truncated]` };
  });

  return {
    ok: true,
    lead: {
      contact,
      page: cleanPage(body.page),
      transcript: kept,
      truncated,
      receivedAt: new Date(),
    },
  };
}

export function leadDestination(): string {
  const fromEnv = process.env.LEAD_TO_EMAIL?.trim() || CONTACT_EMAIL;
  if (headerHasInjection(fromEnv) || !EMAIL_OK.test(fromEnv)) return CONTACT_EMAIL;
  return fromEnv.toLowerCase();
}

export function isLeadMock(): boolean {
  return process.env.LEAD_MOCK === "1" || process.env.CHAT_MOCK === "1";
}

export function isLeadConfigured(): boolean {
  if (isLeadMock()) return true;
  const user = readLeadSmtpUser();
  if (!user || headerHasInjection(user) || !EMAIL_OK.test(user)) return false;
  return hasLeadSmtpCredentials();
}

export function formatUtcPlus7(date: Date): string {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
  return `${formatted} UTC+7`;
}

export function shortNeed(lead: LeadRecord): string {
  const users = lead.transcript.filter((turn) => turn.role === "user");
  const topical = users.find((turn) => !extractLeadContact(turn.text) || turn.text.length > 40);
  const source = topical?.text || users[users.length - 1]?.text || "enquiry";
  return headerSafe(source, 60) || "enquiry";
}

export function buildLeadMail(lead: LeadRecord, fromAddress: string): LeadMail {
  const lines = [
    "New website chat lead",
    "",
    `Contact: ${lead.contact.value}`,
    `Page: ${lead.page}`,
    `Time: ${formatUtcPlus7(lead.receivedAt)}`,
    "",
    "Conversation:",
  ];

  for (const turn of lead.transcript) {
    lines.push("");
    lines.push(turn.role === "user" ? "Visitor:" : "Assistant:");
    lines.push(turn.text);
  }

  let text = lines.join("\n");
  let truncated = lead.truncated;
  if (text.length > LEAD_BODY_CHAR_CAP) {
    text = `${text.slice(0, LEAD_BODY_CHAR_CAP)}\n`;
    truncated = true;
  }
  if (truncated) {
    text = `${text.trimEnd()}\n\n[Transcript truncated]`;
  }

  const contactLabel = headerSafe(lead.contact.value, 80);
  const subject = headerSafe(`Website chat: ${shortNeed(lead)} (${contactLabel})`, 140);
  const mail: LeadMail = {
    to: leadDestination(),
    from: `${LEAD_FROM_NAME} <${fromAddress}>`,
    subject,
    text,
  };
  if (lead.contact.kind === "email") mail.replyTo = lead.contact.value;
  return mail;
}

const mockOutbox: LeadMail[] = [];

export function getMockOutbox(): LeadMail[] {
  return mockOutbox;
}

export function clearMockOutbox() {
  mockOutbox.length = 0;
  recentDeliveries.clear();
}

function dedupeKey(lead: LeadRecord): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        contact: lead.contact.value,
        page: lead.page,
        transcript: lead.transcript,
      }),
    )
    .digest("hex");
}

function seenRecently(key: string): boolean {
  const now = Date.now();
  for (const [stored, at] of recentDeliveries) {
    if (now - at > DEDUPE_WINDOW_MS) recentDeliveries.delete(stored);
  }
  const prev = recentDeliveries.get(key);
  return Boolean(prev && now - prev < DEDUPE_WINDOW_MS);
}

function rememberDelivery(key: string) {
  recentDeliveries.set(key, Date.now());
}

export async function deliverLead(lead: LeadRecord): Promise<{ ok: true; duplicate?: boolean } | { ok: false; error: string }> {
  if (!isLeadConfigured()) {
    return { ok: false, error: "Lead delivery is not configured." };
  }

  const key = dedupeKey(lead);
  if (seenRecently(key)) {
    return { ok: true, duplicate: true };
  }

  const fromAddress = isLeadMock() ? "mock@axtralabs.local" : readLeadSmtpUser();
  if (!fromAddress || headerHasInjection(fromAddress) || !EMAIL_OK.test(fromAddress)) {
    return { ok: false, error: "Delivery failed." };
  }

  const mail = buildLeadMail(lead, fromAddress);
  if (headerHasInjection(mail.to) || headerHasInjection(mail.subject) || (mail.replyTo && headerHasInjection(mail.replyTo))) {
    return { ok: false, error: "Delivery failed." };
  }
  if (isLeadMock()) {
    mockOutbox.push(mail);
    rememberDelivery(key);
    return { ok: true };
  }

  const user = readLeadSmtpUser();
  const pass = readLeadSmtpPassword();
  if (!user || !pass) return { ok: false, error: "Delivery failed." };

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
      from: { name: LEAD_FROM_NAME, address: user },
      to: mail.to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
      envelope: {
        from: user,
        to: mail.to,
      },
    });
    rememberDelivery(key);
    return { ok: true };
  } catch {
    console.error("lead_delivery_failed");
    return { ok: false, error: "Delivery failed." };
  }
}

export const LEAD_SUCCESS =
  "Thanks. Your details were passed to Axtra's sales team, who will review them and get in touch if it's a fit.";

export const LEAD_FAILURE =
  "The message could not be sent. Please email [contact@axtralabs.com](mailto:contact@axtralabs.com).";

export const LEAD_INVITE =
  "If you would like Axtra's sales team to review this, leave an email or phone number here. This conversation is shared with the sales team together with that contact detail. If you prefer not to, email [contact@axtralabs.com](mailto:contact@axtralabs.com).";

export const LEAD_SHARE_NOTE =
  "If you leave an email or phone number, this conversation is shared with the sales team together with that contact detail.";
