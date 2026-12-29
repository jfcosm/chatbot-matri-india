import { preloadSanitizer, renderSafeMarkdown } from './sanitize.js';
import { computeNextMilestone, extractChatActions } from './smart-actions.js';
import { answerOffline } from './offline-bot.js';
import { createDocumentViewer } from './doc-viewer.js';
import {
  createVoiceRecorder,
  formatDuration,
  isSpeechSynthesisSupported,
  isVoiceRecordingSupported,
  stopSpeaking,
  toggleSpeakMessage
} from './voice.js';
import {
  clearCachedWeather,
  loadCachedWeather,
  prefetchWeather,
  renderBoardingPassesTab,
  renderChecklistTab,
  renderDocumentsTab,
  renderPendingTab,
  renderUtilitiesTab,
  renderWeatherTab
} from './guide-extras.js';

const SECTION_ICONS = {
  pases: '🎫',
  vuelos: '✈️',
  equipaje: '🧳',
  alojamientos: '🏨',
  turismo: '🗺️',
  matrimonio: '💍',
  visas: '🛂',
  contactos: '📞',
  clima: '🌤️',
  checklist: '✅',
  utilidades: '🕒',
  documentos: '📄',
  pendientes: '📝'
};

const EXTRA_GUIDE_TABS = [
  {
    id: 'pases',
    shortTitle: 'Pases QR',
    subtitle: 'Códigos QR, asientos, grupos de embarque y mapas Avianca (AV116 / AV180)',
    prompt: 'Dime mis asientos, horarios de puerta, grupo de embarque y ticket de los vuelos de ida de Avianca (AV116 y AV180).'
  },
  {
    id: 'clima',
    shortTitle: 'Clima',
    subtitle: 'Pronóstico en vivo (Open-Meteo) + guía de vestuario por ciudad',
    prompt: '¿Qué temperaturas, lluvia y ropa recomiendas para Barcelona, Estambul, Ahmedabad y Roma con el pronóstico actual?'
  },
  {
    id: 'checklist',
    shortTitle: 'Checklist',
    subtitle: 'Lista marcable antes de volar y al llegar a India',
    prompt: 'Hazme un checklist resumido con lo más crítico que no podemos olvidar antes de viajar.'
  },
  {
    id: 'utilidades',
    shortTitle: 'Hora y $',
    subtitle: 'Reloj mundial y conversor rápido offline (INR / EUR / TRY ↔ CLP)',
    prompt: '¿Qué diferencia horaria hay entre Chile, España, Estambul e India?'
  },
  {
    id: 'documentos',
    shortTitle: 'Docs',
    subtitle: 'Archivos privados del viaje protegidos con PIN',
    prompt: '¿Qué documentos físicos y digitales debemos llevar a inmigración en India y al Airbnb de Roma?'
  },
  {
    id: 'pendientes',
    shortTitle: 'Pendientes',
    subtitle: 'Datos [Completar] por agregar antes del 29 de diciembre',
    prompt: '¿Qué datos siguen pendientes por completar antes de salir el 29 de diciembre?'
  }
];

const TRAVELER_LABELS = {
  francisco: 'Francisco',
  mariapia: 'María Pía',
  claudio: 'Claudio',
  rocio: 'Rocío'
};

const OFFLINE_GUIDE_KEY = 'viaje_india_offline_guide_v1';
const FORCE_OFFLINE_KEY = 'viaje_india_force_offline_v1';

