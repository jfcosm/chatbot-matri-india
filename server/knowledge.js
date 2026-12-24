import fs from 'node:fs';
import path from 'node:path';

let cachedDoc = null;

export function getMasterDocument() {
  if (cachedDoc) return cachedDoc;

  const candidates = [
    path.join(process.cwd(), 'data', 'viaje_india_2026_master.md'),
    new URL('../data/viaje_india_2026_master.md', import.meta.url),
    new URL('./data/viaje_india_2026_master.md', import.meta.url),
    path.resolve('data/viaje_india_2026_master.md')
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        cachedDoc = fs.readFileSync(candidate, 'utf8');
        return cachedDoc;
      }
    } catch {
      // try next path
    }
  }

  const err = new Error('No se encontró data/viaje_india_2026_master.md en el servidor.');
  err.code = 'DOC_NOT_FOUND';
  throw err;
}

const TRAVELER_PROFILES = {
  todos: 'Todo el grupo (Francisco, María Pía, Celeste, Helena, Claudio y Rocío)',
  francisco: 'Francisco (José Francisco Carle Carrera, familia de 4)',
  mariapia: 'María Pía (María Pía Rodríguez Rivera, familia de 4)',
  claudio: 'Claudio (Claudio Andrés Pérez Díaz, grupo amigos de 2)',
  rocio: 'Rocío (María Rocío Zacconi Peña, grupo amigos de 2)'
};

export function buildSystemInstruction(travelerKey = 'todos') {
  const doc = getMasterDocument();
  const travelerDesc = TRAVELER_PROFILES[travelerKey] || TRAVELER_PROFILES.todos;

  return `Eres el asistente privado del viaje familiar y de amigos de Francisco, María Pía, Celeste, Helena, Claudio y Rocío (Chile – España – Turquía – India – Italia, 29 dic 2026 al 21 ene 2027).
Responde siempre en español de Chile, de forma directa, práctica, cálida y concisa. Usa formato Markdown limpio (viñetas, negritas, tablas breves cuando ayuden a comparar).
Basa tus respuestas exclusivamente en el Documento Maestro del Viaje proporcionado más abajo.
Si te preguntan un dato que figura como [Completar] o que no aparece en el documento (por ejemplo, hoteles de Barcelona/Estambul, póliza de seguro médico, e-Visas de Claudio/Rocío o direcciones exactas de salones de la boda aún no cargadas), dilo claramente sin inventar nada.

Usuario activo que está haciendo la consulta: ${travelerDesc}. Si pregunta en primera persona ("mi vuelo", "mi visa", "mi asiento", "mi maleta"), prioriza los datos de esa persona y aclara si aplica a la familia (4) o al grupo completo (6).

Cuando respondas sobre vuelos, aeropuertos o equipaje, recuerda incluir siempre las alertas críticas aplicables:
- En Estambul se llega por SAW (Pegasus, lado asiático) y se sale por IST (Air Arabia, lado europeo).
- Las medidas universales seguras para todo el viaje son: artículo personal 33×25×15 cm / 3 kg, maleta de cabina 55×35×20 cm / 7 kg, y maleta de bodega vuelta 158 cm lineales / 20 kg.
- Ryanair (FR6342) solo acepta boarding pass digital en su app y su tarifa Plus NO incluye maleta de cabina arriba (requiere Priority & 2 Cabin Bags).
- No se necesita vacuna de fiebre amarilla para India porque la escala en Bogotá es de 1h 05m sin salir de zona de tránsito internacional (confirmado por escrito por la Embajada de India en Santiago).

--- INICIO DOCUMENTO MAESTRO DEL VIAJE ---
${doc}
--- FIN DOCUMENTO MAESTRO DEL VIAJE ---`;
}

