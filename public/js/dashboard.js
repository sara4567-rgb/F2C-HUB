// Dashboard controller for freelancers (manage own services + read inbox) and clients (sent inquiries)
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const user = window.FHApi.state.user;
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const dashAlert = document.getElementById('dash-alert');
  document.getElementById('dash-heading').textContent = `Welcome, ${user.name}`;

  if (user.role === 'admin') {
    document.getElementById('dash-subtitle').textContent = 'Signed in as marketplace administrator.';
    document.getElementById('admin-view').classList.remove('hidden');
    return;
  }

  if (user.role === 'client') {
    document.getElementById('dash-subtitle').textContent = 'Client workspace — browse talent and track sent inquiries.';
    document.getElementById('client-view').classList.remove('hidden');
    await loadSentMessages();
    return;
  }

  // Freelancer workspace
  document.getElementById('dash-subtitle').textContent = 'Freelancer workspace — manage your services and client messages.';
  document.getElementById('freelancer-view').classList.remove('hidden');

  const tabServices = document.getElementById('tab-services');
  const tabMessages = document.getElementById('tab-messages');
  const panelServices = document.getElementById('panel-services');
  const panelMessages = document.getElementById('panel-messages');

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

  tabServices.addEventListener('click', () => {
    tabServices.classList.add('active');
    tabMessages.classList.remove('active');
    tabServices.setAttribute('aria-selected', 'true');
    tabMessages.setAttribute('aria-selected', 'false');
    panelServices.classList.remove('hidden');
    panelMessages.classList.add('hidden');
  });

  tabMessages.addEventListener('click', () => {
    tabMessages.classList.add('active');
    tabServices.classList.remove('active');
    tabMessages.setAttribute('aria-selected', 'true');
    tabServices.setAttribute('aria-selected', 'false');
    panelMessages.classList.remove('hidden');
    panelServices.classList.add('hidden');
  });

  function resetFormMode() {
    editIdInput.value = '';
    serviceForm.reset();
    formTitle.textContent = 'Publish a New Service';
    saveBtn.textContent = 'Publish Service';
    cancelEditBtn.classList.add('hidden');
  }

  cancelEditBtn.addEventListener('click', () => {
    window.FHApi.clearAlert(formAlert);
    resetFormMode();
  });

  async function loadMyServices() {
    try {
      const data = await window.FHApi.apiRequest('/api/services/mine');

      if (categorySelect.options.length === 0 && Array.isArray(data.categories)) {
        data.categories.forEach((cat) => {
          const opt = document.createElement('option');
          opt.value = cat;
          opt.textContent = cat;
          categorySelect.appendChild(opt);
        });
      }

      myServicesList.textContent = '';
      if (!data.services || data.services.length === 0) {
        myServicesList.appendChild(
          window.FHApi.el('p', 'section-subtitle', 'You have not published any services yet. Use the form to create one.')
        );
        return;
      }

      data.services.forEach((svc) => {
        const item = window.FHApi.el('article', 'card');
        item.style.padding = '1rem';

        const header = window.FHApi.el('div', 'row-actions');
        header.style.justifyContent = 'space-between';
        header.appendChild(window.FHApi.el('span', 'badge', svc.category));
        header.appendChild(window.FHApi.el('strong', '', `$${svc.price} · ${svc.delivery_days}d`));

        const title = window.FHApi.el('h3', 'service-title');
        const link = document.createElement('a');
        link.href = `/service.html?id=${encodeURIComponent(svc.id)}`;
        link.textContent = svc.title;
        title.appendChild(link);

        const desc = window.FHApi.el(
          'p',
          'service-desc',
          svc.description.length > 110 ? `${svc.description.slice(0, 107)}...` : svc.description
        );

        const actions = window.FHApi.el('div', 'row-actions');
        const editBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', 'Edit');
        editBtn.type = 'button';
        editBtn.addEventListener('click', () => {
          editIdInput.value = String(svc.id);
          titleInput.value = svc.title;
          categorySelect.value = svc.category;
          skillsInput.value = svc.skills;
          priceInput.value = String(svc.price);
          deliveryInput.value = String(svc.delivery_days);
          descInput.value = svc.description;
          formTitle.textContent = 'Edit Service';
          saveBtn.textContent = 'Save Changes';
          cancelEditBtn.classList.remove('hidden');
          titleInput.focus();
        });

        const delBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', 'Delete');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`Delete "${svc.title}"? This also removes its inquiries.`)) return;
          try {
            await window.FHApi.apiRequest(`/api/services/${encodeURIComponent(svc.id)}`, { method: 'DELETE' });
            if (editIdInput.value === String(svc.id)) resetFormMode();
            await loadMyServices();
            await loadInbox();
          } catch (err) {
            window.FHApi.showAlert(dashAlert, err.message, 'error');
          }
        });

        actions.append(editBtn, delBtn);
        item.append(header, title, desc, actions);
        myServicesList.appendChild(item);
      });
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  async function loadInbox() {
    try {
      const data = await window.FHApi.apiRequest('/api/messages/inbox');
      const unreadCount = (data.messages || []).filter((m) => m.is_read === 0).length;
      tabMessages.textContent = unreadCount > 0 ? `Messages Inbox (${unreadCount} new)` : 'Messages Inbox';

      inboxList.textContent = '';
      if (!data.messages || data.messages.length === 0) {
        inboxList.appendChild(window.FHApi.el('p', 'section-subtitle', 'No client messages yet.'));
        return;
      }

      data.messages.forEach((msg) => {
        const card = window.FHApi.el('article', 'card');
        const top = window.FHApi.el('div', 'row-actions');
        top.style.justifyContent = 'space-between';

        const meta = window.FHApi.el('div');
        meta.appendChild(window.FHApi.el('strong', '', `${msg.sender_name} `));
        meta.appendChild(window.FHApi.el('span', 'section-subtitle', `(${msg.sender_email})`));
        top.appendChild(meta);

        const statusBadge = window.FHApi.el(
          'span',
          msg.is_read ? 'badge' : 'badge badge-warning',
          msg.is_read ? 'Read' : 'Unread'
        );
        top.appendChild(statusBadge);

        const svcRef = window.FHApi.el('p', 'section-subtitle', `Regarding: ${msg.service_title} · ${window.FHApi.formatDate(msg.created_at)}`);
        svcRef.style.marginTop = '0.45rem';

        const body = window.FHApi.el('p', '', msg.body);
        body.style.whiteSpace = 'pre-line';

        card.append(top, svcRef, body);

        if (!msg.is_read) {
          const readBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', 'Mark as read');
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
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  async function loadSentMessages() {
    const sentList = document.getElementById('sent-messages-list');
    try {
      const data = await window.FHApi.apiRequest('/api/messages/sent');
      sentList.textContent = '';
      if (!data.messages || data.messages.length === 0) {
        sentList.appendChild(
          window.FHApi.el('p', 'section-subtitle', 'You have not sent any service inquiries yet.')
        );
        return;
      }

      data.messages.forEach((msg) => {
        const card = window.FHApi.el('article', 'card');
        card.appendChild(window.FHApi.el('strong', '', `To: ${msg.freelancer_name} — ${msg.service_title}`));
        card.appendChild(window.FHApi.el('p', 'section-subtitle', window.FHApi.formatDate(msg.created_at)));
        card.appendChild(window.FHApi.el('p', '', msg.body));
        sentList.appendChild(card);
      });
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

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
        await window.FHApi.apiRequest(`/api/services/${encodeURIComponent(editId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        window.FHApi.showAlert(formAlert, 'Service updated successfully.', 'success');
      } else {
        await window.FHApi.apiRequest('/api/services', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        window.FHApi.showAlert(formAlert, 'Service published successfully.', 'success');
      }
      resetFormMode();
      await loadMyServices();
    } catch (err) {
      window.FHApi.showAlert(formAlert, err.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  });

  await Promise.all([loadMyServices(), loadInbox()]);
});
