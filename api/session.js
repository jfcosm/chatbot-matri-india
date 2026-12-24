import { isAuthenticated, sendJson } from '../server/auth.js';
import { QUICK_CARDS } from '../server/knowledge.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' }, { Allow: 'GET' });
  }

  if (!isAuthenticated(req)) {
    return sendJson(res, 200, { authenticated: false });
  }

  return sendJson(res, 200, {
    authenticated: true,
    quickCards: QUICK_CARDS,
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
  });
}
