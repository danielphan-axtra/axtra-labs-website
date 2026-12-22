import "server-only";
import {
  CONTACT_FAILURE,
  CONTACT_SUCCESS_DETAIL,
  CONTACT_SUCCESS_TITLE,
  deliverContact,
  parseContactBody,
} from "@/lib/contact-form";
import { isMailConfigured, isMailMock } from "@/lib/smtp";
import { clientKey, takeRateLimit } from "@/lib/chat/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const limited = takeRateLimit(`contact:${clientKey(req)}`);
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "Too many requests. Please email contact@axtralabs.com." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = parseContactBody(body);
  if (!parsed.ok) return Response.json({ ok: false, error: parsed.error }, { status: 400 });

  if (!isMailConfigured()) {
    return Response.json({ ok: false, error: CONTACT_FAILURE }, { status: 503 });
  }

  const delivered = await deliverContact(parsed.submission);
  if (!delivered.ok) {
    return Response.json({ ok: false, error: CONTACT_FAILURE }, { status: 502 });
  }

  return Response.json({
    ok: true,
    mock: isMailMock(),
    title: CONTACT_SUCCESS_TITLE,
    message: CONTACT_SUCCESS_DETAIL,
  });
}
