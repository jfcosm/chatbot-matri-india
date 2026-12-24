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

function extractErrorInfo(err) {
  const status = typeof err?.status === 'number' ? err.status : null;
  let detail = typeof err?.message === 'string' ? err.message : '';
  let apiStatus = '';

  // @google/genai a veces embebe el JSON de error dentro de err.message
  if (detail.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(detail);
      if (parsed?.error?.message) detail = parsed.error.message;
      if (parsed?.error?.status) apiStatus = parsed.error.status;
    } catch {
      // keep original message
    }
  }

  return { status, apiStatus, detail, code: err?.code || '' };
}

function formatFriendlyError(err) {
  const { status, apiStatus, detail, code } = extractErrorInfo(err);
  const lower = `${detail} ${apiStatus}`.toLowerCase();

  if (code === 'DOC_NOT_FOUND') {
    return 'No se encontró el documento maestro del viaje en el servidor (DOC_NOT_FOUND).';
  }
  if (code === 'EMPTY_RESPONSE') {
    return `Gemini no devolvió texto (${err?.model || 'modelo'} · ${err?.reason || 'vacío'}). Intenta preguntar de nuevo.`;
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    status === 401
  ) {
    return 'La clave GEMINI_API_KEY en Vercel no es válida. Revísala en Google AI Studio y vuelve a guardarla (sin espacios).';
  }
  if (status === 403 || lower.includes('permission_denied')) {
    return 'La clave GEMINI_API_KEY no tiene permisos para usar este modelo (HTTP 403).';
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return 'Gemini alcanzó el límite temporal de cuota/consultas (HTTP 429). Espera unos segundos e intenta de nuevo.';
  }
  if (status === 404 || lower.includes('not_found')) {
    return 'El modelo configurado de Gemini no está disponible para esta clave (HTTP 404).';
  }
  if (status === 503 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return 'Los servidores de Gemini están temporalmente sobrecargados (HTTP 503). Intenta de nuevo en unos segundos.';
  }

  const tag = [status ? `HTTP ${status}` : '', apiStatus || code].filter(Boolean).join(' · ');
  return tag
    ? `Ocurrió un problema al consultar a Gemini (${tag}). Intenta de nuevo en unos segundos.`
    : 'Ocurrió un problema al consultar a Gemini. Intenta de nuevo en unos segundos.';
}

let cachedWorkingModel = null;

function parseGeminiVersion(modelId) {
  const m = modelId.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  return Number(m[1]) * 100 + Number(m[2] || 0);
}

function scoreDiscoveredModel(modelId) {
  const lower = modelId.toLowerCase();
  let score = parseGeminiVersion(lower) * 10;
  if (lower.includes('flash')) score += 500;
  if (!lower.includes('lite')) score += 40;
  if (!lower.includes('preview') && !lower.includes('exp')) score += 20;
  if (lower.includes('latest')) score += 15;
  return score;
}

