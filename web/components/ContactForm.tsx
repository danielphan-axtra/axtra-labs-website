"use client";

import { FormEvent, useState } from "react";

const MESSAGE_LIMIT = 4000;
const MESSAGE_COUNT_AFTER = 3500;

type Status = "idle" | "sending" | "sent" | "error";

export default function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [messageLength, setMessageLength] = useState(0);
  const showCount = messageLength > MESSAGE_COUNT_AFTER;

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status === "sending") return;
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const data = new FormData(form);
    const message = String(data.get("message") ?? "");
    if (message.length > MESSAGE_LIMIT) {
      setStatus("error");
      setError(`Message must be ${MESSAGE_LIMIT} characters or fewer.`);
      return;
    }

    setStatus("sending");
    setError(null);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: String(data.get("firstName") ?? ""),
          lastName: String(data.get("lastName") ?? ""),
          email: String(data.get("email") ?? ""),
          company: String(data.get("company") ?? ""),
          topic: String(data.get("interest") ?? ""),
          message,
          page: window.location.pathname,
          website: String(data.get("website") ?? ""),
        }),
      });
      const payload = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !payload?.ok) {
        setStatus("error");
        setError(payload?.error || "The message could not be sent.");
        return;
      }
      setStatus("sent");
      form.reset();
    } catch {
      setStatus("error");
      setError("The message could not be sent.");
    }
  };

  if (status === "sent") {
    return (
      <div className="contact-form-wrap reveal in-view" role="status">
        <h2>Thanks, we got your message</h2>
        <p className="form-lead">Our team will review it and get in touch.</p>
        <button
          type="button"
          className="btn btn-submit"
          onClick={() => {
            setMessageLength(0);
            setStatus("idle");
          }}
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <div className="contact-form-wrap reveal">
      <h2>Send us a message</h2>
      <p className="form-lead">
        Tell us about your project — an engineer will respond within one business day.
      </p>
      <form className="contact-form" onSubmit={onSubmit} noValidate={false} aria-busy={status === "sending"}>
        <div className="contact-hp" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input type="text" id="website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        <div className="form-row">
          <div>
            <label htmlFor="firstName">First name</label>
            <input type="text" id="firstName" name="firstName" required maxLength={80} autoComplete="given-name" />
          </div>
          <div>
            <label htmlFor="lastName">Last name</label>
            <input type="text" id="lastName" name="lastName" required maxLength={80} autoComplete="family-name" />
          </div>
        </div>
        <div>
          <label htmlFor="email">Work email</label>
          <input type="email" id="email" name="email" required maxLength={120} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="company">Company</label>
          <input type="text" id="company" name="company" maxLength={120} autoComplete="organization" />
        </div>
        <div>
          <label htmlFor="interest">How can we help?</label>
          <select id="interest" name="interest" defaultValue="">
            <option value="">Select a topic</option>
            <option>AI Services</option>
            <option>Data &amp; BI</option>
            <option>Embedded / Robotics</option>
            <option>DevOps / MLOps</option>
            <option>Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="message">Message</label>
          <textarea
            id="message"
            name="message"
            required
            maxLength={MESSAGE_LIMIT}
            placeholder="Briefly describe your project or question"
            aria-describedby={showCount ? "message-limit" : undefined}
            onChange={(e) => setMessageLength(e.target.value.length)}
          />
          {showCount ? (
            <p id="message-limit" className="form-limit" aria-live="polite">
              {MESSAGE_LIMIT - messageLength} characters remaining
            </p>
          ) : null}
        </div>
        {status === "error" ? (
          <p className="form-error" role="alert">
            {error}{" "}
            <a href="mailto:contact@axtralabs.com">contact@axtralabs.com</a>
          </p>
        ) : null}
        {status === "sending" ? (
          <p className="form-sending" role="status">
            Sending your message…
          </p>
        ) : null}
        <button type="submit" className="btn btn-submit" disabled={status === "sending"}>
          {status === "sending" ? "Sending…" : "Send message"}
        </button>
      </form>
    </div>
  );
}
