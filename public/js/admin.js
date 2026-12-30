// Admin Dashboard controller: users, services, and Edahabia orders moderation with live i18n
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const user = window.FHApi.state.user;
  const alertBox = document.getElementById('admin-alert');
  const content = document.getElementById('admin-content');

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function tCategory(cat) {
    return window.FHI18n ? window.FHI18n.tCategory(cat) : cat;
  }

  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  if (user.role !== 'admin') {
    window.FHApi.showAlert(alertBox, t('admin.access_denied'), 'error');
    return;
  }

  content.classList.remove('hidden');

  const usersTbody = document.getElementById('users-tbody');
  const servicesTbody = document.getElementById('services-tbody');
  const ordersTbody = document.getElementById('orders-tbody');

  let cachedUsers = [];
  let cachedServices = [];
  let cachedOrders = [];

  async function loadAllAdminData() {
    try {
      const [overview, usersData, servicesData, ordersData] = await Promise.all([
        window.FHApi.apiRequest('/api/admin/overview'),
        window.FHApi.apiRequest('/api/admin/users'),
        window.FHApi.apiRequest('/api/admin/services'),
        window.FHApi.apiRequest('/api/admin/orders')
      ]);

      document.getElementById('stat-users').textContent = String(overview.stats.totalUsers);
      document.getElementById('stat-blocked').textContent = String(overview.stats.blockedUsers);
      document.getElementById('stat-services').textContent = String(overview.stats.totalServices);
      document.getElementById('stat-messages').textContent = String(overview.stats.totalMessages);
      document.getElementById('stat-orders').textContent = String(overview.stats.totalOrders || 0);
      document.getElementById('stat-escrow').textContent = window.FHApi.formatPrice(overview.stats.escrowedTotalDzd || 0);
      document.getElementById('stat-revenue').textContent = window.FHApi.formatPrice(overview.stats.platformRevenueDzd || 0);

      cachedUsers = usersData.users || [];
      cachedServices = servicesData.services || [];
      cachedOrders = ordersData.orders || [];

      renderUsers();
      renderServices();
      renderOrders();
    } catch (err) {
      window.FHApi.showAlert(alertBox, err.message, 'error');
    }
  }

  function renderUsers() {
    usersTbody.textContent = '';
    cachedUsers.forEach((u) => {
      const tr = document.createElement('tr');
      tr.appendChild(window.FHApi.el('td', '', u.name));
      tr.appendChild(window.FHApi.el('td', '', u.email));

      const roleTd = document.createElement('td');
      roleTd.appendChild(window.FHApi.el('span', 'badge', t(`nav.roles.${u.role}`)));
      tr.appendChild(roleTd);

      tr.appendChild(window.FHApi.el('td', '', String(u.service_count)));

      const statusTd = document.createElement('td');
      statusTd.appendChild(
        window.FHApi.el(
          'span',
          u.is_blocked ? 'badge badge-danger' : 'badge badge-success',
          u.is_blocked ? t('admin.status_blocked') : t('admin.status_active')
        )
      );
      tr.appendChild(statusTd);

      const actionTd = document.createElement('td');
      if (u.role === 'admin') {
        actionTd.appendChild(window.FHApi.el('span', 'section-subtitle', t('admin.protected_admin')));
      } else {
        const wrap = window.FHApi.el('div', 'row-actions');
        const blockBtn = window.FHApi.el(
          'button',
          'btn btn-outline btn-sm',
          u.is_blocked ? t('admin.unblock_btn') : t('admin.block_btn')
        );
        blockBtn.type = 'button';
        blockBtn.addEventListener('click', async () => {
          try {
            const res = await window.FHApi.apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}/block`, {
              method: 'PATCH',
              body: JSON.stringify({ is_blocked: !u.is_blocked })
            });
            window.FHApi.showAlert(alertBox, res.localizedMessage || res.message, 'success');
            await loadAllAdminData();
          } catch (err) {
            window.FHApi.showAlert(alertBox, err.message, 'error');
          }
        });

        const delBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', t('admin.delete_btn'));
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(t('admin.confirm_delete_user', { email: u.email }))) return;
          try {
            const res = await window.FHApi.apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}`, {
              method: 'DELETE'
            });
            window.FHApi.showAlert(alertBox, res.localizedMessage || res.message, 'success');
            await loadAllAdminData();
          } catch (err) {
            window.FHApi.showAlert(alertBox, err.message, 'error');
          }
        });

        wrap.append(blockBtn, delBtn);
        actionTd.appendChild(wrap);
      }
      tr.appendChild(actionTd);
      usersTbody.appendChild(tr);
    });
  }

  function renderServices() {
    servicesTbody.textContent = '';
    if (cachedServices.length === 0) {
      const tr = document.createElement('tr');
      const td = window.FHApi.el('td', 'section-subtitle', t('admin.no_services'));
      td.colSpan = 6;
      tr.appendChild(td);
      servicesTbody.appendChild(tr);
      return;
    }

    cachedServices.forEach((s) => {
      const tr = document.createElement('tr');

      const titleTd = document.createElement('td');
      const link = document.createElement('a');
      link.href = `/service.html?id=${encodeURIComponent(s.id)}`;
      link.textContent = s.title;
      titleTd.appendChild(link);
      tr.appendChild(titleTd);

      const ownerLabel = s.freelancer_blocked ? t('admin.blocked_suffix', { name: s.freelancer_name }) : s.freelancer_name;
      tr.appendChild(window.FHApi.el('td', '', ownerLabel));
      tr.appendChild(window.FHApi.el('td', '', tCategory(s.category)));
      tr.appendChild(window.FHApi.el('td', '', window.FHApi.formatPrice(s.price)));
      const dLabel = s.delivery_days === 1 ? t('service.days_one') : t('service.days_many', { days: s.delivery_days });
      tr.appendChild(window.FHApi.el('td', '', dLabel));

      const actionTd = document.createElement('td');
      const delBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', t('admin.delete_btn'));
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(t('admin.confirm_delete_service', { title: s.title }))) return;
        try {
          const res = await window.FHApi.apiRequest(`/api/admin/services/${encodeURIComponent(s.id)}`, {
            method: 'DELETE'
          });
          window.FHApi.showAlert(alertBox, res.localizedMessage || res.message, 'success');
          await loadAllAdminData();
        } catch (err) {
          window.FHApi.showAlert(alertBox, err.message, 'error');
        }
      });
      actionTd.appendChild(delBtn);
      tr.appendChild(actionTd);

      servicesTbody.appendChild(tr);
    });
  }

  function renderOrders() {
    ordersTbody.textContent = '';
    if (cachedOrders.length === 0) {
      const tr = document.createElement('tr');
      const td = window.FHApi.el('td', 'section-subtitle', t('admin.no_orders'));
      td.colSpan = 7;
      tr.appendChild(td);
      ordersTbody.appendChild(tr);
      return;
    }

    cachedOrders.forEach((o) => {
      const tr = document.createElement('tr');
      tr.appendChild(window.FHApi.el('td', '', o.order_ref));
      tr.appendChild(window.FHApi.el('td', '', o.service_title));
      tr.appendChild(window.FHApi.el('td', '', o.buyer_name));
      tr.appendChild(window.FHApi.el('td', '', o.payment_method === 'baridimob' ? t('payment.method_baridimob') : t('payment.method_edahabia')));
      tr.appendChild(window.FHApi.el('td', '', window.FHApi.formatPrice(o.amount_dzd)));

      const statusTd = document.createElement('td');
      const isReleased = o.escrow_status === 'released';
      const isCancelled = o.escrow_status === 'cancelled';
      const badgeCls = isReleased ? 'badge badge-success' : isCancelled ? 'badge badge-danger' : 'badge badge-gold';
      const badgeTxt = isReleased ? t('escrow.status_released') : isCancelled ? t('escrow.status_cancelled') : t('escrow.status_escrowed');
      statusTd.appendChild(window.FHApi.el('span', badgeCls, badgeTxt));
      tr.appendChild(statusTd);

      const actionTd = document.createElement('td');
      if (o.escrow_status === 'escrowed') {
        const wrap = window.FHApi.el('div', 'row-actions');
        const paidBtn = window.FHApi.el('button', 'btn btn-primary btn-sm', t('payment.mark_paid'));
        paidBtn.type = 'button';
        paidBtn.addEventListener('click', async () => {
          try {
            const res = await window.FHApi.apiRequest(`/api/orders/${encodeURIComponent(o.id)}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'paid' })
            });
            window.FHApi.showAlert(alertBox, res.localizedMessage || res.message, 'success');
            await loadAllAdminData();
          } catch (err) {
            window.FHApi.showAlert(alertBox, err.message, 'error');
          }
        });
        const cancelBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', t('payment.cancel_order'));
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', async () => {
          try {
            const res = await window.FHApi.apiRequest(`/api/orders/${encodeURIComponent(o.id)}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'cancelled' })
            });
            window.FHApi.showAlert(alertBox, res.localizedMessage || res.message, 'success');
            await loadAllAdminData();
          } catch (err) {
            window.FHApi.showAlert(alertBox, err.message, 'error');
          }
        });
        wrap.append(paidBtn, cancelBtn);
        actionTd.appendChild(wrap);
      } else {
        actionTd.appendChild(window.FHApi.el('span', 'section-subtitle', '—'));
      }
      tr.appendChild(actionTd);
      ordersTbody.appendChild(tr);
    });
  }

  window.addEventListener('fh:langchange', () => {
    renderUsers();
    renderServices();
    renderOrders();
  });

  await loadAllAdminData();
});
