import { containsBlockedClientName, NDA_REPLY, redactClientNames } from "./clients";
import { SILENT_TOKEN } from "./config";
import { buildOffTopicReply, parseOffTopicMarker } from "./scope";

export function finalizeAssistantText(raw: string, visitorText = ""): string | null {
  const text = raw.trim();
  if (!text) return null;
  const marker = parseOffTopicMarker(text);
  if (marker) return buildOffTopicReply(visitorText, marker.topic, marker.topic === undefined);
  if (text === SILENT_TOKEN || text.includes(SILENT_TOKEN)) {
    return buildOffTopicReply(visitorText, undefined, true);
  }
  if (containsBlockedClientName(text)) return NDA_REPLY;
  return redactClientNames(text);
}
