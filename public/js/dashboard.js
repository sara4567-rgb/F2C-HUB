// Dashboard controller for freelancers (services + inbox + incoming orders) and clients (sent inquiries + orders)
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const user = window.FHApi.state.user;
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function tCategory(cat) {
    return window.FHI18n ? window.FHI18n.tCategory(cat) : cat;
  }

  function methodLabel(method) {
    return method === 'baridimob' ? t('payment.method_baridimob') : t('payment.method_edahabia');
  }

  function statusInfo(status) {
    if (status === 'paid') return { cls: 'badge badge-success', label: t('payment.status_paid') };
    if (status === 'cancelled') return { cls: 'badge badge-danger', label: t('payment.status_cancelled') };
    return { cls: 'badge badge-gold', label: t('payment.status_pending') };
  }

  const dashAlert = document.getElementById('dash-alert');
  const dashHeading = document.getElementById('dash-heading');
  const dashSubtitle = document.getElementById('dash-subtitle');

  function syncHeaderText() {
    dashHeading.textContent = t('dashboard.welcome_title', { name: user.name });
    if (user.role === 'admin') dashSubtitle.textContent = t('dashboard.admin_subtitle');
    else if (user.role === 'client') dashSubtitle.textContent = t('dashboard.client_subtitle');
    else dashSubtitle.textContent = t('dashboard.freelancer_subtitle');
  }

  syncHeaderText();

  if (user.role === 'admin') {
    document.getElementById('admin-view').classList.remove('hidden');
    window.addEventListener('fh:langchange', syncHeaderText);
    return;
  }

  if (user.role === 'client') {
    document.getElementById('client-view').classList.remove('hidden');
    let cachedSent = [];
    let cachedClientOrders = [];

    function renderClientData() {
      syncHeaderText();
      const ordersList = document.getElementById('client-orders-list');
      ordersList.textContent = '';
      if (cachedClientOrders.length === 0) {
        ordersList.appendChild(window.FHApi.el('p', 'section-subtitle', t('dashboard.no_orders')));
      } else {
        cachedClientOrders.forEach((order) => {
          const card = window.FHApi.el('article', 'card order-card card-compact');
          const top = window.FHApi.el('div', 'row-actions justify-between');
          const s = statusInfo(order.payment_status);
          top.appendChild(window.FHApi.el('strong', '', order.service_title));
          top.appendChild(window.FHApi.el('span', s.cls, s.label));

          const meta = window.FHApi.el(
            'p',
            'section-subtitle mt-045',
            t('dashboard.order_meta', {
              ref: order.order_ref,
              method: methodLabel(order.payment_method),
              date: window.FHApi.formatDate(order.created_at)
            })
          );
          const priceLine = window.FHApi.el('div', 'service-price', window.FHApi.formatPrice(order.amount_dzd));
          card.append(top, meta, priceLine);
          if (order.receipt_ref) {
            card.appendChild(window.FHApi.el('small', 'section-subtitle', t('dashboard.order_receipt', { ref: order.receipt_ref })));
          }
          ordersList.appendChild(card);
        });
      }

      const sentList = document.getElementById('sent-messages-list');
      sentList.textContent = '';
      if (cachedSent.length === 0) {
        sentList.appendChild(window.FHApi.el('p', 'section-subtitle', t('dashboard.no_sent')));
      } else {
        cachedSent.forEach((msg) => {
          const card = window.FHApi.el('article', 'card card-compact');
          card.appendChild(window.FHApi.el('strong', '', t('dashboard.sent_to', { name: msg.freelancer_name, title: msg.service_title })));
          card.appendChild(window.FHApi.el('p', 'section-subtitle', window.FHApi.formatDate(msg.created_at)));
          const bodyEl = window.FHApi.el('p', 'pre-line', msg.body);
          bodyEl.setAttribute('dir', 'auto');
          card.appendChild(bodyEl);
          sentList.appendChild(card);
        });
      }
    }

    async function loadClientData() {
      try {
        const [sentRes, ordersRes] = await Promise.all([
          window.FHApi.apiRequest('/api/messages/sent'),
          window.FHApi.apiRequest('/api/orders/mine')
        ]);
        cachedSent = sentRes.messages || [];
        cachedClientOrders = ordersRes.orders || [];
        renderClientData();
      } catch (err) {
        window.FHApi.showAlert(dashAlert, err.message, 'error');
      }
    }

    window.addEventListener('fh:langchange', renderClientData);
    await loadClientData();
    return;
  }

  // Freelancer workspace
  document.getElementById('freelancer-view').classList.remove('hidden');

  const tabServices = document.getElementById('tab-services');
  const tabMessages = document.getElementById('tab-messages');
  const tabOrders = document.getElementById('tab-orders');
  const panelServices = document.getElementById('panel-services');
  const panelMessages = document.getElementById('panel-messages');
  const panelOrders = document.getElementById('panel-orders');

  const serviceForm = document.getElementById('service-form');
  const formTitle = document.getElementById('form-title');
  const formAlert = document.getElementById('service-form-alert');
  const editIdInput = document.getElementById('edit-service-id');
  const titleInput = document.getElementById('svc-title');
  const categorySelect = document.getElementById('svc-category');
  const skillsInput = document.getElementById('svc-skills');
  const priceInput = document.getElementById('svc-price');
  const deliveryInput = document.getElementById('svc-delivery');
  const descInput = document.getElementById('svc-description');
  const saveBtn = document.getElementById('save-service-btn');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');

  const myServicesList = document.getElementById('my-services-list');
  const inboxList = document.getElementById('inbox-list');
  const incomingOrdersList = document.getElementById('incoming-orders-list');

  let categoriesList = [];
  let cachedServices = [];
  let cachedMessages = [];
  let cachedIncomingOrders = [];

  function setActiveTab(tab) {
    const map = [
      [tabServices, panelServices, tab === 'services'],
      [tabMessages, panelMessages, tab === 'messages'],
      [tabOrders, panelOrders, tab === 'orders']
    ];
    map.forEach(([btn, panel, active]) => {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
      panel.classList.toggle('hidden', !active);
    });
  }

  tabServices.addEventListener('click', () => setActiveTab('services'));
  tabMessages.addEventListener('click', () => setActiveTab('messages'));
  tabOrders.addEventListener('click', () => setActiveTab('orders'));

  function renderCategorySelect(selected) {
    const prev = selected !== undefined ? selected : categorySelect.value;
    categorySelect.textContent = '';
    categoriesList.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = tCategory(cat);
      categorySelect.appendChild(opt);
    });
    if (prev) categorySelect.value = prev;
  }

  function resetFormMode() {
    editIdInput.value = '';
    serviceForm.reset();
    formTitle.textContent = t('dashboard.publish_title');
    saveBtn.textContent = t('dashboard.publish_btn');
    cancelEditBtn.classList.add('hidden');
  }

  cancelEditBtn.addEventListener('click', () => {
    window.FHApi.clearAlert(formAlert);
    resetFormMode();
  });

  function renderMyServices() {
    myServicesList.textContent = '';
    if (cachedServices.length === 0) {
      myServicesList.appendChild(window.FHApi.el('p', 'section-subtitle', t('dashboard.no_services')));
      return;
    }

    cachedServices.forEach((svc) => {
      const item = window.FHApi.el('article', 'card card-compact');
      const header = window.FHApi.el('div', 'row-actions justify-between');
      header.appendChild(window.FHApi.el('span', 'badge', tCategory(svc.category)));
      const dLabel = svc.delivery_days === 1 ? t('service.days_one') : t('service.days_many', { days: svc.delivery_days });
      header.appendChild(window.FHApi.el('strong', '', `${window.FHApi.formatPrice(svc.price)} · ${dLabel}`));

      const title = window.FHApi.el('h3', 'service-title');
      const link = document.createElement('a');
      link.href = `/service.html?id=${encodeURIComponent(svc.id)}`;
      link.setAttribute('dir', 'auto');
      link.textContent = svc.title;
      title.appendChild(link);

      const desc = window.FHApi.el(
        'p',
        'service-desc',
        svc.description.length > 110 ? `${svc.description.slice(0, 107)}...` : svc.description
      );
      desc.setAttribute('dir', 'auto');

      const actions = window.FHApi.el('div', 'row-actions');
      const editBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', t('dashboard.edit_btn'));
      editBtn.type = 'button';
      editBtn.addEventListener('click', () => {
        editIdInput.value = String(svc.id);
        titleInput.value = svc.title;
        categorySelect.value = svc.category;
        skillsInput.value = svc.skills;
        priceInput.value = String(svc.price);
        deliveryInput.value = String(svc.delivery_days);
        descInput.value = svc.description;
        formTitle.textContent = t('dashboard.edit_title');
        saveBtn.textContent = t('dashboard.save_btn');
        cancelEditBtn.classList.remove('hidden');
        titleInput.focus();
      });

      const delBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', t('dashboard.delete_btn'));
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(t('dashboard.delete_confirm', { title: svc.title }))) return;
        try {
          await window.FHApi.apiRequest(`/api/services/${encodeURIComponent(svc.id)}`, { method: 'DELETE' });
          if (editIdInput.value === String(svc.id)) resetFormMode();
          await Promise.all([loadMyServices(), loadInbox(), loadIncomingOrders()]);
        } catch (err) {
          window.FHApi.showAlert(dashAlert, err.message, 'error');
        }
      });

      actions.append(editBtn, delBtn);
      item.append(header, title, desc, actions);
      myServicesList.appendChild(item);
    });
  }

  function renderInbox() {
    const unreadCount = cachedMessages.filter((m) => m.is_read === 0).length;
    tabMessages.textContent = unreadCount > 0
      ? t('dashboard.tab_messages_unread', { count: unreadCount })
      : t('dashboard.tab_messages');

    inboxList.textContent = '';
    if (cachedMessages.length === 0) {
      inboxList.appendChild(window.FHApi.el('p', 'section-subtitle', t('dashboard.no_messages')));
      return;
    }

    cachedMessages.forEach((msg) => {
      const card = window.FHApi.el('article', 'card card-compact');
      const top = window.FHApi.el('div', 'row-actions justify-between');

      const meta = window.FHApi.el('div');
      meta.appendChild(window.FHApi.el('strong', '', `${msg.sender_name} `));
      meta.appendChild(window.FHApi.el('span', 'section-subtitle', `(${msg.sender_email})`));
      top.appendChild(meta);

      const statusBadge = window.FHApi.el(
        'span',
        msg.is_read ? 'badge' : 'badge badge-warning',
        msg.is_read ? t('dashboard.status_read') : t('dashboard.status_unread')
      );
      top.appendChild(statusBadge);

      const svcRef = window.FHApi.el(
        'p',
        'section-subtitle mt-045',
        t('dashboard.regarding', { title: msg.service_title, date: window.FHApi.formatDate(msg.created_at) })
      );

      const body = window.FHApi.el('p', 'pre-line', msg.body);
      body.setAttribute('dir', 'auto');

      card.append(top, svcRef, body);

      if (!msg.is_read) {
        const readBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', t('dashboard.mark_read_btn'));
        readBtn.type = 'button';
        readBtn.addEventListener('click', async () => {
          try {
            await window.FHApi.apiRequest(`/api/messages/${encodeURIComponent(msg.id)}/read`, {
              method: 'PATCH'
            });
            await loadInbox();
          } catch (err) {
            window.FHApi.showAlert(dashAlert, err.message, 'error');
          }
        });
        card.appendChild(readBtn);
      }

      inboxList.appendChild(card);
    });
  }

  function renderIncomingOrders() {
    tabOrders.textContent = cachedIncomingOrders.length > 0
      ? t('dashboard.tab_orders_count', { count: cachedIncomingOrders.length })
      : t('dashboard.tab_orders');

    incomingOrdersList.textContent = '';
    if (cachedIncomingOrders.length === 0) {
      incomingOrdersList.appendChild(window.FHApi.el('p', 'section-subtitle', t('dashboard.no_orders')));
      return;
    }

    cachedIncomingOrders.forEach((order) => {
      const card = window.FHApi.el('article', 'card order-card card-compact');
      const top = window.FHApi.el('div', 'row-actions justify-between');
      const s = statusInfo(order.payment_status);

      const info = window.FHApi.el('div');
      info.appendChild(window.FHApi.el('strong', '', `${order.buyer_name} `));
      info.appendChild(window.FHApi.el('span', 'section-subtitle', `(${order.buyer_email})`));
      top.append(info, window.FHApi.el('span', s.cls, s.label));

      const meta = window.FHApi.el(
        'p',
        'section-subtitle mt-045',
        `${order.service_title} · ${t('dashboard.order_meta', {
          ref: order.order_ref,
          method: methodLabel(order.payment_method),
          date: window.FHApi.formatDate(order.created_at)
        })}`
      );
      const priceLine = window.FHApi.el('div', 'service-price mb-025', window.FHApi.formatPrice(order.amount_dzd));

      card.append(top, meta, priceLine);
      if (order.receipt_ref) {
        card.appendChild(window.FHApi.el('p', 'section-subtitle mb-025', t('dashboard.order_receipt', { ref: order.receipt_ref })));
      }
      if (order.project_notes) {
        const notes = window.FHApi.el('p', 'pre-line', order.project_notes);
        notes.setAttribute('dir', 'auto');
        card.appendChild(notes);
      }

      if (order.payment_status === 'pending_confirmation') {
        const actions = window.FHApi.el('div', 'row-actions');
        const paidBtn = window.FHApi.el('button', 'btn btn-primary btn-sm', t('payment.mark_paid'));
        paidBtn.type = 'button';
        paidBtn.addEventListener('click', async () => {
          try {
            const res = await window.FHApi.apiRequest(`/api/orders/${encodeURIComponent(order.id)}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'paid' })
            });
            window.FHApi.showAlert(dashAlert, res.localizedMessage || res.message, 'success');
            await loadIncomingOrders();
          } catch (err) {
            window.FHApi.showAlert(dashAlert, err.message, 'error');
          }
        });

        const cancelBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', t('payment.cancel_order'));
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', async () => {
          try {
            const res = await window.FHApi.apiRequest(`/api/orders/${encodeURIComponent(order.id)}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'cancelled' })
            });
            window.FHApi.showAlert(dashAlert, res.localizedMessage || res.message, 'success');
            await loadIncomingOrders();
          } catch (err) {
            window.FHApi.showAlert(dashAlert, err.message, 'error');
          }
        });

        actions.append(paidBtn, cancelBtn);
        card.appendChild(actions);
      }

      incomingOrdersList.appendChild(card);
    });
  }

  async function loadMyServices() {
    try {
      const data = await window.FHApi.apiRequest('/api/services/mine');
      if (Array.isArray(data.categories) && categoriesList.length === 0) {
        categoriesList = data.categories;
        renderCategorySelect();
      }
      cachedServices = data.services || [];
      renderMyServices();
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  async function loadInbox() {
    try {
      const data = await window.FHApi.apiRequest('/api/messages/inbox');
      cachedMessages = data.messages || [];
      renderInbox();
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  async function loadIncomingOrders() {
    try {
      const data = await window.FHApi.apiRequest('/api/orders/incoming');
      cachedIncomingOrders = data.orders || [];
      renderIncomingOrders();
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  window.addEventListener('fh:langchange', () => {
    syncHeaderText();
    renderCategorySelect(categorySelect.value);
    if (editIdInput.value) {
      formTitle.textContent = t('dashboard.edit_title');
      saveBtn.textContent = t('dashboard.save_btn');
    } else {
      formTitle.textContent = t('dashboard.publish_title');
      saveBtn.textContent = t('dashboard.publish_btn');
    }
    renderMyServices();
    renderInbox();
    renderIncomingOrders();
  });

  serviceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.FHApi.clearAlert(formAlert);
    saveBtn.disabled = true;

    const payload = {
      title: titleInput.value.trim(),
      category: categorySelect.value,
      skills: skillsInput.value.trim(),
      price: Number(priceInput.value),
      delivery_days: Number(deliveryInput.value),
      description: descInput.value.trim()
    };

    try {
      const editId = editIdInput.value;
      if (editId) {
        const res = await window.FHApi.apiRequest(`/api/services/${encodeURIComponent(editId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        window.FHApi.showAlert(formAlert, res.localizedMessage || t('messages.service_updated'), 'success');
      } else {
        const res = await window.FHApi.apiRequest('/api/services', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        window.FHApi.showAlert(formAlert, res.localizedMessage || t('messages.service_created'), 'success');
      }
      resetFormMode();
      await loadMyServices();
    } catch (err) {
      window.FHApi.showAlert(formAlert, err.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  });

  await Promise.all([loadMyServices(), loadInbox(), loadIncomingOrders()]);
});
