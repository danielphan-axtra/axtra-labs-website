"use client";

import { FormEvent, KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { visitorMessageHasLeadContact } from "@/lib/chat/contact";
import "@/styles/chat-widget.css";

type Role = "user" | "assistant";
type Msg = { id: string; role: Role; content: string };

const STARTERS = [
  "What AI services does Axtra Labs offer?",
  "Show a relevant case study.",
  "How does an engagement start?",
];

const LINK_RE =
  /\[([^\]]+)\]\((\/[a-z0-9\-/#]*|mailto:contact@axtralabs\.com|https:\/\/(?:www\.)?axtralabs\.com\/[a-z0-9\-/#]*)\)/gi;

const SHARE_NOTE =
  "If you leave an email or phone number, this conversation is shared with the sales team together with that contact detail.";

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

function renderMessage(text: string) {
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

export default function ChatWidget() {
  const panelId = useId();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mock, setMock] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [leadDone, setLeadDone] = useState(false);
  const pathname = usePathname() || "/";
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const leadInFlight = useRef(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/chat")
      .then((r) => r.json())
      .then((data: { available?: boolean; mock?: boolean }) => {
        if (cancelled) return;
        setAvailable(Boolean(data.available));
        setMock(Boolean(data.mock));
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], textarea, input, select, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, busy]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    setError(null);
    setInput("");
    const userMsg: Msg = { id: `u-${Date.now()}`, role: "user", content };
    const next = [...messages, userMsg];
    setMessages(next);
    setBusy(true);

    if (!leadDone && visitorMessageHasLeadContact(content)) {
      if (leadInFlight.current) {
        setBusy(false);
        return;
      }
      leadInFlight.current = true;
      try {
        const res = await fetch("/api/lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page: pathname,
            transcript: next.map(({ role, content: turnText }) => ({ role, text: turnText })),
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          mock?: boolean;
          message?: string;
          error?: string;
        } | null;
        const delivered = data?.ok && data.message ? data.message : null;
        const reply = delivered
          ? data?.mock
            ? `[Mock lead — no email sent] ${delivered}`
            : delivered
          : data?.message ||
            data?.error ||
            "The message could not be sent. Please email [contact@axtralabs.com](mailto:contact@axtralabs.com).";
        setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: "assistant", content: reply }]);
        if (data?.ok) setLeadDone(true);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content:
              "The message could not be sent. Please email [contact@axtralabs.com](mailto:contact@axtralabs.com).",
          },
        ]);
      } finally {
        leadInFlight.current = false;
        setBusy(false);
        inputRef.current?.focus();
      }
      return;
    }

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map(({ role, content: c }) => ({ role, content: c })),
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setAvailable(res.status === 503 ? false : available);
        setError(data?.error || "The assistant could not answer. Email contact@axtralabs.com.");
        setBusy(false);
        inputRef.current?.focus();
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No stream");
      const decoder = new TextDecoder();
      const assistantId = `a-${Date.now()}`;
      let assistant = "";
      let started = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        assistant += decoder.decode(value, { stream: true });
        const snapshot = assistant;
        if (!started) {
          started = true;
          setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: snapshot }]);
        } else {
          setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m)));
        }
      }
    } catch {
      setError("The assistant could not answer. Email contact@axtralabs.com.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  function onInputKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send(input);
    }
  }

  return (
    <div className="axtra-chat">
      {open ? (
        <div
          className="axtra-chat-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          id={panelId}
        >
          <div className="axtra-chat-head">
            <div className="axtra-chat-head-row">
              <div>
                <p className="axtra-chat-kicker">AI assistant</p>
                <h2 id={titleId}>Ask Axtra Labs</h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="axtra-chat-close"
                onClick={() => {
                  setOpen(false);
                  launcherRef.current?.focus();
                }}
              >
                Close
              </button>
            </div>
            <p className="axtra-chat-disclaimer">
              This is an AI assistant. It only answers questions about Axtra Labs. {SHARE_NOTE}
              {mock ? " Mock mode is on for testing. These are not live model answers." : ""}
            </p>
          </div>

          {available === false ? (
            <div className="axtra-chat-unavailable" role="status">
              <p>The assistant is unavailable right now.</p>
              <p>
                Please email <a href="mailto:contact@axtralabs.com">contact@axtralabs.com</a> or use the{" "}
                <a href="/contact">contact page</a>.
              </p>
            </div>
          ) : (
            <>
              <div className="axtra-chat-log" ref={listRef} aria-live="polite">
                {messages.length === 0 ? (
                  <div className="axtra-chat-empty">
                    <p>Ask about services, published case studies, or how an engagement starts.</p>
                    <div className="axtra-chat-starters">
                      {STARTERS.map((q) => (
                        <button key={q} type="button" onClick={() => void send(q)}>
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`axtra-chat-msg axtra-chat-msg--${m.role}`}>
                      <span className="axtra-chat-who">{m.role === "user" ? "You" : "AI assistant"}</span>
                      <div className="axtra-chat-body">
                        {m.role === "assistant" ? renderMessage(m.content) : m.content}
                      </div>
                    </div>
                  ))
                )}
                {busy ? <p className="axtra-chat-typing">Writing…</p> : null}
                {error ? (
                  <p className="axtra-chat-error" role="alert">
                    {error} <a href="mailto:contact@axtralabs.com">Email the team</a>
                  </p>
                ) : null}
              </div>

              <form className="axtra-chat-form" onSubmit={onSubmit}>
                <label className="sr-only" htmlFor="axtra-chat-input">
                  Message
                </label>
                <textarea
                  id="axtra-chat-input"
                  ref={inputRef}
                  rows={2}
                  maxLength={1000}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onInputKey}
                  placeholder="Ask a question"
                  disabled={busy || available === null}
                />
                <button type="submit" disabled={busy || !input.trim() || available === null}>
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      ) : null}

      <button
        ref={launcherRef}
        type="button"
        className="axtra-chat-launcher"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Close chat" : "Ask AI"}
      </button>
    </div>
  );
}
