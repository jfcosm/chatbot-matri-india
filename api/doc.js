import fs from 'node:fs';
import path from 'node:path';
import { getSession, sendJson } from '../server/auth.js';

const MIME_TYPES = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8'
};

function resolvePrivateDocsDir() {
  const candidates = [
    path.join(process.cwd(), 'private-docs'),
    new URL('../private-docs', import.meta.url)
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      // try next
    }
  }
  return null;
}

export function listPrivateDocs() {
  const dir = resolvePrivateDocsDir();
  if (!dir) return [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && !e.name.startsWith('.') && e.name.toLowerCase() !== 'readme.md')
      .map((e) => {
        const ext = path.extname(e.name).toLowerCase();
        if (!MIME_TYPES[ext]) return null;
        const fullPath = typeof dir === 'string' ? path.join(dir, e.name) : new URL(`./${e.name}`, `${dir.href.replace(/\/$/, '')}/`);
        const stat = fs.statSync(fullPath);
        return {
          name: e.name,
          label: e.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
          ext: ext.slice(1).toUpperCase(),
          sizeKb: Math.max(1, Math.round(stat.size / 1024)),
          url: `/api/doc?file=${encodeURIComponent(e.name)}`
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' }, { Allow: 'GET' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Acceso no autorizado. Ingresa el PIN de 6 dígitos.' });
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const requested = url.searchParams.get('file');

  if (!requested) {
    return sendJson(res, 200, { documents: listPrivateDocs() });
  }

  // Protección estricta contra path traversal (solo raíz o subcarpeta permitida boarding-passes/)
  const ALLOWED_SUBDIRS = new Set(['boarding-passes']);
  const normalizedReq = requested.replace(/^\/+/, '');
  const parts = normalizedReq.split('/');
  if (parts.length > 2) {
    return sendJson(res, 400, { error: 'Nombre de archivo inválido.' });
  }
  const subdir = parts.length === 2 ? parts[0] : '';
  const rawName = parts.length === 2 ? parts[1] : parts[0];
  if (subdir && !ALLOWED_SUBDIRS.has(subdir)) {
    return sendJson(res, 400, { error: 'Carpeta no permitida.' });
  }
  const safeName = path.basename(rawName);
  if (
    !safeName ||
    safeName !== rawName ||
    safeName.startsWith('.') ||
    safeName.toLowerCase() === 'readme.md'
  ) {
    return sendJson(res, 400, { error: 'Nombre de archivo inválido.' });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_TYPES[ext];
  if (!contentType) {
    return sendJson(res, 403, { error: 'Tipo de archivo no permitido.' });
  }

  const dir = resolvePrivateDocsDir();
  if (!dir) {
    return sendJson(res, 404, { error: 'Documento no encontrado.' });
  }

  const relPath = subdir ? `${subdir}/${safeName}` : safeName;
  const filePath =
    typeof dir === 'string'
      ? path.join(dir, relPath)
      : new URL(`./${relPath.split('/').map(encodeURIComponent).join('/')}`, `${dir.href.replace(/\/$/, '')}/`);

  if (!fs.existsSync(filePath)) {
    return sendJson(res, 404, { error: 'Documento no encontrado.' });
  }

  try {
    const data = fs.readFileSync(filePath);
    const forceDownload = url.searchParams.get('download') === '1';
    const disposition = forceDownload ? 'attachment' : 'inline';
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeName.replace(/"/g, '')}"`);
    res.end(data);
  } catch {
    return sendJson(res, 500, { error: 'No se pudo leer el documento.' });
  }
}
