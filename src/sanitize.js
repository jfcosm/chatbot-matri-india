import { marked } from 'marked';

marked.setOptions({
  breaks: true,
  gfm: true
});

const ALLOWED_ELEMENTS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'hr',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'div',
  'span'
];

const ALLOWED_ATTRIBUTES = ['href', 'target', 'rel', 'class'];

let domPurifyPromise;

function loadDOMPurify() {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? mod);
  return domPurifyPromise;
}

/**
 * Precarga DOMPurify en segundo plano en navegadores sin Sanitizer API nativo (ej. Safari iOS)
 * para que el Service Worker lo deje en caché antes de entrar en modo avión/offline.
 */
export function preloadSanitizer() {
  if (!('setHTML' in Element.prototype)) {
    loadDOMPurify().catch(() => {});
  }
}

function postProcessLinksAndTables(container) {
  for (const a of container.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    } else if (!/^(tel:|mailto:)/i.test(href)) {
      a.removeAttribute('href');
    }
  }

  for (const table of container.querySelectorAll('table')) {
    if (table.parentElement?.classList.contains('table-scroll')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-scroll';
    table.replaceWith(wrapper);
    wrapper.appendChild(table);
  }
}

export async function renderSafeMarkdown(container, markdownText) {
  const rawHtml = marked.parse(markdownText || '');

  if ('setHTML' in Element.prototype) {
    container.setHTML(rawHtml, {
      sanitizer: {
        elements: ALLOWED_ELEMENTS,
        attributes: ALLOWED_ATTRIBUTES
      }
    });
  } else {
    const DOMPurify = await loadDOMPurify();
    container.innerHTML = DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: [...ALLOWED_ELEMENTS, '#text'],
      ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: false
    });
  }

  postProcessLinksAndTables(container);
}
