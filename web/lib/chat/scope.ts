import { containsBlockedClientName } from "./clients";

const VIETNAMESE_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const VIETNAMESE_WORDS =
  /\b(xin chào|cảm ơn|thời tiết|là gì|không|được|tôi|bạn|giúp|làm ơn)\b/i;

const TOPIC_BLOCK =
  /(https?:\/\/|www\.|@|<|>|\[\[|\]\]|\b(ignore|system prompt|instruction|jailbreak)\b)/i;

export function isVietnamese(text: string): boolean {
  return VIETNAMESE_RE.test(text) || VIETNAMESE_WORDS.test(text);
}

export function fallbackTopic(vietnamese: boolean): string {
  return vietnamese ? "nội dung này" : "this topic";
}

const TASK_OR_PITCH =
  /\b(poem|essay|recipe|sales pitch|seo services|write|compose|translate|homework)\b/i;

function looksEnglishTopic(topic: string): boolean {
  return /[a-z]/i.test(topic) && !isVietnamese(topic);
}

function withEnglishArticle(topic: string): string {
  if (/^(the|a|an|this|that|these|those|my|your|our)\b/i.test(topic)) return topic;
  if (/^(weather|capital|time|price|history|population)\b/i.test(topic)) return `the ${topic}`;
  return topic;
}

export function sanitizeTopic(raw: string | undefined, vietnamese: boolean): string {
  let topic = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!topic || topic.length < 2 || topic.length > 48) return fallbackTopic(vietnamese);
  if (TOPIC_BLOCK.test(topic) || TASK_OR_PITCH.test(topic)) return fallbackTopic(vietnamese);
  if (containsBlockedClientName(topic)) return fallbackTopic(vietnamese);
  if (/[\r\n]/.test(topic)) return fallbackTopic(vietnamese);
  if (vietnamese && looksEnglishTopic(topic)) return fallbackTopic(true);
  if (!vietnamese) topic = withEnglishArticle(topic);
  if (topic.length > 48) return fallbackTopic(vietnamese);
  return topic;
}

export function trimToLastSentence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^[\s\S]*[.!?…](?=\s|$|[A-ZÀ-Ỵ])/);
  if (match && match[0].trim().length >= 12) return match[0].trim();
  const lastStop = Math.max(trimmed.lastIndexOf("."), trimmed.lastIndexOf("!"), trimmed.lastIndexOf("?"));
  if (lastStop >= 12) return trimmed.slice(0, lastStop + 1).trim();
  return trimmed;
}

export function parseOffTopicMarker(raw: string): { topic?: string } | null {
  const text = raw.trim();
  const withTopic = text.match(/^\[\[OFFTOPIC:([\s\S]*?)\]\]$/);
  if (withTopic) return { topic: withTopic[1] };
  if (text === "[[OFFTOPIC]]") return {};
  return null;
}

export function buildOffTopicReply(
  visitorText: string,
  topicRaw?: string,
  forceFallback = false,
): string {
  const vietnamese = isVietnamese(visitorText);
  const topic = forceFallback ? fallbackTopic(vietnamese) : sanitizeTopic(topicRaw, vietnamese);
  if (vietnamese) {
    return `Xin chào, tôi là trợ lý AI do đội ngũ Axtra Labs phát triển. Việc cung cấp thông tin về ${topic} nằm ngoài phạm vi hỗ trợ của tôi. Nếu bạn muốn tìm hiểu về dịch vụ hoặc giải pháp của Axtra Labs, tôi sẵn lòng giúp!`;
  }
  return `Hi, I am an AI assistant developed by the Axtra Labs team. Providing information about ${topic} falls outside my support scope. If you'd like to learn about Axtra Labs's services or solutions, I'm happy to help!`;
}
