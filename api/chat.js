import { GoogleGenAI } from '@google/genai';
import { getSession, readJsonBody, sendJson } from '../server/auth.js';
import {
  buildFollowUpSuggestions,
  buildLocalFallbackAnswer,
  buildSystemInstruction
} from '../server/knowledge.js';
import { formatLiveWeatherForPrompt, getLiveWeatherSnapshot } from './weather.js';

const WEATHER_QUERY_RE =
  /(clima|tiempo|temperatura|temperaturas|pronostico|pronóstico|lluvia|llueve|fr[ií]o|calor|abrigo|chaqueta|paraguas|ropa|empacar|vestir|vestuario|grados|viento|nieve|humedad)/i;

const MAX_MESSAGE_LEN = 1500;
const MAX_HISTORY_TURNS = 12;
const MAX_AUDIO_BASE64_LEN = 1.35 * 1024 * 1024; // ~1 MB de audio crudo
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
  'audio/m4a'
]);

function normalizeAudioPayload(rawAudio) {
  if (!rawAudio || typeof rawAudio !== 'object') return null;
  const rawData = typeof rawAudio.data === 'string' ? rawAudio.data.trim() : '';
  if (!rawData) return null;
  if (rawData.length > MAX_AUDIO_BASE64_LEN) {
    const err = new Error('AUDIO_TOO_LARGE');
    err.code = 'AUDIO_TOO_LARGE';
    throw err;
  }
  const baseMime = String(rawAudio.mimeType || 'audio/mp4')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const mimeType = baseMime === 'audio/m4a' || baseMime === 'audio/x-m4a' ? 'audio/mp4' : baseMime;
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    const err = new Error('UNSUPPORTED_AUDIO');
    err.code = 'UNSUPPORTED_AUDIO';
    throw err;
  }
  return { data: rawData, mimeType };
}

let cachedWorkingModel = null;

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

function extractErrorInfo(err) {
  const status = typeof err?.status === 'number' ? err.status : null;
  let detail = typeof err?.message === 'string' ? err.message : '';
  let apiStatus = '';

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

function parseGeminiVersion(modelId) {
  const m = modelId.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  return Number(m[1]) * 100 + Number(m[2] || 0);
}

function scoreDiscoveredModel(modelId) {
  const lower = modelId.toLowerCase();
  let score = parseGeminiVersion(lower) * 10;
  if (lower.includes('flash') && lower.includes('lite')) {
    score += 700; // 15 RPM / 500 RPD en nivel gratuito
  } else if (lower.includes('flash')) {
    score += 500; // 5 RPM / 20 RPD en nivel gratuito
  }
  if (!lower.includes('preview') && !lower.includes('exp')) score += 20;
  if (lower.includes('latest')) score += 15;
  return score;
}

async function discoverActiveModels(ai) {
  const EXCLUDE =
    /(embedding|imagen|veo|tts|audio|image|robotics|computer-use|deep-research|aqa|live|transcribe|vision|lyria|gemma|bison|gecko|learnlm|customtools|decision|nano|genie|omni|helium|neon|hydrogen|carbon|antigravity)/i;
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
      if (found.length >= 30) break;
    }
  } catch (err) {
    console.error('[api/chat] models.list() failed:', err?.status, err?.message || err);
    return [];
  }

  found.sort((a, b) => scoreDiscoveredModel(b) - scoreDiscoveredModel(a));
  return found.slice(0, 4);
}

function extractResponseText(response) {
  try {
    if (typeof response?.text === 'string' && response.text.trim().length > 0) {
      return response.text;
    }
  } catch {
    // fallback to manual parts scan
  }
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  let out = '';
  for (const p of parts) {
    if (typeof p?.text === 'string' && !p.thought) {
      out += p.text;
    }
  }
  return out;
}

async function tryGenerate({ ai, model, contents, systemInstruction }) {
  try {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.2,
        maxOutputTokens: 1400
      }
    });

    const text = extractResponseText(response).trim();
    if (text) {
      cachedWorkingModel = model;
      return { ok: true, text, model };
    }

    const reason =
      response?.promptFeedback?.blockReason ||
      response?.candidates?.[0]?.finishReason ||
      'sin contenido';
    const emptyErr = new Error(`Respuesta vacía desde ${model} (${reason})`);
    emptyErr.code = 'EMPTY_RESPONSE';
    emptyErr.model = model;
    emptyErr.reason = reason;
    return { ok: false, err: emptyErr, retryable: true };
  } catch (err) {
    const { status, apiStatus } = extractErrorInfo(err);
    const retryable =
      status === 404 ||
      status === 429 ||
      status === 503 ||
      apiStatus === 'NOT_FOUND' ||
      apiStatus === 'RESOURCE_EXHAUSTED' ||
      apiStatus === 'UNAVAILABLE';
    console.error(`[api/chat] Error with model ${model}:`, status, apiStatus, err?.message || err);
    return { ok: false, err, retryable };
  }
}

