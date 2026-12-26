// Visor interno de documentos (PDF multipágina, imágenes y texto) dentro de <dialog>
// Diseñado específicamente para PWA en iPhone (display: standalone), siempre con botón "← Volver al chat".

let pdfJsPromise = null;

async function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]).then(([pdfjs, workerMod]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
      return pdfjs;
    });
  }
  return pdfJsPromise;
}

export function createDocumentViewer({
  dialogEl,
  titleEl,
  metaEl,
  bodyEl,
  downloadLinkEl,
  zoomOutBtn,
  zoomInBtn,
  zoomLabelEl,
  onUnauthorized
}) {
  let currentPdf = null;
  let currentZoom = 1;
  let renderSeq = 0;

  async function renderPdfPages(pdfDoc, seq) {
    bodyEl.replaceChildren();
    const total = pdfDoc.numPages;
    const containerWidth = Math.max(280, Math.min(bodyEl.clientWidth - 24, 860));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    for (let pageNum = 1; pageNum <= total; pageNum += 1) {
      if (seq !== renderSeq) return;

      const page = await pdfDoc.getPage(pageNum);
      if (seq !== renderSeq) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const fitScale = (containerWidth / baseViewport.width) * currentZoom;
      const cssWidth = Math.round(baseViewport.width * fitScale);
      const cssHeight = Math.round(baseViewport.height * fitScale);
      const renderViewport = page.getViewport({ scale: fitScale * dpr });

      const pageCard = document.createElement('figure');
      pageCard.className = 'doc-page-card';

      const canvas = document.createElement('canvas');
      canvas.className = 'doc-page-canvas';
      canvas.width = Math.round(renderViewport.width);
      canvas.height = Math.round(renderViewport.height);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;

      const caption = document.createElement('figcaption');
      caption.className = 'doc-page-caption';
      caption.textContent = `Página ${pageNum} de ${total}`;

      pageCard.append(canvas, caption);
      bodyEl.appendChild(pageCard);

      const ctx = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
    }
  }

  function updateZoomUI(isPdf) {
    const controls = zoomLabelEl?.parentElement;
    if (controls) controls.hidden = !isPdf;
    if (zoomLabelEl) zoomLabelEl.textContent = `${Math.round(currentZoom * 100)}%`;
    if (zoomOutBtn) zoomOutBtn.disabled = currentZoom <= 0.8;
    if (zoomInBtn) zoomInBtn.disabled = currentZoom >= 2.0;
  }

  zoomOutBtn?.addEventListener('click', () => {
    if (!currentPdf || currentZoom <= 0.8) return;
    currentZoom = Math.max(0.8, Math.round((currentZoom - 0.2) * 10) / 10);
    updateZoomUI(true);
    const seq = ++renderSeq;
    renderPdfPages(currentPdf, seq).catch(() => {});
  });

  zoomInBtn?.addEventListener('click', () => {
    if (!currentPdf || currentZoom >= 2.0) return;
    currentZoom = Math.min(2.0, Math.round((currentZoom + 0.2) * 10) / 10);
    updateZoomUI(true);
    const seq = ++renderSeq;
    renderPdfPages(currentPdf, seq).catch(() => {});
  });

  dialogEl.addEventListener('close', () => {
    renderSeq += 1;
    currentPdf = null;
    bodyEl.replaceChildren();
    dialogEl.returnValue = '';
  });

  async function open(doc) {
    const seq = ++renderSeq;
    currentPdf = null;
    currentZoom = 1;

    const ext = String(doc.ext || '').toUpperCase();
    const isPdf = ext === 'PDF';
    const isImage = ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(ext);

    titleEl.textContent = doc.label || doc.name;
    metaEl.textContent = `${ext} · ${doc.sizeKb} KB`;
    downloadLinkEl.href = `${doc.url}&download=1`;
    downloadLinkEl.setAttribute('download', doc.name);
    updateZoomUI(false);

    bodyEl.replaceChildren();
    const loading = document.createElement('div');
    loading.className = 'doc-viewer-loading';
    loading.innerHTML =
      '<div class="boot-spinner" aria-hidden="true"></div><p>Cargando documento…</p>';
    bodyEl.appendChild(loading);

    dialogEl.showModal();

    if (isImage) {
      const img = document.createElement('img');
      img.className = 'doc-viewer-img';
      img.alt = doc.label || doc.name;
      img.src = doc.url;
      img.onload = () => {
        if (seq !== renderSeq) return;
        bodyEl.replaceChildren(img);
      };
      img.onerror = () => {
        if (seq !== renderSeq) return;
        bodyEl.innerHTML =
          '<p class="doc-viewer-error">No se pudo cargar la imagen. Verifica tu conexión o vuelve a iniciar sesión.</p>';
      };
      return;
    }

    try {
      const res = await fetch(doc.url, { credentials: 'same-origin', cache: 'no-store' });
      if (seq !== renderSeq) return;

      if (res.status === 401) {
        dialogEl.close();
        onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      if (isPdf) {
        const buffer = await res.arrayBuffer();
        if (seq !== renderSeq) return;

        const pdfjs = await loadPdfJs();
        if (seq !== renderSeq) return;

        const pdfDoc = await pdfjs.getDocument({ data: buffer }).promise;
        if (seq !== renderSeq) return;

        currentPdf = pdfDoc;
        metaEl.textContent = `PDF · ${pdfDoc.numPages} pág${pdfDoc.numPages === 1 ? '' : 's.'} · ${doc.sizeKb} KB`;
        updateZoomUI(true);
        await renderPdfPages(pdfDoc, seq);
      } else {
        const text = await res.text();
        if (seq !== renderSeq) return;
        const pre = document.createElement('pre');
        pre.className = 'doc-viewer-pre';
        pre.textContent = text;
        bodyEl.replaceChildren(pre);
      }
    } catch (err) {
      if (seq !== renderSeq) return;
      console.error('[doc-viewer] Error:', err);
      bodyEl.replaceChildren();
      const errBox = document.createElement('div');
      errBox.className = 'doc-viewer-error';
      errBox.textContent =
        'No se pudo renderizar la vista previa aquí. Usa el botón "Descargar" arriba para abrir el archivo.';
      bodyEl.appendChild(errBox);
    }
  }

  return { open };
}
