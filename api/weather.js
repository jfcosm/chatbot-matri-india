import { getSession, sendJson } from '../server/auth.js';

export const TRIP_CITIES = [
  {
    id: 'barcelona',
    name: 'Barcelona',
    country: 'España',
    flag: '🇪🇸',
    lat: 41.3874,
    lon: 2.1686,
    timezone: 'Europe/Madrid',
    stayLabel: '30–31 dic y 19–20 ene',
    stayDates: ['2026-12-30', '2026-12-31', '2027-01-19', '2027-01-20'],
    climateAvg: 'Máx. 13–15 °C · Mín. 5–8 °C · Brisa húmeda mediterránea, pocas lluvias',
    packingTip: 'Capas + chaqueta/parka liviana cortaviento y zapatillas cómodas.'
  },
  {
    id: 'estambul',
    name: 'Estambul',
    country: 'Turquía',
    flag: '🇹🇷',
    lat: 41.0082,
    lon: 28.9784,
    timezone: 'Europe/Istanbul',
    stayLabel: '31 dic – 4 ene',
    stayDates: ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
    climateAvg: 'Máx. 9–11 °C · Mín. 3–5 °C · Frío húmedo, viento Poyraz y alta probabilidad de lluvia',
    packingTip: 'Chaqueta impermeable/cortaviento (llevar puesta en avión), bufanda, gorro y calzado resistente al agua.'
  },
  {
    id: 'ahmedabad',
    name: 'Ahmedabad',
    country: 'India',
    flag: '🇮🇳',
    lat: 23.0225,
    lon: 72.5714,
    timezone: 'Asia/Kolkata',
    stayLabel: '5 – 15 ene',
    stayDates: [
      '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09',
      '2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15'
    ],
    climateAvg: 'Máx. 28–29 °C · Mín. 12–15 °C · Seco, soleado, casi 0 % lluvia · Noches frescas',
    packingTip: 'Algodón liviano y bloqueador/lentes de día + chal, chaleco o chaqueta liviana para noches de boda y madrugadas.'
  },
  {
    id: 'roma',
    name: 'Roma',
    country: 'Italia',
    flag: '🇮🇹',
    lat: 41.9028,
    lon: 12.4964,
    timezone: 'Europe/Rome',
    stayLabel: '15 – 19 ene',
    stayDates: ['2027-01-15', '2027-01-16', '2027-01-17', '2027-01-18', '2027-01-19'],
    climateAvg: 'Máx. 12–14 °C · Mín. 3–4 °C · Invierno mediterráneo, lluvias ocasionales y mañanas heladas',
    packingTip: 'Abrigo/parka por capas, bufanda, paraguas compacto y suela de goma para adoquines mojados.'
  }
];

const WMO_LABELS = {
  0: { icon: '☀️', label: 'Despejado' },
  1: { icon: '🌤️', label: 'Mayormente despejado' },
  2: { icon: '⛅', label: 'Parcialmente nublado' },
  3: { icon: '☁️', label: 'Nublado' },
  45: { icon: '🌫️', label: 'Neblina' },
  48: { icon: '🌫️', label: 'Niebla helada' },
  51: { icon: '🌦️', label: 'Llovizna débil' },
  53: { icon: '🌦️', label: 'Llovizna moderada' },
  55: { icon: '🌧️', label: 'Llovizna intensa' },
  61: { icon: '🌦️', label: 'Lluvia débil' },
  63: { icon: '🌧️', label: 'Lluvia moderada' },
  65: { icon: '🌧️', label: 'Lluvia fuerte' },
  71: { icon: '🌨️', label: 'Nieve débil' },
  73: { icon: '❄️', label: 'Nieve moderada' },
  75: { icon: '❄️', label: 'Nieve fuerte' },
  80: { icon: '🌦️', label: 'Chubascos débiles' },
  81: { icon: '🌧️', label: 'Chubascos moderados' },
  82: { icon: '⛈️', label: 'Chubascos fuertes' },
  95: { icon: '⛈️', label: 'Tormenta eléctrica' }
};

function describeWmo(code) {
  return WMO_LABELS[code] || { icon: '🌤️', label: 'Variable' };
}

