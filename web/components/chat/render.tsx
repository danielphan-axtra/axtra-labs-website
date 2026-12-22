import { ReactNode } from "react";

const LINK_RE =
  /\[([^\]]+)\]\((\/[a-z0-9\-/#]*|mailto:contact@axtralabs\.com|https:\/\/(?:www\.)?axtralabs\.com\/[a-z0-9\-/#]*)\)/gi;

export const STARTERS = [
  "What AI services does Axtra Labs offer?",
  "Show a relevant case study.",
  "How does an engagement start?",
];

export const SHARE_NOTE =
  "If you leave an email or phone number, this conversation is shared with the sales team together with that contact detail.";

export const AI_NOTICE = "This is an AI assistant. It only answers questions about Axtra Labs.";

function renderInline(text: string, keyPrefix: string) {
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(LINK_RE);
  while ((match = re.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const raw = match[2];
    const href = raw.startsWith("http") ? new URL(raw).pathname : raw;
    nodes.push(
      <a key={`${keyPrefix}-${href}-${match.index}`} href={href}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function renderMessage(text: string) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, blockIndex) => {
    const lines = block.split("\n");
    const listLines = lines.filter((line) => line.trim());
    const isList = listLines.length > 0 && listLines.every((line) => /^[-*]\s+/.test(line.trim()));
    if (isList) {
      return (
        <ul key={`list-${blockIndex}`}>
          {listLines.map((line, lineIndex) => (
            <li key={`li-${blockIndex}-${lineIndex}`}>
              {renderInline(line.trim().replace(/^[-*]\s+/, ""), `l${blockIndex}-${lineIndex}`)}
            </li>
          ))}
        </ul>
      );
    }
    return (
      <p key={`p-${blockIndex}`}>
        {lines.map((line, lineIndex) => (
          <span key={`s-${blockIndex}-${lineIndex}`}>
            {lineIndex > 0 ? <br /> : null}
            {renderInline(line, `p${blockIndex}-${lineIndex}`)}
          </span>
        ))}
      </p>
    );
  });
}
