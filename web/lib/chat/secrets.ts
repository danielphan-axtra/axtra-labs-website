import "server-only";
import { assertServerOnly } from "./server-guard";

assertServerOnly("lib/chat/secrets");

/** Read the Anthropic key on the server only. Never log or return the value. */
export function readAnthropicApiKey(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.ANTHROPIC_API_KEY?.trim();
  return value || undefined;
}

/** Google account address used for SMTP auth and the From header. */
export function readLeadSmtpUser(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.LEAD_SMTP_USER?.trim();
  return value || undefined;
}

/**
 * Read the Gmail app password on the server only.
 * Google displays app passwords with spaces; strip those before use.
 * Never log or return the value to callers that might serialize errors.
 */
export function readLeadSmtpPassword(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.LEAD_SMTP_PASSWORD?.replace(/\s+/g, "") ?? "";
  return value || undefined;
}

export function hasAnthropicApiKey(): boolean {
  return Boolean(readAnthropicApiKey());
}

export function hasLeadSmtpCredentials(): boolean {
  return Boolean(readLeadSmtpUser() && readLeadSmtpPassword());
}
