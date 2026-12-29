// Home page controller: renders navbar, quick categories, and latest featured services
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const categoryGrid = document.getElementById('category-grid');
  const servicesGrid = document.getElementById('featured-services');
  const homeAlert = document.getElementById('home-alert');

  const categoryDescriptions = {
    'Web Development': 'HTML, CSS, JavaScript, Node.js APIs, and SQLite applications.',
    'UI/UX Design': 'Wireframes, design systems, and mobile-first user interfaces.',
    'Design & Branding': 'Logos, typography, color palettes, and visual brand identities.',
    'Video & Motion': 'Hero animations, GIF assets, and interactive motion graphics.',
    'Writing & Content': 'UX copywriting, landing page messaging, and product docs.',
    'Marketing & SEO': 'Technical SEO, Core Web Vitals optimization, and growth audits.'
  };

  try {
    const data = await window.FHApi.apiRequest('/api/services?limit=6&sort=newest');

    if (categoryGrid && Array.isArray(data.categories)) {
      categoryGrid.textContent = '';
      data.categories.forEach((cat) => {
        const card = window.FHApi.el('a', 'card service-card');
        card.href = `/search.html?category=${encodeURIComponent(cat)}`;

        const inner = window.FHApi.el('div');
        inner.appendChild(window.FHApi.el('h3', 'service-title', cat));
        inner.appendChild(
          window.FHApi.el('p', 'service-desc', categoryDescriptions[cat] || 'Browse services in this category.')
        );
        const cta = window.FHApi.el('span', '', 'Browse category →');
        cta.style.fontWeight = '600';
        cta.style.fontSize = '0.88rem';
        cta.style.color = 'var(--primary)';

        card.append(inner, cta);
        categoryGrid.appendChild(card);
      });
    }

    if (servicesGrid) {
      servicesGrid.textContent = '';
      if (!data.services || data.services.length === 0) {
        servicesGrid.appendChild(window.FHApi.el('p', 'section-subtitle', 'No services published yet.'));
      } else {
        data.services.forEach((svc) => {
          servicesGrid.appendChild(window.FHUI.createServiceCard(svc));
        });
      }
    }
  } catch (err) {
    window.FHApi.showAlert(homeAlert, err.message, 'error');
  }
});