// Tarjetas estructuradas servidas únicamente tras verificar el PIN de 6 dígitos
export const QUICK_CARDS = {
  tripTitle: 'Chile · Europa · Turquía · India',
  dates: '29 dic 2026 – 21 ene 2027',
  travelers: [
    { id: 'todos', label: 'Todos' },
    { id: 'francisco', label: 'Francisco' },
    { id: 'mariapia', label: 'María Pía' },
    { id: 'claudio', label: 'Claudio' },
    { id: 'rocio', label: 'Rocío' }
  ],
  suggestedQuestions: [
    '¿Qué equipaje y medidas podemos llevar a la ida y a la vuelta?',
    '¿Por qué aeropuerto llegamos y salimos en Estambul?',
    '¿Necesitamos vacuna de fiebre amarilla para India?',
    '¿Cuál es la agenda del matrimonio de Manny y Blue?',
    '¿Qué pasa con el carry-on y el boarding pass en Ryanair?',
    '¿Cuáles son los datos del Airbnb en Roma y del hotel en India?'
  ],
  sections: [
    {
      id: 'vuelos',
      title: 'Vuelos y PNRs',
      shortTitle: 'Vuelos',
      subtitle: '6 tramos confirmados · Alertas de aeropuertos',
      prompt: 'Resúmeme todos nuestros vuelos con fechas, aeropuertos, códigos PNR y alertas críticas.',
      alerts: [
        'Estambul: se llega a SAW (Pegasus, lado asiático) y se sale desde IST (Air Arabia, lado europeo).',
        'Bogotá ida: escala de 1h 05m sin salir de zona internacional (evita vacuna fiebre amarilla).',
        'Ryanair FR6342: solo boarding pass digital en la app oficial (no aceptan papel).'
      ],
      items: [
        {
          badge: '1. Ida · 29–30 dic',
          title: 'Avianca AV116 / AV180',
          route: 'SCL (T2) → BOG (T1) → BCN (T1)',
          time: '16:15 → 20:20 · escala 1h 05m · 21:25 → 13:30 (+1)',
          meta: 'PNR: B8DPW7 · Tarifa Light (0PC, sin bodega) · 4 pax',
          copyValue: 'B8DPW7'
        },
        {
          badge: '2. Ida · 31 dic',
          title: 'Pegasus PC1092',
          route: 'BCN (T2C) → SAW (Main Terminal)',
          time: '12:45 → 18:20',
          meta: 'PNR Claudio: 2JEYCA · Bundle (20 kg bodega) · Verificar PNR familiar',
          copyValue: '2JEYCA'
        },
        {
          badge: '3. Ida · 4–5 ene',
          title: 'Air Arabia G9322 / G9418',
          route: 'IST → SHJ (4h 50m) → AMD',
          time: '14:05 → 04:20 (+1) · Total 11h 45m',
          meta: 'PNR: 6QC4IP · Basic (sin bodega) · 6 pax · Asientos: 25B–E, 26D, 26E',
          copyValue: '6QC4IP'
        },
        {
          badge: '4. Vuelta · 15 ene',
          title: 'Air Arabia G9419 / G9668',
          route: 'AMD (T2) → SHJ (1h 25m) → FCO (T3)',
          time: '05:00 → 06:30 · 07:55 → 11:40',
          meta: 'PNR: 6X5UVP · Value (30 kg bodega c/u) · 4 pax · Equipaje sigue a Roma',
          copyValue: '6X5UVP'
        },
        {
          badge: '5. Vuelta · 19 ene',
          title: 'Ryanair FR6342',
          route: 'FCO → BCN',
          time: '17:05 → 18:55',
          meta: 'PNR: D55KXW · Plus (20 kg bodega, SIN carry-on arriba) · Asientos: 23E, 24E, 23F, 24F',
          copyValue: 'D55KXW'
        },
        {
          badge: '6. Vuelta · 20–21 ene',
          title: 'Avianca AV181 / AV97',
          route: 'BCN (T1) → BOG (T1) → SCL (T2)',
          time: '15:30 → 20:25 · escala 1h 20m · 21:45 → 05:45 (+1)',
          meta: 'PNR: B8DPW7 · Classic (1 × 23 kg bodega c/u) · 4 pax',
          copyValue: 'B8DPW7'
        }
      ]
    },
    {
      id: 'equipaje',
      title: 'Reglas de Equipaje',
      shortTitle: 'Equipaje',
      subtitle: '33×25×15 · 55×35×20 · 20 kg vuelta',
      prompt: 'Explícame la regla de oro de equipaje y qué conviene hacer en Ryanair si llevamos carry-on.',
      alerts: [
        'Ida óptima: viajar solo con carry-on (7 kg) + artículo personal (3 kg) para evitar cargos extra en Avianca Light y Air Arabia Basic.',
        'Ryanair Plus NO incluye carry-on arriba: agregar Priority & 2 Cabin Bags online (€19,99–€45,50/pax) o promediar los 80 kg totales de bodega.'
      ],
      items: [
        {
          badge: 'Bajo el asiento',
          title: 'Artículo personal universal',
          route: 'Máx. 33 × 25 × 15 cm · 3 kg',
          time: 'Cumple Avianca, Pegasus, Air Arabia y Ryanair',
          meta: 'Usar mochila o bolso blando sin estructura rígida.'
        },
        {
          badge: 'Compartimento superior',
          title: 'Maleta de cabina (Carry-on)',
          route: 'Máx. 55 × 35 × 20 cm · 7 kg',
          time: 'Ida y vuelta (en Ryanair requiere agregar Priority)',
          meta: 'Incluye ruedas y manillas. 35 cm lo fija Avianca; 20 cm y 7 kg los fija Air Arabia.'
        },
        {
          badge: 'Bodega vuelta',
          title: 'Maleta facturada segura',
          route: 'Máx. 158 cm lineales · 20 kg',
          time: 'Air Arabia 30 kg → Ryanair 20 kg → Avianca 23 kg',
          meta: 'Talla M/L (26"–28", aprox. 75×50×30 cm). 20 kg es el tope seguro de toda la vuelta.'
        }
      ]
    },
    {
      id: 'alojamientos',
      title: 'Alojamientos',
      shortTitle: 'Hoteles',
      subtitle: 'Ahmedabad + Airbnb Roma + pendientes',
      prompt: '¿Qué alojamientos tenemos confirmados con sus direcciones y horarios, y cuáles faltan por completar?',
      alerts: [
        'Pendientes por agregar al documento: hoteles de Barcelona (30–31 dic y 19–20 ene) y Estambul (31 dic–4 ene).'
      ],
      items: [
        {
          badge: '5 al 15 ene · Confirmado',
          title: 'Ahmedabad, India (Familia del novio)',
          route: 'LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008',
          time: 'Confirmar check-in madrugada 5 ene (04:20) y check-out 15 ene (vuelo 05:00)',
          meta: 'Cubierto por Rajeshkumar y Chhayaben Patel (hotel, comidas y traslados locales).',
          copyValue: 'LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India'
        },
        {
          badge: '15 al 19 ene · Airbnb',
          title: 'Gallo Hill Retreat - Vista de San Pedro (Roma)',
          route: 'Clivo di Monte del Gallo, 43, 00165 Roma RM, Italy',
          time: 'Check-in >16:00 (llegamos 11:40, coordinar maletas) · Check-out 10:00',
          meta: 'Código: HMH8MRF4P2 · Key&Stay (+39 375 843 9757) · Registro obligatorio de pasaportes.',
          copyValue: 'Clivo di Monte del Gallo, 43, 00165 Roma RM, Italy',
          linkUrl: 'https://maps.google.com/maps?daddr=41.8969292,12.4530377',
          linkLabel: 'Abrir en Google Maps'
        }
      ]
    },
    {
      id: 'matrimonio',
      title: 'Agenda Matrimonio',
      shortTitle: 'Boda',
      subtitle: 'Manny & Blue · 7 al 10 de enero 2027',
      prompt: 'Cuéntame la agenda completa del matrimonio de Manny y Blue con horarios y código de vestimenta o colores.',
      alerts: [
        'Confirmar direcciones exactas de cada salón y horarios finales con Manny y Blue en terreno.'
      ],
      items: [
        {
          badge: 'Jueves 7 ene · 14:30',
          title: 'Mehndi Celebration + Dosa Evening',
          route: 'Henna tradicional, música acústica y cena con dosa en vivo',
          time: 'Desde 14:30 · Dosa Evening tarde/noche',
          meta: 'Paleta: verdes botánicos y tonos henna.'
        },
        {
          badge: 'Viernes 8 ene · 14:00',
          title: 'Haldi Carnival',
          route: 'Ceremonia lúdica de cúrcuma, juegos y mocktails',
          time: 'Desde 14:00',
          meta: 'Paleta: lavanda, lila, rosado suave y amarillo cúrcuma (ropa cómoda que pueda mancharse).'
        },
        {
          badge: 'Viernes 8 ene · 19:30',
          title: 'Sangeet & Dinner',
          route: 'Noche de baile gujarati (Garba y Dandiya Raas) con dhol y cena',
          time: 'Desde 19:30',
          meta: 'Paleta: ciruela profundo, púrpura, ámbar y dorado.'
        },
        {
          badge: 'Sábado 9 ene · ~15:00',
          title: 'The Wedding Ceremony',
          route: 'Ceremonia gujarati en mandap: Varmala y Mangal Pheras',
          time: 'Desde aprox. 15:00',
          meta: 'Paleta: marfil, rojo/vino y dorado ceremonial.'
        },
        {
          badge: 'Domingo 10 ene · Por confirmar',
          title: 'Grah Shanti',
          route: 'Ritual familiar tradicional al día siguiente de la boda',
          time: 'Horario por confirmar',
          meta: 'Planificado por separado con la familia.'
        }
      ]
    },
    {
      id: 'visas',
      title: 'Visas y Salud',
      shortTitle: 'Visas',
      subtitle: 'e-Visas aprobadas + Fiebre Amarilla',
      prompt: '¿Qué documentos obligatorios debemos llevar a inmigración en India y cuál es el estado de las visas y vacunas?',
      alerts: [
        'Fiebre Amarilla: NO requerida (confirmado por escrito por Embajada de India — escala BOG 1h 05m sin salir de tránsito). Llevar captura del correo.',
        'Llevar ETA impresa + pasaporte (vigencia >6 meses) + Carta de Invitación. Prohibido llevar teléfonos satelitales.'
      ],
      items: [
        {
          badge: 'GRANTED · Válida 04 abr 2027',
          title: 'Francisco Carle',
          route: 'ETA: 902F54AEQ · App ID: I022V0F49826',
          time: 'e-Tourist Visa 30 días, entradas múltiples',
          meta: 'Corrección de género (MALE) verificada e impresa.',
          copyValue: '902F54AEQ'
        },
        {
          badge: 'GRANTED · Válida 05 abr 2027',
          title: 'María Pía Rodríguez',
          route: 'ETA: 902F6573Q · App ID: I022V0F46526',
          time: 'e-Tourist Visa 30 días, entradas múltiples',
          meta: 'Aprobada e impresa · Vacuna Tres Vírica al día.',
          copyValue: '902F6573Q'
        },
        {
          badge: 'GRANTED · Válida 04 abr 2027',
          title: 'Helena y Celeste Carle',
          route: 'Helena: 902F54A5Q · Celeste: 902F5251Q',
          time: 'App IDs: I022V0F49F26 y I022V0F4A726',
          meta: 'Aprobadas e impresas · Vacunas escolares al día.'
        },
        {
          badge: 'Pendiente',
          title: 'Claudio Pérez y Rocío Zacconi',
          route: 'e-Visas por completar en el documento',
          time: 'Cartas de invitación emitidas el 19 dic 2026',
          meta: 'Seguro médico de viaje también pendiente de cargar.'
        }
      ]
    },
    {
      id: 'contactos',
      title: 'Contactos Clave',
      shortTitle: 'Contactos',
      subtitle: 'Anfitriones, Airbnb, e-Visa y Embajada',
      prompt: 'Dame todos los teléfonos y correos de emergencia y contacto en India, Roma y Chile.',
      alerts: [
        'Toca cualquier teléfono para llamar directo desde el celular.'
      ],
      items: [
        {
          badge: 'India · Padres del novio',
          title: 'Rajeshkumar Patel',
          route: '+91 70487 89150',
          time: 'Anfitrión oficial en Ahmedabad, Gujarat',
          meta: 'Novios: Manny (mannypatel07@gmail.com) y Blue (bluerodriguezrivera@gmail.com)',
          tel: '+917048789150',
          copyValue: '+91 70487 89150'
        },
        {
          badge: 'Roma · Airbnb',
          title: 'Key&Stay Property Management',
          route: '+39 375 843 9757',
          time: 'Gallo Hill Retreat · Reserva HMH8MRF4P2',
          meta: 'Coordinar llegada temprana (11:40) o guarda de maletas el 15 ene.',
          tel: '+393758439757',
          copyValue: '+39 375 843 9757'
        },
        {
          badge: 'Soporte 24/7 India',
          title: 'e-Visa India Oficial',
          route: '+91 82 7808 7808',
          time: 'indian-evisa@gov.in',
          meta: 'Soporte oficial de inmigración electrónica.',
          tel: '+918278087808',
          copyValue: '+91 82 7808 7808'
        },
        {
          badge: 'Chile · Consular',
          title: 'Embajada de India en Santiago',
          route: '+56 2 2228 4141',
          time: 'cons.santiago@mea.gov.in (Mukesh Kumar Singh)',
          meta: 'Confirmación oficial escrita sobre exención de fiebre amarilla.',
          tel: '+56222284141',
          copyValue: '+56 2 2228 4141'
        },
        {
          badge: 'Roaming · Celulares',
          title: 'Soporte Entel Roaming',
          route: 'Extranjero: +56 2 2927 4025 · Desde Chile: *101',
          time: 'WhatsApp (Chile y extranjero): +56 9 3407 2243',
          meta: 'Soporte oficial de Entel para líneas de Francisco y María Pía.',
          tel: '+56229274025',
          copyValue: '+56934072243',
          linkUrl: 'https://wa.me/56934072243',
          linkLabel: 'Abrir WhatsApp Entel'
        }
      ]
    }
  ]
};

