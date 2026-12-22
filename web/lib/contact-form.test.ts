import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { POST } from "../app/api/contact/route";
import { clearMockOutbox, getMockOutbox, setSmtpFailureForTests } from "./smtp";
import {
  buildContactMail,
  clearContactDedupe,
  CONTACT_LIMITS,
  deliverContact,
  parseContactBody,
} from "./contact-form";
import { resetRateLimits, takeRateLimit } from "./chat/rate-limit";

const valid = {
  firstName: "Jane",
  lastName: "Doe",
  email: "jane@example.com",
  company: "Northwind",
  topic: "AI Services",
  message: "We need a RAG pilot for support tickets.",
  page: "/contact",
  website: "",
};

afterEach(() => {
  setSmtpFailureForTests(false);
  clearMockOutbox();
  clearContactDedupe();
  resetRateLimits();
  delete process.env.LEAD_MOCK;
  delete process.env.CHAT_MOCK;
  delete process.env.LEAD_SMTP_USER;
  delete process.env.LEAD_SMTP_PASSWORD;
  delete process.env.LEAD_TO_EMAIL;
});

function request(body: unknown, ip = "203.0.113.10") {
  return new Request("http://localhost/api/contact", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

describe("contact form", () => {
  it("accepts a valid submission and builds a plain-text notice", () => {
    const parsed = parseContactBody(valid);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const mail = buildContactMail(parsed.submission, "alerts@axtralabs.com");
    assert.equal(mail.to, "contact@axtralabs.com");
    assert.equal(mail.replyTo, "jane@example.com");
    assert.match(mail.subject, /^Contact form: AI Services Jane Doe$/);
    assert.match(mail.text, /First name: Jane/);
    assert.match(mail.text, /Last name: Doe/);
    assert.match(mail.text, /Work email: jane@example.com/);
    assert.match(mail.text, /Company: Northwind/);
    assert.match(mail.text, /Topic: AI Services/);
    assert.match(mail.text, /We need a RAG pilot/);
    assert.match(mail.text, /Page: \/contact/);
    assert.match(mail.text, /UTC\+7/);
    assert.equal(mail.subject.includes("\n"), false);
  });

  it("uses General enquiry when no topic is selected", () => {
    const parsed = parseContactBody({ ...valid, topic: "" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.submission.topic, "General enquiry");
    assert.match(buildContactMail(parsed.submission, "alerts@axtralabs.com").subject, /^Contact form: General enquiry /);
  });

  it("rejects missing or invalid fields and states the message limit", () => {
    assert.equal(parseContactBody({ ...valid, firstName: "" }).ok, false);
    assert.equal(parseContactBody({ ...valid, email: "not-an-email" }).ok, false);
    const tooLong = parseContactBody({ ...valid, message: "a".repeat(CONTACT_LIMITS.message + 1) });
    assert.equal(tooLong.ok, false);
    if (tooLong.ok) return;
    assert.match(tooLong.error, /4000 characters or fewer/);
  });

  it("rejects header injection and ignores a recipient supplied by the request", () => {
    const injected = parseContactBody({
      ...valid,
      firstName: "Jane\nBcc: attacker@example.com",
      to: "attacker@example.com",
    });
    assert.equal(injected.ok, false);
    const parsed = parseContactBody({ ...valid, to: "attacker@example.com" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    process.env.LEAD_TO_EMAIL = "sales@axtralabs.com";
    const mail = buildContactMail(parsed.submission, "alerts@axtralabs.com");
    assert.equal(mail.to, "sales@axtralabs.com");
  });

  it("does not deliver a honeypot submission", async () => {
    process.env.LEAD_MOCK = "1";
    const res = await POST(request({ ...valid, website: "https://spam.example" }));
    assert.equal(res.status, 400);
    assert.equal(getMockOutbox().length, 0);
  });

  it("rate-limits contact separately from chat", async () => {
    process.env.LEAD_MOCK = "1";
    for (let i = 0; i < 20; i += 1) {
      const res = await POST(request({ ...valid, message: `Message ${i}` }, "203.0.113.20"));
      assert.equal(res.status, 200);
    }
    const blocked = await POST(request({ ...valid, message: "One more" }, "203.0.113.20"));
    assert.equal(blocked.status, 429);
    assert.equal(takeRateLimit("203.0.113.20").ok, true);
  });

  it("dedupes an identical submission for 10 minutes", async () => {
    process.env.LEAD_MOCK = "1";
    clearMockOutbox();
    const parsed = parseContactBody(valid);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const first = await deliverContact(parsed.submission);
    const second = await deliverContact(parsed.submission);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (second.ok) assert.equal(second.duplicate, true);
    assert.equal(getMockOutbox().length, 1);
  });

  it("does not report success when SMTP fails", async () => {
    process.env.LEAD_MOCK = "1";
    setSmtpFailureForTests(true);
    const res = await POST(request(valid, "203.0.113.30"));
    assert.equal(res.status, 502);
    const body = (await res.json()) as { ok?: boolean };
    assert.equal(body.ok, false);
    assert.equal(getMockOutbox().length, 0);
  });

  it("fails closed when SMTP is not configured", async () => {
    const res = await POST(request(valid, "203.0.113.40"));
    assert.equal(res.status, 503);
    const body = (await res.json()) as { ok?: boolean; error?: string };
    assert.equal(body.ok, false);
    assert.match(body.error ?? "", /could not be sent/);
  });

  it("delivers a vendor pitch and does not email the visitor", async () => {
    process.env.LEAD_MOCK = "1";
    const res = await POST(
      request({
        ...valid,
        email: "vendor@example.com",
        message: "We sell SEO services to agencies and would like to partner.",
      }),
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok?: boolean; title?: string };
    assert.equal(body.ok, true);
    assert.equal(body.title, "Thanks, we got your message");
    assert.equal(getMockOutbox().length, 1);
    assert.equal(getMockOutbox()[0]?.to, "contact@axtralabs.com");
    assert.equal(getMockOutbox()[0]?.replyTo, "vendor@example.com");
    assert.notEqual(getMockOutbox()[0]?.to, "vendor@example.com");
  });
});
