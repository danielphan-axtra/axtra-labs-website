import { readFileSync } from "fs";
import { join } from "path";
import { contentMarkdown } from "@/lib/content";
import { KIND_LABEL, PAGES, type PageKind } from "@/lib/pages";
import { OFFICES, SITE_EMAIL, SITE_NAME, SITE_URL } from "@/lib/site";
import { redactClientNames } from "./clients";
import { TEAM_FACTS } from "./config";

export type KnowledgeDoc = {
  slug: string;
  path: string;
  title: string;
  kind: PageKind | "home";
  description: string;
  text: string;
};

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "you", "are", "was", "were",
  "have", "has", "what", "how", "does", "can", "about", "into", "our", "their", "they",
  "will", "any", "who", "why", "when", "where", "which", "please", "tell", "me", "a", "an",
  "of", "to", "in", "on", "or", "is", "it",
]);

const HEADCOUNT_RES: RegExp[] = [
  /\b\d+\+?\s*AI software engineers\b/gi,
  /\b\d+\+?\s*AI engineers\b/gi,
  /\b\d+\+?\s*AI \+ Robot Engineers?\b/gi,
  /\bAI software engineers\b/gi,
  /\bAI \+ Robot Engineers?\b/gi,
];

function decodeBasic(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

export function redactHeadcount(text: string): string {
  let out = text;
  for (const re of HEADCOUNT_RES) out = out.replace(re, "[site engineer count omitted]");
  out = out.replace(
    /(?:^|\n)[^\n]*(?:site engineer count omitted)[^\n]*/gi,
    "\n[Site engineer counts omitted. Use only the approved team facts.]\n",
  );
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export function sanitizeGrounding(text: string): string {
  return redactClientNames(redactHeadcount(text));
}

function homepageText(): string {
  const raw = readFileSync(join(process.cwd(), "app", "page.tsx"), "utf8");
  const chunks: string[] = [];
  for (const match of raw.matchAll(/>([^<>{}]+)</g)) {
    const text = decodeBasic(match[1]).replace(/\s+/g, " ").trim();
    if (text && text !== "0" && text !== "→" && text !== "←") chunks.push(text);
  }
  if (/data-target="100"\s+data-suffix="M\+"/.test(raw) && /users reached/.test(raw)) {
    chunks.push("100M+ users reached");
  }
  for (const match of raw.matchAll(
    /data-target="(\d+)"\s+data-suffix="([^"]*)"[\s\S]{0,180}?(?:flabel|lbl)">([^<]+)/g,
  )) {
    const label = decodeBasic(match[3]).replace(/\s+/g, " ").trim();
    if (/engineer/i.test(label)) continue;
    chunks.push(`${match[1]}${match[2]} ${label}`);
  }
  return chunks.join("\n");
}

function contactText(): string {
  const offices = OFFICES.map(
    (o) => `${o.city}: ${[o.street, o.region, o.postalCode, o.country].filter(Boolean).join(", ")}`,
  ).join("; ");
  return [
    "Contact Axtra Labs.",
    `Email: ${SITE_EMAIL}.`,
    `Contact page: ${SITE_URL}/contact.`,
    "The site says an engineer replies within one business day.",
    "NDA available before any deep dive.",
    `Offices: ${offices}.`,
  ].join(" ");
}

function pagePath(slug: string): string {
  if (slug === "home") return "/";
  if (slug === "grafa-ai-market-intelligence" || slug === "kidbank-kids-fintech-platform") {
    return "/case-study";
  }
  return `/${slug}`;
}

let cachedDocs: KnowledgeDoc[] | null = null;

export function resetKnowledgeCache() {
  cachedDocs = null;
}

export function loadKnowledge(): KnowledgeDoc[] {
  if (cachedDocs) return cachedDocs;
  const docs: KnowledgeDoc[] = [
    {
      slug: "home",
      path: "/",
      title: "Home",
      kind: "home",
      description: "Axtra Labs homepage: AI software engineering, services, industries, and R&D recognition.",
      text: sanitizeGrounding(homepageText()),
    },
    {
      slug: "contact",
      path: "/contact",
      title: "Contact",
      kind: "company",
      description: "How to reach Axtra Labs.",
      text: contactText(),
    },
    {
      slug: "team-facts",
      path: "/about",
      title: "Approved team facts",
      kind: "company",
      description: "Approved company team facts for the assistant.",
      text: TEAM_FACTS,
    },
  ];

  for (const page of PAGES) {
    if (page.slug === "contact") continue;
    const body = contentMarkdown(page.slug);
    docs.push({
      slug: page.slug,
      path: pagePath(page.slug),
      title: sanitizeGrounding(page.title),
      kind: page.kind,
      description: sanitizeGrounding(page.description),
      text: sanitizeGrounding(`${page.title}\n${page.description}\n\n${body}`),
    });
  }

  cachedDocs = docs;
  return docs;
}

