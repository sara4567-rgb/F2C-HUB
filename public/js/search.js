// Search page controller: server-side filtering synced with URL and live i18n updates
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const filterForm = document.getElementById('filter-form');
  const qInput = document.getElementById('q');
  const categorySelect = document.getElementById('category');
  const skillInput = document.getElementById('skill');
  const minPriceInput = document.getElementById('minPrice');
  const maxPriceInput = document.getElementById('maxPrice');
  const maxDeliverySelect = document.getElementById('maxDelivery');
  const sortSelect = document.getElementById('sort');
  const resetBtn = document.getElementById('reset-btn');

  const resultsGrid = document.getElementById('results-grid');
  const resultsSummary = document.getElementById('results-summary');
  const paginationEl = document.getElementById('pagination');
  const searchAlert = document.getElementById('search-alert');

  let categoriesList = [];
  let lastData = null;

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function renderCategoryOptions(selectedValue) {
    const prevValue = selectedValue !== undefined ? selectedValue : categorySelect.value;
    categorySelect.textContent = '';

    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = t('search.all_categories');
    categorySelect.appendChild(allOpt);

    categoriesList.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = window.FHI18n ? window.FHI18n.tCategory(cat) : cat;
      categorySelect.appendChild(opt);
    });

    categorySelect.value = prevValue || '';
  }

  function readParamsFromUrl() {
    const params = new URLSearchParams(window.location.search);
    qInput.value = params.get('q') || '';
    skillInput.value = params.get('skill') || '';
    minPriceInput.value = params.get('minPrice') || '';
    maxPriceInput.value = params.get('maxPrice') || '';
    maxDeliverySelect.value = params.get('maxDelivery') || '';
    sortSelect.value = params.get('sort') || 'newest';
    return {
      category: params.get('category') || '',
      page: Number(params.get('page')) || 1
    };
  }

  function buildParams(page = 1) {
    const params = new URLSearchParams();
    if (qInput.value.trim()) params.set('q', qInput.value.trim());
    if (categorySelect.value) params.set('category', categorySelect.value);
    if (skillInput.value.trim()) params.set('skill', skillInput.value.trim());
    if (minPriceInput.value.trim()) params.set('minPrice', minPriceInput.value.trim());
    if (maxPriceInput.value.trim()) params.set('maxPrice', maxPriceInput.value.trim());
    if (maxDeliverySelect.value) params.set('maxDelivery', maxDeliverySelect.value);
    if (sortSelect.value && sortSelect.value !== 'newest') params.set('sort', sortSelect.value);
    if (page > 1) params.set('page', String(page));
    return params;
  }

  function syncUrl(params, push = false) {
    const qs = params.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (push) {
      window.history.pushState(null, '', targetUrl);
    } else {
      window.history.replaceState(null, '', targetUrl);
    }
  }

  function renderResults(services, meta) {
    resultsGrid.textContent = '';
    paginationEl.textContent = '';

    resultsSummary.textContent =
      meta.total === 0
        ? t('search.summary_empty')
        : t('search.summary_count', {
            shown: services.length,
            total: meta.total,
            page: meta.page,
            totalPages: meta.totalPages
          });

    if (!services || services.length === 0) {
      const empty = window.FHApi.el('div', 'card');
      empty.appendChild(window.FHApi.el('h3', '', t('search.empty_title')));
      empty.appendChild(window.FHApi.el('p', 'section-subtitle', t('search.empty_subtitle')));
      resultsGrid.appendChild(empty);
      return;
    }

    services.forEach((svc) => {
      resultsGrid.appendChild(window.FHUI.createServiceCard(svc));
    });

    if (meta.totalPages > 1) {
      const prevBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', t('search.prev'));
      prevBtn.type = 'button';
      prevBtn.disabled = meta.page <= 1;
      prevBtn.addEventListener('click', () => runSearch(meta.page - 1, null, true));
      paginationEl.appendChild(prevBtn);

      for (let p = 1; p <= meta.totalPages; p += 1) {
        const pageBtn = window.FHApi.el(
          'button',
          p === meta.page ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm',
          String(p)
        );
        pageBtn.type = 'button';
        if (p === meta.page) pageBtn.setAttribute('aria-current', 'page');
        pageBtn.addEventListener('click', () => runSearch(p, null, true));
        paginationEl.appendChild(pageBtn);
      }

      const nextBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', t('search.next'));
      nextBtn.type = 'button';
      nextBtn.disabled = meta.page >= meta.totalPages;
      nextBtn.addEventListener('click', () => runSearch(meta.page + 1, null, true));
      paginationEl.appendChild(nextBtn);
    }
  }

  async function runSearch(page = 1, pendingCategory = null, pushUrl = false) {
    window.FHApi.clearAlert(searchAlert);
    const params = buildParams(page);
    if (pendingCategory && !params.get('category')) {
      params.set('category', pendingCategory);
    }
    params.set('limit', '6');

    try {
      const data = await window.FHApi.apiRequest(`/api/services?${params.toString()}`);
      lastData = data;

      if (categoriesList.length === 0 && Array.isArray(data.categories)) {
        categoriesList = data.categories;
        renderCategoryOptions(pendingCategory !== null ? pendingCategory : categorySelect.value);
      } else if (pendingCategory !== null) {
        categorySelect.value = pendingCategory;
      }

      const urlParams = buildParams(data.meta.page);
      syncUrl(urlParams, pushUrl);

      renderResults(data.services, data.meta);
    } catch (err) {
      window.FHApi.showAlert(searchAlert, err.message, 'error');
    }
  }

  filterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch(1, null, true);
  });

  sortSelect.addEventListener('change', () => {
    runSearch(1, null, true);
  });

  categorySelect.addEventListener('change', () => {
    runSearch(1, null, true);
  });

  resetBtn.addEventListener('click', () => {
    filterForm.reset();
    sortSelect.value = 'newest';
    runSearch(1, '', true);
  });

  window.addEventListener('popstate', () => {
    const initial = readParamsFromUrl();
    runSearch(initial.page, initial.category, false);
  });

  window.addEventListener('fh:langchange', () => {
    renderCategoryOptions(categorySelect.value);
    if (lastData) {
      renderResults(lastData.services, lastData.meta);
    }
  });

  const initial = readParamsFromUrl();
  await runSearch(initial.page, initial.category, false);
});
