// Motor de respuestas 100% OFFLINE — cero datos privados embebidos en el bundle público;
// todo el conocimiento proviene de quickCards + offlineDoc entregados por el servidor tras validar el PIN.

const STOP_WORDS = new Set([
  'que', 'como', 'cual', 'cuales', 'para', 'con', 'los', 'las', 'del', 'una', 'unos', 'unas',
  'por', 'esta', 'este', 'esto', 'son', 'hay', 'nos', 'donde', 'cuando', 'quien', 'tengo',
  'tenemos', 'necesito', 'necesitamos', 'puedo', 'podemos', 'nuestro', 'nuestra', 'nuestros',
  'sobre', 'favor', 'dime', 'dame', 'hola', 'todo', 'todos', 'todas', 'algo', 'mas', 'muy',
  'pero', 'porque', 'hacer', 'tiene', 'tienen', 'llevo', 'llevamos', 'vamos', 'salimos'
]);

const SYNONYM_GROUPS = [
  ['estambul', 'istanbul', 'aeropuerto', 'turquia'],
  ['equipaje', 'maleta', 'maletas', 'mochila', 'bodega', 'cabina', 'carry', 'medidas', 'kilos', 'peso', 'priority', 'bolso'],
  ['vuelo', 'vuelos', 'avion', 'pnr', 'reserva', 'asiento', 'asientos', 'escala', 'terminal', 'boarding', 'itinerario'],
  ['hotel', 'hoteles', 'alojamiento', 'alojamientos', 'airbnb', 'direccion', 'checkin', 'checkout'],
  ['boda', 'matrimonio', 'casamiento', 'vestimenta', 'ropa', 'colores', 'paleta', 'traje', 'sastre', 'medidas'],
  ['visa', 'visas', 'evisa', 'eta', 'pasaporte', 'inmigracion', 'migracion', 'biometrico', 'carta', 'invitacion'],
  ['vacuna', 'vacunas', 'fiebre', 'amarilla', 'salud', 'seguro', 'sarampion', 'srp', 'embajada', 'medico'],
  ['roaming', 'esim', 'chip', 'internet', 'celular', 'celulares', 'whatsapp', 'telefono', 'contacto', 'contactos', 'emergencia'],
  ['trabajo', 'remoto', 'libre', 'libres', 'horas', 'oficina'],
  ['pendiente', 'pendientes', 'falta', 'faltan', 'completar', 'checklist'],
  ['clima', 'tiempo', 'temperatura', 'temperaturas', 'pronostico', 'lluvia', 'frio', 'calor', 'abrigo', 'chaqueta', 'ropa', 'empacar'],
  ['turismo', 'gratis', 'gratuito', 'gratuitos', 'traslado', 'traslados', 'van', 'furgoneta', 'chofix', 'terravision', 'havaist', 'havabus', 'istanbulkart', 'rodalies', 'r2n', 'clot', 'tfamiliar', 'tmobilitat', 'metro', 'taxi', 'mezquita', 'bazar', 'bunkers', 'trevi', 'presupuesto', 'meridiana'],
  ['wise', 'falabella', 'apple', 'pay', 'dcc', 'pagos', 'tarjeta', 'cajero', 'atm', 'inr', 'eur']
];

