import "server-only";
import { deliverLead, isLeadConfigured, isLeadMock, LEAD_FAILURE, LEAD_SUCCESS, parseLeadBody } from "@/lib/chat/lead";
import { clientKey, takeRateLimit } from "@/lib/chat/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const limited = takeRateLimit(`lead:${clientKey(req)}`);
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

  const parsed = parseLeadBody(body);
  if (!parsed.ok) return Response.json({ ok: false, error: parsed.error }, { status: 400 });

  if (!isLeadConfigured()) {
    return Response.json({ ok: false, message: LEAD_FAILURE }, { status: 503 });
  }

  const delivered = await deliverLead(parsed.lead);
  if (!delivered.ok) {
    return Response.json({ ok: false, message: LEAD_FAILURE }, { status: 502 });
  }

  return Response.json({ ok: true, mock: isLeadMock(), message: LEAD_SUCCESS });
}
