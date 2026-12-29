// Search page controller: server-side filtering synced bi-directionally with browser URL query params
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

  let categoriesLoaded = false;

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

  async function runSearch(page = 1, pendingCategory = null, pushUrl = false) {
    window.FHApi.clearAlert(searchAlert);
    const params = buildParams(page);
    if (pendingCategory && !params.get('category')) {
      params.set('category', pendingCategory);
    }
    params.set('limit', '6');

    try {
      const data = await window.FHApi.apiRequest(`/api/services?${params.toString()}`);

      // Populate category dropdown once from server-allowed categories
      if (!categoriesLoaded && Array.isArray(data.categories)) {
        data.categories.forEach((cat) => {
          const opt = document.createElement('option');
          opt.value = cat;
          opt.textContent = cat;
          categorySelect.appendChild(opt);
        });
        categoriesLoaded = true;
      }

      if (pendingCategory !== null) {
        categorySelect.value = pendingCategory;
      }

      // Keep clean URL without default limit=6 noise
      const urlParams = buildParams(data.meta.page);
      syncUrl(urlParams, pushUrl);

      renderResults(data.services, data.meta);
    } catch (err) {
      window.FHApi.showAlert(searchAlert, err.message, 'error');
    }
  }

  function renderResults(services, meta) {
    resultsGrid.textContent = '';
    paginationEl.textContent = '';

    resultsSummary.textContent =
      meta.total === 0
        ? 'No matching services found.'
        : `Showing ${services.length} of ${meta.total} service${meta.total === 1 ? '' : 's'} (Page ${meta.page} of ${meta.totalPages})`;

    if (!services || services.length === 0) {
      const empty = window.FHApi.el('div', 'card');
      empty.appendChild(window.FHApi.el('h3', '', 'No results match those filters'));
      empty.appendChild(
        window.FHApi.el('p', 'section-subtitle', 'Try clearing one of the filters or searching with a broader keyword.')
      );
      resultsGrid.appendChild(empty);
      return;
    }

    services.forEach((svc) => {
      resultsGrid.appendChild(window.FHUI.createServiceCard(svc));
    });

    if (meta.totalPages > 1) {
      const prevBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', '← Previous');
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

      const nextBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', 'Next →');
      nextBtn.type = 'button';
      nextBtn.disabled = meta.page >= meta.totalPages;
      nextBtn.addEventListener('click', () => runSearch(meta.page + 1, null, true));
      paginationEl.appendChild(nextBtn);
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

  const initial = readParamsFromUrl();
  await runSearch(initial.page, initial.category, false);
});
