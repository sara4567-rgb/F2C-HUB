// Upgraded Dashboard: Onboarding Guide, Escrow Wallet (97%/3%), Dual Confirmation, Direct Chat & Skill Tests
document.addEventListener('DOMContentLoaded', async () => {
  await window.FHUI.renderNavbar();

  const user = window.FHApi.state.user;
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const initialTab = urlParams.get('tab') || '';
  const initialConvId = Number(urlParams.get('conv')) || null;

  function t(key, params) {
    return window.FHI18n ? window.FHI18n.t(key, params) : key;
  }

  function tCategory(cat) {
    return window.FHI18n ? window.FHI18n.tCategory(cat) : cat;
  }

  function localizedServiceTitle(orderOrConv) {
    const lang = window.FHI18n ? window.FHI18n.getLang() : 'en';
    if (lang === 'ar' && orderOrConv.service_title_ar) return orderOrConv.service_title_ar;
    if (lang === 'fr' && orderOrConv.service_title_fr) return orderOrConv.service_title_fr;
    return orderOrConv.service_title || '';
  }

  function methodLabel(method) {
    return method === 'baridimob' ? t('payment.method_baridimob') : t('payment.method_edahabia');
  }

  function escrowBadge(status) {
    if (status === 'released') return { cls: 'badge badge-success', label: t('escrow.status_released') };
    if (status === 'cancelled') return { cls: 'badge badge-danger', label: t('escrow.status_cancelled') };
    return { cls: 'badge badge-gold', label: t('escrow.status_escrowed') };
  }

  const dashAlert = document.getElementById('dash-alert');
  const dashHeading = document.getElementById('dash-heading');
  const dashSubtitle = document.getElementById('dash-subtitle');
  const overviewEl = document.getElementById('dash-overview');
  const guideTitleEl = document.getElementById('guide-title');
  const guideStepsEl = document.getElementById('guide-steps');
  const walletAvailableEl = document.getElementById('wallet-available');
  const walletEscrowedEl = document.getElementById('wallet-escrowed');
  const walletFeesEl = document.getElementById('wallet-fees');
  const walletFeesCard = document.getElementById('wallet-fees-card');
  const levelCard = document.getElementById('freelancer-level-card');
  const levelValEl = document.getElementById('freelancer-level-val');
  const xpLabelEl = document.getElementById('freelancer-xp-label');
  const xpBarFillEl = document.getElementById('xp-bar-fill');

  let cachedWallet = null;

  function syncHeaderText() {
    dashHeading.textContent = t('dashboard.welcome_title', { name: user.name });
    if (user.role === 'admin') {
      dashSubtitle.textContent = t('dashboard.admin_subtitle');
    } else if (user.role === 'client') {
      dashSubtitle.textContent = t('dashboard.client_subtitle');
      guideTitleEl.textContent = t('guide.client_title');
      guideStepsEl.textContent = t('guide.client_steps');
    } else {
      dashSubtitle.textContent = t('dashboard.freelancer_subtitle');
      guideTitleEl.textContent = t('guide.freelancer_title');
      guideStepsEl.textContent = t('guide.freelancer_steps');
    }
    renderWalletSummary();
  }

  function renderWalletSummary() {
    if (!cachedWallet) return;
    walletAvailableEl.textContent = window.FHApi.formatPrice(cachedWallet.walletBalanceDzd || 0);
    walletEscrowedEl.textContent = window.FHApi.formatPrice(cachedWallet.escrowedDzd || 0);
    walletFeesEl.textContent = window.FHApi.formatPrice(cachedWallet.platformFeesDzd || 0);

    if (user.role === 'client') {
      walletFeesCard.classList.add('hidden');
      levelCard.classList.add('hidden');
    } else if (user.role === 'freelancer') {
      walletFeesCard.classList.remove('hidden');
      levelCard.classList.remove('hidden');
      const lvl = Number(cachedWallet.level) || 1;
      const xp = Number(cachedWallet.xp) || 0;
      levelValEl.textContent = t('tests.level_badge', { level: lvl });
      xpLabelEl.textContent = `${t('tests.xp_label')}: ${xp} · ${t('tests.passed_label')}: ${cachedWallet.testsPassed || 0}`;
      const progressPct = Math.min(100, (xp % 100) || (lvl >= 5 ? 100 : 12));
      xpBarFillEl.value = progressPct;
    }
  }

  async function loadWalletSummary() {
    try {
      cachedWallet = await window.FHApi.apiRequest('/api/wallet/summary');
      renderWalletSummary();
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  syncHeaderText();

  if (user.role === 'admin') {
    document.getElementById('admin-view').classList.remove('hidden');
    window.addEventListener('fh:langchange', syncHeaderText);
    return;
  }

  overviewEl.classList.remove('hidden');

  // ================= SHARED DIRECT CHAT CONTROLLER =================
  const sharedChatPanel = document.getElementById('shared-chat-panel');
  const convListEl = document.getElementById('chat-conv-list');
  const threadHeaderEl = document.getElementById('chat-thread-header');
  const threadMessagesEl = document.getElementById('chat-thread-messages');
  const replyForm = document.getElementById('chat-reply-form');
  const replyInput = document.getElementById('chat-reply-input');
  const chatSendBtn = document.getElementById('chat-send-btn');
  const chatRefreshBtn = document.getElementById('chat-refresh-btn');

  let conversations = [];
  let activeConvId = initialConvId;
  let threadMessages = [];

  function renderConversations() {
    convListEl.textContent = '';
    if (conversations.length === 0) {
      convListEl.appendChild(window.FHApi.el('p', 'section-subtitle', t('chat.no_conversations')));
      return;
    }

    conversations.forEach((c) => {
      const otherName = user.role === 'freelancer' ? c.client_name : c.freelancer_name;
      const btn = window.FHApi.el('button', `chat-conv-item${c.id === activeConvId ? ' is-active' : ''}`);
      btn.type = 'button';

      const top = window.FHApi.el('div', 'row-actions justify-between');
      top.appendChild(window.FHApi.el('strong', '', otherName));
      if (c.unread_count > 0) {
        top.appendChild(window.FHApi.el('span', 'badge badge-warning', String(c.unread_count)));
      }
      const svcLine = window.FHApi.el('div', 'chat-rec-meta', localizedServiceTitle(c));
      const lastLine = window.FHApi.el('div', 'chat-rec-meta', c.last_message ? c.last_message.slice(0, 60) : '');
      btn.append(top, svcLine, lastLine);
      btn.addEventListener('click', () => openConversation(c.id));
      convListEl.appendChild(btn);
    });
  }

  function renderThread() {
    threadMessagesEl.textContent = '';
    const activeConv = conversations.find((c) => c.id === activeConvId);
    if (!activeConv) {
      threadHeaderEl.textContent = t('chat.select_conv');
      return;
    }
    const otherName = user.role === 'freelancer' ? activeConv.client_name : activeConv.freelancer_name;
    threadHeaderEl.textContent = `${otherName} — ${localizedServiceTitle(activeConv)}`;

    threadMessages.forEach((m) => {
      const isMine = m.sender_id === user.id;
      const bubble = window.FHApi.el('div', `chat-bubble ${isMine ? 'is-user' : 'is-bot'}`);
      bubble.setAttribute('dir', 'auto');
      bubble.textContent = m.body;
      threadMessagesEl.appendChild(bubble);
    });
    threadMessagesEl.scrollTop = threadMessagesEl.scrollHeight;
  }

  async function loadConversations() {
    try {
      const data = await window.FHApi.apiRequest('/api/chat/conversations');
      conversations = data.conversations || [];
      if (!activeConvId && conversations.length > 0) {
        activeConvId = conversations[0].id;
      }
      renderConversations();
      if (activeConvId) {
        await loadThread(activeConvId);
      }
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  async function loadThread(convId) {
    try {
      const data = await window.FHApi.apiRequest(`/api/chat/conversations/${encodeURIComponent(convId)}/messages`);
      threadMessages = data.messages || [];
      renderThread();
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    }
  }

  async function openConversation(convId) {
    activeConvId = convId;
    renderConversations();
    await loadThread(convId);
  }

  chatRefreshBtn.addEventListener('click', () => loadConversations());

  replyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeConvId) return;
    const text = replyInput.value.trim();
    if (!text) return;

    chatSendBtn.disabled = true;
    try {
      await window.FHApi.apiRequest(`/api/chat/conversations/${encodeURIComponent(activeConvId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text })
      });
      replyInput.value = '';
      await loadThread(activeConvId);
      await loadConversations();
    } catch (err) {
      window.FHApi.showAlert(dashAlert, err.message, 'error');
    } finally {
      chatSendBtn.disabled = false;
    }
  });

  function buildEscrowSplitBox(order) {
    const gross = Number(order.amount_dzd) || 0;
    const fee = Number(order.platform_fee_dzd) || Math.round(gross * 0.03);
    const net = Number(order.net_freelancer_dzd) || (gross - fee);
    const box = window.FHApi.el('div', 'escrow-split-box');

    const r1 = window.FHApi.el('div', 'escrow-split-row');
    r1.append(window.FHApi.el('span', '', t('escrow.gross_amount')), window.FHApi.el('strong', '', window.FHApi.formatPrice(gross)));
    const r2 = window.FHApi.el('div', 'escrow-split-row is-fee');
    r2.append(window.FHApi.el('span', '', t('escrow.fee_amount')), window.FHApi.el('span', '', `-${window.FHApi.formatPrice(fee)}`));
    const r3 = window.FHApi.el('div', 'escrow-split-row is-net');
    r3.append(window.FHApi.el('span', '', t('escrow.net_payout')), window.FHApi.el('span', '', window.FHApi.formatPrice(net)));

    box.append(r1, r2, r3);
    return box;
  }

  // ================= CLIENT WORKSPACE =================
  if (user.role === 'client') {
    document.getElementById('client-view').classList.remove('hidden');
    const tabOrders = document.getElementById('client-tab-orders');
    const tabChat = document.getElementById('client-tab-chat');
    const tabInquiries = document.getElementById('client-tab-inquiries');
    const panelOrders = document.getElementById('client-panel-orders');
    const panelInquiries = document.getElementById('client-panel-inquiries');

    function setClientTab(tab) {
      [
        [tabOrders, panelOrders, tab === 'orders'],
        [tabChat, sharedChatPanel, tab === 'chat'],
        [tabInquiries, panelInquiries, tab === 'inquiries']
      ].forEach(([btn, panel, active]) => {
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
        panel.classList.toggle('hidden', !active);
      });
    }

    tabOrders.addEventListener('click', () => setClientTab('orders'));
    tabChat.addEventListener('click', () => { setClientTab('chat'); loadConversations(); });
    tabInquiries.addEventListener('click', () => setClientTab('inquiries'));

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
          const s = escrowBadge(order.escrow_status);
          top.append(window.FHApi.el('strong', '', localizedServiceTitle(order)), window.FHApi.el('span', s.cls, s.label));

          const meta = window.FHApi.el(
            'p',
            'section-subtitle mt-045',
            t('dashboard.order_meta', {
              ref: order.order_ref,
              method: methodLabel(order.payment_method),
              date: window.FHApi.formatDate(order.created_at)
            })
          );
          card.append(top, meta, buildEscrowSplitBox(order));

          if (order.escrow_status === 'escrowed') {
            const bar = window.FHApi.el('div', 'escrow-confirm-bar');
            if (order.client_received === 1) {
              bar.appendChild(window.FHApi.el('span', 'badge badge-success', t('escrow.receipt_done')));
              bar.appendChild(window.FHApi.el('span', 'section-subtitle', t('escrow.waiting_freelancer')));
            } else {
              const confirmBtn = window.FHApi.el('button', 'btn btn-confirm-green btn-sm', t('escrow.confirm_receipt'));
              confirmBtn.type = 'button';
              confirmBtn.addEventListener('click', async () => {
                confirmBtn.disabled = true;
                try {
                  const res = await window.FHApi.apiRequest(`/api/orders/${encodeURIComponent(order.id)}/confirm-receipt`, { method: 'POST' });
                  window.FHApi.showAlert(dashAlert, res.localizedMessage || res.message, 'success');
                  await Promise.all([loadClientData(), loadWalletSummary()]);
                } catch (err) {
                  window.FHApi.showAlert(dashAlert, err.message, 'error');
                  confirmBtn.disabled = false;
                }
              });
              bar.appendChild(confirmBtn);
            }
            if (order.freelancer_delivered === 1) {
              bar.appendChild(window.FHApi.el('span', 'badge badge-success', t('escrow.delivery_done')));
            }
            card.appendChild(bar);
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
      renderConversations();
      renderThread();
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
    await Promise.all([loadWalletSummary(), loadClientData(), loadConversations()]);
    if (initialTab === 'chat') setClientTab('chat');
    return;
  }

  // ================= FREELANCER WORKSPACE =================
  document.getElementById('freelancer-view').classList.remove('hidden');

  const tabServices = document.getElementById('tab-services');
  const tabOrders = document.getElementById('tab-orders');
  const tabChat = document.getElementById('tab-chat');
  const tabTests = document.getElementById('tab-tests');
  const tabMessages = document.getElementById('tab-messages');

  const panelServices = document.getElementById('panel-services');
  const panelOrders = document.getElementById('panel-orders');
  const panelTests = document.getElementById('panel-tests');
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
  const incomingOrdersList = document.getElementById('incoming-orders-list');
  const testsGrid = document.getElementById('tests-grid');
  const testAlert = document.getElementById('test-alert');
  const quizContainer = document.getElementById('quiz-container');

  let categoriesList = [];
  let cachedServices = [];
  let cachedMessages = [];
  let cachedIncomingOrders = [];
  let cachedTests = [];

  function setActiveTab(tab) {
    [
      [tabServices, panelServices, tab === 'services'],
      [tabOrders, panelOrders, tab === 'orders'],
      [tabChat, sharedChatPanel, tab === 'chat'],
      [tabTests, panelTests, tab === 'tests'],
      [tabMessages, panelMessages, tab === 'messages']
    ].forEach(([btn, panel, active]) => {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
      panel.classList.toggle('hidden', !active);
    });
  }

  tabServices.addEventListener('click', () => setActiveTab('services'));
  tabOrders.addEventListener('click', () => setActiveTab('orders'));
  tabChat.addEventListener('click', () => { setActiveTab('chat'); loadConversations(); });
  tabTests.addEventListener('click', () => { setActiveTab('tests'); loadTests(); });
  tabMessages.addEventListener('click', () => setActiveTab('messages'));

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
      link.textContent = window.FHI18n && window.FHI18n.getServiceText ? window.FHI18n.getServiceText(svc, 'title') : svc.title;
      title.appendChild(link);

      const descText = window.FHI18n && window.FHI18n.getServiceText ? window.FHI18n.getServiceText(svc, 'description') : svc.description;
      const desc = window.FHApi.el(
        'p',
        'service-desc',
        descText.length > 110 ? `${descText.slice(0, 107)}...` : descText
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
      top.append(meta, window.FHApi.el('span', msg.is_read ? 'badge' : 'badge badge-warning', msg.is_read ? t('dashboard.status_read') : t('dashboard.status_unread')));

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
            await window.FHApi.apiRequest(`/api/messages/${encodeURIComponent(msg.id)}/read`, { method: 'PATCH' });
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
      const s = escrowBadge(order.escrow_status);
      const info = window.FHApi.el('div');
      info.appendChild(window.FHApi.el('strong', '', `${order.buyer_name} `));
      info.appendChild(window.FHApi.el('span', 'section-subtitle', `(${order.buyer_email})`));
      top.append(info, window.FHApi.el('span', s.cls, s.label));

      const meta = window.FHApi.el(
        'p',
        'section-subtitle mt-045',
        `${localizedServiceTitle(order)} · ${t('dashboard.order_meta', {
          ref: order.order_ref,
          method: methodLabel(order.payment_method),
          date: window.FHApi.formatDate(order.created_at)
        })}`
      );
      card.append(top, meta, buildEscrowSplitBox(order));

      if (order.receipt_ref) {
        card.appendChild(window.FHApi.el('p', 'section-subtitle mb-025', t('dashboard.order_receipt', { ref: order.receipt_ref })));
      }
      if (order.project_notes) {
        const notes = window.FHApi.el('p', 'pre-line', order.project_notes);
        notes.setAttribute('dir', 'auto');
        card.appendChild(notes);
      }

      if (order.escrow_status === 'escrowed') {
        const bar = window.FHApi.el('div', 'escrow-confirm-bar');
        if (order.freelancer_delivered === 1) {
          bar.appendChild(window.FHApi.el('span', 'badge badge-success', t('escrow.delivery_done')));
          bar.appendChild(window.FHApi.el('span', 'section-subtitle', t('escrow.waiting_client')));
        } else {
          const deliverBtn = window.FHApi.el('button', 'btn btn-confirm-green btn-sm', t('escrow.confirm_delivery'));
          deliverBtn.type = 'button';
          deliverBtn.addEventListener('click', async () => {
            deliverBtn.disabled = true;
            try {
              const res = await window.FHApi.apiRequest(`/api/orders/${encodeURIComponent(order.id)}/confirm-delivery`, { method: 'POST' });
              window.FHApi.showAlert(dashAlert, res.localizedMessage || res.message, 'success');
              await Promise.all([loadIncomingOrders(), loadWalletSummary()]);
            } catch (err) {
              window.FHApi.showAlert(dashAlert, err.message, 'error');
              deliverBtn.disabled = false;
            }
          });
          bar.appendChild(deliverBtn);
        }
        if (order.client_received === 1) {
          bar.appendChild(window.FHApi.el('span', 'badge badge-success', t('escrow.receipt_done')));
        }
        card.appendChild(bar);
      }

      incomingOrdersList.appendChild(card);
    });
  }

  function renderTests() {
    testsGrid.textContent = '';
    cachedTests.forEach((item) => {
      const card = window.FHApi.el('article', 'card test-card');
      const top = window.FHApi.el('div');
      const badges = window.FHApi.el('div', 'row-actions justify-between mb-05');
      badges.appendChild(window.FHApi.el('span', item.passed ? 'badge badge-success' : 'badge', item.passed ? t('tests.passed_badge') : t('tests.not_passed')));
      if (item.attempts > 0) {
        badges.appendChild(window.FHApi.el('small', 'section-subtitle', t('tests.best_score', { score: item.bestScore })));
      }
      top.append(badges, window.FHApi.el('h3', 'm-0', tCategory(item.category)));

      const startBtn = window.FHApi.el('button', item.passed ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm', item.passed ? t('tests.retake_btn') : t('tests.start_btn'));
      startBtn.type = 'button';
      startBtn.addEventListener('click', () => startQuiz(item.category));

      card.append(top, startBtn);
      testsGrid.appendChild(card);
    });
  }

  async function startQuiz(category) {
    window.FHApi.clearAlert(testAlert);
    const lang = window.FHI18n ? window.FHI18n.getLang() : 'ar';
    try {
      const data = await window.FHApi.apiRequest(`/api/tests/${encodeURIComponent(category)}?lang=${encodeURIComponent(lang)}`);
      const quiz = data.test;
      quizContainer.textContent = '';
      quizContainer.classList.remove('hidden');

      quizContainer.appendChild(window.FHApi.el('h3', '', tCategory(quiz.category)));
      const form = document.createElement('form');

      quiz.questions.forEach((q, idx) => {
        const block = window.FHApi.el('div', 'quiz-question');
        block.appendChild(window.FHApi.el('strong', '', `${idx + 1}. ${q.question}`));
        q.options.forEach((optText, optIdx) => {
          const label = window.FHApi.el('label', 'quiz-option');
          const radio = document.createElement('input');
          radio.type = 'radio';
          radio.name = `q_${q.id}`;
          radio.value = String(optIdx);
          radio.required = true;
          label.append(radio, document.createTextNode(optText));
          block.appendChild(label);
        });
        form.appendChild(block);
      });

      const actions = window.FHApi.el('div', 'row-actions');
      const submitBtn = window.FHApi.el('button', 'btn btn-accent btn-sm', t('tests.submit_btn'));
      submitBtn.type = 'submit';
      const cancelBtn = window.FHApi.el('button', 'btn btn-outline btn-sm', t('tests.cancel_btn'));
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', () => quizContainer.classList.add('hidden'));
      actions.append(submitBtn, cancelBtn);
      form.appendChild(actions);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        submitBtn.disabled = true;
        const answers = {};
        quiz.questions.forEach((q) => {
          const checked = form.querySelector(`input[name="q_${q.id}"]:checked`);
          if (checked) answers[q.id] = Number(checked.value);
        });
        try {
          const res = await window.FHApi.apiRequest(`/api/tests/${encodeURIComponent(category)}/submit`, {
            method: 'POST',
            body: JSON.stringify({ answers })
          });
          quizContainer.classList.add('hidden');
          const r = res.result;
          if (r.passed) {
            window.FHApi.showAlert(testAlert, t('tests.result_pass', { score: r.scorePercent, xp: r.xpAwarded }), 'success');
          } else {
            window.FHApi.showAlert(testAlert, t('tests.result_fail', { score: r.scorePercent, pass: r.passScore }), 'error');
          }
          await Promise.all([loadTests(), loadWalletSummary()]);
        } catch (err) {
          window.FHApi.showAlert(testAlert, err.message, 'error');
          submitBtn.disabled = false;
        }
      });

      quizContainer.appendChild(form);
      quizContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      window.FHApi.showAlert(testAlert, err.message, 'error');
    }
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

  async function loadTests() {
    try {
      const data = await window.FHApi.apiRequest('/api/tests');
      cachedTests = data.tests || [];
      renderTests();
    } catch (err) {
      window.FHApi.showAlert(testAlert, err.message, 'error');
    }
  }

  window.addEventListener('fh:langchange', () => {
    syncHeaderText();
    renderCategorySelect(categorySelect.value);
    formTitle.textContent = editIdInput.value ? t('dashboard.edit_title') : t('dashboard.publish_title');
    saveBtn.textContent = editIdInput.value ? t('dashboard.save_btn') : t('dashboard.publish_btn');
    renderMyServices();
    renderInbox();
    renderIncomingOrders();
    renderTests();
    renderConversations();
    renderThread();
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

  await Promise.all([loadWalletSummary(), loadMyServices(), loadInbox(), loadIncomingOrders(), loadTests(), loadConversations()]);
  if (initialTab === 'chat') setActiveTab('chat');
  else if (initialTab === 'tests') setActiveTab('tests');
  else if (initialTab === 'orders') setActiveTab('orders');
});
