import "server-only";
import { assertServerOnly } from "./server-guard";

assertServerOnly("lib/chat/secrets");

const WEBHOOK_PATH =
  /^\/(?:macros\/s\/[^/]+|a\/macros\/[^/]+\/s\/[^/]+)\/exec$/;

/** Read the Anthropic key on the server only. Never log or return the value. */
export function readAnthropicApiKey(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.ANTHROPIC_API_KEY?.trim();
  return value || undefined;
}

function isAllowedWebhookUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.hostname !== "script.google.com") return false;
  if (url.username || url.password || url.port) return false;
  return WEBHOOK_PATH.test(url.pathname);
}

/** Apps Script web app URL. Invalid hosts or paths count as unset. Never log the value. */
export function readLeadWebhookUrl(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.LEAD_WEBHOOK_URL?.trim() ?? "";
  if (!value || !isAllowedWebhookUrl(value)) return undefined;
  return value;
}

/** Shared secret for the Apps Script webhook. Never log or return it to the browser. */
export function readLeadWebhookSecret(): string | undefined {
  assertServerOnly("lib/chat/secrets");
  const value = process.env.LEAD_WEBHOOK_SECRET?.trim() ?? "";
  if (value.length < 32) return undefined;
  return value;
}

export function hasAnthropicApiKey(): boolean {
  return Boolean(readAnthropicApiKey());
}

export function hasLeadWebhookCredentials(): boolean {
  return Boolean(readLeadWebhookUrl() && readLeadWebhookSecret());
}
