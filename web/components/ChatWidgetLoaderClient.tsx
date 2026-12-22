"use client";

import dynamic from "next/dynamic";

const ChatWidget = dynamic(() => import("./ChatWidget"), {
  ssr: false,
});

export default function ChatWidgetLoaderClient({ allowPreviewTools }: { allowPreviewTools: boolean }) {
  return <ChatWidget allowPreviewTools={allowPreviewTools} />;
}
