// Service Details & Contact Form page controller
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const params = new URLSearchParams(window.location.search);
  const serviceId = params.get('id');

  const pageAlert = document.getElementById('service-alert');
  const layout = document.getElementById('service-layout');
  const contactAlert = document.getElementById('contact-alert');
  const contactForm = document.getElementById('contact-form');
  const sendBtn = document.getElementById('send-btn');

  if (!serviceId) {
    window.FHApi.showAlert(pageAlert, 'No service selected. Please pick a service from Search.', 'error');
    return;
  }

  try {
    const data = await window.FHApi.apiRequest(`/api/services/${encodeURIComponent(serviceId)}`);
    const svc = data.service;

    document.title = `${svc.title} — FC Hub`;
    document.getElementById('svc-category').textContent = svc.category;
    document.getElementById('svc-title').textContent = svc.title;
    document.getElementById('svc-price').textContent = `$${svc.price}`;
    document.getElementById('svc-delivery').textContent = `${svc.delivery_days} day${svc.delivery_days === 1 ? '' : 's'}`;
    document.getElementById('svc-date').textContent = window.FHApi.formatDate(svc.created_at);
    document.getElementById('svc-description').textContent = svc.description;
    document.getElementById('svc-freelancer-name').textContent = svc.freelancer_name;
    document.getElementById('svc-freelancer-bio').textContent =
      svc.freelancer_bio || 'Independent freelancer on FC Hub.';

    const skillsWrap = document.getElementById('svc-skills');
    skillsWrap.textContent = '';
    String(svc.skills || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((skill) => {
        skillsWrap.appendChild(window.FHApi.el('span', 'skill-tag', skill));
      });

    // Pre-fill name & email if user is already logged in
    const currentUser = window.FHApi.state.user;
    if (currentUser) {
      document.getElementById('sender_name').value = currentUser.name;
      document.getElementById('sender_email').value = currentUser.email;
    }

    layout.classList.remove('hidden');

    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.FHApi.clearAlert(contactAlert);
      sendBtn.disabled = true;

      try {
        const sender_name = document.getElementById('sender_name').value.trim();
        const sender_email = document.getElementById('sender_email').value.trim();
        const body = document.getElementById('message_body').value.trim();

        const res = await window.FHApi.apiRequest('/api/messages', {
          method: 'POST',
          body: JSON.stringify({
            service_id: Number(serviceId),
            sender_name,
            sender_email,
            body
          })
        });

        window.FHApi.showAlert(contactAlert, res.message, 'success');
        document.getElementById('message_body').value = '';
      } catch (err) {
        window.FHApi.showAlert(contactAlert, err.message, 'error');
      } finally {
        sendBtn.disabled = false;
      }
    });
  } catch (err) {
    window.FHApi.showAlert(pageAlert, err.message, 'error');
  }
});
