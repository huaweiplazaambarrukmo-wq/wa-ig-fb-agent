import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';
import { readRawBody, sendJson } from './http-util.js';
import { handleWebhookGet, handleWebhookPost } from './webhook.js';
import { handleEvent } from './router.js';
import { getHistory, sessionKey } from './store.js';

const PAGE = readFileSync(path.join(ROOT, 'index.html'), 'utf8');

async function handleSimulate(req, res) {
  let body;
  try {
    body = JSON.parse((await readRawBody(req)).toString('utf8'));
  } catch {
    sendJson(res, 400, { error: 'invalid json' });
    return;
  }
  const platform = body.platform || 'simulator';
  const userId = body.userId || 'web-1';
  const text = (body.text || '').trim();
  if (!text) {
    sendJson(res, 400, { error: 'text wajib diisi' });
    return;
  }
  const reply = await handleEvent({ platform, userId, text, userName: '', messageId: `sim-${Date.now()}` });
  sendJson(res, 200, { reply: reply ?? '(tidak dibalas — percakapan sudah dialihkan ke admin)' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/webhook' && req.method === 'GET') return handleWebhookGet(url, res);
    if (url.pathname === '/webhook' && req.method === 'POST') return await handleWebhookPost(req, res);
    if (url.pathname === '/api/simulate' && req.method === 'POST') return await handleSimulate(req, res);
    if (url.pathname === '/api/history' && req.method === 'GET') {
      return sendJson(res, 200, getHistory(sessionKey(url.searchParams.get('platform') || 'simulator', url.searchParams.get('userId') || 'web-1')));
    }
    if (url.pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        llm: Boolean(config.llm.apiKey),
        whatsapp: Boolean(config.whatsapp.token),
        messenger: Boolean(config.messenger.token),
        instagram: Boolean(config.instagram.token),
      });
    }
    if (url.pathname === '/' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(PAGE);
    }
    sendJson(res, 404, { error: 'not found' });
  } catch (err) {
    console.error('Request error:', err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message });
    else res.end();
  }
});

server.listen(config.port, '0.0.0.0', () => {
  console.log(`Server jalan di http://localhost:${config.port}`);
  console.log(`- Simulator : http://localhost:${config.port}/`);
  console.log(`- Webhook   : http://localhost:${config.port}/webhook`);
  console.log(`- Health    : http://localhost:${config.port}/healthz`);
});
