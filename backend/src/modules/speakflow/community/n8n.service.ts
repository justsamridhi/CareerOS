import { createHmac, randomUUID } from "node:crypto";
import { env } from "../../../config/env.js";

export type N8nEventType =
  | "connection.requested"
  | "connection.accepted"
  | "practice.reminder"
  | "room.scheduled_reminder"
  | "weekly.summary"
  | "moderation.report_created";

export interface N8nWebhookEnvelope<T extends Record<string, unknown>> {
  eventId: string;
  eventType: N8nEventType;
  occurredAt: string;
  payload: T;
}

export function isN8nConfigured(): boolean {
  return Boolean(env.N8N_WEBHOOK_BASE_URL && env.N8N_WEBHOOK_SECRET);
}

/**
 * Signs a serialized webhook body with HMAC-SHA256 for authenticity verification in n8n.
 */
export function signN8nPayload(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

/**
 * Dispatches an authenticated, idempotent event to n8n with bounded retries.
 * Never throws into real-time request paths and never includes message bodies or API keys.
 */
export async function emitN8nEvent<T extends Record<string, unknown>>(
  eventType: N8nEventType,
  payload: T,
  options?: { idempotencyKey?: string; maxAttempts?: number },
): Promise<{ delivered: boolean; skipped?: boolean; eventId: string }> {
  const eventId = options?.idempotencyKey ?? randomUUID();

  if (!isN8nConfigured()) {
    return { delivered: false, skipped: true, eventId };
  }

  const envelope: N8nWebhookEnvelope<T> = {
    eventId,
    eventType,
    occurredAt: new Date().toISOString(),
    payload,
  };

  const body = JSON.stringify(envelope);
  const signature = signN8nPayload(body, env.N8N_WEBHOOK_SECRET!);
  const endpoint = `${env.N8N_WEBHOOK_BASE_URL!.replace(/\/$/, "")}/${eventType.replace(/\./g, "-")}`;
  const maxAttempts = Math.min(Math.max(options?.maxAttempts ?? 2, 1), 3);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CareerOS-Event-Id": eventId,
          "X-CareerOS-Signature": signature,
        },
        body,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        return { delivered: true, eventId };
      }
      console.warn(
        `[n8n] Event ${eventType} (${eventId}) attempt ${attempt} returned HTTP ${res.status}.`,
      );
    } catch {
      console.warn(`[n8n] Event ${eventType} (${eventId}) attempt ${attempt} failed.`);
    }
  }

  return { delivered: false, eventId };
}

