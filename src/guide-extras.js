const CHECKLIST_STORAGE_KEY = 'viaje_india_checklist_v1';
const RATES_STORAGE_KEY = 'viaje_india_rates_v1';

const DEFAULT_RATES_TO_CLP = {
  INR: 11.4,   // 1 Rupia India ≈ 11,4 CLP (referencial)
  EUR: 1050,   // 1 Euro ≈ 1.050 CLP (referencial)
  TRY: 28,     // 1 Lira Turca ≈ 28 CLP (referencial)
  USD: 980     // 1 Dólar ≈ 980 CLP (referencial)
};

const CURRENCY_META = {
  INR: { symbol: '₹', name: 'Rupia India (INR)', presets: [200, 500, 1000, 2000, 5000] },
  EUR: { symbol: '€', name: 'Euro (EUR)', presets: [10, 20, 45, 75, 100] },
  TRY: { symbol: '₺', name: 'Lira Turca (TRY)', presets: [200, 500, 1000, 2500] },
  USD: { symbol: 'US$', name: 'Dólar (USD)', presets: [10, 25, 50, 95] }
};

const WORLD_CLOCKS = [
  { label: 'Chile (SCL)', tz: 'America/Santiago', flag: '🇨🇱' },
  { label: 'España / Italia', tz: 'Europe/Madrid', flag: '🇪🇺' },
  { label: 'Estambul', tz: 'Europe/Istanbul', flag: '🇹🇷' },
  { label: 'India (AMD)', tz: 'Asia/Kolkata', flag: '🇮🇳' }
];

