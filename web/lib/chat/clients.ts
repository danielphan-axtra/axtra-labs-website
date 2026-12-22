/**
 * Client names that must never appear in assistant grounding, replies, or links.
 * PTIT is a university research partner, not a client.
 */

export const BLOCKED_CLIENT_NAMES = ["Grafa", "Kidbank"] as const;

const NAME_RES = BLOCKED_CLIENT_NAMES.map(
  (name) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"),
);

const SLUG_RES = [
  /\/grafa-ai-market-intelligence\b/gi,
  /\/kidbank-kids-fintech-platform\b/gi,
  /\bgrafa-ai-market-intelligence\b/gi,
  /\bkidbank-kids-fintech-platform\b/gi,
];

export function containsBlockedClientName(text: string): boolean {
  return NAME_RES.some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  }) || SLUG_RES.some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}

export function redactClientNames(text: string): string {
  let out = text;
  for (const re of NAME_RES) out = out.replace(re, "the client");
  out = out
    .replace(/\/grafa-ai-market-intelligence\b/gi, "/case-study")
    .replace(/\/kidbank-kids-fintech-platform\b/gi, "/case-study")
    .replace(/\bgrafa-ai-market-intelligence\b/gi, "case-study")
    .replace(/\bkidbank-kids-fintech-platform\b/gi, "case-study");
  return out;
}

export const NDA_REPLY =
  "Signed NDAs prevent sharing client names. I can describe relevant work without naming the client. For more detail, email [contact@axtralabs.com](mailto:contact@axtralabs.com) or use the [contact page](/contact).";
