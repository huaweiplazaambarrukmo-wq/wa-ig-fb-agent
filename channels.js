import { config, graphUrl } from './config.js';

// ---------- DEDUPE (Meta sering mengirim ulang event yang sama) ----------
const seenIds = new Set();
function isDuplicate(id) {
  if (!id) return false;
  if (seenIds.has(id)) return true;
  seenIds.add(id);
  if (seenIds.size > 5000) seenIds.delete(seenIds.values().next().value);
  return false;
}

// ---------- PARSING WEBHOOK ----------
export function parseWebhook(body) {
  const events = [];
  if (!body || typeof body !== 'object') return events;

  if (body.object === 'whatsapp_business_account') {
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value ?? {};
        if (change.field === 'messages') {
          const names = new Map((value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name ?? '']));
          for (const msg of value.messages ?? []) {
            if (isDuplicate(msg.id)) continue;
            const text =
              msg.text?.body ??
              msg.button?.text ??
              msg.interactive?.button_reply?.title ??
              msg.interactive?.list_reply?.title ??
              null;
            if (!text) continue; // media / sticker / reaction belum ditangani
            events.push({
              platform: 'whatsapp',
              userId: msg.from,
              userName: names.get(msg.from) ?? '',
              messageId: msg.id,
              text: text.trim(),
            });
          }
        }
      }
    }
    return events;
  }

  if (body.object === 'page' || body.object === 'instagram') {
    const platform = body.object === 'instagram' ? 'instagram' : 'messenger';
    for (const entry of body.entry ?? []) {
      // Messenger & IG lama: entry.messaging[]
      for (const m of entry.messaging ?? []) {
        const text = m.message?.text;
        if (!text || m.message?.is_echo) continue;
        if (isDuplicate(m.message?.mid)) continue;
        events.push({ platform, userId: m.sender?.id, userName: '', messageId: m.message?.mid, text: text.trim() });
      }
      // IG baru: entry.changes[] field=messages
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages') continue;
        const v = change.value ?? {};
        const text = v.message?.text;
        if (!text) continue;
        if (isDuplicate(v.message?.mid)) continue;
        events.push({ platform, userId: v.sender?.id, userName: '', messageId: v.message?.mid, text: text.trim() });
      }
    }
  }
  return events;
}

// ---------- PENGIRIMAN PESAN ----------
async function postGraph(pathname, token, payload) {
  const res = await fetch(graphUrl(pathname), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Graph API ${pathname} gagal (${res.status}): ${JSON.stringify(data)}`);
  return data;
}

export async function sendMessage(platform, userId, text) {
  if (platform === 'simulator') return; // dijawab langsung oleh endpoint simulator

  if (platform === 'whatsapp') {
    return postGraph(`${config.whatsapp.phoneNumberId}/messages`, config.whatsapp.token, {
      messaging_product: 'whatsapp',
      to: userId,
      type: 'text',
      text: { body: text, preview_url: false },
    });
  }

  if (platform === 'messenger') {
    return postGraph(`${config.messenger.pageId}/messages`, config.messenger.token, {
      recipient: { id: userId },
      messaging_type: 'RESPONSE',
      message: { text },
    });
  }

  if (platform === 'instagram') {
    return postGraph(`${config.instagram.accountId}/messages`, config.instagram.token, {
      recipient: { id: userId },
      messaging_type: 'RESPONSE',
      message: { text },
    });
  }

  throw new Error(`Platform tidak dikenal: ${platform}`);
}
