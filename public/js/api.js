// Shared fetch helper handling JSON, CSRF tokens, translated API messages, and safe DOM creation
const state = {
  csrfToken: '',
  user: null
};

function translateCodeOrFallback(code, fallback) {
  if (code && window.FHI18n) {
    const translated = window.FHI18n.t(code);
    if (translated && translated !== code) return translated;
  }
  return fallback;
}

async function initSession() {
  const res = await fetch('/api/auth/me', {
    credentials: 'same-origin'
  });
  if (!res.ok) {
    throw new Error(translateCodeOrFallback('errors.session_init_failed', 'Could not initialize session.'));
  }
  const data = await res.json();
  state.csrfToken = data.csrfToken || '';
  state.user = data.user || null;
  return state;
}

async function apiRequest(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    if (!state.csrfToken) {
      await initSession();
    }
    headers['X-CSRF-Token'] = state.csrfToken;
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'same-origin'
  });

  const payload = await res.json().catch(() => ({}));
  if (payload.csrfToken) {
    state.csrfToken = payload.csrfToken;
  }

  if (!res.ok) {
    const msg = translateCodeOrFallback(
      payload.code,
      payload.error || translateCodeOrFallback('errors.request_failed', 'Request failed.')
    );
    const err = new Error(msg);
    err.status = res.status;
    err.code = payload.code || '';
    throw err;
  }

  if (payload.code) {
    payload.localizedMessage = translateCodeOrFallback(payload.code, payload.message || '');
  }

  return payload;
}

function showAlert(node, message, type = 'error') {
  if (!node) return;
  node.textContent = message;
  node.className = `alert alert-${type}`;
  node.classList.remove('hidden');
}

function clearAlert(node) {
  if (!node) return;
  node.textContent = '';
  node.classList.add('hidden');
}

// Helper for safe element creation without innerHTML XSS risks
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function formatPrice(amount) {
  if (window.FHI18n) return window.FHI18n.formatPrice(amount);
  return `${amount} DZD`;
}

function formatDate(isoStr) {
  if (window.FHI18n) return window.FHI18n.formatDate(isoStr);
  return isoStr || '';
}

window.FHApi = {
  state,
  initSession,
  apiRequest,
  showAlert,
  clearAlert,
  el,
  formatPrice,
  formatDate,
  translateCodeOrFallback
};
