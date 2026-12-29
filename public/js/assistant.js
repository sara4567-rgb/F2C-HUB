// Multilingual AI Assistant Widget (AR / EN / FR) guiding users around F2C HUB
(function initAssistantWidget() {
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var isOpen = false;
  var greeted = false;
  var messagesEl = null;
  var panelEl = null;
  var fabLabelEl = null;
  var titleEl = null;
  var subtitleEl = null;
  var closeBtnEl = null;
  var inputEl = null;
  var sendBtnEl = null;
  var chipsWrapEl = null;

  function t(key, params) {
    if (!window.FHI18n) return '';
    var val = window.FHI18n.t(key, params);
    if (val === key) {
      var lang = window.FHI18n.getLang ? window.FHI18n.getLang() : 'en';
      if (key === 'assistant.fab_label') return lang === 'ar' ? 'المساعد الذكي' : lang === 'fr' ? 'Assistant IA' : 'AI Assistant';
      return '';
    }
    return val;
  }

  function createChatIcon() {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
    svg.appendChild(path);
    return svg;
  }

  function appendBubble(role, text, suggestions) {
    if (!messagesEl) return;
    var bubble = window.FHApi.el('div', 'chat-bubble ' + (role === 'user' ? 'is-user' : 'is-bot'));
    bubble.setAttribute('dir', 'auto');
    bubble.textContent = text;

    if (Array.isArray(suggestions) && suggestions.length > 0) {
      var list = window.FHApi.el('div', 'chat-suggestions-list');
      suggestions.forEach(function (item) {
        var link = document.createElement('a');
        link.className = 'chat-rec-link';
        link.href = item.url;
        link.setAttribute('dir', 'auto');
        link.textContent = item.title;
        if (item.meta) {
          link.appendChild(window.FHApi.el('span', 'chat-rec-meta', item.meta));
        }
        list.appendChild(link);
      });
      bubble.appendChild(list);
    }

    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function renderChips() {
    if (!chipsWrapEl) return;
    chipsWrapEl.textContent = '';
    var chips = [
      t('assistant.chip_services'),
      t('assistant.chip_payment'),
      t('assistant.chip_freelancer'),
      t('assistant.chip_security')
    ];
    chips.forEach(function (label) {
      var btn = window.FHApi.el('button', 'assistant-chip', label);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        sendMessage(label);
      });
      chipsWrapEl.appendChild(btn);
    });
  }

  function syncLabels() {
    if (fabLabelEl) fabLabelEl.textContent = t('assistant.fab_label');
    if (panelEl) panelEl.setAttribute('aria-label', t('assistant.title'));
    if (titleEl) titleEl.textContent = t('assistant.title');
    if (subtitleEl) subtitleEl.textContent = t('assistant.subtitle');
    if (closeBtnEl) closeBtnEl.setAttribute('aria-label', t('assistant.close_label'));
    if (inputEl) inputEl.setAttribute('placeholder', t('assistant.placeholder'));
    if (sendBtnEl) sendBtnEl.textContent = t('assistant.send');
    renderChips();
  }

  async function sendMessage(rawText) {
    var text = String(rawText || '').trim();
    if (!text) return;

    appendBubble('user', text);
    if (inputEl) inputEl.value = '';
    if (sendBtnEl) sendBtnEl.disabled = true;

    var pending = appendBubble('bot', t('assistant.thinking'));

    try {
      var lang = window.FHI18n ? window.FHI18n.getLang() : 'ar';
      var res = await window.FHApi.apiRequest('/api/assistant', {
        method: 'POST',
        body: JSON.stringify({ message: text, lang: lang })
      });

      if (pending && pending.parentNode) pending.parentNode.removeChild(pending);
      appendBubble('bot', res.reply || t('assistant.greeting'), res.suggestions || []);
    } catch (err) {
      if (pending && pending.parentNode) pending.parentNode.removeChild(pending);
      appendBubble('bot', err.message || t('assistant.error'));
    } finally {
      if (sendBtnEl) sendBtnEl.disabled = false;
      if (inputEl) inputEl.focus();
    }
  }

  function togglePanel(forceOpen) {
    isOpen = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;
    if (!panelEl) return;
    panelEl.classList.toggle('hidden', !isOpen);
    if (isOpen && !greeted) {
      greeted = true;
      appendBubble('bot', t('assistant.greeting'));
    }
    if (isOpen && inputEl) {
      inputEl.focus();
    }
  }

  function mountWidget() {
    if (document.getElementById('f2c-assistant-fab')) return;

    var fab = document.createElement('button');
    fab.id = 'f2c-assistant-fab';
    fab.type = 'button';
    fab.className = 'assistant-fab';
    fab.appendChild(createChatIcon());
    fabLabelEl = window.FHApi.el('span', '', t('assistant.fab_label'));
    fab.appendChild(fabLabelEl);
    fab.addEventListener('click', function () {
      togglePanel();
    });

    panelEl = window.FHApi.el('section', 'assistant-panel hidden');
    panelEl.id = 'f2c-assistant-panel';
    panelEl.setAttribute('aria-label', t('assistant.title'));

    var header = window.FHApi.el('div', 'assistant-header');
    var headingWrap = window.FHApi.el('div');
    titleEl = window.FHApi.el('h2', 'assistant-title', t('assistant.title'));
    subtitleEl = window.FHApi.el('p', 'assistant-subtitle', t('assistant.subtitle'));
    headingWrap.append(titleEl, subtitleEl);

    closeBtnEl = window.FHApi.el('button', 'assistant-close', '×');
    closeBtnEl.type = 'button';
    closeBtnEl.setAttribute('aria-label', t('assistant.close_label'));
    closeBtnEl.addEventListener('click', function () {
      togglePanel(false);
    });
    header.append(headingWrap, closeBtnEl);

    messagesEl = window.FHApi.el('div', 'assistant-messages');
    chipsWrapEl = window.FHApi.el('div', 'assistant-chips');

    var form = document.createElement('form');
    form.className = 'assistant-form';
    inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'assistant-input';
    inputEl.maxLength = 400;
    inputEl.setAttribute('placeholder', t('assistant.placeholder'));

    sendBtnEl = window.FHApi.el('button', 'assistant-send', t('assistant.send'));
    sendBtnEl.type = 'submit';
    form.append(inputEl, sendBtnEl);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      sendMessage(inputEl.value);
    });

    panelEl.append(header, messagesEl, chipsWrapEl, form);
    document.body.append(fab, panelEl);

    syncLabels();

    window.addEventListener('fh:i18nready', syncLabels);
    window.addEventListener('fh:langchange', syncLabels);
  }

  document.addEventListener('DOMContentLoaded', function () {
    mountWidget();
  });
})();
