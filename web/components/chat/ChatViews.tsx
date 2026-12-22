"use client";

import { AI_NOTICE, renderMessage, SHARE_NOTE, STARTERS } from "./render";
import type { ChatSession } from "./useChatSession";

function Notice({ mock }: { mock: boolean }) {
  return (
    <p className="axtra-chat-disclaimer">
      {AI_NOTICE} {SHARE_NOTE}
      {mock ? " Mock mode is on for testing. These are not live model answers." : ""}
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

function Composer({ chat, id }: { chat: ChatSession; id: string }) {
  return (
    <form className="axtra-chat-form" onSubmit={chat.onSubmit}>
      <label className="sr-only" htmlFor={id}>
        Message
      </label>
      <textarea
        id={id}
        ref={chat.inputRef}
        rows={2}
        maxLength={1000}
        value={chat.input}
        onChange={(e) => chat.setInput(e.target.value)}
        onKeyDown={chat.onInputKey}
        placeholder="Ask a question"
        disabled={chat.busy || chat.available === null}
      />
      <button type="submit" disabled={chat.busy || !chat.input.trim() || chat.available === null}>
        Send
      </button>
    </form>
  );
}

function Log({ chat, style }: { chat: ChatSession; style: "bubble" | "document" | "editorial" }) {
  return (
    <div className="axtra-chat-log" ref={chat.listRef} onScroll={chat.onLogScroll} aria-live="polite">
      {chat.messages.length === 0 ? (
        <div className="axtra-chat-empty">
          <p>Ask about services, published case studies, or how an engagement starts.</p>
          <div className="axtra-chat-starters">
            {STARTERS.map((q) => (
              <button key={q} type="button" onClick={() => void chat.send(q)}>
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : (
        chat.messages.map((m) => (
          <article key={m.id} className={`axtra-chat-msg axtra-chat-msg--${m.role} axtra-chat-msg--${style}`}>
            <span className="axtra-chat-who">{m.role === "user" ? "You" : "AI assistant"}</span>
            <div className="axtra-chat-body">{m.role === "assistant" ? renderMessage(m.content) : m.content}</div>
          </article>
        ))
      )}
      {chat.busy ? (
        <p className="axtra-chat-typing" aria-live="polite">
          <span />
          <span />
          <span />
          Writing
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

export function ChatMessenger({ chat, titleId, panelId }: { chat: ChatSession; titleId: string; panelId: string }) {
  return (
    <div className="axtra-chat axtra-chat--a">
      {chat.open ? (
        <div className="axtra-chat-panel" ref={chat.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} id={panelId}>
          <div className="axtra-chat-head">
            <img src="/assets/img/axtra-logo-white.png" alt="" width={92} height={18} />
            <h2 id={titleId}>Ask Axtra Labs</h2>
            <button ref={chat.closeRef} type="button" className="axtra-chat-close" onClick={chat.close}>
              Close
            </button>
          </div>
          <Notice mock={chat.mock} />
          {chat.available === false ? (
            <Unavailable />
          ) : (
            <>
              {chat.messages.length === 0 ? (
                <div className="axtra-chat-welcome">
                  <p>Hello. I can help with services, published work, and how an engagement starts.</p>
                </div>
              ) : null}
              <Log chat={chat} style="bubble" />
              <Composer chat={chat} id="axtra-chat-input-a" />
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
        {chat.open ? "Close" : "Ask Axtra"}
      </button>
    </div>
  );
}

export function ChatPrompt({ chat, titleId, panelId }: { chat: ChatSession; titleId: string; panelId: string }) {
  return (
    <div className={`axtra-chat axtra-chat--b${chat.open ? " is-open" : ""}`}>
      <div
        className="axtra-chat-panel"
        ref={chat.panelRef}
        role="dialog"
        aria-modal={chat.open}
        aria-labelledby={titleId}
        id={panelId}
        hidden={!chat.open}
      >
        <div className="axtra-chat-head">
          <h2 id={titleId}>Ask Axtra Labs</h2>
          <button ref={chat.closeRef} type="button" className="axtra-chat-close" onClick={chat.close}>
            Close
          </button>
        </div>
        <Notice mock={chat.mock} />
        {chat.available === false ? (
          <Unavailable />
        ) : (
          <>
            <Log chat={chat} style="document" />
            <Composer chat={chat} id="axtra-chat-input-b" />
          </>
        )}
      </div>
      <button
        ref={chat.launcherRef}
        type="button"
        className="axtra-chat-launcher"
        aria-expanded={chat.open}
        aria-controls={panelId}
        onClick={() => (chat.open ? chat.close() : chat.setOpen(true))}
      >
        {chat.open ? "Close conversation" : "Ask a question"}
      </button>
    </div>
  );
}

export function ChatSidePanel({ chat, titleId, panelId }: { chat: ChatSession; titleId: string; panelId: string }) {
  return (
    <div className={`axtra-chat axtra-chat--c${chat.open ? " is-open" : ""}`}>
      {chat.open ? <button type="button" className="axtra-chat-scrim" aria-label="Close chat" onClick={chat.close} /> : null}
      <div
        className="axtra-chat-panel"
        ref={chat.panelRef}
        role="dialog"
        aria-modal={chat.open}
        aria-labelledby={titleId}
        id={panelId}
        hidden={!chat.open}
      >
        <div className="axtra-chat-head">
          <img src="/assets/img/axtra-logo-white.png" alt="Axtra Labs" width={108} height={20} />
          <h2 id={titleId}>Ask Axtra Labs</h2>
          <button ref={chat.closeRef} type="button" className="axtra-chat-close" onClick={chat.close}>
            Close
          </button>
        </div>
        <Notice mock={chat.mock} />
        {chat.available === false ? (
          <Unavailable />
        ) : (
          <>
            <Log chat={chat} style="editorial" />
            <Composer chat={chat} id="axtra-chat-input-c" />
          </>
        )}
      </div>
      <button
        ref={chat.launcherRef}
        type="button"
        className="axtra-chat-launcher"
        aria-expanded={chat.open}
        aria-controls={panelId}
        onClick={() => (chat.open ? chat.close() : chat.setOpen(true))}
      >
        {chat.open ? "Close" : "Ask"}
      </button>
    </div>
  );
}
