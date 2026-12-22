import "server-only";
import { createHash } from "node:crypto";
import {
  EMAIL_OK,
  clearMockOutbox as clearSharedOutbox,
  getMockOutbox,
  headerHasInjection,
  headerSafe,
  isMailConfigured,
  isMailMock,
  mailDestination,
  MAIL_FROM_NAME,
  sendSmtpMail,
  type OutboundMail,
} from "../smtp";
import { extractLeadContact, type LeadContact } from "./contact";
import { readLeadSmtpUser } from "./secrets";
import { assertServerOnly } from "./server-guard";

assertServerOnly("lib/chat/lead");

export const LEAD_TRANSCRIPT_TURN_CAP = 40;
export const LEAD_TURN_CHAR_CAP = 2000;
export const LEAD_BODY_CHAR_CAP = 16000;
export const LEAD_FROM_NAME = MAIL_FROM_NAME;

export type TranscriptTurn = { role: "user" | "assistant"; text: string };

export type LeadRecord = {
  contact: LeadContact;
  page: string;
  transcript: TranscriptTurn[];
  truncated: boolean;
  receivedAt: Date;
};

export type LeadMail = OutboundMail;

const recentDeliveries = new Map<string, number>();
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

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
  return mailDestination();
}

export function isLeadMock(): boolean {
  return isMailMock();
}

export function isLeadConfigured(): boolean {
  return isMailConfigured();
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
    to: mailDestination(),
    from: `${LEAD_FROM_NAME} <${fromAddress}>`,
    subject,
    text,
  };
  if (lead.contact.kind === "email") mail.replyTo = lead.contact.value;
  return mail;
}

export { getMockOutbox };

export function clearMockOutbox() {
  clearSharedOutbox();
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
  const sent = await sendSmtpMail(mail);
  if (!sent.ok) {
    if (sent.transportFailed) console.error("lead_delivery_failed");
    return { ok: false, error: "Delivery failed." };
  }
  rememberDelivery(key);
  return { ok: true };
}

export const LEAD_SUCCESS =
  "Thanks. Your details were passed to Axtra's sales team, who will review them and get in touch if it's a fit.";

export const LEAD_FAILURE =
  "The message could not be sent. Please email [contact@axtralabs.com](mailto:contact@axtralabs.com).";

export const LEAD_INVITE =
  "If you would like Axtra's sales team to review this, leave an email or phone number here. This conversation is shared with the sales team together with that contact detail. If you prefer not to, email [contact@axtralabs.com](mailto:contact@axtralabs.com).";

export const LEAD_SHARE_NOTE =
  "If you leave an email or phone number, this conversation is shared with the sales team together with that contact detail.";