function loadChecklistState() {
  try {
    return JSON.parse(localStorage.getItem(CHECKLIST_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveChecklistState(map) {
  try {
    localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadRates() {
  try {
    const saved = JSON.parse(localStorage.getItem(RATES_STORAGE_KEY) || '{}');
    return { ...DEFAULT_RATES_TO_CLP, ...(saved || {}) };
  } catch {
    return { ...DEFAULT_RATES_TO_CLP };
  }
}

function saveRates(rates) {
  try {
    localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(rates));
  } catch {
    // ignore
  }
}

export function renderChecklistTab(container, checklistItems = [], onToast) {
  container.replaceChildren();
  const checkedMap = loadChecklistState();

  const headerCard = document.createElement('div');
  headerCard.className = 'checklist-summary';

  const progressText = document.createElement('strong');
  const progressBarWrap = document.createElement('div');
  progressBarWrap.className = 'checklist-bar-track';
  const progressBarFill = document.createElement('div');
  progressBarFill.className = 'checklist-bar-fill';
  progressBarWrap.appendChild(progressBarFill);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'mini-action-btn';
  resetBtn.textContent = 'Reiniciar';

  const topRow = document.createElement('div');
  topRow.className = 'checklist-summary-row';
  topRow.append(progressText, resetBtn);
  headerCard.append(topRow, progressBarWrap);
  container.appendChild(headerCard);

  const updateProgress = () => {
    const total = checklistItems.length;
    const done = checklistItems.filter((item) => Boolean(checkedMap[item.id])).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    progressText.textContent = `${done} de ${total} listos (${pct}%)`;
    progressBarFill.style.width = `${pct}%`;
  };

  resetBtn.addEventListener('click', () => {
    for (const k of Object.keys(checkedMap)) delete checkedMap[k];
    saveChecklistState(checkedMap);
    renderChecklistTab(container, checklistItems, onToast);
    onToast?.('Checklist reiniciado');
  });

  // Agrupar por categoría
  const groups = new Map();
  for (const item of checklistItems) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }

  for (const [groupName, items] of groups.entries()) {
    const groupTitle = document.createElement('h2');
    groupTitle.className = 'guide-group-heading';
    groupTitle.textContent = groupName;
    container.appendChild(groupTitle);

    const list = document.createElement('div');
    list.className = 'checklist-group';

    for (const item of items) {
      const row = document.createElement('label');
      row.className = 'checklist-row';
      row.setAttribute('for', `chk-${item.id}`);

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = `chk-${item.id}`;
      input.className = 'checklist-checkbox';
      input.checked = Boolean(checkedMap[item.id]);

      const text = document.createElement('span');
      text.className = 'checklist-text';
      text.textContent = item.text;

      if (input.checked) row.classList.add('is-done');

      input.addEventListener('change', () => {
        checkedMap[item.id] = input.checked;
        row.classList.toggle('is-done', input.checked);
        saveChecklistState(checkedMap);
        updateProgress();
      });

      row.append(input, text);
      list.appendChild(row);
    }

    container.appendChild(list);
  }

  updateProgress();
}

export function renderUtilitiesTab(container) {
  container.replaceChildren();

  // 1. Reloj Mundial en vivo (100% offline)
  const clockTitle = document.createElement('h2');
  clockTitle.className = 'guide-group-heading';
  clockTitle.textContent = 'Hora actual en destino y Chile';
  container.appendChild(clockTitle);

  const clockGrid = document.createElement('div');
  clockGrid.className = 'clock-grid';
  container.appendChild(clockGrid);

  const renderClocks = () => {
    const now = new Date();
    clockGrid.replaceChildren();
    for (const c of WORLD_CLOCKS) {
      const card = document.createElement('div');
      card.className = 'clock-card';

      const timeStr = new Intl.DateTimeFormat('es-CL', {
        timeZone: c.tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(now);

      const dayStr = new Intl.DateTimeFormat('es-CL', {
        timeZone: c.tz,
        weekday: 'short',
        day: 'numeric',
        month: 'short'
      }).format(now);

      const labelEl = document.createElement('span');
      labelEl.className = 'clock-label';
      labelEl.textContent = `${c.flag} ${c.label}`;

      const timeEl = document.createElement('strong');
      timeEl.className = 'clock-time';
      timeEl.textContent = timeStr;

      const dayEl = document.createElement('span');
      dayEl.className = 'clock-day';
      dayEl.textContent = dayStr;

      card.append(labelEl, timeEl, dayEl);
      clockGrid.appendChild(card);
    }
  };
  renderClocks();

  // 2. Conversor rápido offline
  const convTitle = document.createElement('h2');
  convTitle.className = 'guide-group-heading';
  convTitle.textContent = 'Conversor rápido offline (referencial)';
  container.appendChild(convTitle);

  const rates = loadRates();
  let activeCurrency = 'INR';

  const convCard = document.createElement('div');
  convCard.className = 'converter-card';

  const currPills = document.createElement('div');
  currPills.className = 'converter-pills';

  const inputLabel = document.createElement('label');
  inputLabel.className = 'converter-label';
  inputLabel.setAttribute('for', 'conv-amount');

  const amountInput = document.createElement('input');
  amountInput.id = 'conv-amount';
  amountInput.type = 'text';
  amountInput.inputMode = 'decimal';
  amountInput.className = 'converter-input';
  amountInput.value = '1000';
  amountInput.autocomplete = 'off';

  const presetsRow = document.createElement('div');
  presetsRow.className = 'converter-presets';

  const resultBox = document.createElement('div');
  resultBox.className = 'converter-result';

  const rateEditorRow = document.createElement('div');
  rateEditorRow.className = 'converter-rate-row';
  const rateLabel = document.createElement('label');
  rateLabel.setAttribute('for', 'conv-rate');
  rateLabel.className = 'converter-rate-label';
  const rateInput = document.createElement('input');
  rateInput.id = 'conv-rate';
  rateInput.type = 'text';
  rateInput.inputMode = 'decimal';
  rateInput.className = 'converter-rate-input';
  rateEditorRow.append(rateLabel, rateInput);

  const clpFormatter = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
  const decFormatter = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });

  const parseNum = (str) => {
    const cleaned = String(str || '').replace(',', '.').replace(/[^\d.]/g, '');
    const n = Number.parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  };

  const updateConversion = () => {
    const meta = CURRENCY_META[activeCurrency];
    const rate = rates[activeCurrency] || 1;
    const val = parseNum(amountInput.value);
    const clp = val * rate;
    const inverse = rate > 0 ? (10000 / rate) : 0;

    inputLabel.textContent = `Monto en ${meta.name}`;
    rateLabel.textContent = `Tipo de cambio ref. (1 ${activeCurrency} = CLP):`;

    resultBox.replaceChildren();
    const big = document.createElement('strong');
    big.className = 'converter-clp';
    big.textContent = `≈ $${clpFormatter.format(clp)} CLP`;

    const sub = document.createElement('span');
    sub.className = 'converter-sub';
    sub.textContent = `$10.000 CLP ≈ ${meta.symbol}${decFormatter.format(inverse)} ${activeCurrency}`;
    resultBox.append(big, sub);
  };

  const renderPresets = () => {
    presetsRow.replaceChildren();
    const meta = CURRENCY_META[activeCurrency];
    for (const amt of meta.presets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mini-action-btn';
      b.textContent = `${meta.symbol}${amt.toLocaleString('es-CL')}`;
      b.addEventListener('click', () => {
        amountInput.value = String(amt);
        updateConversion();
      });
      presetsRow.appendChild(b);
    }
  };

  const renderCurrencyButtons = () => {
    currPills.replaceChildren();
    for (const code of Object.keys(CURRENCY_META)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'guide-tab';
      btn.setAttribute('aria-selected', String(code === activeCurrency));
      btn.textContent = `${CURRENCY_META[code].symbol} ${code}`;
      btn.addEventListener('click', () => {
        activeCurrency = code;
        rateInput.value = String(rates[activeCurrency]);
        renderCurrencyButtons();
        renderPresets();
        updateConversion();
      });
      currPills.appendChild(btn);
    }
  };

  rateInput.value = String(rates[activeCurrency]);
  amountInput.addEventListener('input', updateConversion);
  rateInput.addEventListener('input', () => {
    const next = parseNum(rateInput.value);
    if (next > 0) {
      rates[activeCurrency] = next;
      saveRates(rates);
      updateConversion();
    }
  });

  renderCurrencyButtons();
  renderPresets();
  updateConversion();

  convCard.append(currPills, inputLabel, amountInput, presetsRow, resultBox, rateEditorRow);
  container.appendChild(convCard);
}

export function renderDocumentsTab(container, documents = [], isOffline = false) {
  container.replaceChildren();

  const note = document.createElement('div');
  note.className = 'guide-alert';
  note.textContent = isOffline
    ? '⚠️ Estás sin conexión. Los archivos PDF/imágenes privados requieren internet para descargarse.'
    : '🔒 Todos los archivos de esta sección están protegidos detrás del PIN de 6 dígitos (/api/doc).';
  container.appendChild(note);

  if (!Array.isArray(documents) || documents.length === 0) {
    const empty = document.createElement('article');
    empty.className = 'guide-item';

    const title = document.createElement('h2');
    title.className = 'guide-item-title';
    title.textContent = 'Aún no hay archivos cargados en Documentos';

    const meta = document.createElement('p');
    meta.className = 'guide-item-meta';
    meta.textContent =
      'Para agregar PDFs o capturas privadas (ej. correo de la Embajada sobre Fiebre Amarilla, póliza de seguro médico, cartas de invitación o mapas de salones), guárdalos en la carpeta private-docs/ del repositorio y haz push. Aparecerán aquí automáticamente.';

    empty.append(title, meta);
    container.appendChild(empty);
    return;
  }

  for (const doc of documents) {
    const card = document.createElement('article');
    card.className = 'guide-item';

    const badge = document.createElement('span');
    badge.className = 'guide-item-badge';
    badge.textContent = `${doc.ext} · ${doc.sizeKb} KB`;

    const title = document.createElement('h2');
    title.className = 'guide-item-title';
    title.textContent = doc.label;

    const actions = document.createElement('div');
    actions.className = 'guide-item-actions';

    const openLink = document.createElement('a');
    openLink.className = 'mini-action-btn';
    openLink.href = doc.url;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.textContent = 'Abrir documento';
    actions.appendChild(openLink);

    card.append(badge, title, actions);
    container.appendChild(card);
  }
}

export function renderPendingTab(container, pendientes = []) {
  container.replaceChildren();

  const alert = document.createElement('div');
  alert.className = 'guide-alert';
  alert.textContent =
    '⚠️ Estos 4 puntos aún figuran como [Completar] en el Documento Maestro. Cuando los tengan, súbanlos antes del 29 de diciembre.';
  container.appendChild(alert);

  for (let i = 0; i < pendientes.length; i += 1) {
    const p = pendientes[i];
    const card = document.createElement('article');
    card.className = 'guide-item';

    const badge = document.createElement('span');
    badge.className = 'guide-item-badge';
    badge.textContent = `Pendiente ${i + 1} de ${pendientes.length}`;

    const title = document.createElement('h2');
    title.className = 'guide-item-title';
    title.textContent = p.title;

    const meta = document.createElement('p');
    meta.className = 'guide-item-meta';
    meta.textContent = p.detail;

    card.append(badge, title, meta);
    container.appendChild(card);
  }
}
