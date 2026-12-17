import { config } from './config.js';
import { readRawBody, sendJson, verifySignature } from './http-util.js';
import { parseWebhook } from './channels.js';
import { handleEvent } from './router.js';

/** GET /webhook — verifikasi webhook oleh Meta */
export function handleWebhookGet(url, res) {
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === config.verifyToken) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end(challenge ?? '');
    return;
  }
  res.writeHead(403, { 'content-type': 'text/plain' });
  res.end('Verification failed');
}

/** POST /webhook — terima event dari WhatsApp / Messenger / Instagram */
export async function handleWebhookPost(req, res) {
  const rawBody = await readRawBody(req);

  if (!verifySignature(rawBody, req.headers['x-hub-signature-256'], config.appSecret)) {
    sendJson(res, 401, { error: 'invalid signature' });
    return;
  }

  let body;
  try {
    body = JSON.parse(rawBody.toString('utf8'));
  } catch {
    sendJson(res, 400, { error: 'invalid json' });
    return;
  }

  // Meta mengharuskan balasan cepat (200) — proses async, jangan ditunggu
  sendJson(res, 200, { received: true });

  const events = parseWebhook(body);
  for (const ev of events) {
    handleEvent(ev).catch((err) => console.error(`[${ev.platform}] error:`, err.message));
  }
}
