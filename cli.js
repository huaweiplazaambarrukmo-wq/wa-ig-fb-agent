import readline from 'node:readline';
import { handleEvent } from './router.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log('CLI simulator — ketik pesan lalu Enter. Ctrl+C untuk keluar.');

rl.on('line', async (line) => {
  const text = line.trim();
  if (!text) return;
  try {
    const reply = await handleEvent({ platform: 'simulator', userId: 'cli-1', text, userName: '', messageId: `cli-${Date.now()}` });
    console.log(`\nBOT: ${reply}\n`);
  } catch (err) {
    console.error('Error:', err.message);
  }
});