/**
 * Fallback local determinista si GEMINI_API_KEY no está configurada o alcanza cuota 429.
 * Busca las secciones más relevantes del documento maestro con soporte de sinónimos del viaje.
 */
const SYNONYM_GROUPS = [
  ['estambul', 'istanbul', 'saw', 'ist', 'sabiha', 'pegasus', 'turquia'],
  ['equipaje', 'maleta', 'maletas', 'mochila', 'bodega', 'cabina', 'carry', 'medidas', 'kilos', 'peso', 'priority'],
  ['vuelo', 'vuelos', 'avion', 'pnr', 'reserva', 'asiento', 'asientos', 'escala', 'terminal', 'avianca', 'ryanair', 'arabia', 'sharjah', 'boarding'],
  ['hotel', 'hoteles', 'alojamiento', 'alojamientos', 'airbnb', 'roma', 'ahmedabad', 'direccion', 'checkin', 'checkout'],
  ['boda', 'matrimonio', 'casamiento', 'mehndi', 'haldi', 'sangeet', 'dosa', 'shanti', 'vestimenta', 'ropa', 'traje', 'sastre', 'manny', 'blue'],
  ['visa', 'visas', 'evisa', 'eta', 'pasaporte', 'inmigracion', 'migracion', 'biometrico'],
  ['vacuna', 'vacunas', 'fiebre', 'amarilla', 'salud', 'seguro', 'bogota', 'sarampion', 'cesfam', 'embajada'],
  ['entel', 'roaming', 'esim', 'chip', 'internet', 'celular', 'iphone', 'airalo', 'holafly', 'whatsapp', 'telefono', 'contacto', 'contactos'],
  ['trabajo', 'remoto', 'thomson', 'reuters', 'libre', 'libres', 'horas', 'enzo']
];

