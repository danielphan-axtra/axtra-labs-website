import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createTextStreamResponse, streamText } from "ai";
import { readAnthropicApiKey } from "@/lib/chat/secrets";
import { NDA_REPLY } from "@/lib/chat/clients";
import {
  MAX_OUTPUT_TOKENS,
  chatModelId,
  isChatConfigured,
  isMockChat,
} from "@/lib/chat/config";
import { parseTurns, wrapUserContent } from "@/lib/chat/guard";
import { visitorMessageHasLeadContact } from "@/lib/chat/contact";
import { classifyIntent, isRepeatedSpam } from "@/lib/chat/intent";
import { retrieveContext } from "@/lib/chat/knowledge";
import { LEAD_INVITE } from "@/lib/chat/lead";
import { mockAnswer, silentStream, streamTextChunks } from "@/lib/chat/mock";
import { buildInstructions } from "@/lib/chat/prompt";
import { clientKey, takeRateLimit } from "@/lib/chat/rate-limit";
import { finalizeAssistantText } from "@/lib/chat/reply";
import { buildOffTopicReply, trimToLastSentence } from "@/lib/chat/scope";

export const runtime = "nodejs";
export const maxDuration = 30;

const UNAVAILABLE =
  "The assistant is unavailable right now. Please email contact@axtralabs.com or use the contact page.";

function silentResponse() {
  return createTextStreamResponse({
    stream: silentStream(),
    headers: { "X-Axtra-Chat-Silent": "1" },
  });
}

function textResponse(text: string, extra?: Record<string, string>) {
  return createTextStreamResponse({
    stream: streamTextChunks(text),
    headers: extra,
  });
}

export async function GET() {
  return Response.json({
    available: isChatConfigured(),
    mock: isMockChat(),
  });
}

export async function POST(req: Request) {
  const key = clientKey(req);
  const limited = takeRateLimit(key);
  if (!limited.ok) {
    return Response.json(
      { error: "Too many requests. Please wait a moment, or email contact@axtralabs.com." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = parseTurns(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  if (!isChatConfigured()) {
    return Response.json({ error: UNAVAILABLE, contact: "mailto:contact@axtralabs.com" }, { status: 503 });
  }

  const last = parsed.turns[parsed.turns.length - 1]?.content ?? "";
  const invited = Boolean((body as { invited?: unknown }).invited);
  if (visitorMessageHasLeadContact(last)) {
    return textResponse(
      "If you shared an email or phone number, the site sends that separately. I cannot confirm delivery from this reply.",
    );
  }
  if (isRepeatedSpam(key, last) || classifyIntent(last) === "silent") {
    return silentResponse();
  }

  if (classifyIntent(last) === "probe") {
    return textResponse(buildOffTopicReply(last, undefined, true));
  }

  if (classifyIntent(last) === "client-guess") {
    const reply = isMockChat()
      ? `[Mock answer — live model not connected] ${NDA_REPLY}`
      : NDA_REPLY;
    return textResponse(reply, isMockChat() ? { "X-Axtra-Chat-Mock": "1" } : undefined);
  }

  if (isMockChat()) {
    const answer = mockAnswer(last);
    if (!answer) return silentResponse();
    const safe = finalizeAssistantText(answer, last);
    if (!safe) return silentResponse();
    const withInvite =
      !invited && /\b(price|pricing|project|talk|contact sales|engagement)\b/i.test(last) && !safe.includes("sales team")
        ? `${safe} ${LEAD_INVITE}`
        : safe;
    return textResponse(withInvite, { "X-Axtra-Chat-Mock": "1" });
  }

  const query = parsed.turns
    .filter((t) => t.role === "user")
    .map((t) => t.content)
    .join(" ");
  const { context } = retrieveContext(query);

  const messages = parsed.turns.map((turn) =>
    turn.role === "user"
      ? { role: "user" as const, content: wrapUserContent(turn.content) }
      : { role: "assistant" as const, content: turn.content },
  );

  try {
    const apiKey = readAnthropicApiKey();
    if (!apiKey) {
      return Response.json({ error: UNAVAILABLE, contact: "mailto:contact@axtralabs.com" }, { status: 503 });
    }
    const anthropic = createAnthropic({ apiKey });
    const result = streamText({
      model: anthropic(chatModelId()),
      instructions: buildInstructions(context),
      messages,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      temperature: 0.2,
    });

    let raw = "";
    for await (const chunk of result.textStream) raw += chunk;
    const finishReason = await result.finishReason;
    if (finishReason === "length") raw = trimToLastSentence(raw);
    const safe = finalizeAssistantText(raw, last);
    if (!safe) return textResponse(buildOffTopicReply(last, undefined, true));
    const withInvite =
      !invited && /\b(price|pricing|project|talk|contact sales|engagement)\b/i.test(last) && !/sales team/i.test(safe)
        ? `${safe} ${LEAD_INVITE}`
        : safe;
    return textResponse(withInvite);
  } catch {
    console.error("chat_failed");
    return Response.json({ error: UNAVAILABLE, contact: "mailto:contact@axtralabs.com" }, { status: 503 });
  }
}
