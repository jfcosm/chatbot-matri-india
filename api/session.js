import { getSession, sendJson } from '../server/auth.js';
import { getOfflineMasterDocument, QUICK_CARDS } from '../server/knowledge.js';
import { listPrivateDocs } from './doc.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' }, { Allow: 'GET' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 200, { authenticated: false });
  }

  return sendJson(res, 200, {
    authenticated: true,
    traveler: session.traveler,
    quickCards: {
      ...QUICK_CARDS,
      documents: listPrivateDocs(),
      offlineDoc: getOfflineMasterDocument()
    },
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
  });
}
