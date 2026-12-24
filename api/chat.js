import { GoogleGenAI } from '@google/genai';
import { getSession, readJsonBody, sendJson } from '../server/auth.js';
import { buildLocalFallbackAnswer, buildSystemInstruction } from '../server/knowledge.js';

const MAX_MESSAGE_LEN = 1500;
const MAX_HISTORY_TURNS = 12;

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const cleaned = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'model' ? 'model' : item.role === 'user' ? 'user' : null;
    const text = typeof item.text === 'string' ? item.text.trim().slice(0, 4000) : '';
    if (role && text) {
      cleaned.push({ role, parts: [{ text }] });
    }
  }
  return cleaned;
}

function writeSse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' }, { Allow: 'POST' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, {
      error: 'Tu sesión expiró o no está autorizada. Ingresa nuevamente el PIN de 6 dígitos.'
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const status = err?.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
    return sendJson(res, status, { error: 'Mensaje inválido o demasiado largo.' });
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return sendJson(res, 400, { error: 'Escribe una consulta sobre el viaje.' });
  }
  if (message.length > MAX_MESSAGE_LEN) {
    return sendJson(res, 400, {
      error: `La consulta es muy larga (máximo ${MAX_MESSAGE_LEN} caracteres).`
    });
  }

  const traveler =
    typeof body?.traveler === 'string' && body.traveler.trim()
      ? body.traveler.trim()
      : session.traveler || 'todos';
  const history = sanitizeHistory(body?.history);
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (!apiKey) {
    const fallback = buildLocalFallbackAnswer(message);
    writeSse(res, { text: fallback, mode: 'local' });
    writeSse(res, { done: true, mode: 'local' });
    return res.end();
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const contents = [...history, { role: 'user', parts: [{ text: message }] }];

    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction: buildSystemInstruction(traveler),
        temperature: 0.2
      }
    });

    for await (const chunk of stream) {
      const text = chunk?.text;
      if (text) {
        writeSse(res, { text, mode: 'gemini' });
      }
    }

    writeSse(res, { done: true, mode: 'gemini' });
    res.end();
  } catch (err) {
    console.error('[api/chat] Gemini error:', err?.message || err);
    const msg =
      err?.status === 429
        ? 'Gemini alcanzó el límite temporal de consultas. Espera unos segundos e intenta de nuevo.'
        : err?.status === 401 || err?.status === 403
          ? 'La clave GEMINI_API_KEY parece inválida o sin permisos. Revísala en las variables de entorno.'
          : 'Ocurrió un problema al consultar a Gemini. Intenta de nuevo en unos segundos.';
    writeSse(res, { error: msg });
    res.end();
  }
}
