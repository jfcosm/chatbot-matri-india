import fs from 'node:fs';
import path from 'node:path';

let cachedDoc = null;
let cachedEuropeGuide = null;

function readDataFile(filename) {
  const candidates = [
    path.join(process.cwd(), 'data', filename),
    new URL(`../data/${filename}`, import.meta.url),
    new URL(`./data/${filename}`, import.meta.url),
    path.resolve('data', filename)
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate, 'utf8');
      }
    } catch {
      // try next path
    }
  }

  const err = new Error(`No se encontró data/${filename} en el servidor.`);
  err.code = 'DOC_NOT_FOUND';
  throw err;
}

export function getMasterDocument() {
  if (cachedDoc) return cachedDoc;
  cachedDoc = readDataFile('viaje_india_2026_master.md');
  return cachedDoc;
}

export function getEuropeTurkeyGuide() {
  if (cachedEuropeGuide) return cachedEuropeGuide;
  cachedEuropeGuide = readDataFile('guia_maestra_viaje_europa_turquia.md');
  return cachedEuropeGuide;
}

export function getOfflineMasterDocument() {
  const doc = getMasterDocument();
  const match = doc.match(/\n## \d+\.\s*Prompt de Sistema/i);
  const cleanMaster =
    match && typeof match.index === 'number' ? doc.slice(0, match.index).trim() : doc.trim();
  const europeGuide = getEuropeTurkeyGuide().trim();
  return `${cleanMaster}\n\n---\n\n${europeGuide}`;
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
  const europeGuide = getEuropeTurkeyGuide();
  const travelerDesc = TRAVELER_PROFILES[travelerKey] || TRAVELER_PROFILES.todos;

  return `Eres el asistente privado del viaje familiar y de amigos de Francisco, María Pía, Celeste, Helena, Claudio y Rocío (**grupo de 6 personas, incluyendo 2 niñas de 10 años** · Chile – España – Turquía – India – Italia, 29 dic 2026 al 21 ene 2027).
Responde siempre en español de Chile, de forma directa, práctica, cálida y concisa. Usa formato Markdown limpio (viñetas, negritas, tablas breves cuando ayuden a comparar).
Prioriza siempre los datos, precios, horarios, estaciones, vuelos, enlaces y estrategia de pagos (Wise / Banco Falabella) de los dos documentos adjuntos (el Documento Maestro del Viaje y la Guía Maestra de Barcelona, Estambul y Roma) como fuente principal de verdad antes de usar conocimiento general.
Responde siempre pensando en un **grupo de 6 personas (con 2 niñas de 10 años)**: en Barcelona, Estambul y Roma prioriza opciones económicas grupales (como T-Familiar en Rodalies R2N) y vans privadas para 6 cuando convengan más que 2 taxis o trenes caros, además de puntos de interés gratuitos o sin reserva previa.
Si te preguntan un dato que figura como [Completar] o que no aparece en los documentos (por ejemplo, dirección exacta de calle aún no confirmada en Estambul, hotel de vuelta en Barcelona, código de reserva pendiente, póliza de seguro médico o e-Visas de Claudio/Rocío), indícalo explícitamente sin inventar nada.

Usuario activo que está haciendo la consulta: ${travelerDesc}. Si pregunta en primera persona ("mi vuelo", "mi visa", "mi asiento", "mi maleta"), prioriza los datos de esa persona y aclara si aplica a la familia (4) o al grupo completo (6).

Cuando respondas sobre vuelos, aeropuertos o equipaje, recuerda incluir siempre las alertas críticas aplicables:
- En Estambul se llega por SAW (Pegasus, lado asiático) y se sale por IST (Air Arabia, lado europeo).
- Las medidas universales seguras para todo el viaje son: artículo personal 33×25×15 cm / 3 kg, maleta de cabina 55×35×20 cm / 7 kg, y maleta de bodega vuelta 158 cm lineales / 20 kg.
- Ryanair (FR6342) solo acepta boarding pass digital en su app y su tarifa Plus NO incluye maleta de cabina arriba (requiere Priority & 2 Cabin Bags).
- No se necesita vacuna de fiebre amarilla para India porque la escala en Bogotá es de 1h 05m sin salir de zona de tránsito internacional (confirmado por escrito por la Embajada de India en Santiago).
- Además de la e-Visa, es OBLIGATORIO completar la e-Arrival Card gratuita dentro de las 72 horas previas a llegar a India (2–4 ene, en https://indianvisaonline.gov.in/earrival/) usando la dirección del hotel en Maninagar (NO la del salón de la boda).

--- INICIO DOCUMENTO MAESTRO DEL VIAJE ---
${doc}
--- FIN DOCUMENTO MAESTRO DEL VIAJE ---

--- INICIO GUÍA MAESTRA DE VIAJE: BARCELONA, ESTAMBUL Y ROMA (6 PERSONAS) ---
${europeGuide}
--- FIN GUÍA MAESTRA DE VIAJE: BARCELONA, ESTAMBUL Y ROMA ---`;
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
          badge: '1. Ida · 29–30 dic · Check-in listo',
          title: 'Avianca AV116 / AV180 (6 pax)',
          route: 'SCL (T2) → BOG (T1) → BCN (T1)',
          time: 'AV116 sala 15:15 / cierre 15:55 / sale 16:15 · AV180 sala 20:25 / cierre 21:05 / sale 21:25',
          meta: 'PNR: B8DPW7 (6 pax) · Light (Equipaje de mano: SÍ, sin bodega) · AV116: 28D, 29D/E/K, 32E/K · AV180: fila 38 (D–K)',
          copyValue: 'B8DPW7',
          displayLabel: 'PNR Avianca (AV116 / AV180 · 6 pax)',
          displayValue: 'B8DPW7',
          displaySub: 'AV116 sala 15:15 (cierre 15:55) · AV180 sala 20:25 (cierre 21:05)'
        },
        {
          badge: '2. Ida · 31 dic',
          title: 'Pegasus PC1092',
          route: 'BCN (T2C) → SAW (Main Terminal)',
          time: '12:45 → 18:20',
          meta: 'PNR Claudio: 2JEYCA · Bundle (20 kg bodega) · Verificar PNR familiar',
          copyValue: '2JEYCA',
          displayLabel: 'PNR Pegasus (PC1092 · Claudio)',
          displayValue: '2JEYCA',
          displaySub: 'BCN (T2C) → SAW (Sabiha Gökçen) · 31 dic 12:45'
        },
        {
          badge: '3. Ida · 4–5 ene',
          title: 'Air Arabia G9322 / G9418',
          route: 'IST → SHJ (4h 50m) → AMD',
          time: '14:05 → 04:20 (+1) · Total 11h 45m',
          meta: 'PNR: 6QC4IP · Basic (sin bodega) · 6 pax · Asientos: 25B–E, 26D, 26E',
          copyValue: '6QC4IP',
          displayLabel: 'PNR Air Arabia Ida (G9322 / G9418)',
          displayValue: '6QC4IP',
          displaySub: 'Sale desde IST (NO SAW) · 4 ene 14:05 · 6 pax'
        },
        {
          badge: '4. Vuelta · 15 ene',
          title: 'Air Arabia G9419 / G9668',
          route: 'AMD (T2) → SHJ (1h 25m) → FCO (T3)',
          time: '05:00 → 06:30 · 07:55 → 11:40',
          meta: 'PNR: 6X5UVP · Value (30 kg bodega c/u) · 4 pax · Equipaje sigue a Roma',
          copyValue: '6X5UVP',
          displayLabel: 'PNR Air Arabia Vuelta (G9419 / G9668)',
          displayValue: '6X5UVP',
          displaySub: 'AMD (T2) → SHJ → FCO (T3) · 15 ene 05:00 · 30 kg'
        },
        {
          badge: '5. Vuelta · 19 ene',
          title: 'Ryanair FR6342',
          route: 'FCO → BCN',
          time: '17:05 → 18:55',
          meta: 'PNR: D55KXW · Plus (20 kg bodega, SIN carry-on arriba) · Asientos: 23E, 24E, 23F, 24F',
          copyValue: 'D55KXW',
          displayLabel: 'PNR Ryanair (FR6342)',
          displayValue: 'D55KXW',
          displaySub: 'FCO → BCN · 19 ene 17:05 · Solo boarding pass en App'
        },
        {
          badge: '6. Vuelta · 20–21 ene',
          title: 'Avianca AV181 / AV97',
          route: 'BCN (T1) → BOG (T1) → SCL (T2)',
          time: '15:30 → 20:25 · escala 1h 20m · 21:45 → 05:45 (+1)',
          meta: 'PNR: B8DPW7 · Classic (1 × 23 kg bodega c/u) · 4 pax',
          copyValue: 'B8DPW7',
          displayLabel: 'PNR Avianca Vuelta (AV181 / AV97)',
          displayValue: 'B8DPW7',
          displaySub: 'BCN (T1) → BOG (T1) → SCL (T2) · 20 ene 15:30 · 23 kg'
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
      subtitle: 'BCN, Estambul, Ahmedabad y Roma',
      prompt: '¿Qué alojamientos tenemos confirmados con sus direcciones, enlaces y horarios, y cuáles faltan por completar?',
      alerts: [
        'Pendientes por agregar: hotel Barcelona vuelta (19–20 ene), código/check-in de Barcelona ida (Av. Meridiana 97) y dirección exacta/código del Airbnb de Estambul (Sultanahmet).'
      ],
      items: [
        {
          badge: '30 al 31 dic · Barcelona Ida',
          title: 'Alojamiento Barcelona (Sant Martí / El Clot)',
          route: 'Avinguda Meridiana, 97, Sant Martí, 08026 Barcelona, España',
          time: 'A 230 m (3 min) de estación Barcelona-El Clot (tren R2N directo a Aeroport T2)',
          meta: 'Ida 30 dic: Bus Transit T1→T2 + R2N (:08/:38). Vuelta 31 dic a T2C: R2N 09:26 o 09:56. Pendiente código de reserva y check-in.',
          copyValue: 'Avinguda Meridiana, 97, Sant Martí, 08026 Barcelona, España',
          displayLabel: 'Dirección Barcelona (mostrar al chofer)',
          displayValue: 'Avinguda Meridiana, 97, Sant Martí, 08026 Barcelona, España',
          displaySub: 'Junto a estación Barcelona-El Clot (230 m · 3 min)',
          linkUrl: 'https://maps.google.com/maps?q=Avinguda+Meridiana+97,+08026+Barcelona,+Spain',
          linkLabel: 'Abrir en Google Maps'
        },
        {
          badge: '31 dic al 4 ene · Airbnb Estambul',
          title: 'Apartamento 2 dorm. en Sultanahmet (75 m², 1ª planta)',
          route: 'Zona Sultanahmet (lado europeo) · 2 hab · 5 camas · 1 baño',
          time: 'Llegada SAW 31 dic 18:20 (cruzar a lado europeo) · Salida IST 4 ene 14:05',
          meta: 'Pendiente agregar código de confirmación, dirección exacta de calle, teléfono anfitrión y check-in/out.',
          linkUrl: 'https://www.airbnb.cl/rooms/1029771',
          linkLabel: 'Abrir en Airbnb'
        },
        {
          badge: '5 al 15 ene · Confirmado',
          title: 'Prithvi Hotels — Ahmedabad, India',
          route: 'LG Hospital Rd, Opp. L.G. Ground (L.G. Hospital Corner), Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India',
          time: 'Confirmar check-in madrugada 5 ene (04:20) y check-out 15 ene (vuelo 05:00)',
          meta: 'Recepción: +91 89800 24295 · Cubierto por Rajeshkumar y Chhayaben Patel (+91 70487 89150).',
          copyValue: 'Prithvi Hotels, LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India',
          displayLabel: 'Prithvi Hotels · Ahmedabad (mostrar al taxista)',
          displayValue: 'Prithvi Hotels — LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India',
          displaySub: 'Recepción: +91 89800 24295 · Rajeshkumar Patel: +91 70487 89150',
          linkUrl: 'https://maps.app.goo.gl/kqVyTUZezpvUAKQ78',
          linkLabel: 'Abrir en Google Maps'
        },
        {
          badge: '15 al 19 ene · Airbnb',
          title: 'Gallo Hill Retreat - Vista de San Pedro (Roma)',
          route: 'Clivo di Monte del Gallo, 43, 00165 Roma RM, Italy',
          time: 'Check-in >16:00 (llegamos 11:40, coordinar maletas) · Check-out 10:00',
          meta: 'Código: HMH8MRF4P2 · Key&Stay (+39 375 843 9757) · Registro obligatorio de pasaportes.',
          copyValue: 'Clivo di Monte del Gallo, 43, 00165 Roma RM, Italy',
          displayLabel: 'Dirección Airbnb Roma (mostrar al taxista)',
          displayValue: 'Clivo di Monte del Gallo, 43, 00165 Roma RM, Italy',
          displaySub: 'Gallo Hill Retreat · Reserva HMH8MRF4P2 · +39 375 843 9757',
          linkUrl: 'https://maps.google.com/maps?daddr=41.8969292,12.4530377',
          linkLabel: 'Abrir en Google Maps'
        }
      ]
    },
    {
      id: 'turismo',
      title: 'Turismo, Traslados y Pagos',
      shortTitle: 'Turismo',
      subtitle: 'R2N + T-Familiar, Vans 6 pax, Gratis y Wise',
      prompt: 'Resúmeme los mejores traslados desde el aeropuerto para 6 personas, panoramas gratuitos y cómo pagar con Wise en Europa e India.',
      alerts: [
        'Barcelona más barato (6 pax): Rodalies R2N + 2 abonos T-Familiar = ~24 € ida y vuelta total (sobran 4 viajes) vs. Van Chofix 39 €/trayecto (78 € i/v).',
        'Pagos: priorizar tarjeta digital Wise (Apple Pay) en EUR en Europa y conversión automática a INR en India (rechazar DCC; Falabella solo respaldo).'
      ],
      items: [
        {
          badge: 'Barcelona · BCN ↔ Av. Meridiana 97',
          title: 'Tren R2N + T-Familiar (~24 € i/v) o Van Chofix (39 €)',
          route: '2× T-Familiar (11,50 € c/u + 1 € cartón) = 16 viajes para los 6 · Estación El Clot a 3 min',
          time: 'Ida 30 dic (T1): Bus Transit a T2 → R2N (:08/:38, 31 min). Vuelta 31 dic a T2C: R2N 09:26 o 09:56 (sin bus)',
          meta: 'Gratis: Barri Gòtic, El Born, Boqueria, Bunkers del Carmel, Montjuïc, La Virreina, Santa Maria del Mar, Catedral (culto). Presupuesto: 55–90 €/día.',
          linkUrl: 'https://www.chofix.com/es/traslados-aeropuerto-barcelona-transfer-privado-taxi',
          linkLabel: 'Reservar Chofix (39 €)'
        },
        {
          badge: 'Estambul · SAW / IST → Sultanahmet',
          title: 'Traslados y panoramas gratis en Estambul',
          route: 'Van privada (6 pax): 45–65 €/trayecto · Metro M4/M11: 1–1,50 €/pax (Istanbulkart) · Havabus/Havaist: 5–7 €/pax',
          time: 'Gratis sin reserva: Mezquita Azul, Süleymaniye, Gran Bazar (cierra dom.), Bazar Egipcio, Balat/Fener, Parque Gülhane, Pierre Loti, Ortaköy, SALT Galata',
          meta: 'Presupuesto diario ref.: 30–50 €/pax. Santa Sofía es de pago (25 €). Uber/BiTaksi Vito: 35–55 €.'
        },
        {
          badge: 'Roma · FCO → Centro / Alojamiento',
          title: 'Traslados y panoramas gratis en Roma',
          route: 'Van privada (6 pax): 65–85 €/trayecto · Bus Terravision: 6–7 €/pax · Tren FL1: 8 €/pax',
          time: 'Gratis sin reserva: Fontana di Trevi, Piazza Navona, Basílica de San Pedro, Vittoriano, iglesias con Caravaggio y Miguel Ángel, Villa Borghese, Jardín de los Naranjos',
          meta: 'Presupuesto diario ref.: 55–95 €/pax. Leonardo Express (14 €/pax = 84 €) y 2 taxis (110 €) salen más caros que van. Panteón: 5 €.',
          linkUrl: 'https://www.terravision.eu/',
          linkLabel: 'Ver Bus Terravision'
        },
        {
          badge: 'Estrategia de Pagos · Europa e India',
          title: 'Wise (Apple Pay) vs. Banco Falabella',
          route: 'Europa: Wise en Apple Pay con saldo en EUR · India: mantener EUR/USD en Wise (convierte a INR ~0,67%)',
          time: 'Comercios India: cobrar siempre en INR (rechazar DCC) · ATM: retirar bloques ~10.000 INR (PIN 4 dígitos)',
          meta: 'Banco Falabella débito solo como respaldo. Google Pay no disponible. Llevar pequeña reserva EUR/USD en billetes impecables.'
        }
      ]
    },
    {
      id: 'matrimonio',
      title: 'Agenda Matrimonio',
      shortTitle: 'Boda',
      subtitle: 'Manny & Blue · 7–10 ene · Madhur Milan',
      prompt: 'Cuéntame la agenda completa del matrimonio de Manny y Blue, dirección del recinto y recomendaciones de vestimenta.',
      alerts: [
        '8 y 9 ene confirmados en Madhur Milan Party Plot (20–35 min desde el hotel; sumar 20–30 min por tráfico). NO asumir que el Mehndi del 7 ene es ahí hasta confirmación.',
        'Ropa india bienvenida pero NO obligatoria; vestir elegante y respetuoso.'
      ],
      items: [
        {
          badge: 'Recinto principal · 8 y 9 ene',
          title: 'Madhur Milan Party Plot',
          route: 'Vanch Gam Road, Near Express Highway Under Bridge, Near Jay Ambe Fire Works, Ahmedabad, Gujarat 382449',
          time: 'Haldi, Sangeet (8 ene) y Ceremonia principal (9 ene)',
          meta: 'Para Uber verificar siempre dirección y código postal 382449.',
          copyValue: 'Madhur Milan Party Plot, Vanch Gam Road, Near Express Highway Under Bridge, Near Jay Ambe Fire Works, Ahmedabad, Gujarat 382449, India',
          displayLabel: 'Recinto Boda (mostrar al chofer / Uber)',
          displayValue: 'Madhur Milan Party Plot, Vanch Gam Road, Near Express Highway Under Bridge, Near Jay Ambe Fire Works, Ahmedabad, Gujarat 382449, India',
          displaySub: 'Celebraciones principales 8 y 9 ene · 20–35 min desde Maninagar',
          linkUrl: 'https://madhurmilanpartyplot.com/contact-us/',
          linkLabel: 'Web del recinto'
        },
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
        'OBLIGATORIO 72 h antes de India (2–4 ene): completar e-Arrival Card gratuita en indianvisaonline.gov.in/earrival/ usando dirección del hotel en Maninagar.',
        'Fiebre Amarilla: NO requerida (confirmado por escrito por Embajada de India — escala BOG 1h 05m sin salir de tránsito). Llevar captura del correo.',
        'Llevar ETA impresa + comprobante e-Arrival + pasaporte (>6 meses) + Carta de Invitación. Prohibido teléfonos satelitales.'
      ],
      items: [
        {
          badge: 'Trámite 72 h antes · 2–4 ene',
          title: 'e-Arrival Card oficial de India (gratuita)',
          route: 'indianvisaonline.gov.in/earrival/',
          time: 'Completar personalmente entre 2 y 4 ene antes de volar desde Estambul',
          meta: 'No sustituye la e-Visa. Poner historial real (España/Turquía) y dirección del hotel en Maninagar (NO el salón de la boda).',
          linkUrl: 'https://indianvisaonline.gov.in/earrival/',
          linkLabel: 'Abrir formulario e-Arrival'
        },
        {
          badge: 'GRANTED · Válida 04 abr 2027',
          title: 'Francisco Carle',
          route: 'ETA: 902F54AEQ · App ID: I022V0F49826',
          time: 'e-Tourist Visa 30 días, entradas múltiples',
          meta: 'Corrección de género (MALE) verificada e impresa.',
          copyValue: '902F54AEQ',
          displayLabel: 'e-Visa India · Francisco Carle',
          displayValue: '902F54AEQ',
          displaySub: 'App ID: I022V0F49826 · GRANTED hasta 04 abr 2027'
        },
        {
          badge: 'GRANTED · Válida 05 abr 2027',
          title: 'María Pía Rodríguez',
          route: 'ETA: 902F6573Q · App ID: I022V0F46526',
          time: 'e-Tourist Visa 30 días, entradas múltiples',
          meta: 'Aprobada e impresa · Vacuna Tres Vírica al día.',
          copyValue: '902F6573Q',
          displayLabel: 'e-Visa India · María Pía Rodríguez',
          displayValue: '902F6573Q',
          displaySub: 'App ID: I022V0F46526 · GRANTED hasta 05 abr 2027'
        },
        {
          badge: 'GRANTED · Válida 04 abr 2027',
          title: 'Helena y Celeste Carle',
          route: 'Helena: 902F54A5Q · Celeste: 902F5251Q',
          time: 'App IDs: I022V0F49F26 y I022V0F4A726',
          meta: 'Aprobadas e impresas · Vacunas escolares al día.',
          displayLabel: 'e-Visas India · Helena y Celeste',
          displayValue: '902F54A5Q / 902F5251Q',
          displaySub: 'Helena (I022V0F49F26) · Celeste (I022V0F4A726)'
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
          badge: 'India · Hotel Ahmedabad',
          title: 'Prithvi Hotels (Recepción)',
          route: '+91 89800 24295 · +91 94265 04298',
          time: 'LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar',
          meta: 'info@hotelprithvi.in · Fijo: +91 79 2547 1201',
          tel: '+918980024295',
          copyValue: '+91 89800 24295',
          linkUrl: 'https://maps.app.goo.gl/kqVyTUZezpvUAKQ78',
          linkLabel: 'Ver en Google Maps'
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
        },
        {
          badge: 'India · Emergencias',
          title: 'Número de Emergencias en India',
          route: '112',
          time: 'Emergencias nacionales en toda India (policía / ambulancia / bomberos)',
          meta: 'Para atención médica no vital, llamar primero a la central del seguro de viaje.',
          tel: '112',
          copyValue: '112'
        }
      ]
    }
  ],
  timeline: [
    {
      id: 'flight-1',
      date: '2026-12-29',
      startIso: '2026-12-29T16:15:00-03:00',
      category: 'pases',
      badge: 'Vuelo 1 · Check-in listo (6 pax)',
      title: 'Avianca AV116 / AV180 · SCL → BOG → BCN',
      subtitle: 'AV116 sala 15:15 · cierre 15:55 · sale 16:15 (Grupo C) · AV180 sala 20:25 · cierre 21:05 (fila 38)',
      alert: 'Pases QR ya cargados en 🎫 Pases QR · Equipaje de mano: SÍ (sin bodega) · En BOG caminar directo a puerta sin salir de tránsito.',
      copyValue: 'B8DPW7',
      displayLabel: 'PNR Avianca Ida (AV116 / AV180 · 6 pax)',
      displayValue: 'B8DPW7',
      displaySub: 'SCL (T2) sala 15:15 · AV180 fila 38D–38K · Ver 🎫 Pases QR'
    },
    {
      id: 'bcn-arrive',
      date: '2026-12-30',
      startIso: '2026-12-30T13:30:00+01:00',
      category: 'turismo',
      badge: 'Llegada a Barcelona',
      title: 'BCN T1 (13:30) → Av. Meridiana 97 (El Clot)',
      subtitle: 'Bus Transit gratis T1→T2 → Tren R2N (:08/:38, 31 min) con 2× T-Familiar (~24 € i/v los 6) o Van Chofix (39 €)',
      alert: 'Mochilas adelante en estación El Clot. Mañana 31 dic a T2C (PC1092 12:45): tomar R2N 09:26 o 09:56 desde El Clot (directo a T2 sin bus).',
      copyValue: 'Avinguda Meridiana, 97, Sant Martí, 08026 Barcelona, España',
      displayLabel: 'Dirección Barcelona (mostrar al chofer)',
      displayValue: 'Avinguda Meridiana, 97, Sant Martí, 08026 Barcelona, España',
      displaySub: 'Estación Barcelona-El Clot a 230 m (3 min caminando)'
    },
    {
      id: 'flight-2',
      date: '2026-12-31',
      startIso: '2026-12-31T12:45:00+01:00',
      category: 'vuelos',
      badge: 'Vuelo 2 · Año Nuevo en Estambul',
      title: 'Pegasus PC1092 · BCN (T2C) → SAW',
      subtitle: 'Despega 12:45 · Llega 18:20 a SAW (lado asiático) → Airbnb en Sultanahmet (lado europeo)',
      alert: 'Aterrizan en SAW (lado asiático), pero el 4 de enero despegan desde IST (lado europeo).',
      copyValue: '2JEYCA',
      displayLabel: 'PNR Pegasus PC1092 (Claudio)',
      displayValue: '2JEYCA',
      displaySub: 'BCN (T2C) 12:45 → SAW 18:20 · Bundle 20 kg'
    },
    {
      id: 'flight-3',
      date: '2027-01-04',
      startIso: '2027-01-04T14:05:00+03:00',
      category: 'vuelos',
      badge: 'Vuelo 3 · Rumbo a India',
      title: 'Air Arabia G9322 / G9418 · IST → SHJ → AMD',
      subtitle: 'Sale 14:05 desde IST (NO SAW) · 6 pax · Asientos 25B–E, 26D, 26E',
      alert: 'Completar e-Arrival Card (2–4 ene) antes de volar · Tarifa Basic sin bodega (carry-on 7 kg + personal 3 kg).',
      copyValue: '6QC4IP',
      displayLabel: 'PNR Air Arabia Ida (6 pax)',
      displayValue: '6QC4IP',
      displaySub: 'Sale desde IST 14:05 → SHJ → AMD (04:20 +1)'
    },
    {
      id: 'amd-arrive',
      date: '2027-01-05',
      startIso: '2027-01-05T04:20:00+05:30',
      category: 'alojamientos',
      badge: 'Llegada a India',
      title: 'Llegada a Ahmedabad (AMD · 04:20) → Prithvi Hotels',
      subtitle: 'Prithvi Hotels, Balvatika, Maninagar · Recepción +91 89800 24295 · Rajesh +91 70487 89150',
      alert: 'Tener a mano ETA impresa + comprobante e-Arrival + pasaporte + Carta de Invitación + captura correo Embajada.',
      copyValue: 'Prithvi Hotels, LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India',
      displayLabel: 'Prithvi Hotels · Ahmedabad (mostrar al taxista)',
      displayValue: 'Prithvi Hotels — LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India',
      displaySub: 'Recepción: +91 89800 24295 · Rajeshkumar Patel: +91 70487 89150'
    },
    {
      id: 'wedding-1',
      date: '2027-01-07',
      startIso: '2027-01-07T14:30:00+05:30',
      category: 'matrimonio',
      badge: 'Matrimonio · Día 1',
      title: 'Mehndi Celebration (14:30) + Dosa Evening',
      subtitle: 'Henna tradicional, música acústica y cena informal con dosa en vivo',
      alert: 'Paleta sugerida: verdes botánicos y tonos henna.'
    },
    {
      id: 'wedding-2',
      date: '2027-01-08',
      startIso: '2027-01-08T14:00:00+05:30',
      category: 'matrimonio',
      badge: 'Matrimonio · Día 2',
      title: 'Haldi Carnival (14:00) + Sangeet & Dinner (19:30)',
      subtitle: 'Tarde de cúrcuma y juegos · Noche de baile gujarati (Garba y Dandiya Raas)',
      alert: 'Haldi: ropa cómoda lavanda/lila/amarillo que pueda mancharse. Sangeet: ciruela, púrpura y dorado.'
    },
    {
      id: 'wedding-3',
      date: '2027-01-09',
      startIso: '2027-01-09T15:00:00+05:30',
      category: 'matrimonio',
      badge: 'Matrimonio · Ceremonia Principal',
      title: 'The Wedding Ceremony · Manny & Blue (~15:00)',
      subtitle: 'Ceremonia principal gujarati en mandap: Varmala y Mangal Pheras',
      alert: 'Paleta ceremonial: marfil, rojo/vino y dorado.'
    },
    {
      id: 'wedding-4',
      date: '2027-01-10',
      startIso: '2027-01-10T10:00:00+05:30',
      category: 'matrimonio',
      badge: 'Matrimonio · Día 4',
      title: 'Grah Shanti (ritual familiar)',
      subtitle: 'Confirmar horario y dirección exacta con Manny y Blue en terreno.'
    },
    {
      id: 'flight-4',
      date: '2027-01-15',
      startIso: '2027-01-15T05:00:00+05:30',
      category: 'vuelos',
      badge: 'Vuelo 4 · Rumbo a Roma',
      title: 'Air Arabia G9419 / G9668 · AMD → SHJ → FCO',
      subtitle: 'Sale 05:00 · Llega a Roma FCO (T3) a las 11:40 · Check-in Airbnb >16:00',
      alert: 'Escala corta 1h 25m en SHJ (maleta sigue a Roma). Coordinar guarda de maletas con Key&Stay (+39 375 843 9757).',
      copyValue: '6X5UVP',
      displayLabel: 'PNR Air Arabia Vuelta + Airbnb Roma',
      displayValue: '6X5UVP',
      displaySub: 'Airbnb: Clivo di Monte del Gallo, 43, Roma · HMH8MRF4P2'
    },
    {
      id: 'flight-5',
      date: '2027-01-19',
      startIso: '2027-01-19T17:05:00+01:00',
      category: 'vuelos',
      badge: 'Vuelo 5 · Roma → Barcelona',
      title: 'Ryanair FR6342 · FCO → BCN (17:05)',
      subtitle: 'Check-out Airbnb 10:00 · Asientos 23E, 24E, 23F, 24F · Bodega 20 kg c/u',
      alert: 'SOLO boarding pass digital en la app de Ryanair. Tarifa Plus NO incluye carry-on arriba.',
      copyValue: 'D55KXW',
      displayLabel: 'PNR Ryanair (FR6342)',
      displayValue: 'D55KXW',
      displaySub: 'FCO 17:05 → BCN 18:55 · App Ryanair obligatoria'
    },
    {
      id: 'flight-6',
      date: '2027-01-20',
      startIso: '2027-01-20T15:30:00+01:00',
      category: 'vuelos',
      badge: 'Vuelo 6 · Regreso a Chile',
      title: 'Avianca AV181 / AV97 · BCN → BOG → SCL',
      subtitle: 'Sale 15:30 desde BCN (T1) · Llega a Santiago el 21 ene a las 05:45',
      alert: 'Tarifa Classic incluye 1 × 23 kg en bodega por pasajero + carry-on 10 kg.',
      copyValue: 'B8DPW7',
      displayLabel: 'PNR Avianca Regreso (AV181 / AV97)',
      displayValue: 'B8DPW7',
      displaySub: 'BCN (T1) 15:30 → BOG (T1) → SCL (T2) 05:45 (+1)'
    }
  ],
  checklist: [
    { id: 'eta-impresa', group: 'Documentación y salud', text: 'Llevar copia impresa de las e-Visas (ETA) de India de cada pasajero' },
    { id: 'earrival-card', group: 'Documentación y salud', text: 'Completar la e-Arrival Card gratuita de India 72 h antes (2–4 ene) y guardar comprobante offline' },
    { id: 'carta-invitacion', group: 'Documentación y salud', text: 'Imprimir y llevar copia digital de la Carta de Invitación de Rajeshkumar Patel (ya disponible en Docs)' },
    { id: 'correo-embajada', group: 'Documentación y salud', text: 'Guardar captura del correo de la Embajada de India (exención Fiebre Amarilla)' },
    { id: 'pasaportes', group: 'Documentación y salud', text: 'Verificar pasaportes físicos (vigencia >6 meses) — obligatorios también para Airbnb Roma' },
    { id: 'vacuna-srp', group: 'Documentación y salud', text: 'Confirmar vacuna Tres Vírica (SRP) de Francisco en CESFAM Las Compañías' },
    { id: 'seguro-medico', group: 'Documentación y salud', text: 'Llevar póliza y WhatsApp 24/7 del seguro médico de viaje' },
    { id: 'app-ryanair', group: 'Vuelos y equipaje', text: 'Instalar la app oficial de Ryanair y hacer check-in online (no aceptan papel)' },
    { id: 'priority-ryanair', group: 'Vuelos y equipaje', text: 'Definir/comprar Priority & 2 Cabin Bags en Ryanair si vuelven con carry-on arriba' },
    { id: 'medidas-ida', group: 'Vuelos y equipaje', text: 'Validar equipaje de ida: carry-on ≤ 55×35×20 cm (7 kg) + personal ≤ 33×25×15 cm (3 kg)' },
    { id: 'roaming-esim', group: 'Conectividad y reglas', text: 'Activar Roaming Entel o eSIM (Airalo/Holafly) y guardar contactos de soporte Entel' },
    { id: 'adaptador-apps', group: 'Conectividad y reglas', text: 'Llevar adaptador universal (India usa 230V tipos C/D/M) + descargar mapa offline de Ahmedabad y Uber' },
    { id: 'no-satelital', group: 'Conectividad y reglas', text: 'Recordar prohibición estricta de ingresar teléfonos satelitales a India (y regulación restrictiva de alcohol en Gujarat)' }
  ],
  pendientes: [
    {
      title: 'Hotel Barcelona vuelta (19–20 ene), reserva BCN ida y dirección exacta Estambul',
      detail: 'De Barcelona ida (30–31 dic) ya tenemos dirección (Av. Meridiana 97), falta código/check-in; de Barcelona vuelta (19–20 ene) falta hotel completo; de Estambul (Sultanahmet) falta código y dirección exacta.'
    },
    {
      title: 'Seguro médico de viaje',
      detail: 'Falta agregar aseguradora, número de póliza y teléfono/WhatsApp de asistencia 24/7.'
    },
    {
      title: 'PNR familiar de Pegasus (PC1092 · 31 dic)',
      detail: 'El código capturado (2JEYCA) corresponde al ticket de Claudio; verificar el PNR familiar y que indique tarifa BNDL (20 kg).'
    },
    {
      title: 'Lugar del Mehndi (7 ene), horarios finales del matrimonio y e-Visas Claudio/Rocío',
      detail: 'Madhur Milan Party Plot ya está confirmado para 8 y 9 ene; falta confirmar lugar del Mehndi (7 ene), horarios exactos y ETAs de Claudio/Rocío si viajan a India.'
    }
  ],
  smartPatterns: {
    codes: [
      { code: 'B8DPW7', label: 'PNR Avianca' },
      { code: '2JEYCA', label: 'PNR Pegasus' },
      { code: '6QC4IP', label: 'PNR Air Arabia Ida' },
      { code: '6X5UVP', label: 'PNR Air Arabia Vuelta' },
      { code: 'D55KXW', label: 'PNR Ryanair' },
      { code: 'HMH8MRF4P2', label: 'Airbnb Roma' },
      { code: '902F54AEQ', label: 'ETA Francisco' },
      { code: '902F6573Q', label: 'ETA María Pía' },
      { code: '902F54A5Q', label: 'ETA Helena' },
      { code: '902F5251Q', label: 'ETA Celeste' }
    ],
    addresses: [
      {
        keywords: ['meridiana', '08026', 'sant marti'],
        label: 'Alojamiento Barcelona',
        value: 'Avinguda Meridiana, 97, Sant Martí, 08026 Barcelona, España',
        sub: 'A 230 m (3 min) de estación Barcelona-El Clot (tren R2N)'
      },
      {
        keywords: ['prithvi', 'maninagar', 'balvatika', 'lg hospital'],
        label: 'Prithvi Hotels (Ahmedabad)',
        value: 'Prithvi Hotels — LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India',
        sub: 'Recepción: +91 89800 24295 · Rajeshkumar Patel: +91 70487 89150'
      },
      {
        keywords: ['madhur milan', 'vanch gam', '382449'],
        label: 'Madhur Milan (Boda)',
        value: 'Madhur Milan Party Plot, Vanch Gam Road, Near Express Highway Under Bridge, Near Jay Ambe Fire Works, Ahmedabad, Gujarat 382449, India',
        sub: 'Celebraciones principales 8 y 9 ene · 20–35 min desde Maninagar'
      },
      {
        keywords: ['monte del gallo', 'gallo hill', '00165 roma'],
        label: 'Airbnb Roma',
        value: 'Clivo di Monte del Gallo, 43, 00165 Roma RM, Italy',
        sub: 'Reserva HMH8MRF4P2 · Key&Stay +39 375 843 9757'
      }
    ]
  },
  boardingPasses: [
    {
      flightId: 'AV116',
      title: 'Avianca AV116 · Santiago → Bogotá',
      date: 'Martes 29 dic 2026',
      terminals: 'SCL (T2) → BOG (T1)',
      timing: 'En sala: 15:15 · Cierre puertas: 15:55 · Despegue: 16:15 · Llega 20:20',
      pnr: 'B8DPW7',
      note: 'Todos en Grupo C · Equipaje de mano: SÍ (sin bodega) · Lado derecho (filas 28, 29 y 32).',
      seatMap: {
        name: 'AV116-SCL-BOG-Mapa-Asientos.jpg',
        label: 'Mapa de asientos AV116 (SCL → BOG)',
        ext: 'JPG',
        sizeKb: 95,
        url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-Mapa-Asientos.jpg'
      },
      passes: [
        {
          travelerId: 'francisco',
          passenger: 'Francisco Carle',
          initials: 'JC',
          seat: '32K',
          position: 'Ventana',
          group: 'C',
          seq: '0089',
          ticket: '202-2492362072',
          name: 'AV116-SCL-BOG-01-Francisco-32K.jpg',
          label: 'QR AV116 · Francisco (Asiento 32K)',
          ext: 'JPG',
          sizeKb: 75,
          url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-01-Francisco-32K.jpg'
        },
        {
          travelerId: 'mariapia',
          passenger: 'María Pía Rodríguez',
          initials: 'MR',
          seat: '32E',
          position: 'Medio',
          group: 'C',
          seq: '0090',
          ticket: '202-2492362074',
          name: 'AV116-SCL-BOG-02-MariaPia-32E.jpg',
          label: 'QR AV116 · María Pía (Asiento 32E)',
          ext: 'JPG',
          sizeKb: 76,
          url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-02-MariaPia-32E.jpg'
        },
        {
          travelerId: 'celeste',
          familyGroup: true,
          passenger: 'Celeste Carle',
          initials: 'CC',
          seat: '29K',
          position: 'Ventana',
          group: 'C',
          seq: '0091',
          ticket: '202-2492362076',
          name: 'AV116-SCL-BOG-03-Celeste-29K.jpg',
          label: 'QR AV116 · Celeste (Asiento 29K)',
          ext: 'JPG',
          sizeKb: 78,
          url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-03-Celeste-29K.jpg'
        },
        {
          travelerId: 'helena',
          familyGroup: true,
          passenger: 'Helena Carle',
          initials: 'HC',
          seat: '29D',
          position: 'Pasillo',
          group: 'C',
          seq: '0092',
          ticket: '202-2492362077',
          name: 'AV116-SCL-BOG-04-Helena-29D.jpg',
          label: 'QR AV116 · Helena (Asiento 29D)',
          ext: 'JPG',
          sizeKb: 74,
          url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-04-Helena-29D.jpg'
        },
        {
          travelerId: 'claudio',
          passenger: 'Claudio Pérez',
          initials: 'CP',
          seat: '29E',
          position: 'Medio',
          group: 'C',
          seq: '0087',
          ticket: '202-2492362073',
          lifemiles: '00155120560',
          name: 'AV116-SCL-BOG-05-Claudio-29E.jpg',
          label: 'QR AV116 · Claudio (Asiento 29E)',
          ext: 'JPG',
          sizeKb: 75,
          url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-05-Claudio-29E.jpg'
        },
        {
          travelerId: 'rocio',
          passenger: 'Rocío Zacconi',
          initials: 'MZ',
          seat: '28D',
          position: 'Pasillo',
          group: 'C',
          seq: '0088',
          ticket: '202-2492362075',
          name: 'AV116-SCL-BOG-06-Rocio-28D.jpg',
          label: 'QR AV116 · Rocío (Asiento 28D)',
          ext: 'JPG',
          sizeKb: 76,
          url: '/api/doc?file=boarding-passes/AV116-SCL-BOG-06-Rocio-28D.jpg'
        }
      ]
    },
    {
      flightId: 'AV180',
      title: 'Avianca AV180 · Bogotá → Barcelona',
      date: 'Martes 29 dic 2026',
      terminals: 'BOG (T1) → BCN (T1)',
      timing: 'En sala: 20:25 · Cierre puertas: 21:05 · Despegue: 21:25 · Llega 30 dic 13:30',
      pnr: 'B8DPW7',
      note: '¡Todos los 6 en fila 38! Grupo F (38D–F centro) y Grupo E (38G–K derecha) · Equipaje de mano: SÍ.',
      seatMap: {
        name: 'AV180-BOG-BCN-Mapa-Asientos.jpg',
        label: 'Mapa de asientos AV180 (BOG → BCN)',
        ext: 'JPG',
        sizeKb: 65,
        url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-Mapa-Asientos.jpg'
      },
      passes: [
        {
          travelerId: 'francisco',
          passenger: 'Francisco Carle',
          initials: 'JC',
          seat: '38E',
          position: 'Medio centro',
          group: 'F',
          seq: '0121',
          ticket: '202-2492362072',
          name: 'AV180-BOG-BCN-01-Francisco-38E.jpg',
          label: 'QR AV180 · Francisco (Asiento 38E)',
          ext: 'JPG',
          sizeKb: 75,
          url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-01-Francisco-38E.jpg'
        },
        {
          travelerId: 'mariapia',
          passenger: 'María Pía Rodríguez',
          initials: 'MR',
          seat: '38D',
          position: 'Pasillo centro',
          group: 'F',
          seq: '0122',
          ticket: '202-2492362074',
          name: 'AV180-BOG-BCN-02-MariaPia-38D.jpg',
          label: 'QR AV180 · María Pía (Asiento 38D)',
          ext: 'JPG',
          sizeKb: 77,
          url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-02-MariaPia-38D.jpg'
        },
        {
          travelerId: 'celeste',
          familyGroup: true,
          passenger: 'Celeste Carle',
          initials: 'CC',
          seat: '38K',
          position: 'Ventana der.',
          group: 'E',
          seq: '0123',
          ticket: '202-2492362076',
          name: 'AV180-BOG-BCN-03-Celeste-38K.jpg',
          label: 'QR AV180 · Celeste (Asiento 38K)',
          ext: 'JPG',
          sizeKb: 78,
          url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-03-Celeste-38K.jpg'
        },
        {
          travelerId: 'helena',
          familyGroup: true,
          passenger: 'Helena Carle',
          initials: 'HC',
          seat: '38G',
          position: 'Pasillo der.',
          group: 'E',
          seq: '0124',
          ticket: '202-2492362077',
          name: 'AV180-BOG-BCN-04-Helena-38G.jpg',
          label: 'QR AV180 · Helena (Asiento 38G)',
          ext: 'JPG',
          sizeKb: 76,
          url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-04-Helena-38G.jpg'
        },
        {
          travelerId: 'claudio',
          passenger: 'Claudio Pérez',
          initials: 'CP',
          seat: '38J',
          position: 'Medio der.',
          group: 'E',
          seq: '0119',
          ticket: '202-2492362073',
          lifemiles: '00155120560',
          name: 'AV180-BOG-BCN-05-Claudio-38J.jpg',
          label: 'QR AV180 · Claudio (Asiento 38J)',
          ext: 'JPG',
          sizeKb: 76,
          url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-05-Claudio-38J.jpg'
        },
        {
          travelerId: 'rocio',
          passenger: 'Rocío Zacconi',
          initials: 'MZ',
          seat: '38F',
          position: 'Pasillo centro',
          group: 'F',
          seq: '0120',
          ticket: '202-2492362075',
          name: 'AV180-BOG-BCN-06-Rocio-38F.jpg',
          label: 'QR AV180 · Rocío (Asiento 38F)',
          ext: 'JPG',
          sizeKb: 78,
          url: '/api/doc?file=boarding-passes/AV180-BOG-BCN-06-Rocio-38F.jpg'
        }
      ]
    }
  ],
  offlineIntents: [
    {
      id: 'avianca_ida',
      pattern: '(av116|av180|avianca|mi\\s*asiento|mis\\s*asientos|asiento|asientos|boarding|pase\\s*de\\s*abordar|pases|qr|puerta|cierre\\s*de\\s*puertas|tiempo\\s*en\\s*sala|grupo\\s*de\\s*embarque|lifemiles|ticket)',
      excludePattern: '(ryanair|air\\s*arabia|pegasus|fr6342|g9322|pc1092)',
      answer:
        '### Avianca Ida · 29 dic 2026 (`PNR B8DPW7` · 6 pax · Equipaje de mano: SÍ)\n\n' +
        '- **`AV116` (`SCL` T2 → `BOG` T1):** En sala **15:15** · Cierre puertas **15:55** · Sale **16:15** · Todos en **Grupo C**.\n' +
        '  - Asientos: **Francisco `32K`** (ventana), **María Pía `32E`** (medio), **Celeste `29K`** (ventana), **Helena `29D`** (pasillo), **Claudio `29E`** (medio), **Rocío `28D`** (pasillo).\n' +
        '- **`AV180` (`BOG` T1 → `BCN` T1):** En sala **20:25** · Cierre puertas **21:05** · Sale **21:25** · **¡Todos en fila 38!**\n' +
        '  - Centro (**Grupo F**): **María Pía `38D`** · **Francisco `38E`** · **Rocío `38F`**.\n' +
        '  - Derecha (**Grupo E**): **Helena `38G`** · **Claudio `38J`** · **Celeste `38K`**.\n\n' +
        '> Abre la tarjeta **🎫 Pases QR** en la app para mostrar tu código QR y los mapas de asientos.',
      byTraveler: {
        francisco:
          '\n\n**Tus asientos (Francisco):** `AV116` **`32K`** (ventana, Grupo C) · `AV180` **`38E`** (medio centro, Grupo F) · Ticket `202-2492362072`. *(Hijas: Celeste `29K`/`38K`, Helena `29D`/`38G`).*',
        mariapia:
          '\n\n**Tus asientos (María Pía):** `AV116` **`32E`** (medio, Grupo C) · `AV180` **`38D`** (pasillo centro, Grupo F) · Ticket `202-2492362074`. *(Hijas: Celeste `29K`/`38K`, Helena `29D`/`38G`).*',
        claudio:
          '\n\n**Tus asientos (Claudio):** `AV116` **`29E`** (medio, Grupo C) · `AV180` **`38J`** (medio derecha, Grupo E) · Ticket `202-2492362073` · LifeMiles `00155120560`.',
        rocio:
          '\n\n**Tus asientos (Rocío):** `AV116` **`28D`** (pasillo, Grupo C) · `AV180` **`38F`** (pasillo centro, Grupo F) · Ticket `202-2492362075`.'
      }
    },
    {
      id: 'fiebre_amarilla',
      pattern: '(fiebre\\s*amarilla|vacuna|vacunas|srp|sarampion|cesfam)',
      answer:
        '### Fiebre Amarilla y Vacunas\n\n' +
        '- **Fiebre Amarilla: NO se requiere certificado para India.**\n' +
        '- **Por qué:** la escala en Bogotá (`BOG`) con Avianca es de solo **1h 05m sin salir de zona de tránsito internacional** (y además llegan a India más de 6 días después).\n' +
        '- **Respaldo oficial:** confirmado por escrito por la Embajada de India en Santiago (`cons.santiago@mea.gov.in`, `+56 2 2228 4141`). *Recomendación:* llevar captura del correo en el celular.',
      byTraveler: {
        francisco: '\n- **Tu vacuna SRP (Francisco):** programada en **CESFAM Las Compañías** presentando los tickets a India.',
        mariapia: '\n- **Tu vacuna SRP (María Pía):** ya estás vacunada. Celeste y Helena están al día por calendario escolar.',
        default: '\n- **Tres Vírica (SRP):** María Pía vacunada; Francisco programado en CESFAM Las Compañías; Celeste y Helena al día.'
      }
    },
    {
      id: 'estambul',
      pattern: '(estambul|istanbul|sabiha|\\bsaw\\b|\\bist\\b)',
      excludePattern: '(hotel|alojamiento|dormir|airbnb|sultanahmet|gratis|gratuito|gratuitos|visitar|turismo|sin\\s*reserva|traslado|traslados|van|metro|havaist|havabus|istanbulkart|mezquita|bazar|que\\s*hacer|que\\s*ver|presupuesto)',
      answer:
        '### Aeropuertos en Estambul (`SAW` vs. `IST`)\n\n' +
        '> ⚠️ **¡Ojo! Son dos aeropuertos distintos en lados opuestos de la ciudad.**\n\n' +
        '- **Llegada (31 dic · 18:20):** aterrizan en **Sabiha Gökçen (`SAW`, lado asiático)** en **Pegasus `PC1092`** desde `BCN` (T2C) a las 12:45 (`PNR 2JEYCA` ticket Claudio · tarifa `BNDL` 20 kg).\n' +
        '- **Salida a India (4 ene · 14:05):** despegan desde **Istanbul Airport (`IST`, lado europeo)** en **Air Arabia `G9322 / G9418`** (`IST` → `SHJ` 4h 50m → `AMD` 04:20 +1 · `PNR 6QC4IP`, 6 pax, asientos **25B, 25C, 25D, 26D, 25E, 26E**).',
      byTraveler: {
        claudio: '\n- **Nota para Claudio:** ambas reservas de Estambul (Pegasus `2JEYCA` y Air Arabia `6QC4IP` de 6 pax) están asociadas a tu nombre.',
        rocio: '\n- **Nota para Rocío:** estos vuelos de Estambul (Pegasus y Air Arabia `6QC4IP` de 6 pax) están en las reservas de Claudio.'
      }
    },
    {
      id: 'ryanair',
      pattern: '(ryanair|fr6342|priority|boarding\\s*pass|pase\\s*de\\s*abordar)',
      answer:
        '### Ryanair `FR6342` (Roma `FCO` → Barcelona `BCN` · 19 ene 17:05)\n\n' +
        '- **PNR:** `D55KXW` · **Tarifa:** `Plus` (4 pax) · **Asientos:** `23E, 24E, 23F, 24F`.\n' +
        '- **Boarding pass:** **NO acepta papel.** Es obligatorio hacer check-in online y mostrar los pases desde la **app oficial de Ryanair**.\n' +
        '- **Equipaje incluido:** 1 artículo personal (`40×30×20 cm`) + **1 maleta en bodega de 20 kg** por persona (pueden promediar los 80 kg totales de la reserva, máx. 32 kg por maleta).\n' +
        '- **Carry-on arriba NO incluido:** para subir carry-on (`55×40×20 cm` / 10 kg), agreguen **Priority & 2 Cabin Bags** online post-reserva (**€19,99 a €45,50/pax**). Alternativa: bodega extra 10 kg (€24–€75) o 2ª maleta de 20 kg (€39,99–€75).'
    },
    {
      id: 'traje',
      pattern: '(traje|sastre|entrepierna|manga|chaqueta|pecho|cintura)',
      answer:
        '### Medidas del traje de Francisco (en cm)\n\n' +
        'Enviadas al sastre en India el 21 dic 2026:\n\n' +
        '- **Parte superior:** Pecho **116** · Cintura natural **112** · Cadera **116** · Hombros **55** · Cuello **50** · Largo manga **71** · Largo chaqueta **75**.\n' +
        '- **Pantalón:** Cintura pantalón **113** · Entrepierna **81** · Largo exterior **105**.'
    },
    {
      id: 'equipaje',
      pattern: '(equipaje|maleta|maletas|medida|medidas|kilo|kilos|peso|carry|bodega|cabina|articulo\\s*personal)',
      answer:
        '### Regla de Oro Universal de Equipaje\n\n' +
        'Cumple con las **4 aerolíneas** (Avianca, Pegasus, Air Arabia y Ryanair) sin excepción:\n\n' +
        '- **Artículo personal (bajo asiento):** máx. **33 × 25 × 15 cm** y **3 kg** (bolso o mochila blanda).\n' +
        '- **Maleta de cabina / carry-on (arriba):** máx. **55 × 35 × 20 cm** (con ruedas/manillas) y **7 kg** *(en Ryanair requiere agregar Priority)*.\n' +
        '- **Maleta de bodega (toda la vuelta):** máx. **158 cm lineales** (alto+ancho+fondo, talla M/L 26"–28") y **20 kg**.\n\n' +
        '> **Estrategia práctica:** a la **ida** viajar solo con carry-on (7 kg) + artículo personal (3 kg) porque Avianca Light y Air Arabia Basic no incluyen bodega. A la **vuelta** tienen bodega incluida en los 3 vuelos (30 kg → **20 kg Ryanair** → 23 kg Avianca).'
    },
    {
      id: 'visas',
      pattern: '(visa|visas|evisa|\\beta\\b|inmigracion|migracion|pasaporte|biometrico)',
      answer:
        '### e-Visas de India e Inmigración\n\n' +
        '- **Francisco:** ETA `902F54AEQ` (`I022V0F49826`) · GRANTED hasta 04 abr 2027 *(género MALE corregido e impreso)*\n' +
        '- **María Pía:** ETA `902F6573Q` (`I022V0F46526`) · GRANTED hasta 05 abr 2027\n' +
        '- **Helena:** ETA `902F54A5Q` (`I022V0F49F26`) · GRANTED hasta 04 abr 2027\n' +
        '- **Celeste:** ETA `902F5251Q` (`I022V0F4A726`) · GRANTED hasta 04 abr 2027\n\n' +
        '**Obligatorio al llegar a Ahmedabad (`AMD`):** llevar **ETA impresa** + **pasaporte original** (>6 meses vigencia) + **Carta de Invitación** de Rajeshkumar Patel (`+91 70487 89150`). En `AMD` se capturan biométricos. **Prohibido ingresar teléfonos satelitales.**',
      byTraveler: {
        claudio: '\n\n> **Claudio y Rocío:** sus e-Visas aún figuran como `[Completar]` (cartas de invitación emitidas el 19 dic 2026).',
        rocio: '\n\n> **Rocío y Claudio:** sus e-Visas aún figuran como `[Completar]` (cartas de invitación emitidas el 19 dic 2026).'
      }
    },
    {
      id: 'roaming',
      pattern: '(entel|roaming|esim|airalo|holafly|chip|internet|celular|iphone)',
      answer:
        '### Conectividad y Soporte Entel Roaming\n\n' +
        '- **Entel Roaming desde Chile:** `*101`\n' +
        '- **Entel Roaming desde el extranjero:** `+56 2 2927 4025`\n' +
        '- **WhatsApp Entel (Chile y extranjero):** `+56 9 3407 2243`\n\n' +
        '**Comparativa evaluada (2 líneas por 23 días · iPhone 12 mini y iPhone 11 Dual SIM):**\n' +
        '- **Airalo Global 10 GB (30 días):** ~$50.800 CLP total.\n' +
        '- **Entel Plan Libre con Roaming (15 GB c/u):** $59.980 CLP tarifa lista (baja con *Te Sumo*).\n' +
        '- **Entel Bolsas Roaming 5 GB c/u:** $69.980 CLP total.\n' +
        '- **Holafly Plan Light 25 GB c/u:** ~$101.400 CLP total.'
    },
    {
      id: 'earrival',
      pattern: '(e.?arrival|earrival|formulario\\s*de\\s*entrada|tarjeta\\s*de\\s*llegada)',
      answer:
        '### e-Arrival Card de India (Obligatoria y Gratuita)\n\n' +
        '- **Cuándo hacerla:** dentro de las **72 horas anteriores a llegar a India** (entre el **2 y el 4 de enero de 2027**, antes de volar desde Estambul).\n' +
        '- **Dónde:** solo en el portal oficial [indianvisaonline.gov.in/earrival/](https://indianvisaonline.gov.in/earrival/).\n' +
        '- **Qué pide:** pasaporte, nacionalidad, fecha de llegada, propósito del viaje, **historial real de países/escalas** (incluir España y Turquía) y **dirección del primer hotel en India**: `Prithvi Hotels, LG Hospital Rd, Opp. L.G. Ground, Balvatika, Maninagar, Ahmedabad, Gujarat 380008, India` *(NO poner la dirección del salón de la boda)*.\n' +
        '- **Importante:** NO sustituye la e-Visa; cada persona debe completarla y guardar el comprobante offline.'
    },
    {
      id: 'madhur_milan',
      pattern: '(madhur|milan|salon|salones|recinto|party\\s*plot|donde\\s*es\\s*la\\s*boda|lugar\\s*de\\s*la\\s*boda)',
      answer:
        '### Recinto del Matrimonio: Madhur Milan Party Plot\n\n' +
        '- **Dirección confirmada (8 y 9 de enero — Haldi, Sangeet y Ceremonia):** `Vanch Gam Road, Near Express Highway Under Bridge, Near Jay Ambe Fire Works, Ahmedabad, Gujarat 382449, India`.\n' +
        '- **Traslado desde el hotel (Maninagar):** ~**20–35 min** en auto/Uber (sumar **20–30 min extra** de margen por tráfico de tarde/noche; verificar código postal `382449` en Uber).\n' +
        '- **Importante sobre el 7 de enero:** NO dar por confirmado que el **Mehndi** sea en Madhur Milan hasta confirmación de los novios.'
    },
    {
      id: 'guia_ahmedabad',
      pattern: '(rupia|rupias|\\binr\\b|dinero|efectivo|cajero|atm|upi|uber|enchufe|enchufes|voltaje|adaptador|alcohol|templo|templos|agua|hielo|perros|monos|zomato|swiggy|uttarayan|diferencia\\s*horaria|hora\\s*en\\s*chile)',
      answer:
        '### Guía Práctica en Ahmedabad (Blue & Manny)\n\n' +
        '- **Dinero y Rupias (INR):** ref. `US$1 ≈ ₹95` / `€1 ≈ ₹106`. No depender de cambiar `CLP` en Ahmedabad; llevar tarjeta internacional + algo de USD/EUR y **₹1.000–2.000 en billetes pequeños**. En datáfonos elegir siempre cobrar en **INR** (no depender de UPI).\n' +
        '- **Uber y transporte:** categorías Go, Premier y XL. Verificar matrícula/nombre/foto, nunca cancelar para ir por fuera de la app y sumar 20–30 min por tráfico.\n' +
        '- **Enchufes y cotidianos:** **230 V / 50 Hz**, tipos **C, D y M** (adaptador universal) · **Gujarat restringe alcohol** · En templos cubrir hombros/rodillas y quitarse calzado · Solo agua embotellada sellada, evitar hielo incierto, no tocar perros ni monos.\n' +
        '- **Apps clave:** Uber, Google Maps (mapa offline de Ahmedabad), WhatsApp, Google Translate (hindi/gujarati offline), Wise/XE.\n' +
        '- **Diferencia horaria (9 ene):** Ahmedabad (`UTC+5:30`) va **`+8 h 30 min`** delante de Santiago (18:30 en India = 10:00 AM en Chile).\n' +
        '- **Emergencias en India:** **`112`**.'
    },
    {
      id: 'wise_pagos',
      pattern: '(wise|falabella|apple\\s*pay|google\\s*pay|\\bdcc\\b|medio\\s*de\\s*pago|medios\\s*de\\s*pago|como\\s*pagar|tarjeta\\s*digital|doble\\s*conversion|cajero|cajeros|retirar\\s*efectivo)',
      answer:
        '### Estrategia de Pagos: Wise (Apple Pay) vs. Banco Falabella\n\n' +
        '- **Europa (Barcelona y Roma):** priorizar la **tarjeta digital Wise en Apple Pay** con saldo convertido previamente a **Euros (EUR)** desde la app (evita comisiones bancarias y malos tipos de cambio). Usar débito **Banco Falabella** solo como respaldo. *(Google Pay no está disponible).*\n' +
        '- **India (Rupias - INR):**\n' +
        '  - **No hacer doble conversión:** mantener el saldo en **EUR** (o USD) en Wise y dejar que convierta automáticamente a INR al tipo de cambio interbancario (**~0,67 % comisión**).\n' +
        '  - **En comercios:** pagar siempre seleccionando **INR** en el datáfono y **rechazar DCC** (conversión a moneda local).\n' +
        '  - **Cajeros ATM:** retirar en bloques de **~10.000 INR** (los cajeros cobran 150–300 INR por giro y piden **PIN de 4 dígitos**). Llevar pequeña reserva de EUR/USD en billetes impecables.'
    },
    {
      id: 't_familiar_r2n',
      pattern: '(t.?familiar|t.?mobilitat|rodalies|r2n|r2\\s*nord|el\\s*clot|bus\\s*transit|meridiana\\s*97|chofix)',
      answer:
        '### Transporte Barcelona (`BCN` ↔ `Avinguda Meridiana, 97`) — 6 personas\n\n' +
        '- **Opción más económica (~24 € ida y vuelta total):** **Tren Rodalies R2 Nord + 2 abonos T-Familiar (1 zona)** (`11,50 €` por 8 viajes compartibles + `1 €` cartón *T-mobilitat*). Son 16 viajes: cubren ida y vuelta de los 6 (12 viajes) y sobran **4 viajes** para metro/bus.\n' +
        '- **Opción puerta a puerta:** **Van privada Chofix** **39 €/trayecto** (78 € i/v, Mercedes hasta 8 plazas, reservar ida y vuelta por separado).\n' +
        '- **Ida (30 dic · llegada `AV180` T1 13:30):** Bus Transit gratuito T1→T2 (~10 min) → pasarela cubierta frente a T2B → estación **Aeroport T2** → tren **R2 Nord** (sale minutos **:08** y **:38**, ~31 min) → bajar en **Barcelona-El Clot** y caminar **3 min (230 m)** a Av. Meridiana 97.\n' +
        '- **Vuelta (31 dic · salida `PC1092` T2C 12:45):** caminar 3 min a **Barcelona-El Clot** → **R2 Nord** dirección *Aeroport* (minutos **:26** y **:56**, ~30 min) → deja directo en **T2** (sin bus lanzadera). **Trenes recomendados:** **09:26** (llega ~09:56) o **09:56** (llega ~10:26).\n' +
        '> *Seguridad:* en estación El Clot llevar mochilas adelante y pertenencias vigiladas.'
    },
    {
      id: 'turismo_traslados_europa',
      pattern: '(terravision|havaist|havabus|istanbulkart|leonardo\\s*express|fl1|van\\s*privada|furgoneta|traslado|traslados|gratis|gratuito|gratuitos|sin\\s*reserva|que\\s*hacer|que\\s*ver|visitar|turismo|paseo|mezquita|bazar|bunkers|montjuic|trevi|navona|panteon|borghese|presupuesto\\s*diario)',
      excludePattern: '(ahmedabad|madhur|milan|maninagar|prithvi|india)',
      answer:
        '### Turismo Gratuito y Traslados para 6 Personas (Barcelona · Estambul · Roma)\n\n' +
        '**🇪🇸 Barcelona (`BCN` ↔ Av. Meridiana 97):**\n' +
        '- **Traslado (6 pax):** **Rodalies R2N + 2× T-Familiar** **~24 € ida y vuelta total** (estación *El Clot* a 3 min; sobran 4 viajes) · **Van Chofix** **39 €/trayecto** (78 € i/v) · Metro L9 Sud **33–35 €/trayecto** · 2 taxis **80–110 €**.\n' +
        '- **Gratis sin reserva:** Barri Gòtic y El Born, La Rambla y Boqueria (lun–sáb), Bunkers del Carmel, Montjuïc, La Virreina, Santa Maria del Mar y Catedral (culto), Museu Marítim (dom. 15:00+).\n' +
        '- **Presupuesto ref.:** 55–90 €/persona/día.\n\n' +
        '**🇹🇷 Estambul (`SAW` llegada / `IST` salida → Sultanahmet):**\n' +
        '- **Traslado (6 pax):** **Van privada** **45–65 €/trayecto** (recomendada) · Metro M4 (`SAW`) / M11 (`IST`) **1–1,50 €/pax** con *Istanbulkart* · Bus Havabus/Havaist **5–7 €/pax** · Uber/BiTaksi Vito **35–55 €**.\n' +
        '- **Gratis sin reserva:** Mezquita Azul (vestimenta modesta, cierra en rezos), Süleymaniye, Gran Bazar (cierra dom.) y Bazar Egipcio, Balat y Fener, Parque Gülhane, Pierre Loti, Ortaköy y SALT Galata *(Santa Sofía cuesta 25 €)*.\n' +
        '- **Presupuesto ref.:** 30–50 €/persona/día.\n\n' +
        '**🇮🇹 Roma (`FCO` → Centro / Alojamiento):**\n' +
        '- **Traslado (6 pax):** **Van privada** **65–85 €/trayecto** (más barata que Leonardo Express 14 €/pax = 84 € y que 2 taxis = 110 €) · Bus Terravision/SIT/TAM **6–7 €/pax** a Termini · Tren FL1 **8 €/pax**.\n' +
        '- **Gratis sin reserva:** Fontana di Trevi, Piazza Navona, Piazza di Spagna, Basílica de San Pedro, Vittoriano, iglesias con Caravaggio y Miguel Ángel (*San Luigi dei Francesi*, *Santa Maria del Popolo*, *San Pietro in Vincoli*), Villa Borghese, Jardín de los Naranjos y Museo Barracco *(Panteón cuesta 5 €)*.\n' +
        '- **Presupuesto ref.:** 55–95 €/persona/día.'
    },
    {
      id: 'clima',
      pattern: '(clima|tiempo|temperatura|temperaturas|pronostico|lluvia|llueve|frio|calor|abrigo|chaqueta|paraguas|ropa|empacar|vestir|vestuario)',
      excludePattern: '(traje|sastre|paleta|colores)',
      answer:
        '### Clima, Temperaturas y Ropa por Ciudad\n\n' +
        '- **Barcelona (30–31 dic y 19–20 ene):** **13–15 °C** día / **5–8 °C** noche. Invierno templado, brisa húmeda y pocas lluvias. *Capas + chaqueta cortaviento.*\n' +
        '- **Estambul (31 dic – 4 ene):** **9–11 °C** día / **3–5 °C** noche. **El tramo más frío y lluvioso** (viento *Poyraz*, lloviznas). *Chaqueta impermeable/cortaviento, primera capa térmica, bufanda, gorro y zapatos resistentes al agua.*\n' +
        '- **Ahmedabad, India (5 – 15 ene):** **28–29 °C** día / **12–15 °C** noche. **Seco y soleado (~0 % lluvia)**, tardes cálidas y noches frescas (14 ene es festival *Uttarayan*). *Algodón liviano y bloqueador de día + chal/chaqueta liviana para las noches de la boda.*\n' +
        '- **Roma (15 – 19 ene):** **12–14 °C** día / **3–4 °C** noche. Mañanas heladas y lluvias ocasionales. *Abrigo por capas, bufanda, paraguas compacto y suela de goma para adoquines.*\n\n' +
        '> **Tip para el carry-on de 7 kg a la ida:** viajen con la chaqueta impermeable/cortaviento y el calzado más pesado **puestos en el avión** para no gastar peso ni espacio del carry-on.'
    },
    {
      id: 'trabajo',
      pattern: '(trabajo|remoto|thomson|reuters|libre|libres|recuperar|horas|enzo)',
      answer:
        '### Plan de Trabajo Remoto (Thomson Reuters — Francisco)\n\n' +
        '- **Días libres solicitados:** jueves **31 dic 2026** y lunes **4 ene 2027** (respaldo coordinado con **Enzo Lepe**).\n' +
        '- **Días con recuperación de horas en la tarde:** miércoles **30 dic 2026**, viernes **15 ene**, lunes **18 ene** y miércoles **20 ene 2027**.'
    }
  ]
};

