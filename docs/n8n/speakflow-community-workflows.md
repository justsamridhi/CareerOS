# SpeakFlow Community — n8n Automation Workflows

> **Status:** Backend webhook interface implemented in `backend/src/modules/speakflow/community/n8n.service.ts`. Configure `N8N_WEBHOOK_BASE_URL` and `N8N_WEBHOOK_SECRET` in `backend/.env` to enable delivery. Core real-time features (matching, messaging, voice notes, LiveKit rooms) work independently without n8n.

## Security Contract

Every outbound webhook request includes:
- `X-CareerOS-Event-Id`: Unique idempotency key (deduplicate in n8n before sending notifications).
- `X-CareerOS-Signature`: Lowercase hex `HMAC-SHA256(rawBody, N8N_WEBHOOK_SECRET)`.
- Body JSON: `{ eventId, eventType, occurredAt, payload }`.
- **Privacy rule:** Payloads never include private message text, raw audio, passwords, or API keys.

## Required Workflows

1. **Connection Notifications** — Webhook path: `/connection-requested`, `/connection-accepted`
   - Verify HMAC signature and deduplicate by `eventId`.
   - Respect `notificationsOptIn` before sending an email or push notification.
2. **Practice Reminders** — Webhook path: `/practice-reminder`
   - Triggered for opted-in users with scheduled partner practice slots.
   - Use n8n `Wait` node until 15 minutes before `scheduledAt`.
3. **Scheduled Room Reminders** — Webhook path: `/room-scheduled-reminder`
   - Wait until 10 minutes before room start.
   - Re-check room status via authenticated backend callback before notifying so cancelled rooms do not send reminders.
4. **Weekly Practice Summary** — Webhook path: `/weekly-summary`
   - Summarises conversations completed, voice notes exchanged, rooms attended, and languages practised.
   - **No artificial learning scores.**
5. **Moderation Alerts** — Webhook path: `/moderation-report-created`
   - Notifies authorised moderators about open reports in `community_reports`.
   - Never auto-suspends users from an unverified report.

