// Internationalization (i18n) module supporting ar, en, fr with RTL/LTR flipping and Intl formatting
(function initI18nModule() {
  var LANG_KEY = 'fh_lang';
  var SUPPORTED = ['ar', 'en', 'fr'];
  var LOCALE_TAGS = {
    ar: 'ar-EG-u-nu-latn',
    en: 'en-US',
    fr: 'fr-FR'
  };

  var cache = {};
  var currentLang = document.documentElement.getAttribute('lang') || 'en';
  if (SUPPORTED.indexOf(currentLang) === -1) currentLang = 'en';
  var currentDict = {};

  function getNested(obj, path) {
    if (!obj || !path) return undefined;
    var parts = String(path).split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i += 1) {
      if (cur && Object.prototype.hasOwnProperty.call(cur, parts[i])) {
        cur = cur[parts[i]];
      } else {
        return undefined;
      }
    }
    return cur;
  }

  async function fetchLocale(lang) {
    if (cache[lang]) return cache[lang];
    var res = await fetch('/locales/' + lang + '.json', { credentials: 'same-origin' });
    if (!res.ok) throw new Error('Failed to load locale: ' + lang);
    var dict = await res.json();
    cache[lang] = dict;
    return dict;
  }

  function applyDocumentAttributes(lang) {
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  }

  function t(key, params) {
    var val = getNested(currentDict, key);
    if (typeof val !== 'string') {
      // Fallback to cached English dictionary if a key is missing
      val = getNested(cache.en, key);
    }
    if (typeof val !== 'string') return key;

    if (params && typeof params === 'object') {
      Object.keys(params).forEach(function (k) {
        val = val.replace(new RegExp('\\{' + k + '\\}', 'g'), String(params[k]));
      });
    }
    return val;
  }

  function tCategory(key) {
    var translated = getNested(currentDict, 'categories.' + key);
    return typeof translated === 'string' ? translated : key;
  }

  function tSkill(key) {
    var normalized = String(key || '').trim();
    var translated = getNested(currentDict, 'skills.' + normalized);
    return typeof translated === 'string' ? translated : normalized;
  }

  function getServiceText(service, field) {
    if (!service) return '';
    if (currentLang === 'ar' && service[field + '_ar']) return service[field + '_ar'];
    if (currentLang === 'fr' && service[field + '_fr']) return service[field + '_fr'];
    return service[field] || service[field + '_ar'] || service[field + '_fr'] || '';
  }

  function formatPrice(amount) {
    var num = Number(amount);
    if (!Number.isFinite(num)) return String(amount || '');
    var rounded = Math.round(num);
    try {
      var formattedNum = new Intl.NumberFormat(LOCALE_TAGS[currentLang] || 'en-US', {
        maximumFractionDigits: 0
      }).format(rounded);
      if (currentLang === 'ar') return formattedNum + ' د.ج';
      if (currentLang === 'fr') return formattedNum + ' DA';
      return formattedNum + ' DZD';
    } catch {
      return currentLang === 'ar' ? rounded + ' د.ج' : rounded + ' DZD';
    }
  }

  function formatDate(isoStr) {
    if (!isoStr) return '';
    var d = new Date(String(isoStr).replace(' ', 'T') + 'Z');
    if (Number.isNaN(d.getTime())) return String(isoStr);
    try {
      return new Intl.DateTimeFormat(LOCALE_TAGS[currentLang] || 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }).format(d);
    } catch {
      return String(isoStr);
    }
  }

  function applyStaticTranslations() {
    var titleKey = document.body ? document.body.getAttribute('data-page-title') : null;
    if (titleKey) {
      document.title = t(titleKey);
    }

    document.querySelectorAll('[data-i18n]').forEach(function (node) {
      var key = node.getAttribute('data-i18n');
      if (key) node.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-placeholder');
      if (key) node.setAttribute('placeholder', t(key));
    });

    document.querySelectorAll('[data-i18n-aria]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-aria');
      if (key) node.setAttribute('aria-label', t(key));
    });
  }

  async function initI18n() {
    // Load English fallback plus current language in parallel
    var tasks = [fetchLocale('en')];
    if (currentLang !== 'en') tasks.push(fetchLocale(currentLang));
    await Promise.all(tasks);
    currentDict = cache[currentLang] || cache.en || {};
    applyDocumentAttributes(currentLang);
    applyStaticTranslations();
    window.dispatchEvent(new CustomEvent('fh:i18nready', { detail: { lang: currentLang } }));
    return currentLang;
  }

  async function setLang(lang) {
    var next = SUPPORTED.indexOf(lang) !== -1 ? lang : 'en';
    currentLang = next;
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {}
    await fetchLocale('en').catch(function () {});
    currentDict = await fetchLocale(next);
    applyDocumentAttributes(next);
    applyStaticTranslations();
    window.dispatchEvent(new CustomEvent('fh:langchange', { detail: { lang: next } }));
    return next;
  }

  window.FHI18n = {
    initI18n: initI18n,
    setLang: setLang,
    getLang: function () { return currentLang; },
    t: t,
    tCategory: tCategory,
    tSkill: tSkill,
    getServiceText: getServiceText,
    formatPrice: formatPrice,
    formatDate: formatDate,
    applyStaticTranslations: applyStaticTranslations
  };
})();
