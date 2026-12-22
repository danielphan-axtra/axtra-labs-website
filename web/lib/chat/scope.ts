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

export function sanitizeTopic(raw: string | undefined, vietnamese: boolean): string {
  const topic = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!topic || topic.length < 2 || topic.length > 48) return fallbackTopic(vietnamese);
  if (TOPIC_BLOCK.test(topic)) return fallbackTopic(vietnamese);
  if (containsBlockedClientName(topic)) return fallbackTopic(vietnamese);
  if (/[\r\n]/.test(topic)) return fallbackTopic(vietnamese);
  return topic;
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
