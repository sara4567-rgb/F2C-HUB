// Home page controller: renders navbar, translated categories, and latest featured services
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const categoryGrid = document.getElementById('category-grid');
  const servicesGrid = document.getElementById('featured-services');
  const homeAlert = document.getElementById('home-alert');

  let cachedData = null;

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function renderHomeContent() {
    if (!cachedData) return;

    if (categoryGrid && Array.isArray(cachedData.categories)) {
      categoryGrid.textContent = '';
      cachedData.categories.forEach((cat) => {
        const card = window.FHApi.el('a', 'card service-card');
        card.href = `/search.html?category=${encodeURIComponent(cat)}`;

        const inner = window.FHApi.el('div');
        const label = window.FHI18n ? window.FHI18n.tCategory(cat) : cat;
        const descKey = `home.category_desc.${cat}`;
        const descText = t(descKey);

        inner.appendChild(window.FHApi.el('h3', 'service-title', label));
        inner.appendChild(
          window.FHApi.el('p', 'service-desc', descText !== descKey ? descText : '')
        );
        const cta = window.FHApi.el('span', 'category-cta', t('home.browse_category'));

        card.append(inner, cta);
        categoryGrid.appendChild(card);
      });
    }

    if (servicesGrid) {
      servicesGrid.textContent = '';
      if (!cachedData.services || cachedData.services.length === 0) {
        servicesGrid.appendChild(window.FHApi.el('p', 'section-subtitle', t('home.no_services')));
      } else {
        cachedData.services.forEach((svc) => {
          servicesGrid.appendChild(window.FHUI.createServiceCard(svc));
        });
      }
    }
  }

  window.addEventListener('fh:langchange', renderHomeContent);

  try {
    cachedData = await window.FHApi.apiRequest('/api/services?limit=6&sort=newest');
    renderHomeContent();
  } catch (err) {
    window.FHApi.showAlert(homeAlert, err.message, 'error');
  }
});
