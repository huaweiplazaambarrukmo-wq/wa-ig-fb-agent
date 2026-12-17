import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Load .env sederhana tanpa dependency eksternal
const envPath = path.join(ROOT, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

export const config = {
  port: Number(process.env.PORT || 8787),
  graphVersion: process.env.GRAPH_VERSION || 'v23.0',
  handoffTtlHours: Number(process.env.HANDOFF_TTL_HOURS || 12),
  verifyToken: process.env.WEBHOOK_VERIFY_TOKEN || 'opendesk-verify-token',
  appSecret: process.env.META_APP_SECRET || '',
  llm: {
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    apiKey: process.env.LLM_API_KEY || '',
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
  },
  whatsapp: {
    token: process.env.WA_ACCESS_TOKEN || '',
    phoneNumberId: process.env.WA_PHONE_NUMBER_ID || '',
  },
  messenger: {
    token: process.env.FB_PAGE_TOKEN || '',
    pageId: process.env.FB_PAGE_ID || '',
  },
  instagram: {
    token: process.env.IG_ACCESS_TOKEN || process.env.FB_PAGE_TOKEN || '',
    accountId: process.env.IG_ACCOUNT_ID || '',
  },
};

export const graphUrl = (pathname) => `https://graph.facebook.com/${config.graphVersion}/${pathname.replace(/^\//, '')}`;