export function buildLocalFallbackAnswer(question, customBanner = null) {
  const doc = getMasterDocument();
  const normalized = question
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const sections = doc.split(/\n(?=## \d+\.)/).slice(1);
  // Omitir sección 10 (prompt interno)
  const searchable = sections.filter((s) => !s.startsWith('## 10.'));

  const stopWords = new Set([
    'que', 'como', 'cual', 'cuales', 'para', 'con', 'los', 'las', 'del', 'una', 'unos',
    'por', 'esta', 'este', 'son', 'hay', 'nos', 'donde', 'cuando', 'quien', 'tengo',
    'tenemos', 'necesito', 'necesitamos', 'puedo', 'podemos', 'nuestro', 'nuestra'
  ]);

  const baseKeywords = normalized
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  const expanded = new Set(baseKeywords);
  for (const kw of baseKeywords) {
    for (const group of SYNONYM_GROUPS) {
      if (group.some((term) => term === kw || kw.includes(term) || term.includes(kw))) {
        for (const term of group) expanded.add(term);
      }
    }
  }

  const scored = searchable.map((section) => {
    const normSec = section
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    let score = 0;
    for (const kw of baseKeywords) {
      const matches = normSec.split(kw).length - 1;
      score += Math.min(matches, 4) * 3;
    }
    for (const kw of expanded) {
      if (baseKeywords.includes(kw)) continue;
      if (normSec.includes(kw)) score += 1;
    }
    return { section, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, 2);

  const banner =
    customBanner ||
    '> **Modo consulta local** (falta configurar `GEMINI_API_KEY` en el servidor para activar Gemini).\n\n';

  if (top.length === 0) {
    return (
      banner +
      'No encontré una coincidencia directa en modo local. Prueba usando palabras clave como **vuelos**, **equipaje**, **Estambul**, **Ryanair**, **Roma**, **matrimonio**, **visa**, **fiebre amarilla**, **Entel/roaming** o **traje**, o abre la **Guía rápida** arriba.'
    );
  }

  return (
    banner +
    'Esto es lo que dice nuestro **Documento Maestro** sobre tu consulta:\n\n' +
    top.map((t) => t.section.trim()).join('\n\n---\n\n')
  );
}