function norm(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function buildOfflineFollowUps(question = '', quickCards = {}) {
  const qNorm = norm(question);
  const pool = quickCards?.suggestedQuestions || [];
  const filtered = pool.filter((s) => !qNorm.includes(norm(s).slice(0, 18)));
  return filtered.slice(0, 3);
}

function matchServerIntents(qNorm, quickCards, traveler) {
  // 1. Intents estructurados enviados desde el servidor tras validar PIN
  for (const intent of quickCards?.offlineIntents || []) {
    try {
      const re = new RegExp(intent.pattern, 'i');
      if (!re.test(qNorm)) continue;
      if (intent.excludePattern && new RegExp(intent.excludePattern, 'i').test(qNorm)) {
        continue;
      }
      const extra =
        (intent.byTraveler && (intent.byTraveler[traveler] || intent.byTraveler.default)) || '';
      return `${intent.answer}${extra}`;
    } catch {
      continue;
    }
  }

  // 2. Secciones estructuradas de QUICK_CARDS
  const sections = quickCards?.sections || [];
  const byId = (id) => sections.find((s) => s.id === id);

  if (/(boda|matrimonio|casamiento|mehndi|haldi|sangeet|dosa|shanti|vestimenta|paleta|colores)/.test(qNorm)) {
    const boda = byId('matrimonio');
    if (boda) {
      const lines = (boda.items || []).map((i) => `- **${i.badge} — ${i.title}:** ${i.route}. *${i.meta}*`);
      return `### ${boda.title}\n\n${lines.join('\n')}`;
    }
  }

  if (
    /(hotel|hoteles|alojamiento|alojamientos|airbnb|direccion|check.?in|check.?out)/.test(qNorm) &&
    !/(cancelacion|gratis|pago|precio|cargo|mascotas|fumar)/.test(qNorm)
  ) {
    const aloj = byId('alojamientos');
    if (aloj) {
      const lines = (aloj.items || []).map((i) => `- **${i.title} (${i.badge}):** ${i.route}. ${i.time}. *${i.meta}*`);
      const alerts = (aloj.alerts || []).map((a) => `> ${a}`).join('\n');
      return `### ${aloj.title}\n\n${lines.join('\n')}${alerts ? `\n\n${alerts}` : ''}`;
    }
  }

  if (/(contacto|contactos|telefono|telefonos|llamar|emergencia|whatsapp)/.test(qNorm)) {
    const cont = byId('contactos');
    if (cont) {
      const lines = (cont.items || []).map((i) => `- **${i.title} (${i.badge}):** ${i.route} · ${i.time}`);
      return `### ${cont.title}\n\n${lines.join('\n')}`;
    }
  }

  if (/(pendiente|pendientes|falta|faltan|completar)/.test(qNorm)) {
    const pend = quickCards?.pendientes || [];
    if (pend.length) {
      const lines = pend.map((p, idx) => `${idx + 1}. **${p.title}:** ${p.detail}`);
      return `### Datos pendientes antes del viaje\n\n${lines.join('\n')}`;
    }
  }

  if (/(vuelo|vuelos|itinerario|pnr|aerolinea|tramo|tramos|asiento|asientos|escala)/.test(qNorm)) {
    const vuelos = byId('vuelos');
    if (vuelos) {
      const lines = (vuelos.items || []).map((i) => `- **${i.badge} · ${i.title}:** ${i.route} (${i.time}) — *${i.meta}*`);
      const alerts = (vuelos.alerts || []).map((a) => `> ⚠️ ${a}`).join('\n');
      return `### ${vuelos.title}\n\n${lines.join('\n')}${alerts ? `\n\n${alerts}` : ''}`;
    }
  }

  return null;
}

function searchOfflineDocument(question, offlineDoc) {
  if (!offlineDoc) return null;

  const qNorm = norm(question);
  const baseKeywords = qNorm
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  const expanded = new Set(baseKeywords);
  for (const kw of baseKeywords) {
    for (const group of SYNONYM_GROUPS) {
      if (group.some((t) => t === kw || kw.includes(t) || t.includes(kw))) {
        for (const t of group) expanded.add(t);
      }
    }
  }

  const chunks = offlineDoc
    .split(/\n(?=###? )/)
    .map((c) => c.trim())
    .filter((c) => c.length > 20 && !c.startsWith('# Documento Maestro'));

  const scored = chunks.map((chunk) => {
    const cNorm = norm(chunk);
    let score = 0;
    for (const kw of baseKeywords) {
      const hits = cNorm.split(kw).length - 1;
      score += Math.min(hits, 4) * 4;
    }
    for (const kw of expanded) {
      if (baseKeywords.includes(kw)) continue;
      if (cNorm.includes(kw)) score += 1;
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored.filter((s) => s.score > 0).slice(0, 2);

  if (best.length === 0) return null;
  return best.map((b) => b.chunk).join('\n\n---\n\n');
}

function formatCachedWeatherSnippet(cachedWeather) {
  if (!cachedWeather?.live || !Array.isArray(cachedWeather.cities)) return '';
  const rows = cachedWeather.cities
    .filter((c) => c.liveOk && c.current)
    .map((c) => {
      const days = (c.forecast || [])
        .slice(0, 3)
        .map((d) => `${d.date.slice(5)}: ${d.min}–${d.max}°C ${d.icon}`)
        .join(' · ');
      return `- **${c.name}:** ahora ${c.current.temp}°C (${c.current.condition})${days ? ` · ${days}` : ''}`;
    });
  if (rows.length === 0) return '';
  return `\n\n**Último pronóstico en vivo guardado en tu celular:**\n${rows.join('\n')}`;
}

export function answerOffline(
  question,
  { offlineDoc, quickCards, traveler = 'todos', cachedWeather = null } = {}
) {
  const qNorm = norm(question);

  const structured = matchServerIntents(qNorm, quickCards, traveler);
  if (structured) {
    const isWeatherQ = /(clima|tiempo|temperatura|temperaturas|pronostico|lluvia|frio|calor|abrigo|chaqueta|ropa|empacar)/.test(qNorm);
    const extraWeather = isWeatherQ ? formatCachedWeatherSnippet(cachedWeather) : '';
    return {
      text: `${structured}${extraWeather}`,
      suggestions: buildOfflineFollowUps(question, quickCards)
    };
  }

  const docMatch = searchOfflineDocument(question, offlineDoc);
  if (docMatch) {
    return {
      text: docMatch,
      suggestions: buildOfflineFollowUps(question, quickCards)
    };
  }

  const fallback =
    'No encontré una coincidencia exacta en el documento offline. Prueba preguntando con palabras clave como **vuelos**, **equipaje**, **alojamientos**, **matrimonio**, **visas**, **vacunas**, **roaming** o **contactos**, o revisa la **Guía rápida** arriba.';
  return {
    text: fallback,
    suggestions: buildOfflineFollowUps(question, quickCards)
  };
}
