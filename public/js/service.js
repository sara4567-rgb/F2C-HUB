// Service Details, Localized Content, Escrow Edahabia Checkout, Direct Chat CTA & Contact Form
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const params = new URLSearchParams(window.location.search);
  const serviceId = params.get('id');

  const pageAlert = document.getElementById('service-alert');
  const layout = document.getElementById('service-layout');
  const contactAlert = document.getElementById('contact-alert');
  const contactForm = document.getElementById('contact-form');
  const sendBtn = document.getElementById('send-btn');
  const startChatBtn = document.getElementById('start-chat-btn');

  const orderAlert = document.getElementById('order-alert');
  const orderRefBox = document.getElementById('order-ref-output');
  const orderForm = document.getElementById('order-form');
  const orderBtn = document.getElementById('order-btn');

  let currentService = null;
  let lastOrderRef = '';

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function renderService() {
    if (!currentService) return;
    const svc = currentService;
    const i18n = window.FHI18n;
    const locTitle = i18n && i18n.getServiceText ? i18n.getServiceText(svc, 'title') : svc.title;
    const locDesc = i18n && i18n.getServiceText ? i18n.getServiceText(svc, 'description') : svc.description;

    document.title = `${locTitle} — F2C HUB`;
    document.getElementById('svc-category').textContent = i18n ? i18n.tCategory(svc.category) : svc.category;

    const levelEl = document.getElementById('svc-level');
    const levelNum = Number(svc.freelancer_level) || 1;
    levelEl.textContent = t('tests.level_badge', { level: levelNum });
    levelEl.classList.remove('hidden');

    document.getElementById('svc-title').textContent = locTitle;
    const fee = Math.round(svc.price * 0.03);
    const net = svc.price - fee;
    document.getElementById('svc-price').textContent = window.FHApi.formatPrice(svc.price);
    document.getElementById('order-amount').textContent = window.FHApi.formatPrice(svc.price);
    document.getElementById('order-fee-amount').textContent = window.FHApi.formatPrice(fee);
    document.getElementById('order-net-amount').textContent = window.FHApi.formatPrice(net);

    document.getElementById('svc-delivery').textContent = svc.delivery_days === 1
      ? t('service.days_one')
      : t('service.days_many', { days: svc.delivery_days });
    document.getElementById('svc-date').textContent = window.FHApi.formatDate(svc.created_at);
    document.getElementById('svc-description').textContent = locDesc;
    document.getElementById('svc-freelancer-name').textContent = svc.freelancer_name;
    document.getElementById('svc-freelancer-bio').textContent =
      svc.freelancer_bio || t('service.default_bio');

    const skillsWrap = document.getElementById('svc-skills');
    skillsWrap.textContent = '';
    String(svc.skills || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((skillKey) => {
        const label = i18n ? i18n.tSkill(skillKey) : skillKey;
        skillsWrap.appendChild(window.FHApi.el('span', 'skill-tag', label));
      });

    if (lastOrderRef) {
      orderRefBox.textContent = `${t('payment.ref_label')}: ${lastOrderRef}`;
    }

    if (startChatBtn) {
      startChatBtn.textContent = window.FHApi.state.user
        ? t('chat.start_chat_btn')
        : t('chat.login_to_chat');
    }
  }

  window.addEventListener('fh:langchange', renderService);

  if (!serviceId) {
    window.FHApi.showAlert(pageAlert, t('service.missing_id'), 'error');
    return;
  }

  try {
    const data = await window.FHApi.apiRequest(`/api/services/${encodeURIComponent(serviceId)}`);
    currentService = data.service;
    renderService();

    const currentUser = window.FHApi.state.user;
    if (currentUser) {
      document.getElementById('sender_name').value = currentUser.name;
      document.getElementById('sender_email').value = currentUser.email;
      document.getElementById('buyer_name').value = currentUser.name;
      document.getElementById('buyer_email').value = currentUser.email;
    }

    if (startChatBtn) {
      startChatBtn.addEventListener('click', async () => {
        if (!window.FHApi.state.user) {
          window.location.href = '/login.html';
          return;
        }
        startChatBtn.disabled = true;
        try {
          const convRes = await window.FHApi.apiRequest('/api/chat/conversations', {
            method: 'POST',
            body: JSON.stringify({ service_id: Number(serviceId) })
          });
          window.location.href = `/dashboard.html?tab=chat&conv=${encodeURIComponent(convRes.conversationId)}`;
        } catch (err) {
          window.FHApi.showAlert(pageAlert, err.message, 'error');
          startChatBtn.disabled = false;
        }
      });
    }

    layout.classList.remove('hidden');

    orderForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.FHApi.clearAlert(orderAlert);
      orderRefBox.classList.add('hidden');
      orderBtn.disabled = true;

      try {
        const selectedMethod = orderForm.querySelector('input[name="payment_method"]:checked');
        const res = await window.FHApi.apiRequest('/api/orders', {
          method: 'POST',
          body: JSON.stringify({
            service_id: Number(serviceId),
            payment_method: selectedMethod ? selectedMethod.value : 'edahabia',
            buyer_name: document.getElementById('buyer_name').value.trim(),
            buyer_email: document.getElementById('buyer_email').value.trim(),
            receipt_ref: document.getElementById('receipt_ref').value.trim(),
            project_notes: document.getElementById('project_notes').value.trim()
          })
        });

        lastOrderRef = res.order?.order_ref || '';
        window.FHApi.showAlert(orderAlert, res.localizedMessage || res.message, 'success');
        if (lastOrderRef) {
          orderRefBox.textContent = `${t('payment.ref_label')}: ${lastOrderRef}`;
          orderRefBox.classList.remove('hidden');
        }
        document.getElementById('receipt_ref').value = '';
        document.getElementById('project_notes').value = '';
      } catch (err) {
        window.FHApi.showAlert(orderAlert, err.message, 'error');
      } finally {
        orderBtn.disabled = false;
      }
    });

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

        window.FHApi.showAlert(contactAlert, res.localizedMessage || res.message, 'success');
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
