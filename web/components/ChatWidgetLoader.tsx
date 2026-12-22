"use client";

import dynamic from "next/dynamic";

const ChatWidget = dynamic(() => import("./ChatWidget"), {
  ssr: false,
});

/** Loads the chat UI after hydration so page HTML stays unchanged. */
export default function ChatWidgetLoader() {
  return <ChatWidget />;
}
