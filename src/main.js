import { renderSafeMarkdown } from './sanitize.js';

const SECTION_ICONS = {
  vuelos: '✈️',
  equipaje: '🧳',
  alojamientos: '🏨',
  matrimonio: '💍',
  visas: '🛂',
  contactos: '📞'
};

const TRAVELER_LABELS = {
  francisco: 'Francisco',
  mariapia: 'María Pía',
  claudio: 'Claudio',
  rocio: 'Rocío'
};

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

const state = {
  quickCards: null,
  geminiConfigured: true,
  traveler: loadSavedTraveler(),
  history: [],
  isStreaming: false,
  pinVisible: false,
  activeGuideSectionId: 'vuelos'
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

const activeUserName = document.getElementById('active-user-name');
const modeBanner = document.getElementById('mode-banner');
const chatScroll = document.getElementById('chat-scroll');
const welcomeView = document.getElementById('welcome-view');
const welcomeHeading = document.getElementById('welcome-heading');
const quickCardsGrid = document.getElementById('quick-cards-grid');
const suggestedQuestionsEl = document.getElementById('suggested-questions');
const messagesList = document.getElementById('messages-list');

const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');

const openGuideBtn = document.getElementById('open-guide-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const logoutBtn = document.getElementById('logout-btn');

const guideDialog = document.getElementById('guide-dialog');
const guideSubtitle = document.getElementById('guide-subtitle');
const guideTabs = document.getElementById('guide-tabs');
const guideBody = document.getElementById('guide-body');
const guideAskBtn = document.getElementById('guide-ask-btn');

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

function enterApp(quickCards, geminiConfigured, travelerFromServer) {
  state.quickCards = quickCards;
  state.geminiConfigured = geminiConfigured;

  const resolvedTraveler =
    (travelerFromServer && TRAVELER_LABELS[travelerFromServer] && travelerFromServer) ||
    loadSavedTraveler() ||
    'todos';
  state.traveler = resolvedTraveler;
  saveTraveler(resolvedTraveler);

  const travelerName = TRAVELER_LABELS[resolvedTraveler] || 'Grupo';
  activeUserName.textContent = travelerName;
  welcomeHeading.textContent = TRAVELER_LABELS[resolvedTraveler]
    ? `¡Hola, ${travelerName}! ¿Qué necesitas revisar?`
    : '¿Qué necesitas revisar del viaje?';

  modeBanner.hidden = Boolean(geminiConfigured);

  renderQuickCards();
  renderSuggestedQuestions();
  renderGuideTabs();

  bootScreen.hidden = true;
  lockScreen.hidden = true;
  appShell.hidden = false;
}

function renderQuickCards() {
  const sections = state.quickCards?.sections || [];
  quickCardsGrid.replaceChildren();

  for (const sec of sections) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'quick-card';

    const icon = document.createElement('span');
    icon.className = 'quick-card-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = SECTION_ICONS[sec.id] || '📌';

    const title = document.createElement('span');
    title.className = 'quick-card-title';
    title.textContent = sec.title;

    const sub = document.createElement('span');
    sub.className = 'quick-card-sub';
    sub.textContent = sec.subtitle;

    card.append(icon, title, sub);
    card.addEventListener('click', () => openGuideModal(sec.id));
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
function setupDialogClosedByFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  guideDialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e, guideDialog);
  });
  guideDialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e, guideDialog)) {
      guideDialog.close();
    }
  });
}

function renderGuideTabs() {
  const sections = state.quickCards?.sections || [];
  guideTabs.replaceChildren();

  for (const sec of sections) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'guide-tab';
    tab.setAttribute('aria-selected', String(sec.id === state.activeGuideSectionId));
    tab.textContent = `${SECTION_ICONS[sec.id] || ''} ${sec.shortTitle}`.trim();
    tab.addEventListener('click', () => {
      state.activeGuideSectionId = sec.id;
      renderGuideTabs();
      renderGuideSection(sec.id);
    });
    guideTabs.appendChild(tab);
  }
}

