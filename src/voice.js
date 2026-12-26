// Grabación de notas de voz (MediaRecorder compatible con iOS Safari + Android)
// y lectura en voz alta (Web Speech Synthesis) limpia desde Markdown.

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/ogg;codecs=opus'
];

export const MAX_VOICE_SECONDS = 45;

export function isVoiceRecordingSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.MediaRecorder !== 'undefined'
  );
}

export function isSpeechSynthesisSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      // try next
    }
  }
  return '';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el audio grabado.'));
    reader.readAsDataURL(blob);
  });
}

export function formatDuration(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function createVoiceRecorder({ onTick, onMaxDuration } = {}) {
  let mediaStream = null;
  let recorder = null;
  let chunks = [];
  let startedAt = 0;
  let tickTimer = null;
  let isRecording = false;

  const cleanupTracks = () => {
    clearInterval(tickTimer);
    tickTimer = null;
    if (mediaStream) {
      for (const track of mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      mediaStream = null;
    }
  };

  async function start() {
    if (!isVoiceRecordingSupported()) {
      throw new Error('Tu navegador no soporta grabación de audio.');
    }
    stopSpeaking();

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        throw new Error(
          'Permiso de micrófono denegado. Habilítalo en los ajustes del navegador para enviar notas de voz.'
        );
      }
      if (err?.name === 'NotFoundError') {
        throw new Error('No se detectó ningún micrófono en este dispositivo.');
      }
      throw new Error('No se pudo activar el micrófono.');
    }

    const preferredMime = pickSupportedMimeType();
    const options = { audioBitsPerSecond: 32000 };
    if (preferredMime) options.mimeType = preferredMime;

    chunks = [];
    try {
      recorder = new MediaRecorder(mediaStream, options);
    } catch {
      recorder = new MediaRecorder(mediaStream);
    }

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    });

    startedAt = Date.now();
    isRecording = true;
    recorder.start();
    onTick?.(0);

    tickTimer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      onTick?.(elapsed);
      if (elapsed >= MAX_VOICE_SECONDS) {
        onMaxDuration?.();
      }
    }, 250);
  }

  function cancel() {
    isRecording = false;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    recorder = null;
    chunks = [];
    cleanupTracks();
  }

  function stopAndCollect() {
    return new Promise((resolve, reject) => {
      if (!recorder || !isRecording) {
        cleanupTracks();
        return resolve(null);
      }
      isRecording = false;
      const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const activeRecorder = recorder;

      activeRecorder.addEventListener(
        'stop',
        async () => {
          try {
            const mimeType =
              activeRecorder.mimeType ||
              chunks[0]?.type ||
              pickSupportedMimeType() ||
              'audio/mp4';
            const blob = new Blob(chunks, { type: mimeType });
            recorder = null;
            chunks = [];
            cleanupTracks();

            if (!blob.size || blob.size < 400) {
              return resolve(null);
            }
            const base64 = await blobToBase64(blob);
            resolve({
              data: base64,
              mimeType,
              durationSec
            });
          } catch (err) {
            cleanupTracks();
            reject(err);
          }
        },
        { once: true }
      );

      try {
        activeRecorder.stop();
      } catch (err) {
        cleanupTracks();
        reject(err);
      }
    });
  }

  return {
    start,
    cancel,
    stopAndCollect,
    get active() {
      return isRecording;
    }
  };
}

/* ==================== LECTURA EN VOZ ALTA (TTS) ==================== */
let activeSpeakButton = null;
let speakRunId = 0;

function markdownToSpeechText(md) {
  return String(md || '')
    // Enlaces Markdown [texto](url) -> texto
    .replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, '$1')
    // URLs sueltas
    .replace(/https?:\/\/\S+/gi, '')
    // Bloques de código / backticks / formato markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*_~>#]/g, ' ')
    // Tablas markdown: quitar separadores y barras
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, ' ')
    .replace(/\|/g, ', ')
    // Símbolos comunes del viaje para pronunciación natural
    .replace(/°C/g, ' grados ')
    .replace(/°/g, ' grados ')
    .replace(/×/g, ' por ')
    .replace(/→/g, ' a ')
    .replace(/≈/g, ' aproximadamente ')
    // Quitar emojis (rangos pictográficos)
    .replace(/\p{Extended_Pictographic}/gu, '')
    // Saltos de línea a pausas
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, '. ')
    .replace(/\s+/g, ' ')
    .replace(/(\.\s*){2,}/g, '. ')
    .trim();
}

function splitIntoSpeechChunks(text, maxLen = 210) {
  if (!text) return [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks = [];
  let current = '';

  for (const s of sentences) {
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        // Cortar oraciones muy largas por comas o espacios
        const words = s.split(' ');
        let part = '';
        for (const w of words) {
          if ((part + ' ' + w).trim().length <= maxLen) {
            part = (part + ' ' + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w;
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function pickSpanishVoice() {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  if (voices.length === 0) return null;

  const preferredLangs = ['es-CL', 'es-419', 'es-AR', 'es-MX', 'es-ES', 'es-US'];
  for (const lang of preferredLangs) {
    const match = voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase());
    if (match) return match;
  }
  return voices.find((v) => v.lang?.toLowerCase().startsWith('es')) || null;
}

function resetButtonState(btn) {
  if (!btn) return;
  btn.setAttribute('aria-pressed', 'false');
  btn.textContent = '🔊 Escuchar';
  btn.classList.remove('is-speaking');
}

export function stopSpeaking() {
  speakRunId += 1;
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  resetButtonState(activeSpeakButton);
  activeSpeakButton = null;
}

export function toggleSpeakMessage(markdownText, buttonEl) {
  if (!isSpeechSynthesisSupported()) return false;

  // Si ya está leyendo este mismo mensaje, detener
  if (activeSpeakButton === buttonEl) {
    stopSpeaking();
    return true;
  }

  stopSpeaking();
  const cleanText = markdownToSpeechText(markdownText);
  const chunks = splitIntoSpeechChunks(cleanText);
  if (chunks.length === 0) return false;

  const runId = speakRunId;
  activeSpeakButton = buttonEl;
  buttonEl.setAttribute('aria-pressed', 'true');
  buttonEl.textContent = '⏹️ Detener';
  buttonEl.classList.add('is-speaking');

  const voice = pickSpanishVoice();
  let idx = 0;

  const speakNext = () => {
    if (runId !== speakRunId) return;
    if (idx >= chunks.length) {
      if (activeSpeakButton === buttonEl) {
        resetButtonState(buttonEl);
        activeSpeakButton = null;
      }
      return;
    }

    const utter = new SpeechSynthesisUtterance(chunks[idx]);
    utter.lang = voice?.lang || 'es-CL';
    if (voice) utter.voice = voice;
    utter.rate = 1.03;

    utter.onend = () => {
      idx += 1;
      speakNext();
    };
    utter.onerror = () => {
      if (runId === speakRunId && activeSpeakButton === buttonEl) {
        resetButtonState(buttonEl);
        activeSpeakButton = null;
      }
    };

    window.speechSynthesis.speak(utter);
  };

  speakNext();
  return true;
}
