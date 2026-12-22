import { NDA_REPLY } from "./clients";
import { TEAM_FACTS } from "./config";
import { classifyIntent, looksLikeContactDetail } from "./intent";
import { LEAD_INVITE } from "./lead";

/** Clearly labeled canned replies for UI testing when no model key is available. */

export function mockAnswer(question: string): string | null {
  const intent = classifyIntent(question);
  if (intent === "silent") return null;

  const prefix = "[Mock answer — live model not connected] ";
  const q = question.toLowerCase();

  if (intent === "client-guess" || /\b(clients?|client names?|who are your clients)\b/.test(q)) {
    return prefix + NDA_REPLY;
  }
  if (looksLikeContactDetail(question)) {
    return prefix + "Thanks. I can pass this to the sales team if you confirm sending it.";
  }
  if (/\b(price|pricing|cost|rate|quote|how much|project|talk to|contact sales)\b/.test(q)) {
    return (
      prefix +
      "I cannot quote a price. Engagements are scoped with the team. " +
      LEAD_INVITE
    );
  }
  if (/\b(ptit|research|r&d|university)\b/.test(q)) {
    return prefix + "Axtra collaborates with PTIT, a university, on research. See [Our R&D](/our-rd).";
  }
  if (/\b(how many engineers|headcount|team size|how many people|senior)\b/.test(q)) {
    return prefix + TEAM_FACTS;
  }
  if (/\b(service|what do you (do|offer)|ai services)\b/.test(q)) {
    return (
      prefix +
      "Axtra Labs focuses on AI services such as Gen AI applications, agents, and RAG, with Data & BI, DevOps, Embedded, Robotics, and Cyber Security as additional practices. Start with [AI Services](/ai-services) or [Services](/services)."
    );
  }
  if (/\b(case stud|example|reference)\b/.test(q)) {
    return (
      prefix +
      "Published case studies describe work such as market-intelligence platforms and kids fintech apps, without needing client names here. Browse [Case Studies](/case-study)."
    );
  }
  if (/\b(unknown|secret|internal|roadmap|salary)\b/.test(q)) {
    return (
      prefix +
      "I do not have that information. Email [contact@axtralabs.com](mailto:contact@axtralabs.com)."
    );
  }
  if (/^(hi|hello|hey)\b/.test(q)) {
    return prefix + "Hello. I can help with Axtra Labs services, published work, and how to contact the team.";
  }
  return (
    prefix +
    "I can help with Axtra Labs services, published case studies, and how engagements start. Ask about [AI Services](/ai-services) or email [contact@axtralabs.com](mailto:contact@axtralabs.com)."
  );
}

export function streamTextChunks(text: string): ReadableStream<string> {
  const parts = text.match(/.{1,24}/g) ?? [text];
  return new ReadableStream<string>({
    async start(controller) {
      for (const part of parts) {
        controller.enqueue(part);
        await new Promise((r) => setTimeout(r, 12));
      }
      controller.close();
    },
  });
}

export function silentStream(): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      controller.close();
    },
  });
}
