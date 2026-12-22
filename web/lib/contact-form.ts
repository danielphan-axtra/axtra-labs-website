import "server-only";
import { createHash } from "node:crypto";
import { formatUtcPlus7 } from "./chat/lead";
import { readLeadSmtpUser } from "./chat/secrets";
import { assertServerOnly } from "./chat/server-guard";
import {
  EMAIL_OK,
  headerHasInjection,
  headerSafe,
  isMailConfigured,
  isMailMock,
  mailDestination,
  MAIL_FROM_NAME,
  sendSmtpMail,
  type OutboundMail,
} from "./smtp";

assertServerOnly("lib/contact-form");

export const CONTACT_LIMITS = {
  firstName: 80,
  lastName: 80,
  email: 120,
  company: 120,
  topic: 80,
  message: 4000,
  page: 200,
} as const;

export const CONTACT_SUCCESS_TITLE = "Thanks, we got your message";
export const CONTACT_SUCCESS_DETAIL = "Our team will review it and get in touch.";
export const CONTACT_FAILURE = "The message could not be sent.";

const TOPICS = new Set(["AI Services", "Data & BI", "Embedded / Robotics", "DevOps / MLOps", "Other"]);
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const recentDeliveries = new Map<string, number>();

export type ContactSubmission = {
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  topic: string;
  message: string;
  page: string;
  receivedAt: Date;
};

function readField(value: unknown): string | null {
  if (value == null) return "";
  if (typeof value !== "string") return null;
  return value.replace(/\u0000/g, "");
}

function cleanPage(raw: unknown): string {
  if (typeof raw !== "string") return "/contact";
  const page = raw.replace(/[\r\n\0]/g, "").trim().slice(0, CONTACT_LIMITS.page);
  if (!page.startsWith("/") || page.startsWith("//")) return "/contact";
  return page;
}

function overLimit(label: string, max: number): string {
  return `${label} must be ${max} characters or fewer.`;
}

export function parseContactBody(
  input: unknown,
): { ok: true; submission: ContactSubmission } | { ok: false; error: string; honeypot?: boolean } {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid request." };
  const body = input as Record<string, unknown>;

  const honeypot = readField(body.website);
  if (honeypot == null) return { ok: false, error: "Invalid request." };
  if (honeypot.trim()) return { ok: false, error: "Invalid request.", honeypot: true };

  const firstName = readField(body.firstName);
  const lastName = readField(body.lastName);
  const email = readField(body.email);
  const company = readField(body.company);
  const topicRaw = readField(body.topic ?? body.interest);
  const message = readField(body.message);
  if (
    firstName == null ||
    lastName == null ||
    email == null ||
    company == null ||
    topicRaw == null ||
    message == null
  ) {
    return { ok: false, error: "Invalid request." };
  }

  const fields = [
    ["First name", firstName, CONTACT_LIMITS.firstName, true],
    ["Last name", lastName, CONTACT_LIMITS.lastName, true],
    ["Work email", email, CONTACT_LIMITS.email, true],
    ["Company", company, CONTACT_LIMITS.company, false],
    ["Topic", topicRaw, CONTACT_LIMITS.topic, false],
    ["Message", message, CONTACT_LIMITS.message, true],
  ] as const;

  for (const [label, value, max, required] of fields) {
    if (value.length > max) return { ok: false, error: overLimit(label, max) };
    if (required && !value.trim()) return { ok: false, error: `${label} is required.` };
  }

  if (headerHasInjection(firstName) || headerHasInjection(lastName) || headerHasInjection(email) || headerHasInjection(topicRaw)) {
    return { ok: false, error: "Invalid request." };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_OK.test(cleanEmail)) return { ok: false, error: "Please enter a valid work email." };

  const topic = topicRaw.trim();
  if (topic && !TOPICS.has(topic)) return { ok: false, error: "Please choose a topic from the list." };

  return {
    ok: true,
    submission: {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: cleanEmail,
      company: company.replace(/[\r\n]+/g, " ").trim(),
      topic: topic || "General enquiry",
      message: message.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim(),
      page: cleanPage(body.page),
      receivedAt: new Date(),
    },
  };
}

export function buildContactMail(submission: ContactSubmission, fromAddress: string): OutboundMail {
  const name = `${submission.firstName} ${submission.lastName}`.trim();
  const text = [
    "New website contact form submission",
    "",
    `First name: ${submission.firstName}`,
    `Last name: ${submission.lastName}`,
    `Work email: ${submission.email}`,
    `Company: ${submission.company || "(not given)"}`,
    `Topic: ${submission.topic}`,
    `Page: ${submission.page}`,
    `Time: ${formatUtcPlus7(submission.receivedAt)}`,
    "",
    "Message:",
    submission.message,
  ].join("\n");

  return {
    to: mailDestination(),
    from: `${MAIL_FROM_NAME} <${fromAddress}>`,
    replyTo: submission.email,
    subject: headerSafe(`Contact form: ${submission.topic} ${name}`, 140),
    text,
  };
}

function dedupeKey(submission: ContactSubmission): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        firstName: submission.firstName,
        lastName: submission.lastName,
        email: submission.email,
        company: submission.company,
        topic: submission.topic,
        message: submission.message,
        page: submission.page,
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

export function clearContactDedupe() {
  recentDeliveries.clear();
}

export async function deliverContact(
  submission: ContactSubmission,
): Promise<{ ok: true; duplicate?: boolean } | { ok: false; error: string }> {
  if (!isMailConfigured()) return { ok: false, error: "Contact delivery is not configured." };

  const key = dedupeKey(submission);
  if (seenRecently(key)) return { ok: true, duplicate: true };

  const fromAddress = isMailMock() ? "mock@axtralabs.local" : readLeadSmtpUser();
  if (!fromAddress || headerHasInjection(fromAddress) || !EMAIL_OK.test(fromAddress)) {
    return { ok: false, error: "Delivery failed." };
  }

  const mail = buildContactMail(submission, fromAddress);
  const sent = await sendSmtpMail(mail);
  if (!sent.ok) return { ok: false, error: "Delivery failed." };
  recentDeliveries.set(key, Date.now());
  return { ok: true };
}
