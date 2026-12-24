import {
  buildSessionCookie,
  checkRateLimit,
  clearFailedAttempts,
  createSessionToken,
  getClientIp,
  readJsonBody,
  recordFailedAttempt,
  sendJson,
  verifyPin
} from '../server/auth.js';
import { getOfflineMasterDocument, QUICK_CARDS } from '../server/knowledge.js';
import { listPrivateDocs } from './doc.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' }, { Allow: 'POST' });
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSec / 60);
    return sendJson(
      res,
      429,
      {
        error: `Demasiados intentos fallidos. Espera ${mins} minuto${mins === 1 ? '' : 's'} e intenta de nuevo.`
      },
      { 'Retry-After': String(limit.retryAfterSec) }
    );
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
  const result = verifyPin(pin);

  if (result.misconfigured) {
    return sendJson(res, 503, {
      error: 'Falta configurar la variable de entorno APP_PIN (6 dígitos) en el servidor.'
    });
  }

  if (!result.ok) {
    const remaining = recordFailedAttempt(ip);
    const suffix =
      remaining <= 3 && remaining > 0
        ? ` Te quedan ${remaining} intento${remaining === 1 ? '' : 's'}.`
        : '';
    return sendJson(res, 401, {
      error: `PIN incorrecto. Verifica los 6 dígitos e intenta de nuevo.${suffix}`
    });
  }

  clearFailedAttempts(ip);
  const allowedTravelers = new Set(['francisco', 'mariapia', 'claudio', 'rocio', 'todos']);
  const traveler = allowedTravelers.has(body?.traveler) ? body.traveler : 'todos';
  const token = createSessionToken(traveler);
  const cookie = buildSessionCookie(req, token);

  return sendJson(
    res,
    200,
    {
      ok: true,
      traveler,
      quickCards: {
        ...QUICK_CARDS,
        documents: listPrivateDocs(),
        offlineDoc: getOfflineMasterDocument()
      },
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
    },
    { 'Set-Cookie': cookie }
  );
}
