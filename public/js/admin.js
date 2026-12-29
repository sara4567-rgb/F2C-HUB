// Admin Dashboard controller: view overview, block/unblock or delete users, and delete services
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const user = window.FHApi.state.user;
  const alertBox = document.getElementById('admin-alert');
  const content = document.getElementById('admin-content');

  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  if (user.role !== 'admin') {
    window.FHApi.showAlert(alertBox, 'Access denied: Administrator role required.', 'error');
    return;
  }

  content.classList.remove('hidden');

  const usersTbody = document.getElementById('users-tbody');
  const servicesTbody = document.getElementById('services-tbody');

  async function loadAllAdminData() {
    try {
      const [overview, usersData, servicesData] = await Promise.all([
        window.FHApi.apiRequest('/api/admin/overview'),
        window.FHApi.apiRequest('/api/admin/users'),
        window.FHApi.apiRequest('/api/admin/services')
      ]);

      document.getElementById('stat-users').textContent = String(overview.stats.totalUsers);
      document.getElementById('stat-blocked').textContent = String(overview.stats.blockedUsers);
      document.getElementById('stat-services').textContent = String(overview.stats.totalServices);
      document.getElementById('stat-messages').textContent = String(overview.stats.totalMessages);

      renderUsers(usersData.users || []);
      renderServices(servicesData.services || []);
    } catch (err) {
      window.FHApi.showAlert(alertBox, err.message, 'error');
    }
  }

  function renderUsers(users) {
    usersTbody.textContent = '';
    users.forEach((u) => {
      const tr = document.createElement('tr');
      tr.appendChild(window.FHApi.el('td', '', u.name));
      tr.appendChild(window.FHApi.el('td', '', u.email));

      const roleTd = document.createElement('td');
      roleTd.appendChild(window.FHApi.el('span', 'badge', u.role));
      tr.appendChild(roleTd);

      tr.appendChild(window.FHApi.el('td', '', String(u.service_count)));

      const statusTd = document.createElement('td');
      statusTd.appendChild(
        window.FHApi.el(
          'span',
          u.is_blocked ? 'badge badge-danger' : 'badge badge-success',
          u.is_blocked ? 'Blocked' : 'Active'
        )
      );
      tr.appendChild(statusTd);

      const actionTd = document.createElement('td');
      if (u.role === 'admin') {
        actionTd.appendChild(window.FHApi.el('span', 'section-subtitle', 'Protected admin'));
      } else {
        const wrap = window.FHApi.el('div', 'row-actions');
        const blockBtn = window.FHApi.el(
          'button',
          'btn btn-outline btn-sm',
          u.is_blocked ? 'Unblock' : 'Block'
        );
        blockBtn.type = 'button';
        blockBtn.addEventListener('click', async () => {
          try {
            const res = await window.FHApi.apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}/block`, {
              method: 'PATCH',
              body: JSON.stringify({ is_blocked: !u.is_blocked })
            });
            window.FHApi.showAlert(alertBox, res.message, 'success');
            await loadAllAdminData();
          } catch (err) {
            window.FHApi.showAlert(alertBox, err.message, 'error');
          }
        });

        const delBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', 'Delete');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`Permanently delete ${u.email} and all their services?`)) return;
          try {
            const res = await window.FHApi.apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}`, {
              method: 'DELETE'
            });
            window.FHApi.showAlert(alertBox, res.message, 'success');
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

  function renderServices(services) {
    servicesTbody.textContent = '';
    if (services.length === 0) {
      const tr = document.createElement('tr');
      const td = window.FHApi.el('td', 'section-subtitle', 'No services found.');
      td.colSpan = 6;
      tr.appendChild(td);
      servicesTbody.appendChild(tr);
      return;
    }

    services.forEach((s) => {
      const tr = document.createElement('tr');

      const titleTd = document.createElement('td');
      const link = document.createElement('a');
      link.href = `/service.html?id=${encodeURIComponent(s.id)}`;
      link.textContent = s.title;
      titleTd.appendChild(link);
      tr.appendChild(titleTd);

      const ownerLabel = s.freelancer_blocked ? `${s.freelancer_name} (Blocked)` : s.freelancer_name;
      tr.appendChild(window.FHApi.el('td', '', ownerLabel));
      tr.appendChild(window.FHApi.el('td', '', s.category));
      tr.appendChild(window.FHApi.el('td', '', `$${s.price}`));
      tr.appendChild(window.FHApi.el('td', '', `${s.delivery_days} days`));

      const actionTd = document.createElement('td');
      const delBtn = window.FHApi.el('button', 'btn btn-danger btn-sm', 'Delete');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Delete service "${s.title}"?`)) return;
        try {
          const res = await window.FHApi.apiRequest(`/api/admin/services/${encodeURIComponent(s.id)}`, {
            method: 'DELETE'
          });
          window.FHApi.showAlert(alertBox, res.message, 'success');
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

  await loadAllAdminData();
});