async function generateWithFallback({ ai, primaryModel, contents, systemInstruction }) {
  const initialCandidates = Array.from(
    new Set(
      [
        cachedWorkingModel,
        primaryModel,
        'gemini-flash-lite-latest',
        'gemini-flash-latest'
      ].filter(Boolean)
    )
  );

  const tried = new Set();
  let lastErr;

  for (const model of initialCandidates) {
    tried.add(model);
    const result = await tryGenerate({ ai, model, contents, systemInstruction });
    if (result.ok) return result;
    lastErr = result.err;
    if (!result.retryable) throw result.err;
  }

  const discovered = await discoverActiveModels(ai);
  for (const model of discovered) {
    if (tried.has(model)) continue;
    tried.add(model);
    const result = await tryGenerate({ ai, model, contents, systemInstruction });
    if (result.ok) return result;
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

  let audio = null;
  try {
    audio = normalizeAudioPayload(body?.audio);
  } catch (err) {
    if (err?.code === 'AUDIO_TOO_LARGE') {
      return sendJson(res, 413, {
        error: 'La nota de voz es demasiado larga (máximo ~45 segundos).'
      });
    }
    return sendJson(res, 400, { error: 'Formato de audio no compatible.' });
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message && !audio) {
    return sendJson(res, 400, { error: 'Escribe una consulta o envía una nota de voz.' });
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
  const primaryModel = (process.env.GEMINI_MODEL || 'gemini-flash-lite-latest').trim();

  if (!apiKey) {
    if (audio) {
      return sendJson(res, 200, {
        error: 'Las notas de voz requieren GEMINI_API_KEY configurada en el servidor.'
      });
    }
    const fallback = buildLocalFallbackAnswer(message);
    return sendJson(res, 200, {
      text: fallback,
      mode: 'local',
      suggestions: buildFollowUpSuggestions(message, fallback)
    });
  }

  try {
    let systemInstruction = buildSystemInstruction(traveler);
    if (audio || WEATHER_QUERY_RE.test(message)) {
      try {
        const snapshot = await getLiveWeatherSnapshot(false);
        systemInstruction += formatLiveWeatherForPrompt(snapshot);
      } catch {
        // continuar con datos del documento maestro si Open-Meteo no responde
      }
    }
    const ai = new GoogleGenAI({ apiKey });
    const userParts = audio
      ? [
          {
            inlineData: {
              mimeType: audio.mimeType,
              data: audio.data
            }
          },
          {
            text:
              message ||
              'Escucha esta nota de voz del viajero y responde su consulta en español de Chile usando el Documento Maestro del Viaje (y los datos meteorológicos en vivo si pregunta por clima/ropa). Si el audio no se entiende o está en silencio, pídele amablemente que repita.'
          }
        ]
      : [{ text: message }];

    const contents = [...history, { role: 'user', parts: userParts }];

    const result = await generateWithFallback({ ai, primaryModel, contents, systemInstruction });
    return sendJson(res, 200, {
      text: result.text,
      mode: 'gemini',
      model: result.model,
      suggestions: buildFollowUpSuggestions(message, result.text)
    });
  } catch (err) {
    const info = extractErrorInfo(err);
    console.error('[api/chat] Final Gemini error:', info.status, info.apiStatus, info.code, info.detail);

    // Si todos los modelos de Gemini devolvieron 429 (cuota/límite)
    if (info.status === 429 || info.apiStatus === 'RESOURCE_EXHAUSTED') {
      if (audio && !message) {
        return sendJson(res, 200, {
          error:
            'Gemini alcanzó el límite temporal de cuota para procesar audio (HTTP 429). Intenta de nuevo en unos segundos o escribe tu consulta.'
        });
      }
      const zeroQuota = /limit:\s*0/i.test(info.detail);
      const banner = zeroQuota
        ? '> **Respuesta desde el Documento Maestro** *(Tu proyecto de Google AI Studio devolvió cuota `limit: 0` para Gemini — revisa tus límites en [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit)).*\n\n'
        : '> **Respuesta desde el Documento Maestro** *(Gemini alcanzó su límite temporal de consultas HTTP 429; te muestro igual la información oficial del viaje).*\n\n';
      const fallback = buildLocalFallbackAnswer(message, banner);
      return sendJson(res, 200, {
        text: fallback,
        mode: 'local-fallback',
        suggestions: buildFollowUpSuggestions(message, fallback)
      });
    }

    return sendJson(res, 200, { error: formatFriendlyError(err) });
  }
}