async function discoverActiveModels(ai) {
  const EXCLUDE = /(embedding|imagen|veo|tts|audio|image|robotics|computer-use|deep-research|aqa|live|transcribe|vision|lyria|gemma|bison|gecko|learnlm|customtools)/i;
  const found = [];

  try {
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    for await (const m of pager) {
      const rawName = typeof m?.name === 'string' ? m.name : '';
      const id = rawName.replace(/^models\//, '');
      if (!id.toLowerCase().startsWith('gemini-')) continue;
      if (EXCLUDE.test(id)) continue;
      if (Array.isArray(m.supportedActions) && !m.supportedActions.includes('generateContent')) {
        continue;
      }
      found.push(id);
      if (found.length >= 25) break;
    }
  } catch (err) {
    console.error('[api/chat] models.list() failed:', err?.status, err?.message || err);
    return [];
  }

  found.sort((a, b) => scoreDiscoveredModel(b) - scoreDiscoveredModel(a));
  return found.slice(0, 3);
}

function extractChunkText(chunk) {
  try {
    if (typeof chunk?.text === 'string' && chunk.text.length > 0) {
      return chunk.text;
    }
  } catch {
    // fallback to manual parts scan
  }
  const parts = chunk?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  let out = '';
  for (const p of parts) {
    if (typeof p?.text === 'string' && !p.thought) {
      out += p.text;
    }
  }
  return out;
}

async function tryModelStream({ ai, model, contents, systemInstruction, res }) {
  let emittedAny = false;
  let lastFinishReason = '';
  let blockReason = '';

  try {
    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.2
      }
    });

    for await (const chunk of stream) {
      if (chunk?.promptFeedback?.blockReason) {
        blockReason = chunk.promptFeedback.blockReason;
      }
      const fr = chunk?.candidates?.[0]?.finishReason;
      if (fr) lastFinishReason = fr;

      const text = extractChunkText(chunk);
      if (text) {
        emittedAny = true;
        writeSse(res, { text, mode: 'gemini', model });
      }
    }

    if (emittedAny) {
      cachedWorkingModel = model;
      return { ok: true, model };
    }

    // Respaldo no-streaming si el stream terminó sin chunks de texto
    const single = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.2
      }
    });
    const singleText = extractChunkText(single);
    if (singleText) {
      writeSse(res, { text: singleText, mode: 'gemini', model });
      cachedWorkingModel = model;
      return { ok: true, model };
    }

    const reason =
      single?.promptFeedback?.blockReason ||
      single?.candidates?.[0]?.finishReason ||
      blockReason ||
      lastFinishReason ||
      'sin contenido';
    const emptyErr = new Error(`Respuesta vacía desde ${model} (${reason})`);
    emptyErr.code = 'EMPTY_RESPONSE';
    emptyErr.model = model;
    emptyErr.reason = reason;
    return { ok: false, err: emptyErr, retryable: true };
  } catch (err) {
    const { status, apiStatus } = extractErrorInfo(err);
    const retryable =
      !emittedAny &&
      (status === 404 || status === 503 || apiStatus === 'NOT_FOUND' || apiStatus === 'UNAVAILABLE');
    console.error(`[api/chat] Error with model ${model}:`, status, apiStatus, err?.message || err);
    return { ok: false, err, retryable };
  }
}

async function streamWithFallback({ ai, primaryModel, contents, systemInstruction, res }) {
  const initialCandidates = Array.from(
    new Set([cachedWorkingModel, primaryModel, 'gemini-flash-latest'].filter(Boolean))
  );

  const tried = new Set();
  let lastErr;

  for (const model of initialCandidates) {
    tried.add(model);
    const result = await tryModelStream({ ai, model, contents, systemInstruction, res });
    if (result.ok) return result.model;
    lastErr = result.err;
    if (!result.retryable) throw result.err;
  }

  // Consultar una sola vez los modelos habilitados para esta API key
  const discovered = await discoverActiveModels(ai);
  for (const model of discovered) {
    if (tried.has(model)) continue;
    tried.add(model);
    const result = await tryModelStream({ ai, model, contents, systemInstruction, res });
    if (result.ok) return result.model;
    lastErr = result.err;
    if (!result.retryable) throw result.err;
  }

  throw lastErr;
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
  const primaryModel = (process.env.GEMINI_MODEL || 'gemini-flash-latest').trim();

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
    const systemInstruction = buildSystemInstruction(traveler);
    const ai = new GoogleGenAI({ apiKey });
    const contents = [...history, { role: 'user', parts: [{ text: message }] }];

    const usedModel = await streamWithFallback({ ai, primaryModel, contents, systemInstruction, res });

    writeSse(res, { done: true, mode: 'gemini', model: usedModel });
    res.end();
  } catch (err) {
    console.error('[api/chat] Final Gemini error:', err?.status, err?.code, err?.message || err);
    writeSse(res, { error: formatFriendlyError(err) });
    res.end();
  }
}