let cachedWeather = null;
let cachedAt = 0;
const WEATHER_TTL_MS = 20 * 60 * 1000; // 20 minutos

async function fetchCityWeather(city) {
  const params = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: city.timezone,
    forecast_days: '16'
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const curWmo = describeWmo(data?.current?.weather_code);
    const current = data?.current
      ? {
          temp: Math.round(data.current.temperature_2m),
          feelsLike: Math.round(data.current.apparent_temperature),
          humidity: Math.round(data.current.relative_humidity_2m),
          windKmh: Math.round(data.current.wind_speed_10m),
          icon: curWmo.icon,
          condition: curWmo.label
        }
      : null;

    const times = data?.daily?.time || [];
    const maxs = data?.daily?.temperature_2m_max || [];
    const mins = data?.daily?.temperature_2m_min || [];
    const probs = data?.daily?.precipitation_probability_max || [];
    const codes = data?.daily?.weather_code || [];

    const allDays = times
      .map((date, i) => {
        if (typeof maxs[i] !== 'number' || typeof mins[i] !== 'number') return null;
        const w = describeWmo(codes[i]);
        return {
          date,
          max: Math.round(maxs[i]),
          min: Math.round(mins[i]),
          rainProb: typeof probs[i] === 'number' ? Math.round(probs[i]) : null,
          icon: w.icon,
          condition: w.label,
          isStayDay: city.stayDates.includes(date)
        };
      })
      .filter(Boolean);

    // Priorizar los días que coinciden con la estadía del viaje (hasta 6 días) o los próximos 5 días
    const stayDays = allDays.filter((d) => d.isStayDay).slice(0, 6);
    const forecast = stayDays.length > 0 ? stayDays : allDays.slice(0, 5);

    return {
      ...city,
      liveOk: true,
      current,
      hasTripForecast: stayDays.length > 0,
      forecast
    };
  } catch (err) {
    console.error(`[api/weather] Failed for ${city.name}:`, err?.message || err);
    return {
      ...city,
      liveOk: false,
      current: null,
      hasTripForecast: false,
      forecast: []
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getLiveWeatherSnapshot(forceRefresh = false) {
  if (!forceRefresh && cachedWeather && Date.now() - cachedAt < WEATHER_TTL_MS) {
    return cachedWeather;
  }

  const cities = await Promise.all(TRIP_CITIES.map((c) => fetchCityWeather(c)));
  const anyLive = cities.some((c) => c.liveOk);
  const snapshot = {
    source: 'Open-Meteo (ECMWF / NOAA / DWD)',
    updatedAt: new Date().toISOString(),
    live: anyLive,
    cities
  };

  if (anyLive) {
    cachedWeather = snapshot;
    cachedAt = Date.now();
  }
  return snapshot;
}

export function formatLiveWeatherForPrompt(snapshot) {
  if (!snapshot?.live) return '';
  const lines = snapshot.cities
    .filter((c) => c.liveOk)
    .map((c) => {
      const cur = c.current
        ? `Ahora: ${c.current.temp}°C (sensación ${c.current.feelsLike}°C, ${c.current.condition}, viento ${c.current.windKmh} km/h, humedad ${c.current.humidity}%)`
        : '';
      const days = (c.forecast || [])
        .map(
          (d) =>
            `${d.date}: ${d.min}–${d.max}°C (${d.condition}${d.rainProb != null ? `, lluvia ${d.rainProb}%` : ''})`
        )
        .join(' | ');
      const scope = c.hasTripForecast ? 'Pronóstico fechas del viaje' : 'Pronóstico próximos días';
      return `- ${c.name} (${c.stayLabel}): ${cur}. ${scope}: ${days}`;
    });

  if (lines.length === 0) return '';
  return `\n\n--- DATOS METEOROLÓGICOS EN VIVO (${snapshot.source}, actualizado ${snapshot.updatedAt}) ---\n${lines.join('\n')}\n--- FIN DATOS EN VIVO ---`;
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
  const force = url.searchParams.get('refresh') === '1';
  const snapshot = await getLiveWeatherSnapshot(force);
  return sendJson(res, 200, snapshot);
}
