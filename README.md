# Chatbot Privado — Viaje India 2026–2027

Asistente web privado, liviano y *mobile-first* protegido con **PIN de 6 dígitos** para consultar vuelos, equipaje, alojamientos, agenda del matrimonio de Manny & Blue, e-Visas, vacunas y contactos clave.

## Características

- **Protección real en backend con PIN de 6 dígitos:** El documento maestro (`data/viaje_india_2026_master.md`) y las tarjetas rápidas solo se entregan desde las funciones serverless tras validar el PIN (comparación en tiempo constante, rate limit por IP y cookie `HttpOnly` firmada con HMAC-SHA256 válida por 30 días).
- **Gemini 2.5 Flash en streaming:** Usa el prompt oficial del documento maestro en español de Chile con respuestas en tiempo real y selector rápido de quién consulta (*Todos, Francisco, María Pía, Claudio, Rocío*).
- **Tarjetas de acceso rápido + Guía rápida:** Acceso directo a los 6 vuelos con copia de PNR, regla de oro de equipaje, alojamientos con mapa, agenda de la boda, ETAs y teléfonos clicables (`tel:`).
- **Liviano y *mobile-first*:** Sin frameworks pesados, modo claro/oscuro automático según el dispositivo y optimizado para iPhone / Android.

## Ejecutar en local

1. Copia `.env.example` a `.env.local` y define tu PIN y tu clave de Gemini (gratis en [Google AI Studio](https://aistudio.google.com/apikey)):

   ```bash
   cp .env.example .env.local
   ```

2. Instala dependencias e inicia el servidor de desarrollo (incluye las rutas `/api/*` localmente):

   ```bash
   npm install
   npm run dev
   ```

3. Abre `http://localhost:5173` en tu navegador.

## Desplegar en Vercel (gratis desde GitHub)

> **Recomendación de privacidad:** Mantén el repositorio `jfcosm/chatbot-matri-india` como **privado** en GitHub, ya que contiene el documento del viaje en `data/viaje_india_2026_master.md`. Nunca subas números completos de pasaporte, RUTs ni PDFs de visas al repositorio.

1. Sube los cambios a tu repositorio en GitHub.
2. En [vercel.com](https://vercel.com), haz clic en **Add New → Project** e importa `jfcosm/chatbot-matri-india`.
3. En **Environment Variables**, configura:
   - `APP_PIN`: tu PIN secreto de 6 dígitos (ej. `291226`).
   - `GEMINI_API_KEY`: tu API key de Google AI Studio.
   - `SESSION_SECRET`: un texto aleatorio largo (32+ caracteres) para firmar las sesiones.
4. Haz clic en **Deploy** y comparte el link + PIN por WhatsApp con María Pía, Claudio y Rocío.

## Actualizar datos pendientes del viaje

Cuando tengas los hoteles de Barcelona/Estambul, el seguro médico, el PNR familiar de Pegasus o los salones del matrimonio:

1. Edita `data/viaje_india_2026_master.md` (y opcionalmente las tarjetas en `server/knowledge.js`).
2. Haz `git commit && git push` — Vercel redespliega automáticamente en segundos.
