import "server-only";
import { CONTACT_EMAIL } from "./config";
import { hasResendApiKey, readResendApiKey } from "./secrets";
import { assertServerOnly } from "./server-guard";

assertServerOnly("lib/chat/lead");

const EMAIL_RE = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
const PHONE_RE = /^\+?[0-9][0-9\s().-]{6,20}[0-9]$/;

export type LeadInput = {
  contact: string;
  need: string;
  page: string;
  summary: string;
};

export type ParsedContact =
  | { ok: true; kind: "email" | "phone"; value: string }
  | { ok: false; error: string };

function hasInjection(value: string): boolean {
  return /[\r\n\0]/.test(value) || /(?:^|[\s,;])(?:content-type|bcc|cc|to)\s*:/i.test(value);
}

export function parseContactDetail(raw: string): ParsedContact {
  if (hasInjection(raw)) return { ok: false, error: "Please enter a valid email or phone number." };
  const value = raw.replace(/\s+/g, " ").trim();
  if (!value || value.length > 200) return { ok: false, error: "Please enter a valid email or phone number." };

  const emailMatch = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch && EMAIL_RE.test(emailMatch[0])) {
    return { ok: true, kind: "email", value: emailMatch[0].toLowerCase() };
  }

  const phone = value.replace(/[^\d+]/g, "");
  const digits = phone.replace(/\D/g, "");
  if (PHONE_RE.test(value) && digits.length >= 8 && digits.length <= 15) {
    return { ok: true, kind: "phone", value: phone.startsWith("+") ? `+${digits}` : digits };
  }

  return { ok: false, error: "Please enter a valid email or phone number." };
}

function cleanField(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\r\n\0]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function parseLeadBody(input: unknown): { ok: true; lead: LeadInput } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid request." };
  const body = input as Record<string, unknown>;
  if (typeof body.website === "string" && body.website.trim()) {
    return { ok: false, error: "Invalid request." };
  }
  if (typeof body.contact === "string" && hasInjection(body.contact)) {
    return { ok: false, error: "Please enter a valid email or phone number." };
  }
  const contactRaw = cleanField(body.contact, 200);
  const parsed = parseContactDetail(contactRaw);
  if (!parsed.ok) return parsed;
  const need = cleanField(body.need, 500) || "Not specified";
  const page = cleanField(body.page, 200) || "/";
  const summary = cleanField(body.summary, 1200) || "No summary provided.";
  if (hasInjection(need) || hasInjection(page) || hasInjection(summary)) {
    return { ok: false, error: "Invalid request." };
  }
  return { ok: true, lead: { contact: parsed.value, need, page, summary } };
}

export function leadDestination(): string {
  return process.env.LEAD_TO_EMAIL?.trim() || CONTACT_EMAIL;
}

export function isLeadMock(): boolean {
  return process.env.LEAD_MOCK === "1" || process.env.CHAT_MOCK === "1";
}

export function isLeadConfigured(): boolean {
  if (isLeadMock()) return true;
  return Boolean(hasResendApiKey() && process.env.LEAD_FROM_EMAIL?.trim());
}

const mockOutbox: LeadInput[] = [];

export function getMockOutbox(): LeadInput[] {
  return mockOutbox;
}

export function clearMockOutbox() {
  mockOutbox.length = 0;
}

export async function deliverLead(lead: LeadInput): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isLeadConfigured()) {
    return { ok: false, error: "Lead delivery is not configured." };
  }

  if (isLeadMock()) {
    mockOutbox.push(lead);
    return { ok: true };
  }

  const to = leadDestination();
  const from = process.env.LEAD_FROM_EMAIL!.trim();
  const key = readResendApiKey();
  if (!key) return { ok: false, error: "Delivery failed." };

  const text = [
    "New website chat lead",
    "",
    `Contact: ${lead.contact}`,
    `Need: ${lead.need}`,
    `Page: ${lead.page}`,
    "",
    "Conversation summary:",
    lead.summary,
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Axtra Labs website chat lead",
        text,
      }),
    });
    if (!res.ok) {
      console.error("lead_delivery_failed", res.status);
      return { ok: false, error: "Delivery failed." };
    }
    return { ok: true };
  } catch {
    console.error("lead_delivery_failed");
    return { ok: false, error: "Delivery failed." };
  }
}

export const LEAD_SUCCESS =
  "Thanks. Axtra's sales team will contact you. These details are used only so the sales team can contact you.";

export const LEAD_FAILURE =
  "The message could not be sent. Please email [contact@axtralabs.com](mailto:contact@axtralabs.com).";

export const LEAD_INVITE =
  "If you would like Axtra's sales team to contact you, leave an email or phone number here. These details are used only so the sales team can contact you. If you prefer not to, email [contact@axtralabs.com](mailto:contact@axtralabs.com).";
