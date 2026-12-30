// Renders responsive i18n Navbar with two 40px round buttons (SVG Theme + Language menu) outside mobile hamburger
(function () {
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var docEventsBound = false;

  function createSvgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) {
      node.setAttribute(k, attrs[k]);
    });
    return node;
  }

  function createMoonIcon() {
    var svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    svg.appendChild(createSvgEl('path', {
      d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'
    }));
    return svg;
  }

  function createSunIcon() {
    var svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    svg.appendChild(createSvgEl('circle', { cx: '12', cy: '12', r: '4' }));
    var rays = [
      ['12', '2', '12', '4'],
      ['12', '20', '12', '22'],
      ['4.93', '4.93', '6.34', '6.34'],
      ['17.66', '17.66', '19.07', '19.07'],
      ['2', '12', '4', '12'],
      ['20', '12', '22', '12'],
      ['6.34', '17.66', '4.93', '19.07'],
      ['19.07', '4.93', '17.66', '6.34']
    ];
    rays.forEach(function (r) {
      svg.appendChild(createSvgEl('line', { x1: r[0], y1: r[1], x2: r[2], y2: r[3] }));
    });
    return svg;
  }

  function createHamburgerIcon() {
    var svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      width: '20',
      height: '20',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
      'aria-hidden': 'true'
    });
    svg.appendChild(createSvgEl('line', { x1: '3', y1: '6', x2: '21', y2: '6' }));
    svg.appendChild(createSvgEl('line', { x1: '3', y1: '12', x2: '21', y2: '12' }));
    svg.appendChild(createSvgEl('line', { x1: '3', y1: '18', x2: '21', y2: '18' }));
    return svg;
  }

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function closeLangMenu() {
    var menu = document.getElementById('lang-menu');
    var btn = document.getElementById('lang-toggle-btn');
    if (menu) menu.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  async function renderNavbar() {
    if (window.FHI18n) {
      try {
        await window.FHI18n.initI18n();
      } catch {
        // Ignore if locale failed; fallback text will still render cleanly
      }
    }

    var header = document.getElementById('site-header');
    if (!header) return;

    try {
      await window.FHApi.initSession();
    } catch {
      // Continue rendering guest navbar
    }

    var user = window.FHApi.state.user;
    var path = window.location.pathname;
    var isActive = function (target) {
      return (path === target || (target === '/index.html' && path === '/')) ? 'active' : '';
    };

    header.textContent = '';

    var container = window.FHApi.el('div', 'container navbar');

    // Brand logo + name (user's original fc icon + F2C HUB wordmark)
    var brand = document.createElement('a');
    brand.href = '/index.html';
    brand.className = 'brand-link';
    var logoImg = document.createElement('img');
    logoImg.src = '/assets/logo.png';
    logoImg.alt = 'F2C HUB';
    logoImg.className = 'brand-logo';
    var brandText = window.FHApi.el('span', 'brand-wordmark');
    brandText.setAttribute('dir', 'ltr');
    var f2cSpan = document.createElement('span');
    f2cSpan.appendChild(document.createTextNode('F'));
    f2cSpan.appendChild(window.FHApi.el('span', 'brand-two', '2'));
    f2cSpan.appendChild(document.createTextNode('C'));
    var brandAccent = window.FHApi.el('span', 'brand-accent', t('meta.brand_accent'));
    brandText.append(f2cSpan, brandAccent);
    brand.append(logoImg, brandText);

    // Collapsible navigation links
    var menu = document.createElement('ul');
    menu.id = 'main-nav-menu';
    menu.className = 'nav-menu';

    var addLinkItem = function (href, label, extraClass) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = href;
      a.className = ('nav-link ' + isActive(href) + ' ' + (extraClass || '')).trim();
      a.textContent = label;
      li.appendChild(a);
      menu.appendChild(li);
    };

    addLinkItem('/index.html', t('nav.home'));
    addLinkItem('/search.html', t('nav.search'));

    if (!user) {
      addLinkItem('/login.html', t('nav.login'));
      addLinkItem('/signup.html', t('nav.signup'), 'nav-link-cta');
    } else {
      var userLi = document.createElement('li');
      var roleLabel = t('nav.roles.' + user.role);
      var pill = window.FHApi.el('span', 'nav-user-pill', user.name + ' (' + roleLabel + ')');
      pill.setAttribute('dir', 'auto');
      userLi.appendChild(pill);
      menu.appendChild(userLi);

      addLinkItem('/dashboard.html', t('nav.dashboard'));

      // Admin link visible ONLY to admin role
      if (user.role === 'admin') {
        addLinkItem('/admin.html', t('nav.admin'), 'nav-link-admin');
      }

      var logoutLi = document.createElement('li');
      var logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'nav-btn-logout';
      logoutBtn.textContent = t('nav.logout');
      logoutBtn.addEventListener('click', async function () {
        try {
          await window.FHApi.apiRequest('/api/auth/logout', { method: 'POST' });
          window.location.href = '/index.html';
        } catch (err) {
          alert(err.message);
        }
      });
      logoutLi.appendChild(logoutBtn);
      menu.appendChild(logoutLi);
    }

    // Persistent controls kept visible outside hamburger menu on mobile & desktop
    var actionsGroup = window.FHApi.el('div', 'nav-actions-group');
    var utilities = window.FHApi.el('div', 'nav-utility-controls');

    // 1. Round 40px Theme Button (SVG Moon in light mode, SVG Sun in dark mode, no text)
    var themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.id = 'theme-toggle-btn';
    themeBtn.className = 'nav-circle-btn';

    var syncThemeBtn = function () {
      var isDark = window.FHTheme ? window.FHTheme.getTheme() === 'dark' : false;
      themeBtn.textContent = '';
      themeBtn.appendChild(isDark ? createSunIcon() : createMoonIcon());
      themeBtn.setAttribute('aria-pressed', String(isDark));
      themeBtn.setAttribute('aria-label', isDark ? t('nav.theme_to_light') : t('nav.theme_to_dark'));
    };
    syncThemeBtn();
    themeBtn.addEventListener('click', function () {
      if (window.FHTheme) window.FHTheme.toggleTheme();
    });

    // 2. Round 40px Language Switcher Button (ع / EN / FR) + Popover Menu
    var langSwitcher = window.FHApi.el('div', 'lang-switcher');
    var langBtn = document.createElement('button');
    langBtn.type = 'button';
    langBtn.id = 'lang-toggle-btn';
    langBtn.className = 'nav-circle-btn';
    langBtn.setAttribute('aria-haspopup', 'menu');
    langBtn.setAttribute('aria-expanded', 'false');
    langBtn.setAttribute('aria-label', t('nav.lang_switcher'));
    langBtn.textContent = t('nav.lang_badge');

    var langMenu = document.createElement('ul');
    langMenu.id = 'lang-menu';
    langMenu.className = 'lang-menu hidden';
    langMenu.setAttribute('role', 'menu');

    var activeLang = window.FHI18n ? window.FHI18n.getLang() : 'en';
    var languages = [
      { code: 'ar', label: 'العربية' },
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'Français' }
    ];

    languages.forEach(function (item) {
      var li = document.createElement('li');
      li.setAttribute('role', 'none');
      var optBtn = document.createElement('button');
      optBtn.type = 'button';
      optBtn.className = 'lang-option' + (item.code === activeLang ? ' is-active' : '');
      optBtn.setAttribute('role', 'menuitemradio');
      optBtn.setAttribute('aria-checked', String(item.code === activeLang));
      optBtn.textContent = item.label;
      optBtn.addEventListener('click', async function () {
        closeLangMenu();
        if (window.FHI18n && item.code !== window.FHI18n.getLang()) {
          await window.FHI18n.setLang(item.code);
          await renderNavbar();
        }
      });
      li.appendChild(optBtn);
      langMenu.appendChild(li);
    });

    langBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var willOpen = langMenu.classList.contains('hidden');
      langMenu.classList.toggle('hidden', !willOpen);
      langBtn.setAttribute('aria-expanded', String(willOpen));
    });

    langSwitcher.append(langBtn, langMenu);
    utilities.append(themeBtn, langSwitcher);

    // Mobile Hamburger Button
    var toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'nav-toggle';
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.setAttribute('aria-controls', 'main-nav-menu');
    toggleBtn.setAttribute('aria-label', t('nav.menu_label'));
    toggleBtn.appendChild(createHamburgerIcon());

    toggleBtn.addEventListener('click', function () {
      var isOpen = menu.classList.toggle('is-open');
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
    });

    actionsGroup.append(utilities, toggleBtn);
    container.append(brand, menu, actionsGroup);
    header.appendChild(container);

    if (!docEventsBound) {
      docEventsBound = true;
      window.addEventListener('fh:themechange', function () {
        var btn = document.getElementById('theme-toggle-btn');
        if (!btn) return;
        var isDark = window.FHTheme ? window.FHTheme.getTheme() === 'dark' : false;
        btn.textContent = '';
        btn.appendChild(isDark ? createSunIcon() : createMoonIcon());
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? t('nav.theme_to_light') : t('nav.theme_to_dark'));
      });
      document.addEventListener('click', function (e) {
        var switcher = document.querySelector('.lang-switcher');
        if (switcher && !switcher.contains(e.target)) {
          closeLangMenu();
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          closeLangMenu();
        }
      });
    }
  }

  // Reusable service card builder using safe DOM APIs, localized title/desc/taxonomy, level badge, and dir="auto" user text
  function createServiceCard(service) {
    var el = window.FHApi.el;
    var i18n = window.FHI18n;
    var card = el('article', 'card service-card');

    var top = el('div');
    var badgesRow = el('div', 'row-actions justify-between mb-05');
    var catLabel = i18n ? i18n.tCategory(service.category) : service.category;
    badgesRow.appendChild(el('span', 'badge', catLabel));

    var levelNum = Number(service.freelancer_level) || 1;
    if (levelNum > 1 || Number(service.tests_passed) > 0) {
      badgesRow.appendChild(el('span', 'badge badge-level', t('tests.level_badge', { level: levelNum })));
    }
    top.appendChild(badgesRow);

    var localizedTitle = i18n && i18n.getServiceText ? i18n.getServiceText(service, 'title') : service.title;
    var localizedDesc = i18n && i18n.getServiceText ? i18n.getServiceText(service, 'description') : service.description;

    var title = el('h3', 'service-title');
    var titleLink = document.createElement('a');
    titleLink.href = '/service.html?id=' + encodeURIComponent(service.id);
    titleLink.setAttribute('dir', 'auto');
    titleLink.textContent = localizedTitle;
    title.appendChild(titleLink);
    top.appendChild(title);

    var summaryText = localizedDesc.length > 125
      ? localizedDesc.slice(0, 122) + '...'
      : localizedDesc;
    var descEl = el('p', 'service-desc', summaryText);
    descEl.setAttribute('dir', 'auto');
    top.appendChild(descEl);

    var skillsWrap = el('div', 'skill-tags');
    String(service.skills || '')
      .split(',')
      .map(function (s) { return s.trim(); })
      .filter(Boolean)
      .slice(0, 4)
      .forEach(function (skillKey) {
        var label = i18n ? i18n.tSkill(skillKey) : skillKey;
        skillsWrap.appendChild(el('span', 'skill-tag', label));
      });
    top.appendChild(skillsWrap);

    var meta = el('div', 'service-meta');
    var leftMeta = el('div');
    var byLine = el('div', '', t('service.by_freelancer', { name: service.freelancer_name || '' }));
    byLine.setAttribute('dir', 'auto');
    leftMeta.appendChild(byLine);

    var deliveryText = service.delivery_days === 1
      ? t('service.delivery_one')
      : t('service.delivery_many', { days: service.delivery_days });
    leftMeta.appendChild(el('small', 'section-subtitle', deliveryText));

    var rightMeta = el('div', 'service-meta-end');
    rightMeta.appendChild(el('div', 'service-price', window.FHApi.formatPrice(service.price)));
    var viewLink = document.createElement('a');
    viewLink.href = '/service.html?id=' + encodeURIComponent(service.id);
    viewLink.className = 'view-details-link';
    viewLink.textContent = t('service.view_details');
    rightMeta.appendChild(viewLink);

    meta.append(leftMeta, rightMeta);
    card.append(top, meta);
    return card;
  }

  window.FHUI = {
    renderNavbar: renderNavbar,
    createServiceCard: createServiceCard
  };
})();
