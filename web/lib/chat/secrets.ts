import "server-only";
import { assertServerOnly } from "./server-guard";

assertServerOnly("lib/chat/secrets");

/** Read the Anthropic key on the server only. Never log or return the value. */
export function readAnthropicApiKey(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.ANTHROPIC_API_KEY?.trim();
  return value || undefined;
}

/** Read the email delivery key on the server only. Never log or return the value. */
export function readResendApiKey(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.RESEND_API_KEY?.trim();
  return value || undefined;
}

export function hasAnthropicApiKey(): boolean {
  return Boolean(readAnthropicApiKey());
}

export function hasResendApiKey(): boolean {
  return Boolean(readResendApiKey());
}
