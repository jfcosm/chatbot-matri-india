/**
 * Extrae códigos (PNR/ETA), teléfonos y direcciones mencionados en una respuesta del chat
 * usando patrones provistos por el servidor SOLO después de validar el PIN.
 */
export function extractChatActions(text, patterns = {}) {
  if (!text) return [];
  const actions = [];
  const seen = new Set();
  const lowerText = text.toLowerCase();

  for (const item of patterns.codes || []) {
    if (text.includes(item.code) && !seen.has(`copy:${item.code}`)) {
      seen.add(`copy:${item.code}`);
      actions.push({
        type: 'copy',
        label: `Copiar ${item.code}`,
        value: item.code,
        displayLabel: item.label,
        displaySub: `Código de referencia (${item.label})`
      });
    }
  }

  // Teléfonos internacionales (+91..., +39..., +56...) o *101
  const phoneRegex = /(\+\d{2}[\s-]?\d[\d\s-]{6,14}\d|\*101\b)/g;
  for (const match of text.matchAll(phoneRegex)) {
    const raw = match[1].trim();
    const compact = raw.replace(/[\s-]+/g, '');
    if (seen.has(`tel:${compact}`)) continue;
    seen.add(`tel:${compact}`);
    actions.push({
      type: 'tel',
      label: `Llamar ${raw}`,
      href: `tel:${compact}`,
      value: raw
    });
  }

  for (const addr of patterns.addresses || []) {
    const hit = (addr.keywords || []).some((kw) => lowerText.includes(kw));
    if (hit && !seen.has(`addr:${addr.label}`)) {
      seen.add(`addr:${addr.label}`);
      actions.push({
        type: 'display',
        label: `Mostrar ${addr.label}`,
        displayLabel: `${addr.label} (mostrar al taxista)`,
        value: addr.value,
        displaySub: addr.sub
      });
    }
  }

  return actions.slice(0, 5);
}

function toLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetweenDateStrings(fromStr, toStr) {
  const a = new Date(`${fromStr}T00:00:00Z`);
  const b = new Date(`${toStr}T00:00:00Z`);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/**
 * Calcula la tarjeta inteligente "Hoy / Próximo paso" según la fecha actual del dispositivo.
 */
export function computeNextMilestone(timeline = [], now = new Date()) {
  if (!Array.isArray(timeline) || timeline.length === 0) return null;

  const todayStr = toLocalDateStr(now);
  const nowMs = now.getTime();

  const todayItems = timeline.filter((item) => item.date === todayStr);
  if (todayItems.length > 0) {
    const primary = todayItems[0];
    return {
      kicker: 'Hoy en tu itinerario',
      tone: 'today',
      item: primary,
      extraToday: todayItems.slice(1)
    };
  }

  const upcoming = timeline.find((item) => {
    const ts = Date.parse(item.startIso);
    return !Number.isNaN(ts) && ts + 4 * 60 * 60 * 1000 >= nowMs;
  });

  if (upcoming) {
    const diffDays = daysBetweenDateStrings(todayStr, upcoming.date);
    let kicker = 'Próximo paso del viaje';
    if (diffDays === 1) {
      kicker = 'Mañana · Próximo paso';
    } else if (diffDays > 1) {
      kicker =
        upcoming.id === 'flight-1'
          ? `Faltan ${diffDays} días para despegar`
          : `En ${diffDays} días · Próximo paso`;
    } else {
      kicker = 'En curso ahora';
    }
    return {
      kicker,
      tone: diffDays <= 1 ? 'soon' : 'upcoming',
      item: upcoming,
      extraToday: []
    };
  }

  return {
    kicker: 'Viaje completado · Archivo 2026–2027',
    tone: 'done',
    item: {
      badge: 'Recuerdo',
      title: 'Chile – España – Turquía – India – Italia',
      subtitle: 'Todo el itinerario y reservas siguen disponibles para consulta.',
      category: 'vuelos'
    },
    extraToday: []
  };
}
