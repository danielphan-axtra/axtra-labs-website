/** Shared contact extraction. Safe for client and server. No secrets. */

export const AXTRA_CONTACT_EMAIL = "contact@axtralabs.com";

const EMAIL_FIND = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const EMAIL_OK = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
const PHONE_CANDIDATE = /(?:\+|00)?\d[\d\s().-]{6,22}\d/g;
const PHONE_WORDS =
  /\b(phone|mobile|cell|whatsapp|call|tel|telephone|number|reach me|contact me|my number)\b/i;
const VN_MOBILE = /^(?:0[35789]\d{8}|84[35789]\d{8})$/;
const DATE_LIKE =
  /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})$/;

export type LeadContact = { kind: "email" | "phone"; value: string };

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function isYear(digits: string): boolean {
  return /^(19|20)\d{2}$/.test(digits);
}

function isDateLike(raw: string): boolean {
  return DATE_LIKE.test(raw.trim());
}

function sitsInBudgetOrPriceContext(full: string, index: number, raw: string): boolean {
  const before = full.slice(Math.max(0, index - 16), index);
  const after = full.slice(index + raw.length, Math.min(full.length, index + raw.length + 12));
  if (/(\$|usd|eur|vnd|gbp)\s*$/i.test(before)) return true;
  if (/^\s*(vnd|usd|eur|gbp|k\b|m\b|million|thousand)/i.test(after)) return true;
  if (/\b(budget|price|cost|quote)\b(?:\s+(?:is|of))?\s*[:=]?\s*$/i.test(before)) return true;
  if (/^\d{1,3}(,\d{3})+(?:\.\d+)?$/.test(raw.trim())) return true;
  return false;
}

function looksLikePhoneCandidate(raw: string, full: string, index: number): boolean {
  const digits = digitsOnly(raw);
  if (digits.length < 8 || digits.length > 15) return false;
  if (isYear(digits) || isDateLike(raw)) return false;
  if (sitsInBudgetOrPriceContext(full, index, raw)) return false;

  if (VN_MOBILE.test(digits)) return true;

  const hasIntlPrefix = /^\s*(\+|00)/.test(raw);
  const hasSeparators = /[\s().-]/.test(raw.trim());
  const national = digits.startsWith("0") && digits.length >= 9 && digits.length <= 11;
  const onlyNumber = full.trim() === raw.trim();

  if (hasIntlPrefix) return true;
  if (hasSeparators) return true;
  if (national && (onlyNumber || PHONE_WORDS.test(full))) return true;
  return false;
}

export function extractLeadContact(text: string): LeadContact | null {
  if (!text) return null;
  const emails = [...text.matchAll(EMAIL_FIND)].map((match) => match[0].toLowerCase());
  for (const email of emails) {
    if (email === AXTRA_CONTACT_EMAIL) continue;
    if (EMAIL_OK.test(email)) return { kind: "email", value: email };
  }

  PHONE_CANDIDATE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PHONE_CANDIDATE.exec(text))) {
    if (!looksLikePhoneCandidate(match[0], text, match.index)) continue;
    const digits = digitsOnly(match[0]);
    const value = match[0].trim().startsWith("+") || match[0].trim().startsWith("00")
      ? `+${digits.replace(/^00/, "")}`
      : digits;
    return { kind: "phone", value };
  }
  return null;
}

export function visitorMessageHasLeadContact(text: string): boolean {
  return extractLeadContact(text) !== null;
}
