import ChatWidgetClient from "./ChatWidgetLoaderClient";

/** Preview and local builds may compare designs. Production always uses A. */
export default function ChatWidgetLoader() {
  const allowPreviewTools = process.env.VERCEL_ENV !== "production";
  return <ChatWidgetClient allowPreviewTools={allowPreviewTools} />;
}
