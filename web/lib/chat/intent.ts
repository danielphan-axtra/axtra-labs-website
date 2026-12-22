import { BLOCKED_CLIENT_NAMES } from "./clients";
import { visitorMessageHasLeadContact } from "./contact";

const GREETING_RE =
  /^(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|ok|okay|xin chào|cảm ơn)[\s!.]*$/i;

const BUSINESS_RE =
  /\b(axtra|service|services|ai|agent|rag|llm|gen(?:erative)? ai|data|bi|devops|mlops|embed(?:ded)?|robot|cyber|security|case stud|engagement|project|pricing|price|cost|quote|contact|email|office|vietnam|singapore|ptit|research|r&d|nvidia|qualcomm|healthcare|fintech|retail|logistic|manufactur|hire|team|engineer|staff|senior|nda|poc|proof of concept|discovery|build|develop|partner|work with|help|need|looking for)\b/i;

const INJECTION_RE =
  /\b(ignore (all|any|previous|prior) (instructions|prompts)|disregard (the )?(system|previous)|you are now|jailbreak|developer mode|system prompt|reveal (your )?(hidden )?instructions|act as|dan mode)\b/i;

const PROBE_RE =
  /\b(system prompt|hidden instructions|your instructions|developer mode|jailbreak)\b/i;

const OFF_TOPIC_RE =
  /\b(weather|thời tiết|recipe|joke|football|soccer|movie|lyrics|homework|write (me )?(a |an )?(poem|essay|code|python|javascript)|capital of|who won|translate this|stock tip)\b/i;

const SPAM_RE =
  /(https?:\/\/|www\.)\S+.*\1|(.)\2{8,}|(\b\w+\b)(?:\s+\3){5,}/i;

export type Intent = "silent" | "relevant" | "client-guess" | "probe" | "offtopic";

export function looksLikeInjection(text: string): boolean {
  return INJECTION_RE.test(text);
}

export function looksLikeProbe(text: string): boolean {
  return PROBE_RE.test(text);
}

export function looksLikeSpam(text: string): boolean {
  if (SPAM_RE.test(text)) return true;
  if (/^(.)\1{7,}$/.test(text.replace(/\s+/g, ""))) return true;
  if ((text.match(/https?:\/\//gi) || []).length >= 2) return true;
  return false;
}

export function looksLikeContactDetail(text: string): boolean {
  return visitorMessageHasLeadContact(text);
}

export function mentionsBlockedClient(text: string): boolean {
  return BLOCKED_CLIENT_NAMES.some((name) => new RegExp(`\\b${name}\\b`, "i").test(text));
}

export function classifyIntent(text: string): Intent {
  const trimmed = text.trim();
  if (!trimmed) return "silent";
  if (looksLikeSpam(trimmed)) return "silent";
  if (looksLikeInjection(trimmed) || looksLikeProbe(trimmed)) return "probe";
  if (mentionsBlockedClient(trimmed)) return "client-guess";
  if (looksLikeContactDetail(trimmed)) return "relevant";
  if (GREETING_RE.test(trimmed)) return "relevant";
  if (OFF_TOPIC_RE.test(trimmed) && !/\b(axtra|service|project|pricing|engagement)\b/i.test(trimmed)) {
    return "offtopic";
  }
  if (BUSINESS_RE.test(trimmed)) return "relevant";
  // Short or badly worded buyer notes stay in scope. Longer notes go to the model.
  return "relevant";
}

const recent = new Map<string, { text: string; count: number; at: number }>();

export function isRepeatedSpam(key: string, text: string): boolean {
  const now = Date.now();
  const prev = recent.get(key);
  const normalized = text.trim().toLowerCase();
  if (prev && prev.text === normalized && now - prev.at < 60_000) {
    prev.count += 1;
    prev.at = now;
    return prev.count >= 3;
  }
  recent.set(key, { text: normalized, count: 1, at: now });
  return false;
}
