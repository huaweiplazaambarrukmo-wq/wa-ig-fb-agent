import { createHmac, timingSafeEqual } from 'node:crypto';

export function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

/** Verifikasi X-Hub-Signature-256 dari Meta */
export function verifySignature(rawBody, headerValue, appSecret) {
  if (!appSecret) return true; // belum dikonfigurasi -> lewati (hanya untuk development)
  if (!headerValue || !headerValue.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  const received = Buffer.from(headerValue.slice('sha256='.length), 'hex');
  if (received.length !== expected.length) return false;
  return timingSafeEqual(expected, received);
}
