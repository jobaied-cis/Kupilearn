# Zapier integration

Zapier connects Kupi to school tools (Google Sheets marks, Google Classroom,
email, Slack/WhatsApp Business) through Kupi's signed automation webhook.

## Zap: "New row in the class marks sheet → prepare a Kupi revision session"

1. **Trigger** — Google Sheets › *New Spreadsheet Row* (columns: `classLevel`, `topic`).
2. **Action** — Code by Zapier › *Run JavaScript* (sign the event):

   ```js
   const crypto = require('crypto');
   const body = JSON.stringify({ event: 'learning_session.prepare', classLevel: Number(inputData.classLevel), topic: inputData.topic, source: 'zapier' });
   const signature = 'sha256=' + crypto.createHmac('sha256', inputData.secret).update(body).digest('hex');
   output = [{ body, signature }];
   ```
   Input data: `classLevel`, `topic`, and `secret` (your `KUPI_WEBHOOK_SECRET`, stored as a Zapier secret).
3. **Action** — Webhooks by Zapier › *Custom Request*
   - Method `POST`, URL `https://<your-kupi-domain>/api/webhooks/automation`
   - Data: `{{body}}` (pass-through), Headers: `content-type: application/json`, `x-kupi-signature: {{signature}}`
4. **Action** (optional) — Gmail / Slack › send the returned `topic.path` and exercise title to the teacher.

## Zap: "Every Friday → weekly analytics digest"

Schedule by Zapier (weekly) → Code (sign `{"event":"analytics.snapshot","source":"zapier"}`) →
Webhooks *Custom Request* → Google Sheets *Create Row* with `snapshot.totals` and the alert count.

The endpoint rejects unsigned or wrongly signed requests (401) and validates every
event with Zod (`src/app/api/webhooks/automation/route.ts`).
