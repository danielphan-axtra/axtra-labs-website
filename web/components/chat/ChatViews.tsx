"use client";

import { useEffect, useState } from "react";
import { renderMessage, STARTERS } from "./render";
import type { ChatSession } from "./useChatSession";

const NOTICE =
  "AI assistant for Axtra Labs. If you share an email or phone number, this chat goes to our sales team.";

function Icon({ name }: { name: "close" | "send" | "chat" | "chevron" | "arrow" }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "close") {
    return (
      <svg {...common}>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    );
  }
  if (name === "send") {
    return (
      <svg {...common}>
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    );
  }
  if (name === "chat") {
    return (
      <svg {...common}>
        <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H10l-4 3.5V15H7.5A2.5 2.5 0 0 1 5 12.5z" />
      </svg>
    );
  }
  if (name === "arrow") {
    return (
      <svg {...common}>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

function CloseButton({ chat }: { chat: ChatSession }) {
  return (
    <button ref={chat.closeRef} type="button" className="axtra-chat-close" aria-label="Close chat" onClick={chat.close}>
      <Icon name="close" />
    </button>
  );
}

function Mark() {
  return (
    <span className="axtra-chat-mark" aria-hidden="true">
      <img src="/assets/img/axtra-logo-white.png" alt="" />
    </span>
  );
}

function Notice({ mock }: { mock: boolean }) {
  return (
    <p className="axtra-chat-note">
      {NOTICE}
      {mock ? <span className="axtra-chat-mock">Mock</span> : null}
    </p>
  );
}

function Unavailable() {
  return (
    <div className="axtra-chat-unavailable" role="status">
      <p>The assistant is unavailable right now.</p>
      <p>
        Please email <a href="mailto:contact@axtralabs.com">contact@axtralabs.com</a> or use the{" "}
        <a href="/contact">contact page</a>.
      </p>
    </div>
  );
}

function Composer({
  chat,
  id,
  placeholder,
  onEngage,
}: {
  chat: ChatSession;
  id: string;
  placeholder: string;
  onEngage?: () => void;
}) {
  useEffect(() => {
    const field = chat.inputRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 120)}px`;
  }, [chat.input, chat.inputRef]);

  const ready = Boolean(chat.input.trim()) && !chat.busy && chat.available !== false;

  return (
    <form className="axtra-chat-form" onSubmit={chat.onSubmit}>
      <label className="sr-only" htmlFor={id}>
        Message
      </label>
      <textarea
        id={id}
        ref={chat.inputRef}
        rows={1}
        maxLength={1000}
        value={chat.input}
        onChange={(e) => {
          chat.setInput(e.target.value);
          onEngage?.();
        }}
        onFocus={() => onEngage?.()}
        onKeyDown={chat.onInputKey}
        placeholder={placeholder}
        disabled={chat.busy || chat.available === false}
      />
      <button type="submit" aria-label="Send" disabled={!ready} data-ready={ready ? "true" : "false"}>
        <Icon name="send" />
      </button>
    </form>
  );
}

function Questions({ chat, kind }: { chat: ChatSession; kind: "row" | "pill" | "list" }) {
  return (
    <div className={`axtra-chat-starters axtra-chat-starters--${kind}`}>
      {STARTERS.map((q) => (
        <button key={q} type="button" onClick={() => void chat.send(q)}>
          <span>{q}</span>
          <Icon name={kind === "list" ? "arrow" : "chevron"} />
        </button>
      ))}
    </div>
  );
}

function Log({ chat, style }: { chat: ChatSession; style: "bubble" | "document" | "editorial" }) {
  const welcome = chat.messages.length === 0;
  return (
    <div className="axtra-chat-log" ref={chat.listRef} onScroll={chat.onLogScroll} aria-live="polite">
      {welcome ? (
        <div className={`axtra-chat-welcome axtra-chat-welcome--${style}`}>
          <h3>How can we help?</h3>
          <Questions chat={chat} kind={style === "bubble" ? "row" : style === "document" ? "pill" : "list"} />
        </div>
      ) : (
        chat.messages.map((m) => (
          <article key={m.id} className={`axtra-chat-msg axtra-chat-msg--${m.role} axtra-chat-msg--${style}`}>
            <span className="sr-only">{m.role === "user" ? "You" : "AI assistant"}</span>
            <div className="axtra-chat-body">{m.role === "assistant" ? renderMessage(m.content) : m.content}</div>
          </article>
        ))
      )}
      {chat.busy ? (
        <p className="axtra-chat-typing" aria-live="polite">
          <span />
          <span />
          <span />
          <span className="sr-only">Writing</span>
        </p>
      ) : null}
      {chat.error ? (
        <p className="axtra-chat-error" role="alert">
          {chat.error} <a href="mailto:contact@axtralabs.com">Email the team</a>
        </p>
      ) : null}
    </div>
  );
}

function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setMounted(false), reduce ? 0 : 220);
    return () => window.clearTimeout(timer);
  }, [open]);
  return { mounted, shown };
}

export function ChatMessenger({ chat, titleId, panelId }: { chat: ChatSession; titleId: string; panelId: string }) {
  const presence = usePresence(chat.open);
  return (
    <div className={`axtra-chat axtra-chat--a${presence.shown ? " is-open" : ""}`}>
      {presence.mounted ? (
        <div
          className="axtra-chat-panel"
          ref={chat.panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          id={panelId}
        >
          <div className="axtra-chat-head">
            <Mark />
            <div>
              <h2 id={titleId}>Axtra Labs</h2>
              <p>AI assistant</p>
            </div>
            <CloseButton chat={chat} />
          </div>
          {chat.available === false ? (
            <Unavailable />
          ) : (
            <>
              <Log chat={chat} style="bubble" />
              <Composer chat={chat} id="axtra-chat-input-a" placeholder="Ask a question" />
              <Notice mock={chat.mock} />
            </>
          )}
        </div>
      ) : null}
      <button
        ref={chat.launcherRef}
        type="button"
        className="axtra-chat-launcher"
        aria-label={chat.open ? "Close chat" : "Open chat"}
        aria-expanded={chat.open}
        aria-controls={panelId}
        onClick={() => (chat.open ? chat.close() : chat.setOpen(true))}
      >
        <Icon name={chat.open ? "close" : "chat"} />
      </button>
    </div>
  );
}

export function ChatPrompt({ chat, titleId, panelId }: { chat: ChatSession; titleId: string; panelId: string }) {
  const presence = usePresence(chat.open);
  return (
    <div className={`axtra-chat axtra-chat--b${presence.shown ? " is-open" : ""}`} ref={chat.panelRef}>
      {presence.mounted ? (
        <div className="axtra-chat-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} id={panelId}>
          <div className="axtra-chat-head">
            <h2 id={titleId}>Axtra Labs</h2>
            <CloseButton chat={chat} />
          </div>
          {chat.available === false ? <Unavailable /> : <Log chat={chat} style="document" />}
        </div>
      ) : null}
      <div className="axtra-chat-dock">
        <Composer
          chat={chat}
          id="axtra-chat-input-b"
          placeholder="Ask about AI agents, robotics, data..."
          onEngage={() => {
            if (!chat.open) chat.setOpen(true);
          }}
        />
        <Notice mock={chat.mock} />
      </div>
      <button
        ref={chat.launcherRef}
        type="button"
        className="axtra-chat-launcher sr-only"
        aria-expanded={chat.open}
        aria-controls={panelId}
        onClick={() => (chat.open ? chat.close() : chat.setOpen(true))}
      >
        {chat.open ? "Close chat" : "Open chat"}
      </button>
    </div>
  );
}

export function ChatSidePanel({ chat, titleId, panelId }: { chat: ChatSession; titleId: string; panelId: string }) {
  const presence = usePresence(chat.open);
  return (
    <div className={`axtra-chat axtra-chat--c${presence.shown ? " is-open" : ""}`}>
      {presence.mounted ? (
        <button type="button" className="axtra-chat-scrim" aria-label="Close chat" onClick={chat.close} />
      ) : null}
      {presence.mounted ? (
        <div
          className="axtra-chat-panel"
          ref={chat.panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          id={panelId}
        >
          <div className="axtra-chat-head">
            <h2 id={titleId}>Ask Axtra</h2>
            <CloseButton chat={chat} />
          </div>
          {chat.available === false ? (
            <Unavailable />
          ) : (
            <>
              <Log chat={chat} style="editorial" />
              <Composer chat={chat} id="axtra-chat-input-c" placeholder="Ask a question" />
              <Notice mock={chat.mock} />
            </>
          )}
        </div>
      ) : null}
      <button
        ref={chat.launcherRef}
        type="button"
        className="axtra-chat-launcher"
        aria-expanded={chat.open}
        aria-controls={panelId}
        onClick={() => (chat.open ? chat.close() : chat.setOpen(true))}
      >
        <Icon name="chat" />
        Ask Axtra
      </button>
    </div>
  );
}