/**
 * Genera 3 preguntas de seguimiento relevantes según el tema consultado (0 ms de latencia extra).
 */
export function buildFollowUpSuggestions(question = '', answer = '') {
  const text = `${question} ${answer}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const pools = [
    {
      match: /(estambul|istanbul|saw|ist|pegasus|arabia)/,
      suggestions: [
        '¿Cuáles son nuestros asientos y PNR de Air Arabia a India?',
        '¿Qué equipaje podemos llevar en Pegasus y Air Arabia?',
        '¿A qué hora llegamos al hotel en Ahmedabad?'
      ]
    },
    {
      match: /(ryanair|priority|boarding|roma|airbnb|fco)/,
      suggestions: [
        '¿Cuánto cuesta agregar Priority & 2 Cabin Bags en Ryanair?',
        '¿Cuáles son la dirección y horarios del Airbnb en Roma?',
        '¿Cuánto equipaje de bodega tenemos en toda la vuelta?'
      ]
    },
    {
      match: /(equipaje|maleta|medida|kilo|bodega|cabina|carry)/,
      suggestions: [
        '¿Qué conviene hacer con el carry-on en Ryanair?',
        '¿Qué incluye cada vuelo en equipaje de ida y vuelta?',
        '¿Cómo funciona el promedio de peso en Ryanair?'
      ]
    },
    {
      match: /(fiebre|amarilla|vacuna|visa|eta|migracion|pasaporte|embajada)/,
      suggestions: [
        '¿Qué documentos obligatorios hay que mostrar al llegar a India?',
        '¿Cuáles son los números de ETA aprobados de la familia?',
        '¿Cuál es el teléfono de soporte 24/7 de e-Visa y la Embajada?'
      ]
    },
    {
      match: /(boda|matrimonio|mehndi|haldi|sangeet|dosa|shanti|traje|manny|blue)/,
      suggestions: [
        '¿Qué colores o vestimenta corresponden a cada evento de la boda?',
        '¿Cuál es la dirección del hotel en Ahmedabad y el contacto local?',
        '¿Qué medidas de traje envió Francisco al sastre?'
      ]
    },
    {
      match: /(chofix|terravision|havaist|havabus|istanbulkart|rodalies|traslado|van|gratis|gratuito|turismo|mezquita|bazar|bunkers|trevi|presupuesto|meridiana)/,
      suggestions: [
        '¿Cuánto cuesta la furgoneta Chofix desde BCN a Av. Meridiana 97?',
        '¿Qué traslados convienen para 6 personas en Estambul y Roma?',
        '¿Qué lugares gratuitos sin reserva podemos visitar en Roma y Estambul?'
      ]
    },
    {
      match: /(clima|tiempo|temperatura|pronostico|lluvia|frio|calor|ropa|abrigo|chaqueta|empacar)/,
      suggestions: [
        '¿Qué equipaje y medidas podemos llevar a la ida y a la vuelta?',
        '¿Qué colores o vestimenta corresponden a cada evento de la boda?',
        '¿Cuál es la temperatura en Estambul y Roma?'
      ]
    },
    {
      match: /(entel|roaming|esim|airalo|holafly|internet|telefono|contacto)/,
      suggestions: [
        '¿Cuál es la comparativa de precios entre Entel, Airalo y Holafly?',
        '¿Qué contactos de emergencia tenemos en India y Roma?',
        '¿Qué datos siguen pendientes por completar antes de viajar?'
      ]
    }
  ];

  const qNorm = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const pool of pools) {
    if (pool.match.test(text)) {
      return pool.suggestions
        .filter((s) => !qNorm.includes(s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 18)))
        .slice(0, 3);
    }
  }

  return [
    '¿Cuál es la regla de oro de medidas y peso del equipaje?',
    '¿Cuál es la agenda completa del matrimonio de Manny y Blue?',
    '¿Qué alertas críticas de aeropuertos no podemos olvidar?'
  ];
}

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
  ['trabajo', 'remoto', 'thomson', 'reuters', 'libre', 'libres', 'horas', 'enzo'],
  ['clima', 'tiempo', 'temperatura', 'pronostico', 'lluvia', 'frio', 'calor', 'abrigo', 'chaqueta', 'ropa', 'empacar'],
  ['turismo', 'gratis', 'gratuito', 'gratuitos', 'traslado', 'traslados', 'van', 'furgoneta', 'chofix', 'terravision', 'havaist', 'havabus', 'istanbulkart', 'rodalies', 'metro', 'taxi', 'mezquita', 'bazar', 'bunkers', 'trevi', 'presupuesto', 'meridiana']
];

export function buildLocalFallbackAnswer(question, customBanner = null) {
  const combinedDoc = getOfflineMasterDocument();
  const normalized = question
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const sections = combinedDoc.split(/\n(?=## \d+\.)/).slice(1);
  // Omitir sección final de prompt interno si existiera
  const searchable = sections.filter((s) => !/^## \d+\.\s*Prompt de Sistema/i.test(s));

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