function tokens(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[^a-z0-9+]+/g)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

function scoreDoc(doc: KnowledgeDoc, queryTokens: string[], query: string): number {
  if (queryTokens.length === 0) return 0;
  const hay = `${doc.title} ${doc.description} ${doc.slug} ${doc.text}`.toLowerCase();
  let score = 0;
  for (const t of queryTokens) {
    if (doc.slug.includes(t) || doc.title.toLowerCase().includes(t)) score += 6;
    if (doc.description.toLowerCase().includes(t)) score += 3;
    if (hay.includes(t)) score += 1;
  }
  const q = query.toLowerCase();
  if (/\b(service|services|offer|capabilit)/.test(q) && (doc.kind === "service" || doc.slug === "services" || doc.slug === "ai-services")) {
    score += 4;
  }
  if (/\b(case stud|example|reference|project|market intelligence|kids fintech)/.test(q) && (doc.kind === "case-study" || doc.slug === "case-study")) {
    score += 4;
  }
  if (/\b(industr|healthcare|fintech|retail|logistic|manufactur|agricultur|travel)/.test(q) && doc.kind === "industry") {
    score += 3;
  }
  if (/\b(engage|engagement|discover|poc|proof of concept|how (do )?you work|process)/.test(q) && (doc.slug === "ai-services" || doc.slug === "about")) {
    score += 3;
  }
  if (/\b(about|who are you|company|vietnam|office|team|engineer)/.test(q) && (doc.slug === "about" || doc.slug === "home" || doc.slug === "team-facts")) {
    score += 3;
  }
  if (/\b(r&d|research|ptit|nvidia|qualcomm)/.test(q) && (doc.slug === "our-rd" || doc.slug === "home" || doc.slug === "about")) {
    score += 4;
  }
  if (/\b(cyber|security)/.test(q) && doc.slug === "cyber-security") score += 5;
  if (/\b(embed|firmware|robot)/.test(q) && (doc.slug === "embedded-software" || doc.slug === "ai-robotics")) score += 4;
  return score;
}

function catalogLines(kinds: Array<PageKind | "home">): string {
  const docs = loadKnowledge().filter((d) => kinds.includes(d.kind) && d.slug !== "team-facts");
  return docs.map((d) => `- ${d.title} (${d.path}): ${d.description}`).join("\n");
}

export function retrieveContext(query: string): { context: string; sources: { title: string; path: string }[] } {
  const docs = loadKnowledge();
  const queryTokens = tokens(query);
  const ranked = docs
    .map((doc) => ({ doc, score: scoreDoc(doc, queryTokens, query) }))
    .sort((a, b) => b.score - a.score);

  const picked: KnowledgeDoc[] = [];
  const always = ["home", "services", "ai-services", "about", "contact", "team-facts"];
  for (const slug of always) {
    const doc = docs.find((d) => d.slug === slug);
    if (doc) picked.push(doc);
  }
  for (const row of ranked) {
    if (picked.length >= 10) break;
    if (row.score <= 0) continue;
    if (picked.some((d) => d.slug === row.doc.slug)) continue;
    picked.push(row.doc);
  }

  const sources = picked.map((d) => ({ title: d.title, path: d.path }));
  const excerpts = picked
    .map((d) => {
      const excerpt = d.text.slice(0, 4500);
      return `### ${d.title}\nURL: ${d.path}\nType: ${d.kind === "home" ? "Home" : KIND_LABEL[d.kind as PageKind] ?? d.kind}\n${excerpt}`;
    })
    .join("\n\n");

  const context = sanitizeGrounding(
    [
      `# ${SITE_NAME} published site content`,
      "Use only the excerpts below and the approved team facts. If a fact is not present, say you do not have it.",
      "",
      "## Approved team facts",
      TEAM_FACTS,
      "",
      "## Service catalog",
      catalogLines(["service", "agent"]),
      "",
      "## Industry catalog",
      catalogLines(["industry"]),
      "",
      "## Case study catalog",
      catalogLines(["case-study"]),
      "",
      "## Retrieved pages",
      excerpts,
    ].join("\n"),
  );

  return { context, sources };
}
