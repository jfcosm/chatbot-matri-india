import crypto from 'node:crypto';

const COOKIE_NAME = 'viaje_india_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 días
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutos

// Rate limit simple en memoria (por instancia serverless)
const failedAttempts = new Map();

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

export function getConfiguredPin() {
  const raw = (process.env.APP_PIN || '').trim();
  if (/^\d{6}$/.test(raw)) return raw;
  return null;
}

function getSessionSecret() {
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  const pin = getConfiguredPin() || 'unconfigured';
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return crypto
    .createHash('sha256')
    .update(`viaje-india-2026:${pin}:${apiKey}`)
    .digest('hex');
}

export function verifyPin(inputPin) {
  const configured = getConfiguredPin();
  if (!configured) {
    return { ok: false, misconfigured: true };
  }
  if (typeof inputPin !== 'string' || !/^\d{6}$/.test(inputPin)) {
    return { ok: false, misconfigured: false };
  }
  const match = crypto.timingSafeEqual(sha256(inputPin), sha256(configured));
  return { ok: match, misconfigured: false };
}

export function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (now > entry.resetAt) {
    failedAttempts.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedAttempt(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return MAX_ATTEMPTS - 1;
  }
  entry.count += 1;
  return Math.max(0, MAX_ATTEMPTS - entry.count);
}

export function clearFailedAttempts(ip) {
  failedAttempts.delete(ip);
}

export function createSessionToken(traveler = 'todos') {
  const payload = Buffer.from(
    JSON.stringify({ v: 2, traveler, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function readSessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      parsed?.v === 2 &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now() &&
      typeof parsed.traveler === 'string' &&
      parsed.traveler !== 'todos'
    ) {
      return {
        traveler: parsed.traveler
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function verifySessionToken(token) {
  return Boolean(readSessionToken(token));
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function getSession(req) {
  const cookies = parseCookies(req);
  return readSessionToken(cookies[COOKIE_NAME]);
}

export function isAuthenticated(req) {
  return Boolean(getSession(req));
}

function isHttps(req) {
  return (
    process.env.VERCEL === '1' ||
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.socket?.encrypted)
  );
}

export function buildSessionCookie(req, token) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookie(req) {
  const parts = [
    `${COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    'Max-Age=0'
  ];
  if (isHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.length > 0) {
    return JSON.parse(req.body);
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    const MAX_BYTES = 1.5 * 1024 * 1024; // 1.5 MB para soportar notas de voz breves en base64
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > MAX_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

export function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}
