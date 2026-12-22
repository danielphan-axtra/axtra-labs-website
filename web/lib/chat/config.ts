import "server-only";
import { assertServerOnly } from "./server-guard";
import { hasAnthropicApiKey } from "./secrets";

assertServerOnly("lib/chat/config");

/** Server-only chat configuration. Never import this from a client component. */

export const DEFAULT_CHAT_MODEL = "claude-haiku-5-5";

export const MAX_INPUT_CHARS = 1000;
export const MAX_MESSAGES = 12;
export const MAX_OUTPUT_TOKENS = 1200;
export const MAX_HISTORY_CHARS = 6000;

export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX = 20;

export const TEAM_FACTS =
  "Axtra has 100+ engineers, all senior, mainly AI scientists and AI engineers, plus some cyber security engineers.";

export const CONTACT_EMAIL = "contact@axtralabs.com";

export const SILENT_TOKEN = "[[SILENT]]";

export function chatModelId(): string {
  const fromEnv = process.env.ANTHROPIC_MODEL?.trim();
  return fromEnv || DEFAULT_CHAT_MODEL;
}

export function isMockChat(): boolean {
  return process.env.CHAT_MOCK === "1";
}

export function isChatConfigured(): boolean {
  if (isMockChat()) return true;
  return hasAnthropicApiKey();
}