function renderGuideSection(sectionId) {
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

    if (item.copyValue || item.tel || item.linkUrl) {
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
}

openGuideBtn.addEventListener('click', () => openGuideModal());

guideAskBtn.addEventListener('click', () => {
  const sec = state.quickCards?.sections?.find((s) => s.id === state.activeGuideSectionId);
  guideDialog.close();
  if (sec?.prompt) {
    sendQuestion(sec.prompt);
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

function appendUserMessage(text) {
  welcomeView.hidden = true;
  messagesList.hidden = false;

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
  scrollToBottom(true);
}

function createAssistantMessageShell() {
  const row = document.createElement('div');
  row.className = 'msg-row is-assistant';

  const meta = document.createElement('span');
  meta.className = 'msg-meta';
  meta.textContent = 'Asistente del Viaje';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  const content = document.createElement('div');
  content.className = 'msg-content';
  content.innerHTML = '<div class="typing-dots" aria-label="Escribiendo respuesta"><span></span><span></span><span></span></div>';

  const actions = document.createElement('div');
  actions.className = 'msg-actions';
  actions.hidden = true;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'msg-copy-btn';
  copyBtn.textContent = 'Copiar respuesta';
  actions.appendChild(copyBtn);

  bubble.appendChild(content);
  row.append(meta, bubble, actions);
  messagesList.appendChild(row);
  scrollToBottom(true);

  return { row, content, actions, copyBtn };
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
  resetTextarea();

  appendUserMessage(message);
  const shell = createAssistantMessageShell();
  let accumulated = '';
  let renderPending = false;

  const scheduleRender = () => {
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(async () => {
      renderPending = false;
      await renderSafeMarkdown(shell.content, accumulated);
      scrollToBottom(false);
    });
  };

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        traveler: state.traveler,
        history: state.history
      })
    });

    if (res.status === 401) {
      shell.row.remove();
      showToast('Sesión expirada. Ingresa el PIN nuevamente.');
      showLockScreen();
      return;
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'No se pudo procesar tu consulta.');
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const json = await res.json().catch(() => ({}));
      if (json.error) throw new Error(json.error);
      if (json.text) accumulated = json.text;
    } else if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processFrames = (flushAll = false) => {
        const normalized = buffer.replace(/\r\n/g, '\n');
        const frames = normalized.split('\n\n');
        buffer = flushAll ? '' : frames.pop() || '';

        for (const frame of frames) {
          const dataLines = frame
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim());
          if (dataLines.length === 0) continue;

          let evt;
          try {
            evt = JSON.parse(dataLines.join('\n'));
          } catch {
            continue;
          }

          if (evt.error) {
            throw new Error(evt.error);
          }

          if (evt.text) {
            accumulated += evt.text;
            scheduleRender();
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        processFrames(false);
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processFrames(true);
      }
    } else {
      // Fallback para navegadores sin ReadableStream en fetch
      const rawText = await res.text();
      for (const frame of rawText.replace(/\r\n/g, '\n').split('\n\n')) {
        const line = frame.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        try {
          const evt = JSON.parse(line.slice(5).trim());
          if (evt.error) throw new Error(evt.error);
          if (evt.text) accumulated += evt.text;
        } catch (parseErr) {
          if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
            throw parseErr;
          }
        }
      }
    }

    if (!accumulated.trim()) {
      accumulated = 'No recibí texto de respuesta. Intenta preguntar nuevamente.';
    }

    await renderSafeMarkdown(shell.content, accumulated);
    shell.actions.hidden = false;
    shell.copyBtn.addEventListener('click', () => copyText(accumulated, 'Respuesta copiada'));

    state.history.push(
      { role: 'user', text: message },
      { role: 'model', text: accumulated }
    );
    if (state.history.length > 16) {
      state.history = state.history.slice(-16);
    }
    scrollToBottom(true);
  } catch (err) {
    shell.row.classList.add('is-error');
    shell.content.textContent = err?.message || 'Error de conexión al consultar el asistente.';
    scrollToBottom(true);
  } finally {
    state.isStreaming = false;
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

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
  state.history = [];
  messagesList.replaceChildren();
  messagesList.hidden = true;
  welcomeView.hidden = false;
  chatScroll.scrollTop = 0;
  showToast('Nueva conversación lista');
});

logoutBtn.addEventListener('click', async () => {
  try {
    await fetch('/api/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  state.history = [];
  messagesList.replaceChildren();
  messagesList.hidden = true;
  welcomeView.hidden = false;
  showLockScreen();
});

/* ==================== BOOTSTRAP ==================== */
async function init() {
  setupDialogClosedByFallback();
  try {
    const res = await fetch('/api/session', { cache: 'no-store' });
    const data = await res.json();
    if (data?.authenticated && data?.quickCards) {
      enterApp(data.quickCards, data.geminiConfigured, data.traveler);
      return;
    }
  } catch {
    // fallback to lock screen
  }
  showLockScreen();
}

init();