function loadForceOffline() {
  try {
    return localStorage.getItem(FORCE_OFFLINE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveForceOffline(val) {
  try {
    if (val) localStorage.setItem(FORCE_OFFLINE_KEY, '1');
    else localStorage.removeItem(FORCE_OFFLINE_KEY);
  } catch {
    // ignore
  }
}

function loadSavedTraveler() {
  try {
    const saved = localStorage.getItem('viaje_india_traveler');
    return saved && TRAVELER_LABELS[saved] ? saved : '';
  } catch {
    return '';
  }
}

function saveTraveler(id) {
  if (!id || !TRAVELER_LABELS[id]) return;
  try {
    localStorage.setItem('viaje_india_traveler', id);
  } catch {
    // ignore storage errors
  }
}

function saveOfflineGuide(quickCards, traveler) {
  try {
    localStorage.setItem(
      OFFLINE_GUIDE_KEY,
      JSON.stringify({ quickCards, traveler, savedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

function loadOfflineGuide() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_GUIDE_KEY) || 'null');
  } catch {
    return null;
  }
}

function clearOfflineGuide() {
  try {
    localStorage.removeItem(OFFLINE_GUIDE_KEY);
  } catch {
    // ignore
  }
}

function chatStorageKey(traveler) {
  return `viaje_india_chat_v1_${traveler || 'todos'}`;
}

function loadSavedMessages(traveler) {
  try {
    const parsed = JSON.parse(localStorage.getItem(chatStorageKey(traveler)) || '[]');
    return Array.isArray(parsed) ? parsed.slice(-24) : [];
  } catch {
    return [];
  }
}

function saveMessages(traveler, messages) {
  try {
    localStorage.setItem(chatStorageKey(traveler), JSON.stringify(messages.slice(-24)));
  } catch {
    // ignore
  }
}

function clearSavedMessages(traveler) {
  try {
    localStorage.removeItem(chatStorageKey(traveler));
  } catch {
    // ignore
  }
}

const state = {
  quickCards: null,
  geminiConfigured: true,
  isOffline: !navigator.onLine,
  forceOffline: loadForceOffline(),
  traveler: loadSavedTraveler(),
  messages: [],
  history: [],
  isStreaming: false,
  pinVisible: false,
  activeGuideSectionId: 'vuelos',
  displayCopyValue: ''
};

// DOM references
const bootScreen = document.getElementById('boot-screen');
const lockScreen = document.getElementById('lock-screen');
const appShell = document.getElementById('app-shell');

const pinForm = document.getElementById('pin-form');
const whoRadios = Array.from(document.querySelectorAll('input[name="traveler"]'));
const pinShell = document.getElementById('pin-shell');
const pinInput = document.getElementById('pin-input');
const pinSlots = Array.from(document.querySelectorAll('#pin-slots .pin-slot'));
const pinToggleBtn = document.getElementById('pin-toggle-visibility');
const pinError = document.getElementById('pin-error');
const pinSubmitBtn = document.getElementById('pin-submit');

const brandHomeBtn = document.getElementById('brand-home-btn');
const activeUserName = document.getElementById('active-user-name');
const offlineBanner = document.getElementById('offline-banner');
const offlineBannerText = document.getElementById('offline-banner-text');
const disableOfflineBtn = document.getElementById('disable-offline-btn');
const offlineModeToggle = document.getElementById('offline-mode-toggle');
const modeBanner = document.getElementById('mode-banner');
const chatScroll = document.getElementById('chat-scroll');
const welcomeView = document.getElementById('welcome-view');
const resumeChatBar = document.getElementById('resume-chat-bar');
const resumeChatBtn = document.getElementById('resume-chat-btn');
const nextMilestoneSlot = document.getElementById('next-milestone-slot');
const welcomeHeading = document.getElementById('welcome-heading');
const quickCardsGrid = document.getElementById('quick-cards-grid');
const suggestedQuestionsEl = document.getElementById('suggested-questions');
const messagesList = document.getElementById('messages-list');

const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const micBtn = document.getElementById('mic-btn');
const sendBtn = document.getElementById('send-btn');
const recordingBar = document.getElementById('recording-bar');
const recCancelBtn = document.getElementById('rec-cancel-btn');
const recTimerEl = document.getElementById('rec-timer');
const recSendBtn = document.getElementById('rec-send-btn');

const openGuideBtn = document.getElementById('open-guide-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const logoutBtn = document.getElementById('logout-btn');

const guideDialog = document.getElementById('guide-dialog');
const guideSubtitle = document.getElementById('guide-subtitle');
const guideTabs = document.getElementById('guide-tabs');
const guideBody = document.getElementById('guide-body');
const guideAskBtn = document.getElementById('guide-ask-btn');

const displayDialog = document.getElementById('display-dialog');
const displayDialogLabel = document.getElementById('display-dialog-label');
const displayDialogValue = document.getElementById('display-dialog-value');
const displayDialogSub = document.getElementById('display-dialog-sub');
const displayCopyBtn = document.getElementById('display-copy-btn');

const docViewerDialog = document.getElementById('doc-viewer-dialog');
const docViewerBackBtn = document.getElementById('doc-viewer-back-btn');
const docViewerTitle = document.getElementById('doc-viewer-title');
const docViewerMeta = document.getElementById('doc-viewer-meta');
const docViewerBody = document.getElementById('doc-viewer-body');
const docViewerDownload = document.getElementById('doc-viewer-download');
const docZoomOutBtn = document.getElementById('doc-zoom-out');
const docZoomInBtn = document.getElementById('doc-zoom-in');
const docZoomLabel = document.getElementById('doc-zoom-label');

const docViewer = createDocumentViewer({
  dialogEl: docViewerDialog,
  titleEl: docViewerTitle,
  metaEl: docViewerMeta,
  bodyEl: docViewerBody,
  downloadLinkEl: docViewerDownload,
  zoomOutBtn: docZoomOutBtn,
  zoomInBtn: docZoomInBtn,
  zoomLabelEl: docZoomLabel,
  onUnauthorized: () => {
    showToast('Sesión expirada. Ingresa el PIN nuevamente.');
    showLockScreen();
  }
});

docViewerBackBtn.addEventListener('click', () => {
  docViewerDialog.close();
});

const toastEl = document.getElementById('toast');
let toastTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2200);
}

async function copyText(text, label = 'Copiado') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} ✓`);
  } catch {
    showToast('No se pudo copiar automáticamente');
  }
}

function openDisplayModal({ label, value, sub = '' }) {
  state.displayCopyValue = value || '';
  displayDialogLabel.textContent = label || 'Mostrar en pantalla';
  displayDialogValue.textContent = value || '';
  displayDialogSub.textContent = sub || '';
  displayDialogSub.hidden = !sub;
  displayDialog.showModal();
}

displayCopyBtn.addEventListener('click', () => {
  if (state.displayCopyValue) {
    copyText(state.displayCopyValue, 'Texto copiado');
  }
});

displayDialog.addEventListener('close', () => {
  displayDialog.returnValue = '';
});

function isUsingOfflineMode() {
  return state.isOffline || state.forceOffline;
}

function syncOfflineUI() {
  state.isOffline = !navigator.onLine;
  const offlineActive = isUsingOfflineMode();
  offlineBanner.hidden = !offlineActive;

  if (state.isOffline) {
    offlineBannerText.textContent =
      '✈️ Sin señal · Chat y Guía rápida respondiendo 100% offline desde tu celular';
    disableOfflineBtn.hidden = true;
  } else if (state.forceOffline) {
    offlineBannerText.textContent =
      '✈️ Modo offline manual · Respondiendo sin gastar datos ni internet';
    disableOfflineBtn.hidden = false;
  }

  if (offlineModeToggle) {
    offlineModeToggle.setAttribute('aria-pressed', String(state.forceOffline));
    offlineModeToggle.textContent = state.forceOffline
      ? '✈️ Modo offline: On'
      : '✈️ Modo offline: Off';
  }

  modeBanner.hidden = Boolean(state.geminiConfigured) || offlineActive;
}

offlineModeToggle?.addEventListener('click', () => {
  state.forceOffline = !state.forceOffline;
  saveForceOffline(state.forceOffline);
  syncOfflineUI();
  showToast(
    state.forceOffline
      ? 'Modo offline activado (0 datos de internet)'
      : 'Modo online con Gemini activado'
  );
});

disableOfflineBtn?.addEventListener('click', () => {
  state.forceOffline = false;
  saveForceOffline(false);
  syncOfflineUI();
  showToast('Volviste a Gemini online');
});

window.addEventListener('online', () => {
  syncOfflineUI();
  showToast(state.forceOffline ? 'Señal recuperada (sigue en modo offline manual)' : 'Conexión restaurada · Gemini online');
});

window.addEventListener('offline', () => {
  syncOfflineUI();
  showToast('Sin internet · El chatbot sigue respondiendo offline');
});

/* ==================== PIN INPUT LOGIC ==================== */
function renderPinSlots() {
  const digits = pinInput.value.replace(/\D/g, '').slice(0, 6);
  if (pinInput.value !== digits) {
    pinInput.value = digits;
  }
  const activeIdx = Math.min(digits.length, 5);
  pinSlots.forEach((slot, i) => {
    const ch = digits[i] || '';
    slot.textContent = ch ? (state.pinVisible ? ch : '•') : '';
    slot.classList.toggle('is-filled', Boolean(ch));
    slot.classList.toggle('is-active', i === activeIdx && digits.length < 6);
  });
}

function setPinError(msg) {
  pinError.textContent = msg || '';
  const hasErr = Boolean(msg);
  pinInput.setAttribute('aria-invalid', hasErr ? 'true' : 'false');
  pinShell.classList.toggle('is-error', hasErr);
  if (hasErr) {
    pinShell.classList.remove('is-shake');
    void pinShell.offsetWidth;
    pinShell.classList.add('is-shake');
  }
}

pinToggleBtn.addEventListener('click', () => {
  state.pinVisible = !state.pinVisible;
  pinToggleBtn.setAttribute('aria-pressed', String(state.pinVisible));
  pinToggleBtn.textContent = state.pinVisible ? 'Ocultar' : 'Mostrar';
  pinToggleBtn.setAttribute(
    'aria-label',
    state.pinVisible ? 'Ocultar dígitos del PIN' : 'Mostrar dígitos del PIN'
  );
  renderPinSlots();
  pinInput.focus();
});

function getSelectedWho() {
  const checked = whoRadios.find((r) => r.checked);
  return checked ? checked.value : '';
}

function syncWhoRadios() {
  for (const radio of whoRadios) {
    radio.checked = radio.value === state.traveler;
  }
}

for (const radio of whoRadios) {
  radio.addEventListener('change', () => {
    state.traveler = radio.value;
    saveTraveler(radio.value);
    setPinError('');
    if (pinInput.value.length < 6) {
      pinInput.focus();
    }
  });
}

pinInput.addEventListener('input', () => {
  setPinError('');
  renderPinSlots();
  if (pinInput.value.length === 6 && getSelectedWho()) {
    pinForm.requestSubmit();
  }
});

pinInput.addEventListener('focus', renderPinSlots);
pinInput.addEventListener('blur', renderPinSlots);

pinForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const traveler = getSelectedWho();
  if (!traveler) {
    setPinError('Primero selecciona tu nombre arriba.');
    whoRadios[0]?.focus();
    return;
  }

  const pin = pinInput.value.replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(pin)) {
    setPinError('Ingresa los 6 dígitos numéricos del PIN.');
    pinInput.focus();
    return;
  }

  pinSubmitBtn.disabled = true;
  pinSubmitBtn.textContent = 'Verificando…';
  setPinError('');

  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin, traveler })
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.ok) {
      setPinError(data.error || 'No se pudo validar el PIN.');
      pinInput.value = '';
      renderPinSlots();
      pinInput.focus();
      return;
    }

    pinInput.value = '';
    renderPinSlots();
    enterApp(data.quickCards, data.geminiConfigured, data.traveler || traveler);
  } catch {
    setPinError('Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.');
  } finally {
    pinSubmitBtn.disabled = false;
    pinSubmitBtn.textContent = 'Desbloquear asistente';
  }
});

/* ==================== APP INITIALIZATION ==================== */
function showLockScreen() {
  bootScreen.hidden = true;
  appShell.hidden = true;
  lockScreen.hidden = false;
  syncWhoRadios();
  renderPinSlots();
  requestAnimationFrame(() => {
    if (getSelectedWho()) {
      pinInput.focus();
    } else {
      whoRadios[0]?.focus();
    }
  });
}

function showWelcomeView() {
  welcomeView.hidden = false;
  messagesList.hidden = true;
  resumeChatBar.hidden = state.messages.length === 0;
  chatScroll.scrollTop = 0;
}

function showChatView() {
  welcomeView.hidden = true;
  messagesList.hidden = false;
  resumeChatBar.hidden = true;
  scrollToBottom(false);
}

brandHomeBtn.addEventListener('click', () => {
  if (welcomeView.hidden) {
    showWelcomeView();
  } else if (state.messages.length > 0) {
    showChatView();
  }
});

resumeChatBtn.addEventListener('click', () => showChatView());

async function enterApp(quickCards, geminiConfigured, travelerFromServer) {
  state.quickCards = quickCards;
  state.geminiConfigured = geminiConfigured;

  const resolvedTraveler =
    (travelerFromServer && TRAVELER_LABELS[travelerFromServer] && travelerFromServer) ||
    loadSavedTraveler() ||
    'todos';
  state.traveler = resolvedTraveler;
  saveTraveler(resolvedTraveler);
  saveOfflineGuide(quickCards, resolvedTraveler);

  const travelerName = TRAVELER_LABELS[resolvedTraveler] || 'Grupo';
  activeUserName.textContent = travelerName;
  welcomeHeading.textContent = TRAVELER_LABELS[resolvedTraveler]
    ? `¡Hola, ${travelerName}! ¿Qué necesitas revisar?`
    : '¿Qué necesitas revisar del viaje?';

  modeBanner.hidden = Boolean(geminiConfigured) || state.isOffline;
  syncOfflineUI();

  renderNextMilestoneCard();
  renderQuickCards();
  renderSuggestedQuestions();
  renderGuideTabs();

  // Restaurar conversación guardada en este dispositivo
  const restored = loadSavedMessages(resolvedTraveler);
  state.messages = [];
  state.history = [];
  messagesList.replaceChildren();

  if (restored.length > 0) {
    state.messages = restored;
    for (let i = 0; i < restored.length; i += 1) {
      const m = restored[i];
      if (m.role === 'user') {
        appendUserMessage(m.text, { switchView: false });
        state.history.push({ role: 'user', text: m.text });
      } else if (m.role === 'model') {
        const isLast = i === restored.length - 1;
        await appendRestoredAssistantMessage(m.text, isLast ? m.suggestions : [], m.offline);
        state.history.push({ role: 'model', text: m.text });
      }
    }
    if (state.history.length > 16) state.history = state.history.slice(-16);
    resumeChatBar.hidden = false;
  } else {
    resumeChatBar.hidden = true;
  }

  // Precargar sanitizador (Safari iOS) y pronóstico en vivo en segundo plano para uso offline
  preloadSanitizer();
  prefetchWeather();

  showWelcomeView();

  bootScreen.hidden = true;
  lockScreen.hidden = true;
  appShell.hidden = false;
}

/* ==================== SMART "HOY / PRÓXIMO PASO" CARD ==================== */
function renderNextMilestoneCard() {
  nextMilestoneSlot.replaceChildren();
  const info = computeNextMilestone(state.quickCards?.timeline || []);
  if (!info?.item) return;

  const { kicker, tone, item } = info;
  const card = document.createElement('article');
  card.className = `milestone-card is-${tone}`;

  const topRow = document.createElement('div');
  topRow.className = 'milestone-top';

  const kickerEl = document.createElement('span');
  kickerEl.className = 'milestone-kicker';
  kickerEl.textContent = kicker;

  const badgeEl = document.createElement('span');
  badgeEl.className = 'milestone-badge';
  badgeEl.textContent = item.badge || '';

  topRow.append(kickerEl, badgeEl);

  const titleEl = document.createElement('h3');
  titleEl.className = 'milestone-title';
  titleEl.textContent = item.title;

  const subEl = document.createElement('p');
  subEl.className = 'milestone-sub';
  subEl.textContent = item.subtitle;

  card.append(topRow, titleEl, subEl);

  if (item.alert) {
    const alertEl = document.createElement('p');
    alertEl.className = 'milestone-alert';
    alertEl.textContent = `⚠️ ${item.alert}`;
    card.appendChild(alertEl);
  }

  const actions = document.createElement('div');
  actions.className = 'milestone-actions';

  if (item.copyValue) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini-action-btn';
    copyBtn.textContent = `Copiar ${item.copyValue.length <= 16 ? item.copyValue : 'dirección'}`;
    copyBtn.addEventListener('click', () => copyText(item.copyValue, 'Dato copiado'));
    actions.appendChild(copyBtn);
  }

  if (item.displayValue) {
    const showBtn = document.createElement('button');
    showBtn.type = 'button';
    showBtn.className = 'mini-action-btn';
    showBtn.textContent = 'Mostrar en grande';
    showBtn.addEventListener('click', () =>
      openDisplayModal({
        label: item.displayLabel || item.title,
        value: item.displayValue,
        sub: item.displaySub || item.subtitle
      })
    );
    actions.appendChild(showBtn);
  }

  const guideBtn = document.createElement('button');
  guideBtn.type = 'button';
  guideBtn.className = 'mini-action-btn';
  guideBtn.textContent = item.category === 'pases' ? '🎫 Ver pases QR' : 'Ver detalle';
  guideBtn.addEventListener('click', () => openGuideModal(item.category || 'vuelos'));
  actions.appendChild(guideBtn);

  card.appendChild(actions);
  nextMilestoneSlot.appendChild(card);
}

/* ==================== QUICK CARDS & SUGGESTIONS ==================== */
function renderQuickCards() {
  const sections = state.quickCards?.sections || [];
  quickCardsGrid.replaceChildren();

  const cards = [
    {
      id: 'pases',
      title: 'Pases QR y Asientos',
      subtitle: 'Avianca AV116 y AV180 · 6 pax · Mapas'
    },
    ...sections.map((s) => ({
      id: s.id,
      title: s.title,
      subtitle: s.subtitle
    })),
    {
      id: 'clima',
      title: 'Clima en vivo',
      subtitle: 'Pronóstico actual + qué ropa empacar'
    },
    {
      id: 'checklist',
      title: 'Checklist viaje',
      subtitle: 'Imprescindibles antes de despegar'
    },
    {
      id: 'utilidades',
      title: 'Hora y Conversor',
      subtitle: 'Relojes + INR / EUR / TRY ↔ CLP'
    }
  ];

  for (const c of cards) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'quick-card';

    const icon = document.createElement('span');
    icon.className = 'quick-card-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = SECTION_ICONS[c.id] || '📌';

    const title = document.createElement('span');
    title.className = 'quick-card-title';
    title.textContent = c.title;

    const sub = document.createElement('span');
    sub.className = 'quick-card-sub';
    sub.textContent = c.subtitle;

    card.append(icon, title, sub);
    card.addEventListener('click', () => openGuideModal(c.id));
    quickCardsGrid.appendChild(card);
  }
}

function renderSuggestedQuestions() {
  const questions = state.quickCards?.suggestedQuestions || [];
  suggestedQuestionsEl.replaceChildren();

  for (const q of questions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggestion-chip';
    btn.textContent = q;
    btn.addEventListener('click', () => sendQuestion(q));
    suggestedQuestionsEl.appendChild(btn);
  }
}

/* ==================== NATIVE <dialog> QUICK GUIDE ==================== */
function setupDialogClosedByFallback(dialogEl) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialogEl.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e, dialogEl);
  });
  dialogEl.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e, dialogEl)) {
      dialogEl.close();
    }
  });
}

function getAllGuideTabs() {
  const core = (state.quickCards?.sections || []).map((s) => ({
    id: s.id,
    shortTitle: s.shortTitle,
    subtitle: s.subtitle,
    prompt: s.prompt
  }));
  const pendingCount = state.quickCards?.pendientes?.length || 0;
  const pasesTab = EXTRA_GUIDE_TABS.find((t) => t.id === 'pases');
  const otherExtras = EXTRA_GUIDE_TABS.filter((t) => t.id !== 'pases').map((t) =>
    t.id === 'pendientes' && pendingCount > 0
      ? { ...t, shortTitle: `Pendientes (${pendingCount})` }
      : t
  );
  return [...(pasesTab ? [pasesTab] : []), ...core, ...otherExtras];
}

function renderGuideTabs() {
  const tabs = getAllGuideTabs();
  guideTabs.replaceChildren();

  for (const t of tabs) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'guide-tab';
    tab.setAttribute('aria-selected', String(t.id === state.activeGuideSectionId));
    tab.textContent = `${SECTION_ICONS[t.id] || ''} ${t.shortTitle}`.trim();
    tab.addEventListener('click', () => {
      state.activeGuideSectionId = t.id;
      renderGuideTabs();
      renderGuideSection(t.id);
    });
    guideTabs.appendChild(tab);
  }
}

function renderGuideSection(sectionId) {
  const extra = EXTRA_GUIDE_TABS.find((t) => t.id === sectionId);
  if (extra) {
    guideSubtitle.textContent = extra.subtitle;
    if (sectionId === 'pases') {
      renderBoardingPassesTab(guideBody, state.quickCards?.boardingPasses || [], {
        traveler: state.traveler,
        isOffline: state.isOffline,
        onCopy: copyText,
        onOpenDoc: (doc) => {
          if (!navigator.onLine) {
            showToast('Necesitas conexión para cargar la imagen del pase.');
            return;
          }
          guideDialog.close();
          docViewer.open(doc);
        }
      });
    } else if (sectionId === 'clima') {
      renderWeatherTab(guideBody, { isOffline: state.isOffline, onToast: showToast });
    } else if (sectionId === 'checklist') {
      renderChecklistTab(guideBody, state.quickCards?.checklist || [], showToast);
    } else if (sectionId === 'utilidades') {
      renderUtilitiesTab(guideBody);
    } else if (sectionId === 'documentos') {
      renderDocumentsTab(
        guideBody,
        state.quickCards?.documents || [],
        state.isOffline,
        (doc) => {
          if (!navigator.onLine) {
            showToast('Necesitas conexión para cargar este documento.');
            return;
          }
          guideDialog.close();
          docViewer.open(doc);
        }
      );
    } else if (sectionId === 'pendientes') {
      renderPendingTab(guideBody, state.quickCards?.pendientes || []);
    }
    guideBody.scrollTop = 0;
    return;
  }

  const sec = state.quickCards?.sections?.find((s) => s.id === sectionId);
  if (!sec) return;

  guideSubtitle.textContent = sec.subtitle;
  guideBody.replaceChildren();

  for (const alertText of sec.alerts || []) {
    const alertBox = document.createElement('div');
    alertBox.className = 'guide-alert';
    alertBox.textContent = `⚠️ ${alertText}`;
    guideBody.appendChild(alertBox);
  }

  for (const item of sec.items || []) {
    const article = document.createElement('article');
    article.className = 'guide-item';

    if (item.badge) {
      const badge = document.createElement('span');
      badge.className = 'guide-item-badge';
      badge.textContent = item.badge;
      article.appendChild(badge);
    }

    const title = document.createElement('h2');
    title.className = 'guide-item-title';
    title.textContent = item.title;
    article.appendChild(title);

    if (item.route) {
      const route = document.createElement('p');
      route.className = 'guide-item-route';
      route.textContent = item.route;
      article.appendChild(route);
    }

    if (item.time) {
      const time = document.createElement('p');
      time.className = 'guide-item-time';
      time.textContent = item.time;
      article.appendChild(time);
    }

    if (item.meta) {
      const meta = document.createElement('p');
      meta.className = 'guide-item-meta';
      meta.textContent = item.meta;
      article.appendChild(meta);
    }

    if (item.copyValue || item.displayValue || item.tel || item.linkUrl) {
      const actions = document.createElement('div');
      actions.className = 'guide-item-actions';

      if (item.copyValue) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'mini-action-btn';
        copyBtn.textContent = `Copiar ${item.copyValue.length <= 16 ? item.copyValue : 'dato'}`;
        copyBtn.addEventListener('click', () => copyText(item.copyValue, 'Dato copiado'));
        actions.appendChild(copyBtn);
      }

      if (item.displayValue) {
        const bigBtn = document.createElement('button');
        bigBtn.type = 'button';
        bigBtn.className = 'mini-action-btn';
        bigBtn.textContent = 'Mostrar en grande';
        bigBtn.addEventListener('click', () => {
          guideDialog.close();
          openDisplayModal({
            label: item.displayLabel || item.title,
            value: item.displayValue,
            sub: item.displaySub || item.meta || ''
          });
        });
        actions.appendChild(bigBtn);
      }

      if (item.tel) {
        const callLink = document.createElement('a');
        callLink.className = 'mini-action-btn';
        callLink.href = `tel:${item.tel}`;
        callLink.textContent = 'Llamar';
        actions.appendChild(callLink);
      }

      if (item.linkUrl) {
        const mapLink = document.createElement('a');
        mapLink.className = 'mini-action-btn';
        mapLink.href = item.linkUrl;
        mapLink.target = '_blank';
        mapLink.rel = 'noopener noreferrer';
        mapLink.textContent = item.linkLabel || 'Abrir enlace';
        actions.appendChild(mapLink);
      }

      article.appendChild(actions);
    }

    guideBody.appendChild(article);
  }

  guideBody.scrollTop = 0;
}

function openGuideModal(sectionId = state.activeGuideSectionId) {
  state.activeGuideSectionId = sectionId;
  renderGuideTabs();
  renderGuideSection(sectionId);
  guideDialog.showModal();

  // Desplazar suavemente la pestaña activa a la vista
  const activeTab = guideTabs.querySelector('[aria-selected="true"]');
  activeTab?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

openGuideBtn.addEventListener('click', () => openGuideModal());

guideAskBtn.addEventListener('click', () => {
  const all = getAllGuideTabs();
  const tab = all.find((t) => t.id === state.activeGuideSectionId);
  guideDialog.close();
  if (tab?.prompt) {
    sendQuestion(tab.prompt);
  }
});

guideDialog.addEventListener('close', () => {
  guideDialog.returnValue = '';
});

/* ==================== CHAT LOGIC ==================== */
function scrollToBottom(smooth = true) {
  chatScroll.scrollTo({
    top: chatScroll.scrollHeight,
    behavior: smooth ? 'smooth' : 'auto'
  });
}

function clearAllFollowUpBars() {
  for (const el of messagesList.querySelectorAll('.followup-bar')) {
    el.remove();
  }
}

function renderSmartActionPills(container, text) {
  const actions = extractChatActions(text, state.quickCards?.smartPatterns);
  if (actions.length === 0) return;

  const bar = document.createElement('div');
  bar.className = 'smart-actions-bar';

  for (const act of actions) {
    if (act.type === 'tel') {
      const a = document.createElement('a');
      a.className = 'mini-action-btn';
      a.href = act.href;
      a.textContent = `📞 ${act.label}`;
      bar.appendChild(a);
    } else if (act.type === 'display') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-action-btn';
      btn.textContent = `🔍 ${act.label}`;
      btn.addEventListener('click', () =>
        openDisplayModal({
          label: act.displayLabel,
          value: act.value,
          sub: act.displaySub
        })
      );
      bar.appendChild(btn);
    } else if (act.type === 'copy') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-action-btn';
      btn.textContent = `📋 ${act.label}`;
      btn.addEventListener('click', () => copyText(act.value, `${act.value} copiado`));
      bar.appendChild(btn);
    }
  }

  container.appendChild(bar);
}

function renderFollowUpChips(row, suggestions = []) {
  if (!Array.isArray(suggestions) || suggestions.length === 0) return;
  clearAllFollowUpBars();

  const wrap = document.createElement('div');
  wrap.className = 'followup-bar';
  wrap.setAttribute('aria-label', 'Preguntas relacionadas');

  for (const s of suggestions) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'followup-chip';
    chip.textContent = s;
    chip.addEventListener('click', () => sendQuestion(s));
    wrap.appendChild(chip);
  }

  row.appendChild(wrap);
}

function appendUserMessage(text, { switchView = true } = {}) {
  if (switchView) {
    welcomeView.hidden = true;
    messagesList.hidden = false;
  }

  const row = document.createElement('div');
  row.className = 'msg-row is-user';

  const travelerLabel = TRAVELER_LABELS[state.traveler];
  const meta = document.createElement('span');
  meta.className = 'msg-meta';
  meta.textContent = travelerLabel || 'Tú';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = text;

  row.append(meta, bubble);
  messagesList.appendChild(row);
  if (switchView) scrollToBottom(true);
}

function createAssistantMessageShell({ offline = false } = {}) {
  const row = document.createElement('div');
  row.className = 'msg-row is-assistant';

  const meta = document.createElement('span');
  meta.className = 'msg-meta';
  meta.textContent = offline ? 'Asistente del Viaje · ⚡ Offline' : 'Asistente del Viaje';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  const content = document.createElement('div');
  content.className = 'msg-content';
  content.innerHTML =
    '<div class="typing-dots" aria-label="Escribiendo respuesta"><span></span><span></span><span></span></div>';

  const actions = document.createElement('div');
  actions.className = 'msg-actions';
  actions.hidden = true;

  let speakBtn = null;
  if (isSpeechSynthesisSupported()) {
    speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'msg-copy-btn msg-speak-btn';
    speakBtn.setAttribute('aria-pressed', 'false');
    speakBtn.textContent = '🔊 Escuchar';
    actions.appendChild(speakBtn);
  }

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'msg-copy-btn';
  copyBtn.textContent = 'Copiar respuesta';
  actions.appendChild(copyBtn);

  bubble.appendChild(content);
  row.append(meta, bubble, actions);
  messagesList.appendChild(row);
  scrollToBottom(true);

  return { row, meta, content, actions, copyBtn, speakBtn };
}

async function appendRestoredAssistantMessage(text, suggestions = [], offline = false) {
  const shell = createAssistantMessageShell({ offline });
  await renderSafeMarkdown(shell.content, text);
  renderSmartActionPills(shell.content, text);
  shell.actions.hidden = false;
  shell.speakBtn?.addEventListener('click', () => toggleSpeakMessage(text, shell.speakBtn));
  shell.copyBtn.addEventListener('click', () => copyText(text, 'Respuesta copiada'));
  if (suggestions?.length) {
    renderFollowUpChips(shell.row, suggestions);
  }
}

async function finishAssistantReply(shell, userLabelForHistory, text, suggestions = [], { offline = false } = {}) {
  if (offline) {
    shell.meta.textContent = 'Asistente del Viaje · ⚡ Offline';
  }
  await renderSafeMarkdown(shell.content, text);
  renderSmartActionPills(shell.content, text);
  shell.actions.hidden = false;
  shell.speakBtn?.addEventListener('click', () => toggleSpeakMessage(text, shell.speakBtn));
  shell.copyBtn.addEventListener('click', () => copyText(text, 'Respuesta copiada'));
  renderFollowUpChips(shell.row, suggestions);

  state.history.push(
    { role: 'user', text: userLabelForHistory },
    { role: 'model', text }
  );
  if (state.history.length > 16) {
    state.history = state.history.slice(-16);
  }

  state.messages.push(
    { role: 'user', text: userLabelForHistory },
    { role: 'model', text, suggestions, offline }
  );
  saveMessages(state.traveler, state.messages);
  scrollToBottom(true);
}

function resetTextarea() {
  chatInput.value = '';
  if (!CSS.supports('field-sizing', 'content')) {
    chatInput.parentElement.dataset.replicatedValue = '';
  }
}

async function sendQuestion(rawText) {
  const message = rawText.trim();
  if (!message || state.isStreaming) return;

  state.isStreaming = true;
  sendBtn.disabled = true;
  if (micBtn) micBtn.disabled = true;
  stopSpeaking();
  resetTextarea();
  clearAllFollowUpBars();

  const useOffline = isUsingOfflineMode();
  appendUserMessage(message);
  const shell = createAssistantMessageShell({ offline: useOffline });

  if (useOffline) {
    try {
      const localRes = answerOffline(message, {
        offlineDoc: state.quickCards?.offlineDoc || '',
        quickCards: state.quickCards,
        traveler: state.traveler,
        cachedWeather: loadCachedWeather()
      });
      await finishAssistantReply(shell, message, localRes.text, localRes.suggestions, {
        offline: true
      });
    } finally {
      state.isStreaming = false;
      sendBtn.disabled = false;
      if (micBtn) micBtn.disabled = false;
      chatInput.focus();
    }
    return;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 18000);
    let res;
    try {
      res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message,
          traveler: state.traveler,
          history: state.history
        })
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (res.status === 401) {
      shell.row.remove();
      showToast('Sesión expirada. Ingresa el PIN nuevamente.');
      showLockScreen();
      return;
    }

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(data?.error || `Error del servidor (HTTP ${res.status}). Intenta de nuevo.`);
    }

    if (data?.error) {
      throw new Error(data.error);
    }

    const accumulated = typeof data?.text === 'string' ? data.text.trim() : '';
    if (!accumulated) {
      throw new Error('No recibí texto de respuesta. Intenta preguntar nuevamente.');
    }

    const suggestions = Array.isArray(data?.suggestions) ? data.suggestions : [];
    await finishAssistantReply(shell, message, accumulated, suggestions, { offline: false });
  } catch (err) {
    const rawMsg = err?.message || '';
    const isNetworkError =
      !navigator.onLine ||
      err?.name === 'AbortError' ||
      rawMsg === 'Load failed' ||
      rawMsg === 'Failed to fetch' ||
      rawMsg.includes('NetworkError');

    // Si falló la red o se cortó la señal, responder automáticamente con el motor OFFLINE
    if (isNetworkError && state.quickCards) {
      const localRes = answerOffline(message, {
        offlineDoc: state.quickCards?.offlineDoc || '',
        quickCards: state.quickCards,
        traveler: state.traveler,
        cachedWeather: loadCachedWeather()
      });
      const textWithNote =
        '> *Sin señal estable con el servidor — respondido instantáneamente en modo offline.*\n\n' +
        localRes.text;
      await finishAssistantReply(shell, message, textWithNote, localRes.suggestions, {
        offline: true
      });
      showToast('Respondido en modo offline ⚡');
    } else {
      shell.row.classList.add('is-error');
      shell.content.textContent = rawMsg || 'Error de conexión al consultar el asistente.';
      scrollToBottom(true);
    }
  } finally {
    state.isStreaming = false;
    sendBtn.disabled = false;
    if (micBtn) micBtn.disabled = false;
    chatInput.focus();
  }
}

/* ==================== NOTA DE VOZ DIRECTA A GEMINI ==================== */
function setRecordingUI(active) {
  chatForm.hidden = active;
  recordingBar.hidden = !active;
  if (!active) {
    recTimerEl.textContent = '0:00';
  }
}

const voiceRecorder = createVoiceRecorder({
  onTick: (sec) => {
    recTimerEl.textContent = formatDuration(sec);
  },
  onMaxDuration: () => {
    showToast('Límite de 45 s alcanzado · Enviando nota de voz');
    finishAndSendVoiceNote();
  }
});

async function sendVoiceNote(audioPayload) {
  if (!audioPayload || state.isStreaming) return;

  const userLabel = `🎤 Nota de voz (${formatDuration(audioPayload.durationSec)})`;
  state.isStreaming = true;
  sendBtn.disabled = true;
  if (micBtn) micBtn.disabled = true;
  clearAllFollowUpBars();

  appendUserMessage(userLabel);
  const shell = createAssistantMessageShell({ offline: false });

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 28000);
    let res;
    try {
      res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audio: {
            data: audioPayload.data,
            mimeType: audioPayload.mimeType
          },
          traveler: state.traveler,
          history: state.history
        })
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (res.status === 401) {
      shell.row.remove();
      showToast('Sesión expirada. Ingresa el PIN nuevamente.');
      showLockScreen();
      return;
    }

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error || `Error del servidor (HTTP ${res.status}). Intenta de nuevo.`);
    }
    if (data?.error) {
      throw new Error(data.error);
    }

    const accumulated = typeof data?.text === 'string' ? data.text.trim() : '';
    if (!accumulated) {
      throw new Error('No recibí respuesta para la nota de voz. Intenta grabar de nuevo.');
    }

    const suggestions = Array.isArray(data?.suggestions) ? data.suggestions : [];
    await finishAssistantReply(shell, userLabel, accumulated, suggestions, { offline: false });
  } catch (err) {
    shell.row.classList.add('is-error');
    const rawMsg = err?.message || '';
    shell.content.textContent =
      err?.name === 'AbortError' || rawMsg === 'Load failed' || rawMsg === 'Failed to fetch'
        ? 'No se pudo enviar la nota de voz por falta de señal. Escribe tu consulta para usar el modo offline.'
        : rawMsg || 'Error al procesar la nota de voz.';
    scrollToBottom(true);
  } finally {
    state.isStreaming = false;
    sendBtn.disabled = false;
    if (micBtn) micBtn.disabled = false;
  }
}

async function finishAndSendVoiceNote() {
  if (!voiceRecorder.active) return;
  recSendBtn.disabled = true;
  try {
    const payload = await voiceRecorder.stopAndCollect();
    setRecordingUI(false);
    if (!payload) {
      showToast('Audio muy corto. Intenta grabar de nuevo.');
      return;
    }
    await sendVoiceNote(payload);
  } catch (err) {
    setRecordingUI(false);
    showToast(err?.message || 'No se pudo procesar el audio.');
  } finally {
    recSendBtn.disabled = false;
  }
}

if (!isVoiceRecordingSupported() && micBtn) {
  micBtn.hidden = true;
}

micBtn?.addEventListener('click', async () => {
  if (state.isStreaming || voiceRecorder.active) return;
  if (isUsingOfflineMode()) {
    showToast('Las notas de voz requieren internet · Escribe tu consulta en modo offline');
    return;
  }
  try {
    await voiceRecorder.start();
    setRecordingUI(true);
  } catch (err) {
    setRecordingUI(false);
    showToast(err?.message || 'No se pudo iniciar la grabación.');
  }
});

recCancelBtn?.addEventListener('click', () => {
  voiceRecorder.cancel();
  setRecordingUI(false);
  showToast('Grabación cancelada');
});

recSendBtn?.addEventListener('click', () => {
  finishAndSendVoiceNote();
});

// Fallback para auto-resize del textarea si field-sizing no es soportado
if (!CSS.supports('field-sizing', 'content')) {
  chatInput.addEventListener('input', () => {
    chatInput.parentElement.dataset.replicatedValue = chatInput.value;
  });
}

// IME-safe Enter-to-submit (Shift+Enter agrega salto de línea)
chatInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    if (event.isComposing || event.keyCode === 229) {
      return;
    }
    chatForm.requestSubmit();
  }
});

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  sendQuestion(chatInput.value);
});

newChatBtn.addEventListener('click', () => {
  if (state.isStreaming) return;
  stopSpeaking();
  if (voiceRecorder.active) {
    voiceRecorder.cancel();
    setRecordingUI(false);
  }
  state.history = [];
  state.messages = [];
  clearSavedMessages(state.traveler);
  messagesList.replaceChildren();
  showWelcomeView();
  showToast('Nueva conversación lista');
});

logoutBtn.addEventListener('click', async () => {
  stopSpeaking();
  if (voiceRecorder.active) {
    voiceRecorder.cancel();
    setRecordingUI(false);
  }
  try {
    await fetch('/api/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  clearOfflineGuide();
  clearCachedWeather();
  clearSavedMessages(state.traveler);
  state.history = [];
  state.messages = [];
  messagesList.replaceChildren();
  showLockScreen();
});

window.addEventListener('pagehide', () => {
  stopSpeaking();
  if (voiceRecorder.active) {
    voiceRecorder.cancel();
    setRecordingUI(false);
  }
});

/* ==================== SERVICE WORKER + BOOTSTRAP ==================== */
function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

async function init() {
  setupDialogClosedByFallback(guideDialog);
  setupDialogClosedByFallback(displayDialog);
  setupDialogClosedByFallback(docViewerDialog);
  registerServiceWorker();
  syncOfflineUI();

  try {
    const res = await fetch('/api/session', { cache: 'no-store' });
    const data = await res.json();
    if (data?.authenticated && data?.quickCards) {
      await enterApp(data.quickCards, data.geminiConfigured, data.traveler);
      return;
    }
  } catch {
    // Si estamos sin internet pero ya desbloqueamos en este celular, cargar Guía rápida offline
    const cached = loadOfflineGuide();
    if (cached?.quickCards) {
      state.isOffline = true;
      await enterApp(cached.quickCards, true, cached.traveler);
      return;
    }
  }

  showLockScreen();
}

init();
