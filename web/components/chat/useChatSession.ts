"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { visitorMessageHasLeadContact } from "@/lib/chat/contact";

export type Role = "user" | "assistant";
export type Msg = { id: string; role: Role; content: string };

export function useChatSession() {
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
  const stickToBottom = useRef(true);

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
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--chat-kb", `${inset}px`);
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      document.documentElement.style.removeProperty("--chat-kb");
    };
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !stickToBottom.current) return;
    list.scrollTo({ top: list.scrollHeight });
  }, [messages, busy]);

  function onLogScroll() {
    const list = listRef.current;
    if (!list) return;
    stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
  }

  function close() {
    setOpen(false);
    launcherRef.current?.focus();
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    setError(null);
    setInput("");
    stickToBottom.current = true;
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
        if (!snapshot) continue;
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

  return {
    open,
    setOpen,
    close,
    available,
    mock,
    input,
    setInput,
    busy,
    error,
    messages,
    launcherRef,
    closeRef,
    inputRef,
    listRef,
    panelRef,
    onLogScroll,
    send,
    onSubmit,
    onInputKey,
  };
}

export type ChatSession = ReturnType<typeof useChatSession>;
