import type { Metadata } from "next";
import { metaFor } from "@/lib/seo";
import HtmlPage from "@/components/HtmlPage";
import "@/styles/tech-icons.css";
import "@/styles/pages/cyber-security.css";

export const metadata: Metadata = metaFor("cyber-security");

export default function Page() {
  return (
    <>
      <HtmlPage slug="cyber-security" />
    </>
  );
}
