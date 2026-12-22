"use client";

import { useEffect, useId } from "react";
import { ChatMessenger } from "./chat/ChatViews";
import { useChatSession } from "./chat/useChatSession";
import "@/styles/chat-widget.css";

export default function ChatWidget() {
  const chat = useChatSession();
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    document.body.dataset.chatOpen = chat.open ? "true" : "false";
    return () => {
      delete document.body.dataset.chatOpen;
    };
  }, [chat.open]);

  return <ChatMessenger chat={chat} titleId={titleId} panelId={panelId} />;
}
