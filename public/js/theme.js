// Early theme and language/direction initializer loaded in <head> to prevent theme & RTL/LTR flash
(function initPreferencesEarly() {
  var THEME_KEY = 'fh_theme';
  var LANG_KEY = 'fh_lang';
  var SUPPORTED_LANGS = ['ar', 'en', 'fr'];
  var mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function getSavedTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_KEY);
      return saved === 'dark' || saved === 'light' ? saved : null;
    } catch {
      return null;
    }
  }

  function getSystemTheme() {
    return mediaQuery && mediaQuery.matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    var safeTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', safeTheme);
    return safeTheme;
  }

  function detectBrowserLang() {
    var raw = (navigator.language || navigator.userLanguage || 'en').toLowerCase().split('-')[0];
    return SUPPORTED_LANGS.indexOf(raw) !== -1 ? raw : 'en';
  }

  function getInitialLang() {
    try {
      var saved = window.localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED_LANGS.indexOf(saved) !== -1) return saved;
    } catch {
      // Ignore storage errors
    }
    return detectBrowserLang();
  }

  function applyDirection(lang) {
    var safeLang = SUPPORTED_LANGS.indexOf(lang) !== -1 ? lang : 'en';
    document.documentElement.setAttribute('lang', safeLang);
    document.documentElement.setAttribute('dir', safeLang === 'ar' ? 'rtl' : 'ltr');
    return safeLang;
  }

  applyTheme(getSavedTheme() || getSystemTheme());
  applyDirection(getInitialLang());

  if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', function (e) {
      if (!getSavedTheme()) {
        var next = applyTheme(e.matches ? 'dark' : 'light');
        window.dispatchEvent(new CustomEvent('fh:themechange', { detail: { theme: next } }));
      }
    });
  }

  window.FHTheme = {
    getTheme: function () {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    },
    setTheme: function (theme) {
      var next = applyTheme(theme);
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {}
      window.dispatchEvent(new CustomEvent('fh:themechange', { detail: { theme: next } }));
      return next;
    },
    toggleTheme: function () {
      return window.FHTheme.setTheme(window.FHTheme.getTheme() === 'dark' ? 'light' : 'dark');
    }
  };
})();
