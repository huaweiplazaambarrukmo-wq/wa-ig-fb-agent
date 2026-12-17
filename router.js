import { appendTurn, sessionKey, isHandoff, setHandoff } from './store.js';
import { generateReply, isEscalation, loadBusiness } from './agent.js';
import { sendMessage } from './channels.js';
import { config } from './config.js';

const MAX_CONCURRENT = 5;
let running = 0;
const queue = [];

function enqueue(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    drain();
  });
}

function drain() {
  while (running < MAX_CONCURRENT && queue.length) {
    const { task, resolve, reject } = queue.shift();
    running++;
    task()
      .then(resolve, reject)
      .finally(() => {
        running--;
        drain();
      });
  }
}

const CRM_URL = process.env.CRM_URL || 'http://localhost:8788';

/** Catat percakapan WhatsApp ke CRM (best effort, tidak mengganggu alur balasan) */
async function recordToCrm(ev, reply) {
  if (ev.platform !== 'whatsapp' || !/^\d{8,15}$/.test(String(ev.userId || ''))) return;
  const post = (direction, text) =>
    fetch(`${CRM_URL}/api/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: ev.userId, name: ev.userName || null, text, direction }),
      signal: AbortSignal.timeout(5000),
    });
  try {
    await post('customer', ev.text);
    if (reply) await post('admin', reply);
  } catch (err) {
    console.error('[crm] gagal mencatat percakapan:', err.message);
  }
}

/** Proses satu event masuk end-to-end: LLM -> simpan riwayat -> balas */
export async function handleEvent(ev) {
  return enqueue(async () => {
    const key = sessionKey(ev.platform, ev.userId);

    // Setelah eskalasi, percakapan dipegang admin manusia — bot tidak ikut membalas
    if (isHandoff(key)) {
      console.log(`[${ev.platform}] ${ev.userId}: mode handoff aktif, bot diam`);
      await recordToCrm(ev, null);
      return null;
    }

    try {
      const reply = await generateReply(ev);
      if (isEscalation(ev.text, loadBusiness())) {
        setHandoff(key, config.handoffTtlHours * 3600 * 1000);
      }
      appendTurn(key, ev.text, reply);
      await sendMessage(ev.platform, ev.userId, reply);
      await recordToCrm(ev, reply);
      console.log(`[${ev.platform}] ${ev.userId}: "${ev.text.slice(0, 60)}" -> "${reply.slice(0, 60)}"`);
      return reply;
    } catch (err) {
      console.error(`[${ev.platform}] gagal memproses pesan dari ${ev.userId}:`, err.message);
      await recordToCrm(ev, null);
      // Jangan biarkan pelanggan tanpa jawaban kalau pengiriman gagal karena error sementara
      try {
        await sendMessage(ev.platform, ev.userId, 'Maaf, sistem kami sedang gangguan. Coba lagi sebentar ya.');
      } catch { /* abaikan */ }
      throw err;
    }
  });
}
