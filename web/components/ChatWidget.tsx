"use client";

import { useEffect, useId, useState } from "react";
import { ChatMessenger, ChatPrompt, ChatSidePanel } from "./chat/ChatViews";
import { useChatSession } from "./chat/useChatSession";
import "@/styles/chat-widget.css";

type Variant = "a" | "b" | "c";

function readVariant(allowPreviewTools: boolean): Variant {
  if (!allowPreviewTools || typeof window === "undefined") return "a";
  const query = new URLSearchParams(window.location.search).get("chat");
  if (query === "a" || query === "b" || query === "c") {
    sessionStorage.setItem("axtra-chat-variant", query);
    return query;
  }
  const stored = sessionStorage.getItem("axtra-chat-variant");
  if (stored === "a" || stored === "b" || stored === "c") return stored;
  return "a";
}

export default function ChatWidget({ allowPreviewTools }: { allowPreviewTools: boolean }) {
  const chat = useChatSession();
  const panelId = useId();
  const titleId = useId();
  const [variant, setVariant] = useState<Variant>("a");

  useEffect(() => {
    setVariant(readVariant(allowPreviewTools));
  }, [allowPreviewTools]);

  useEffect(() => {
    document.body.dataset.chatOpen = chat.open ? "true" : "false";
    return () => {
      delete document.body.dataset.chatOpen;
    };
  }, [chat.open]);

  function choose(next: Variant) {
    if (!allowPreviewTools) return;
    sessionStorage.setItem("axtra-chat-variant", next);
    const url = new URL(window.location.href);
    url.searchParams.set("chat", next);
    window.history.replaceState({}, "", url);
    setVariant(next);
    chat.close();
  }

  return (
    <>
      {allowPreviewTools ? (
        <div className="axtra-chat-switcher" role="group" aria-label="Temporary chat design switcher">
          <span>Preview only</span>
          {(["a", "b", "c"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={variant === item} onClick={() => choose(item)}>
              {item.toUpperCase()}
            </button>
          ))}
        </div>
      ) : null}
      {variant === "b" ? (
        <ChatPrompt chat={chat} titleId={titleId} panelId={panelId} />
      ) : variant === "c" ? (
        <ChatSidePanel chat={chat} titleId={titleId} panelId={panelId} />
      ) : (
        <ChatMessenger chat={chat} titleId={titleId} panelId={panelId} />
      )}
    </>
  );
}
