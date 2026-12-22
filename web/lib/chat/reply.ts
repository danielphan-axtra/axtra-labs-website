import { containsBlockedClientName, NDA_REPLY, redactClientNames } from "./clients";
import { SILENT_TOKEN } from "./config";

export function finalizeAssistantText(raw: string): string | null {
  const text = raw.trim();
  if (!text || text === SILENT_TOKEN || text.includes(SILENT_TOKEN)) return null;
  if (containsBlockedClientName(text)) return NDA_REPLY;
  return redactClientNames(text);
}
