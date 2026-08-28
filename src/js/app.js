// ===== GLOBAL STATE =====
window.APP = {
  user: null,
  settings: {},
  currentPage: 'dashboard',
  pendingOnlineOrders: 0
};

// ===== BADGE UPDATE =====
window.updateOnlineOrderBadge = function(count) {
  APP.pendingOnlineOrders = count;
  const badge = document.getElementById('nav-online-orders-badge');
  if (badge) {
    if (count > 0) {
      badge.style.display = 'inline-block';
      badge.textContent = count;
    } else {
      badge.style.display = 'none';
    }
  }
};

// ===== LOGIN =====
async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  if (!email || !password) { errEl.textContent = 'Please enter email and password'; return; }

  try {
    // Check if Firebase is initialized
    if (typeof firebase !== 'undefined' && firebase.auth) {
      // Firebase Auth
      const userCredential = await firebase.auth().signInWithEmailAndPassword(email, password);
      const firebaseUser = userCredential.user;

      // Get user role from Firebase Database
      const userSnapshot = await firebase.database().ref(`users/${firebaseUser.uid}`).once('value');
      const userData = userSnapshot.val();

      if (!userData) {
        errEl.textContent = 'User not found in system';
        await firebase.auth().signOut();
        return;
      }

      APP.user = {
        id: firebaseUser.uid,
        email: firebaseUser.email,
        name: userData.name || firebaseUser.email,
        role: userData.role || 'staff',
        active: true
      };
    } else {
      // Fallback to local auth
      const user = await window.api.login({ email, password });
      if (!user) {
        errEl.textContent = 'Invalid email or password';
        return;
      }
      APP.user = user;
    }

    APP.settings = await window.api.getSettings();
    errEl.textContent = '';
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    document.getElementById('current-user-name').textContent = `👤 ${APP.user.name}`;
    // Update app title text — keep the & span inside, only update the text nodes
    const appTitleEl = document.getElementById('app-title');
    if (appTitleEl && APP.settings.restaurant_name) {
      appTitleEl.innerHTML = APP.settings.restaurant_name.toUpperCase().replace('&', '<span>&amp;</span>');
    }

    // Apply role-based UI restrictions
    applyRoleBasedUI(APP.user.role);

    // Initialize online orders badge
    if (typeof filterOnlineOrders === 'function') {
      await filterOnlineOrders();
    }

    startClock();
    loadTheme();
    // Audit log
    if (typeof logAudit === 'function') logAudit('login', { user: APP.user.name, role: APP.user.role });
    // For cashiers, default to POS instead of dashboard
    if (APP.user.role === 'cashier') {
      navigate('pos');
    } else {
      navigate('dashboard');
    }
  } catch (e) {
    errEl.textContent = 'Login error: ' + e.message;
  }
}

// ===== ROLE-BASED UI =====
function applyRoleBasedUI(role) {
  // Elements to hide for cashiers
  const cashierHiddenIds = [
    'nav-dashboard',
    'nav-menu', 'nav-inventory', 'nav-reports', 'nav-users', 'nav-settings'
  ];

  if (role === 'cashier') {
    cashierHiddenIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  } else {
    // Show everything for admin/manager
    cashierHiddenIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('hidden');
    });
  }
}

// ===== UNIVERSAL SEARCH =====
function openUniversalSearch() {
  const content = `
    <input id="universal-search-input" type="text" placeholder="Search orders, customers, menu items..." 
      style="width:100%;padding:12px 16px;margin-bottom:16px;border:1px solid var(--border);border-radius:10px;background:var(--bg-primary);color:var(--text-primary);font-size:15px;outline:none;" 
      oninput="performUniversalSearch(this.value)" />
    <div id="universal-search-results" style="max-height:400px;overflow-y:auto;"></div>
  `;
  openModal('🔎 Universal Search', content, 'modal-lg');
  setTimeout(() => {
    const input = document.getElementById('universal-search-input');
    if (input) input.focus();
  }, 50);
}

async function performUniversalSearch(query) {
  const resultsContainer = document.getElementById('universal-search-results');
  if (!resultsContainer) return;
  if (!query || query.length < 2) {
    resultsContainer.innerHTML = '<div style="padding:16px;color:var(--text-muted);text-align:center;font-size:13px;">Type at least 2 characters to search...</div>';
    return;
  }
  
  resultsContainer.innerHTML = '<div style="padding:16px;text-align:center;color:var(--text-muted);">Searching...</div>';
  
  const lowered = query.toLowerCase();
  const matches = [];
  
  // 1. Navigation pages
  document.querySelectorAll('.nav-item[data-page]').forEach(nav => {
    const label = nav.textContent.trim();
    if (label.toLowerCase().includes(lowered)) {
      matches.push({ type: '📄 Page', title: label, action: `navigate('${nav.dataset.page}')` });
    }
  });
  
  // 2. Search orders by number
  try {
    const orders = await window.api.getOrders({});
    if (orders && orders.length) {
      orders.forEach(o => {
        const orderNum = String(o.order_number || '');
        const customerName = (o.customer_name || '').toLowerCase();
        if (orderNum.includes(query) || customerName.includes(lowered)) {
          const status = o.status === 'open' ? '🟠' : o.status === 'closed' ? '🟢' : '🔴';
          matches.push({
            type: '🧾 Order',
            title: `#${o.order_number} — ${o.customer_name || 'Walk-in'} — ${currency(o.total)} ${status}`,
            action: `navigate('orders')`
          });
        }
      });
    }
  } catch(e) { /* ignore */ }
  
  // 3. Search customers
  try {
    const customers = await window.api.getCustomers();
    if (customers && customers.length) {
      customers.forEach(c => {
        const name = (c.name || '').toLowerCase();
        const phone = (c.phone || '').toLowerCase();
        if (name.includes(lowered) || phone.includes(lowered)) {
          matches.push({
            type: '👥 Customer',
            title: `${c.name} — ${c.phone || 'No phone'}`,
            action: `navigate('customers')`
          });
        }
      });
    }
  } catch(e) { /* ignore */ }
  
  // 4. Search menu items
  try {
    const items = await window.api.getMenuItems();
    if (items && items.length) {
      items.forEach(item => {
        const name = (item.name || '').toLowerCase();
        if (name.includes(lowered)) {
          matches.push({
            type: '🍽️ Menu',
            title: `${item.name} — ${currency(item.price || 0)}`,
            action: `navigate('menu')`
          });
        }
      });
    }
  } catch(e) { /* ignore */ }
  
  // Render results
  if (matches.length === 0) {
    resultsContainer.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-muted);">
      <div style="font-size:32px;margin-bottom:8px;">🔍</div>
      <div>No results found for "<strong>${query}</strong>"</div>
    </div>`;
    return;
  }
  
  resultsContainer.innerHTML = matches.slice(0, 30).map(m => `
    <div onclick="${m.action};closeModal();" 
      style="padding:10px 12px;cursor:pointer;display:flex;gap:10px;align-items:center;border-bottom:1px solid var(--border-light);transition:background 0.15s;"
      onmouseenter="this.style.background='var(--bg-secondary)'" onmouseleave="this.style.background='transparent'">
      <span style="font-size:12px;color:var(--accent);font-weight:600;min-width:80px;">${m.type}</span>
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;">${m.title}</span>
      <span style="color:var(--text-muted);font-size:11px;">→</span>
    </div>
  `).join('');
}



document.addEventListener('keydown', (e) => {
  // Close modal on Escape
  if (e.key === 'Escape') {
    const overlay = document.getElementById('modal-overlay');
    if (overlay && !overlay.classList.contains('hidden')) {
      closeModal();
      return;
    }
  }
  
  // Login screen Enter
  if (e.key === 'Enter' && document.getElementById('login-password') === document.activeElement) {
    doLogin();
    return;
  }
  
  // Don't fire shortcuts when typing in input/textarea
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  
  // Global shortcuts with Ctrl
  if (e.ctrlKey && !e.shiftKey) {
    switch (e.key.toLowerCase()) {
      case '1': case 'd': e.preventDefault(); navigate('dashboard'); break;
      case '2': case 'p': e.preventDefault(); navigate('pos'); break;
      case '3': case 'o': e.preventDefault(); navigate('orders'); break;
      case '4': e.preventDefault(); navigate('online-orders'); break;
      case '5': e.preventDefault(); navigate('kds'); break;
      case '6': e.preventDefault(); navigate('inventory'); break;
      case '7': e.preventDefault(); navigate('reports'); break;
      case '8': e.preventDefault(); navigate('customers'); break;
      case '9': e.preventDefault(); navigate('settings'); break;
      case 'f': e.preventDefault(); openUniversalSearch(); break;
      case 'l': e.preventDefault(); toggleTheme(); break;
      case '/': case '?': e.preventDefault(); showKeyboardShortcuts(); break;
    }
  }
  
  // POS Specific Shortcuts (F-keys)
  if (APP.currentPage === 'pos') {
    if (e.key === 'F2') { e.preventDefault(); if (typeof openPaymentModal === 'function') openPaymentModal(); }
    if (e.key === 'F3') { e.preventDefault(); if (typeof printKitchenSlip === 'function') printKitchenSlip(); }
    if (e.key === 'F4') { e.preventDefault(); if (typeof loadPOS === 'function') loadPOS(); }
    if (e.key === 'F12') { e.preventDefault(); if (typeof openPaymentModal === 'function') openPaymentModal(); }
  }
});

// ===== AUTO-PRINT NEW ONLINE ORDERS =====
async function autoPrintOnlineOrder(orderId) {
  try {
    const order = await window.api.getOrder(orderId);
    if (!order || !order.items) return;
    
    const unprintedItems = order.items.filter(i => !i.printed);
    if (unprintedItems.length === 0) return;
    
    const slip = buildKitchenSlip(order, unprintedItems, APP.settings);
    executePrint(slip, { onSuccess: async () => {
      await window.api.markItemsPrinted(order.id);
      
      // If this is currently open in POS, refresh the cart
      if (window.POS && window.POS.currentOrder && window.POS.currentOrder.id === orderId) {
         const updatedOrder = await window.api.getOrder(orderId);
         window.POS.cart = updatedOrder.items;
         if (typeof window.renderCart === 'function') window.renderCart();
      }
      
      toast(`Kitchen slip printed for online order #${order.order_number}`, 'success');
    }});
  } catch (err) {
    console.error('Error auto-printing online order:', err);
  }
}

// Notification beep via Web Audio (no external audio file needed)
function playNotificationSound() {
  try {
    const ctx = playNotificationSound._ctx || (playNotificationSound._ctx = new (window.AudioContext || window.webkitAudioContext)());
    const pattern = [[880, 0, 0.12], [1174.66, 0.14, 0.12], [880, 0.28, 0.18]];
    pattern.forEach(([freq, start, dur]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t = ctx.currentTime + start;
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.start(t);
      osc.stop(t + dur);
    });
  } catch (e) { /* audio not available */ }
}

if (window.api && window.api.onNewOnlineOrderReceived) {
  window.api.onNewOnlineOrderReceived(async (orderIds) => {
    playNotificationSound();
    
    for (const id of orderIds) {
      await autoPrintOnlineOrder(id);
    }
    
    // Auto-refresh the POS active orders view if it's currently open
    if (window.POS && window.POS.currentOrder === null && typeof window.loadPendingOrders === 'function') {
      window.loadPendingOrders();
    }
  });
}

function showKeyboardShortcuts() {
  openModal('⌨️ Keyboard Shortcuts', `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;">
      ${[
        ['Ctrl + 1 / D', 'Go to Dashboard'],
        ['Ctrl + 2 / P', 'Go to POS'],
        ['Ctrl + 3 / O', 'Go to Orders'],
        ['Ctrl + 4', 'Go to Online Orders'],
        ['Ctrl + 5', 'Go to Kitchen Display'],
        ['Ctrl + 6', 'Go to Inventory'],
        ['Ctrl + 7', 'Go to Reports'],
        ['Ctrl + 8', 'Go to Customers'],
        ['Ctrl + 9', 'Go to Settings'],
        ['Ctrl + L', 'Toggle Dark/Light Theme'],
        ['Ctrl + ?', 'Show This Help'],
        ['Escape', 'Close Modal / Dialog'],
        ['F2 (POS)', 'Open Payment Dialog'],
        ['F3 (POS)', 'Print Kitchen Order'],
        ['F4 (POS)', 'Reload POS Screen'],
        ['F12 (POS)', 'Open Payment Dialog'],
      ].map(([k, v]) => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border-light);">
          <kbd style="background:var(--bg-tertiary);border:1px solid var(--border);padding:3px 8px;border-radius:6px;font-family:var(--font-mono);font-size:11px;font-weight:700;white-space:nowrap;">${k}</kbd>
          <span style="color:var(--text-secondary);font-size:13px;">${v}</span>
        </div>
      `).join('')}
    </div>
    <div style="margin-top:16px;padding:10px;background:var(--bg-secondary);border-radius:8px;border:1px solid var(--border-light);">
      <div style="font-size:12px;color:var(--text-muted);">💡 <strong>Tip:</strong> Most shortcuts are disabled when typing in text fields.</div>
    </div>
  `, 'modal-lg');
}

// ===== LOGOUT =====
function doLogout() {
  if (typeof logAudit === 'function') logAudit('logout', { user: APP.user?.name || 'Unknown' });
  
  // Cleanup Firebase listeners
  try {
    if (window.api && window.api.stopOrderListener) {
      window.api.stopOrderListener();
    }
    if (window.api && window.api.stopTableListener) {
      window.api.stopTableListener();
    }
    if (window.api && window.api.removeFirebaseOrdersListener) {
      window.api.removeFirebaseOrdersListener();
    }
    if (window.api && window.api.removeFirebaseTablesListener) {
      window.api.removeFirebaseTablesListener();
    }
  } catch (err) {
    console.error('Error cleaning up listeners on logout:', err);
  }
  
  // Clear global state
  APP.user = null;
  APP.settings = {};
  APP.currentPage = 'dashboard';
  APP.pendingOnlineOrders = 0;
  
  // Clear POS state
  if (window.POS) {
    window.POS.currentOrder = null;
    window.POS.cart = [];
    window.POS.selectedCategoryId = null;
    window.POS.allItems = [];
    window.POS.categories = [];
    window.POS.tables = [];
    window.POS.orderType = null;
    window.POS.tableId = null;
    window.POS.customerId = null;
    window.POS.customerName = '';
    window.POS.customerPhone = '';
    window.POS.customerAddress = '';
    window.POS.searchQuery = '';
    window.POS.categorySearchQuery = '';
    window.POS.flowStep = 'order_type';
  }
  
  document.getElementById('app').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
  document.getElementById('login-error').textContent = '';
}

// ===== NAVIGATION =====
function navigate(page) {
  // Clear intervals from previous page to prevent memory leaks
  clearPageIntervals();
  
  // Check access based on role
  const restrictedForCashier = [
    'dashboard',
    'menu', 'inventory', 'reports', 'users', 'settings'
  ];

  if (APP.user && APP.user.role === 'cashier' && restrictedForCashier.includes(page)) {
    toast('Access denied: Admin only', 'error');
    return;
  }
  
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  
  // Show target
  const pageEl = document.getElementById(`page-${page}`);
  if (pageEl) {
    pageEl.classList.add('active');
  } else {
    console.error('Page element not found:', `page-${page}`);
  }
  
  // Active nav
  const navEl = document.querySelector(`[data-page="${page}"]`);
  if (navEl) navEl.classList.add('active');
  
  APP.currentPage = page;
  
  // Load page content
  const loaders = {
    dashboard: window.loadDashboard,
    pos: window.loadPOS,
    orders: window.loadOrders,
    'online-orders': window.loadOnlineOrders,
    delivery: window.loadDelivery,
    kds: window.loadKDS,
    counter: window.loadCounter,
    menu: window.loadMenu,
    inventory: window.loadInventory,
    customers: window.loadCustomers,
    expenses: window.loadExpenses,
    reports: window.loadReports,
    users: window.loadUsers,
    settings: window.loadSettings,
    audit: window.loadAuditLogs,
  };

  if (loaders[page]) {
    try {
      const job = loaders[page]();
      if (job && typeof job.then === 'function') {
        job.catch(err => showPageError(page, err));
      }
    } catch (e) {
      showPageError(page, e);
    }
  } else {
    showPageError(page, new Error('Page loader not found'));
  }
}

// Clear all page-specific intervals to prevent memory leaks
function clearPageIntervals() {
  // Clear KDS interval
  if (typeof kdsAutoRefreshInterval !== 'undefined' && kdsAutoRefreshInterval) {
    clearInterval(kdsAutoRefreshInterval);
    kdsAutoRefreshInterval = null;
  }
  
  // Clear counter interval
  if (typeof counterAutoRefreshInterval !== 'undefined' && counterAutoRefreshInterval) {
    clearInterval(counterAutoRefreshInterval);
    counterAutoRefreshInterval = null;
  }
  
  // Clear online orders interval
  if (typeof onlineOrdersAutoRefreshInterval !== 'undefined' && onlineOrdersAutoRefreshInterval) {
    clearInterval(onlineOrdersAutoRefreshInterval);
    onlineOrdersAutoRefreshInterval = null;
  }
  
  // Clear orders interval
  if (typeof ordersAutoRefreshInterval !== 'undefined' && ordersAutoRefreshInterval) {
    clearInterval(ordersAutoRefreshInterval);
    ordersAutoRefreshInterval = null;
  }
  
  // Clear dashboard timer
  if (typeof window._dashboardRefreshTimer !== 'undefined' && window._dashboardRefreshTimer) {
    clearTimeout(window._dashboardRefreshTimer);
    window._dashboardRefreshTimer = null;
  }
}

function showPageError(page, err) {
  console.error('Page load error:', page, err);
  const el = document.getElementById('page-' + page);
  if (el) {
    el.innerHTML = `<div style="padding:24px;color:var(--red)"><strong>Error loading ${page}</strong><br><span style="font-size:13px;color:var(--text-secondary)">${err.message || err}</span></div>`;
  }
}

// ===== CLOCK =====
let clockIntervalId = null;
function startClock() {
  const el = document.getElementById('current-time');
  if (!el) return;
  if (clockIntervalId) clearInterval(clockIntervalId); // avoid stacking intervals on re-login
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      '  ' + now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  tick();
  clockIntervalId = setInterval(tick, 1000);
}

// ===== SIDEBAR TOGGLE =====
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const icon = document.getElementById('sidebar-toggle-icon');
  sidebar.classList.toggle('collapsed');
  icon.textContent = sidebar.classList.contains('collapsed') ? '▶' : '◀';
}

// ===== THEME TOGGLE =====
function toggleTheme() {
  document.body.classList.toggle('light-theme');
  const isLight = document.body.classList.contains('light-theme');
  const btn = document.getElementById('theme-toggle');
  btn.textContent = isLight ? '☀️' : '🌙';
  
  // Save theme preference
  const theme = isLight ? 'light' : 'dark';
  APP.settings.theme = theme;
  window.api.saveSettings({ theme });
}

// Load saved theme
function loadTheme() {
  const theme = APP.settings.theme || 'dark';
  if (theme === 'light') {
    document.body.classList.add('light-theme');
    document.getElementById('theme-toggle').textContent = '☀️';
  }
}

// ===== MODAL =====
function openModal(title, bodyHTML, size = '') {
  const overlay = document.getElementById('modal-overlay');
  const box = document.getElementById('modal-box');
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHTML;
  box.className = `modal-box ${size}`;
  overlay.classList.remove('hidden');
}

// ===== PRINT SYSTEM =====
// 1-Click silent print — no preview dialog required
window.executePrint = async function(htmlContent, { onSuccess, onError } = {}) {
  try {
    await window.api.print(htmlContent);
    if (onSuccess) onSuccess();
  } catch (err) {
    console.error('Print error:', err);
    toast('Print failed: ' + (err.message || 'Unknown error'), 'error');
    if (onError) onError(err);
  }
};

// Print with preview dialog (for non-critical flows)
function openPrintPreview(htmlContent) {
  openModal('🖨️ Print Preview', `
    <div style="max-height:60vh;overflow:auto;background:#f0f0f0;padding:16px;display:flex;justify-content:center">
      <div id="print-preview-content" style="max-width:320px;background:white;padding:16px;border-radius:8px;">
        ${htmlContent.replace(/<html[^>]*>/gi,'').replace(/<\/html>/gi,'').replace(/<head[^>]*>[\s\S]*?<\/head>/gi,'').replace(/<body[^>]*>/gi,'').replace(/<\/body>/gi,'')}
      </div>
    </div>
    <div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="confirmPrint()">🖨️ Print</button>
    </div>
  `, 'modal-xl');
  window._printContent = htmlContent;
}

window.confirmPrint = async function() {
  if (window._printContent) {
    await window.api.print(window._printContent);
    toast('Printing...', 'success');
    closeModal();
    window._printContent = null;
  }
};

function closeModal(e) {
  if (e && e.target !== document.getElementById('modal-overlay')) return;
  const overlay = document.getElementById('modal-overlay');
  const box = document.getElementById('modal-box');
  overlay.classList.add('hidden');
  document.getElementById('modal-body').innerHTML = '';
  // Remove any event listeners that might be blocking input
  if (box) {
    box.style.pointerEvents = '';
  }
}

// ===== TOAST =====
function toast(msg, type = 'info', duration = 3000) {
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type] || ''}</span><span>${msg}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), duration);
}

// ===== CURRENCY =====
function currency(amount) {
  const sym = APP.settings.currency || 'Rs.';
  return `${sym} ${parseFloat(amount || 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

// ===== DATE HELPERS =====
function today() { 
  const d = new Date();
  return new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
}
function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function formatTime(d) {
  if (!d) return '';
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}
function formatDateTime(d) { return `${formatDate(d)} ${formatTime(d)}`; }

// ===== CONFIRM =====
function confirmAction(msg, cb) {
  openModal('Confirm Action', `
    <p style="color:var(--text-secondary);margin-bottom:20px">${msg}</p>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-danger" onclick="(${cb.toString()})();closeModal()">Confirm</button>
    </div>
  `);
}

// ===== ORDER TYPE LABELS =====
function orderTypeLabel(t) {
  const map = { dine_in: '🪑 Dine In', takeaway: '🥡 Takeaway', delivery: '🛵 Delivery' };
  return map[t] || t;
}
function orderStatusBadge(s) {
  const map = {
    open: 'badge-orange', closed: 'badge-green', cancelled: 'badge-red'
  };
  return `<span class="badge ${map[s] || 'badge-gray'}">${s}</span>`;
}
function paymentStatusBadge(s) {
  return s === 'paid' ? '<span class="badge badge-green">Paid</span>' : '<span class="badge badge-yellow">Unpaid</span>';
}

// ===== PRINT HELPERS =====
function buildKitchenSlip(order, items, settings, kotNumber = null) {
  const lines = items.map((i, index) => {
    // Parse extras JSON if it's a string
    let extrasList = [];
    if (i.extras) {
      try {
        const parsed = JSON.parse(i.extras);
        extrasList = Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        extrasList = [];
      }
    }
    const extrasText = extrasList.map(e => e.name).join(', ');
    
    // Build item name with size
    let itemName = i.item_name;
    if (i.size_name) {
      itemName += ` (${i.size_name})`;
    }
    if (extrasText) {
      itemName += ` + ${extrasText}`;
    }
    
    const unitPrice = i.unit_price || (i.total_price / i.quantity);
    
    return `
    <tr>
      <td class="kitchen-sl-no" style="padding: 6px; font-weight: bold; font-size: 14px;">${index + 1}</td>
      <td class="kitchen-item-details" style="padding: 6px;">
        <div class="kitchen-item-name" style="font-size: 14px; font-weight: bold; margin-bottom: 2px;">${itemName}</div>
        ${i.notes ? `<div class="kitchen-item-meta" style="font-size: 11px; color: #FF6B35; font-style: italic;">⚠️ ${i.notes}</div>` : ''}
      </td>
      <td class="kitchen-item-qty" style="padding: 6px; text-align: center; font-weight: bold; font-size: 16px;">${i.quantity}</td>
    </tr>`;
  }).join('');

  const totalItems = items.length;
  const totalQty = items.reduce((sum, i) => sum + (parseInt(i.quantity, 10) || 0), 0);

  const restName = settings.restaurant_name || 'AR Restaurant';
  const restAddress = settings.restaurant_address || 'Timber Market Pasrur';
  const restPhone = settings.restaurant_phone || '03453434317';
  
  const sourceLabel = order.source === 'web' ? '🌐 WEB' : order.source === 'android' ? '📱 APP' : '🖥️ POS';
  
  // KOT slip numbering
  const kotLabel = kotNumber ? `SLIP #${kotNumber}` : 'KITCHEN ORDER TICKET';

  return `
  <html><head><link rel="stylesheet" href="css/print.css"></head><body>
    <div class="print-container kitchen-slip-card" style="max-width: 80mm; margin: 0 auto; font-family: Arial, sans-serif;">
      <!-- Header with Restaurant Info -->
      <div style="text-align: center; padding: 12px 0; border-bottom: 3px double #000;">
        <div style="font-size: 26px; font-weight: 900; margin-bottom: 6px; letter-spacing: 1px;">${restName.toUpperCase()}</div>
        <div style="font-size: 13px; margin-bottom: 4px; font-weight: 600;">${restAddress}</div>
        <div style="font-size: 13px; font-weight: 600;">📞 ${restPhone}</div>
      </div>

      <!-- KOT Header with Slip Number -->
      <div style="text-align: center; padding: 12px 0; background: linear-gradient(135deg, #FFE4B5, #FFD700); margin: 12px 0; border: 3px solid #000; border-radius: 8px;">
        <div style="font-size: 28px; font-weight: 900; color: #FF6B35; letter-spacing: 2px;">ORDER #${order.order_number}</div>
        ${kotNumber ? `<div style="font-size: 22px; font-weight: 900; color: #000; margin-top: 6px; letter-spacing: 1px;">${kotLabel}</div>` : ''}
      </div>

      <!-- Table Number Prominently -->
      ${order.table_id || order.table_name ? `
      <div style="text-align: center; padding: 12px 0; background: #E8F4FD; margin: 12px 0; border: 3px solid #000; border-radius: 8px;">
        <div style="font-size: 24px; font-weight: 900; color: #0066CC;">🪑 TABLE: ${order.table_name || order.table_id}</div>
      </div>
      ` : ''}

      <!-- Order Info -->
      <div style="padding: 12px 0; font-size: 13px; background: #f9f9f9; border: 1px solid #ccc; margin: 12px 0; border-radius: 6px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 6px; padding: 0 8px;">
          <span style="font-weight: 600;">Type:</span>
          <span style="font-weight: 700;">${orderTypeLabel(order.order_type).toUpperCase()}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 6px; padding: 0 8px;">
          <span style="font-weight: 600;">Source:</span>
          <span style="font-weight: 700;">${sourceLabel}</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 0 8px;">
          <span style="font-weight: 600;">Time:</span>
          <span style="font-weight: 700;">${formatDate(order.created_at)} ${formatTime(order.created_at)}</span>
        </div>
      </div>

      <div style="border-bottom: 2px dashed #000; margin: 12px 0;"></div>

      <!-- Items Table -->
      <table class="print-kitchen-table" style="width: 100%; font-size: 13px; border-collapse: collapse;">
        <thead>
          <tr style="background: #000; color: #fff;">
            <th style="width: 35px; padding: 8px; text-align: center;">#</th>
            <th style="padding: 8px; text-align: left;">ITEM</th>
            <th style="width: 55px; padding: 8px; text-align: center;">QTY</th>
          </tr>
        </thead>
        <tbody>
          ${lines}
        </tbody>
      </table>

      <div style="border-bottom: 2px dashed #000; margin: 12px 0;"></div>

      <!-- Summary -->
      <div style="padding: 12px 0; font-size: 14px; background: #f0f0f0; border: 2px solid #000; border-radius: 8px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px; padding: 0 12px;">
          <span style="font-weight: 700;">Total Items:</span>
          <span style="font-weight: 900; font-size: 18px;">${totalItems}</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 0 12px;">
          <span style="font-weight: 700;">Total Quantity:</span>
          <span style="font-weight: 900; font-size: 18px; color: #FF6B35;">${totalQty}</span>
        </div>
      </div>

      <!-- Footer -->
      <div style="text-align: center; padding: 18px 0; margin-top: 12px; border-top: 3px double #000;">
        <div style="font-size: 18px; font-weight: 900; margin-bottom: 6px; color: #FF6B35;">👨‍🍳 KITCHEN PREPARATION</div>
        <div style="font-size: 12px; font-weight: 600; margin-bottom: 4px;">Thank You Visit Again!</div>
        <div style="font-size: 11px; color: #666; font-weight: 600;">Powered By asanbilling.com</div>
      </div>
    </div>
  </body></html>`;
}


function buildEndOfDaySlip(result, settings) {
  const restName = settings.restaurant_name || 'AR Restaurant';
  const restAddress = settings.restaurant_address || 'Timber Market Pasrur';
  const restPhone = settings.restaurant_phone || '03453434317';
  const now = new Date();
  
  return `
  <html><head><link rel="stylesheet" href="css/print.css"></head><body>
    <div class="print-container" style="max-width: 80mm; margin: 0 auto; font-family: Arial, sans-serif;">
      <!-- Header -->
      <div style="text-align: center; padding: 10px 0; border-bottom: 2px solid #000;">
        <div style="font-size: 22px; font-weight: bold; margin-bottom: 5px;">${restName.toUpperCase()}</div>
        <div style="font-size: 11px; margin-bottom: 3px;">${restAddress}</div>
        <div style="font-size: 11px;">Contact: ${restPhone}</div>
      </div>

      <!-- Title -->
      <div style="text-align: center; padding: 15px 0; background: #FFE4B5; margin: 10px 0; border: 2px solid #000;">
        <div style="font-size: 20px; font-weight: bold; color: #FF6B35;">END OF DAY REPORT</div>
        <div style="font-size: 12px; margin-top: 5px;">${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <div style="font-size: 12px;">${now.toLocaleTimeString('en-GB')}</div>
      </div>

      <!-- Session Details -->
      <div style="padding: 10px 0; font-size: 12px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span>Opening Cash:</span>
          <span style="font-weight: bold;">${currency(result.openingCash)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span>Total Sales:</span>
          <span style="font-weight: bold;">${currency(result.totalSales)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span>Total Orders:</span>
          <span style="font-weight: bold;">${result.totalOrders || 0}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span>Expenses:</span>
          <span style="font-weight: bold; color: #FF6B35;">-${currency(result.expenses || 0)}</span>
        </div>
      </div>

      <div style="border-bottom: 1px dashed #000; margin: 10px 0;"></div>

      <!-- Cash Summary -->
      <div style="padding: 10px 0; font-size: 12px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span>Expected Cash:</span>
          <span style="font-weight: bold;">${currency(result.expectedCash)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span>Actual Cash:</span>
          <span style="font-weight: bold;">${currency(result.actualCash)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 8px 0; background: #f0f0f0; margin-top: 8px; border: 1px solid #000;">
          <span style="font-weight: bold;">Difference:</span>
          <span style="font-weight: bold; color: ${result.difference === 0 ? 'green' : result.difference > 0 ? 'blue' : 'red'};">${result.difference === 0 ? 'Perfect Match' : result.difference > 0 ? `+${currency(Math.abs(result.difference))}` : `-${currency(Math.abs(result.difference))}`}</span>
        </div>
      </div>

      <div style="border-bottom: 1px dashed #000; margin: 10px 0;"></div>

      <!-- Notes -->
      ${result.notes ? `
      <div style="padding: 10px 0; font-size: 11px;">
        <div style="font-weight: bold; margin-bottom: 5px;">Notes:</div>
        <div style="color: #666;">${result.notes}</div>
      </div>
      ` : ''}

      <!-- Footer -->
      <div style="text-align: center; padding: 15px 0; margin-top: 10px; border-top: 2px solid #000;">
        <div style="font-size: 14px; font-weight: bold; margin-bottom: 5px;">Shift Closed Successfully</div>
        <div style="font-size: 10px; color: #666;">Powered By asanbilling.com</div>
      </div>
    </div>
  </body></html>`;
}

function buildReceipt(order, settings) {
  const items = order.items || [];
  
  // Format items like: "chicken pulao (per person) 320 x 1 Rs.320"
  const lines = items.map(i => {
    // Parse extras JSON if it's a string
    let extrasList = [];
    if (i.extras) {
      try {
        const parsed = JSON.parse(i.extras);
        extrasList = Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        extrasList = [];
      }
    }
    const extrasText = extrasList.map(e => e.name).join(', ');
    
    // Build item name with size
    let itemName = i.item_name;
    if (i.size_name) {
      itemName += ` (${i.size_name})`;
    }
    if (extrasText) {
      itemName += ` + ${extrasText}`;
    }
    
    const unitPrice = i.unit_price || (i.total_price / i.quantity);
    
    return `
    <tr>
      <td class="print-item-name">${itemName}</td>
      <td class="print-item-qty">${currency(unitPrice)} x ${i.quantity}</td>
      <td class="print-item-price">Rs.${Math.round(i.total_price)}</td>
    </tr>`;
  }).join('');

  const restName = settings.restaurant_name || 'AR Restaurant';
  const restAddress = settings.restaurant_address || 'Timber Market Pasrur';
  const restPhone = settings.restaurant_phone || '03453434317';
  
  // Build discount label
  let discountLabel = 'Discount';
  if (order.discount_type === 'percentage' && order.discount_percentage > 0) {
    discountLabel = `Discount (${order.discount_percentage}%)`;
  }
  
  const stampText = order.payment_status === 'paid' ? 'PAID' : 'UNPAID';
  // Thermal printers drop light colors and opacities. Hollow text (text-stroke) works best.
  const stampHtml = `<div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%) rotate(-45deg); font-size:75px; font-weight:900; color:transparent; -webkit-text-stroke: 3px #000; border: 6px solid #000; padding: 15px 30px; border-radius: 16px; z-index: 9999; pointer-events:none; letter-spacing: 12px; text-transform: uppercase; white-space: nowrap; box-shadow: none;">${stampText}</div>`;
  
  return `
  <html><head><link rel="stylesheet" href="css/print.css"></head><body>
    <div class="print-container receipt-card" style="position:relative; overflow:hidden; max-width: 80mm; margin: 0 auto;">
      ${stampHtml}
      
      <!-- Header with Restaurant Info -->
      <div style="text-align: center; padding: 10px 0; border-bottom: 2px dashed #000;">
        <div style="font-size: 24px; font-weight: bold; margin-bottom: 5px;">${restName.toUpperCase()}</div>
        <div style="font-size: 12px; margin-bottom: 3px;">${restAddress}</div>
        <div style="font-size: 12px;">Contact: ${restPhone}</div>
      </div>

      <!-- Table Number Prominently -->
      ${order.table_id || order.table_name ? `
      <div style="text-align: center; padding: 10px 0; background: #f0f0f0; margin: 10px 0; border: 2px solid #000;">
        <div style="font-size: 20px; font-weight: bold;">Table: ${order.table_name || order.table_id}</div>
      </div>
      ` : ''}

      <!-- Order Info -->
      <div style="padding: 10px 0; font-size: 12px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
          <span>Type:</span>
          <span>${orderTypeLabel(order.order_type)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
          <span>Invoice #:</span>
          <span>${order.order_number}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Date:</span>
          <span>${formatDate(order.paid_at || order.created_at || Date.now())} ${formatTime(order.paid_at || order.created_at || Date.now())}</span>
        </div>
      </div>

      <div style="border-bottom: 1px dashed #000; margin: 10px 0;"></div>

      <!-- Items Table -->
      <table class="print-table receipt-table" style="width: 100%; font-size: 12px;">
        <tbody>${lines}</tbody>
      </table>

      <div style="border-bottom: 1px dashed #000; margin: 10px 0;"></div>

      <!-- Summary -->
      <div style="padding: 10px 0; font-size: 12px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
          <span>Subtotal:</span>
          <span>Rs.${Math.round(order.subtotal)}</span>
        </div>
        ${order.discount > 0 ? `
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
          <span>${discountLabel}:</span>
          <span>-Rs.${Math.round(order.discount)}</span>
        </div>
        ` : ''}
        ${order.tax > 0 ? `
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
          <span>${order.tax_description || 'Service Charges'}:</span>
          <span>Rs.${Math.round(order.tax)}</span>
        </div>
        ` : ''}
        <div style="display: flex; justify-content: space-between; margin-top: 10px; font-weight: bold; font-size: 14px; border-top: 2px solid #000; padding-top: 5px;">
          <span>Total Price:</span>
          <span>Rs.${Math.round(order.total)}</span>
        </div>
        ${order.change_amount > 0 ? `
        <div style="display: flex; justify-content: space-between; margin-top: 5px;">
          <span>Change:</span>
          <span>Rs.${Math.round(order.change_amount)}</span>
        </div>
        ` : ''}
      </div>

      <!-- Footer -->
      <div style="text-align: center; padding: 15px 0; margin-top: 10px; border-top: 2px dashed #000;">
        <div style="font-size: 16px; font-weight: bold; margin-bottom: 5px;">Thank You Visit Again!</div>
        <div style="font-size: 10px; color: #666;">Powered By asanbilling.com</div>
      </div>
    </div>
  </body></html>`;
}


function buildWhatsAppMessage(order, settings) {
  const items = (order.items || []).map(i => `• ${i.quantity}x ${i.item_name}${i.size_name ? ` (${i.size_name})` : ''} - ${currency(i.total_price)}`).join('\n');
  return `🍕 *${settings.restaurant_name || 'MAXRO PIZZA'}*

Order #${order.order_number}
${orderTypeLabel(order.order_type)}

*Items:*
${items}

*Subtotal:* ${currency(order.subtotal)}
${order.tax > 0 ? `*Tax:* ${currency(order.tax)}\n` : ''}*TOTAL: ${currency(order.total)}*

Payment: ${order.payment_method || 'Pending'}
Status: ✅ PAID

${settings.receipt_footer || 'Thank you for your order!'}`;
}

// ===== DAY CLOSE / Z-REPORT =====
async function openDayCloseModal() {
  const summary = await window.api.getDayCloseSummary();
  if (!summary) { toast('Failed to load summary', 'error'); return; }

  const { salesTotal, salesByMethod, salesByType, expensesTotal, unpaidOrders } = summary;
  const totalSales = salesTotal?.total || 0;
  const totalOrders = salesTotal?.count || 0;
  const totalExpenses = expensesTotal?.total || 0;
  const netCash = totalSales - totalExpenses;

  const pmMap = { cash: '💵 Cash', online: '📱 Online', bank: '🏦 Bank', wallet: '💳 Wallet', card: '💳 Card' };

  const byMethodRows = (salesByMethod || []).map(m => `
    <div class="summary-row">
      <span>${pmMap[m.payment_method] || m.payment_method}</span>
      <span class="font-mono">${currency(m.total)} <small style="color:var(--text-muted)">(${m.count} orders)</small></span>
    </div>`).join('') || `<div style="color:var(--text-muted);font-size:13px">No paid orders yet</div>`;

  const byTypeRows = (salesByType || []).map(t => `
    <div class="summary-row">
      <span>${orderTypeLabel(t.order_type)}</span>
      <span class="font-mono">${currency(t.total)}</span>
    </div>`).join('') || '';

  const unpaidWarning = unpaidOrders?.count > 0
    ? `<div style="background:rgba(255,100,0,0.1);border:1px solid var(--orange);border-radius:8px;padding:12px;margin-bottom:12px">
        <b style="color:var(--orange)">⚠️ ${unpaidOrders.count} open/unpaid order(s) still active.</b><br>
        <span style="font-size:12px;color:var(--text-muted)">These orders will remain open. Only PAID orders will be closed.</span>
       </div>` : '';

  openModal('🔐 End of Day — Z-Report', `
    ${unpaidWarning}
    <div style="background:var(--bg-tertiary);border-radius:10px;padding:16px;margin-bottom:12px">
      <div class="summary-row" style="font-size:18px;font-weight:800">
        <span>Total Sales</span><span class="text-accent font-mono">${currency(totalSales)}</span>
      </div>
      <div class="summary-row text-muted text-sm"><span>Total Orders</span><span>${totalOrders}</span></div>
      <div style="border-top:1px dashed var(--border);margin:10px 0"></div>
      ${byMethodRows}
      <div style="border-top:1px dashed var(--border);margin:10px 0"></div>
      ${byTypeRows}
      <div style="border-top:1px dashed var(--border);margin:10px 0"></div>
      <div class="summary-row"><span>💸 Total Expenses</span><span class="font-mono" style="color:var(--red)">-${currency(totalExpenses)}</span></div>
      <div class="summary-row" style="font-size:16px;font-weight:800;margin-top:8px;padding-top:8px;border-top:2px solid var(--border)">
        <span>💰 Net Cash</span>
        <span class="font-mono" style="color:${netCash >= 0 ? 'var(--green)' : 'var(--red)'}">${currency(netCash)}</span>
      </div>
    </div>
    <div class="form-group">
      <label>Notes (Optional)</label>
      <input class="form-control" id="dayclose-notes" placeholder="e.g. All good, normal day">
    </div>
    <div style="display:flex;gap:10px;margin-top:16px">
      <button class="btn btn-secondary" style="flex:1" onclick="closeModal()">Cancel</button>
      <button class="btn btn-secondary" style="flex:1" onclick="printZReportOnly()">🖨️ Print Only</button>
      <button class="btn btn-danger" style="flex:2" onclick="confirmDayClose()">🔐 Close Day & Print</button>
    </div>
  `, 'modal-lg');

  // Store summary for use in confirm/print
  window._dayCloseSummary = { salesTotal, salesByMethod, salesByType, expensesTotal, unpaidOrders, totalSales, totalExpenses, netCash };
}

async function confirmDayClose() {
  const notes = document.getElementById('dayclose-notes')?.value || '';
  const res = await window.api.processDayClose({ closed_by: APP.user?.name || 'Admin', notes });
  if (!res) { toast('Day close failed', 'error'); return; }

  closeModal();
  toast('✅ Day closed successfully! Starting new session.', 'success');

  // Print Z-Report
  const zHtml = buildZReport(window._dayCloseSummary, APP.settings);
  await window.api.print(zHtml);

  // Refresh dashboard
  if (APP.currentPage === 'dashboard') loadDashboard();
  if (APP.currentPage === 'settings') loadSettings();
}

async function printZReportOnly() {
  const summary = window._dayCloseSummary;
  if (!summary) return;
  const zHtml = buildZReport(summary, APP.settings);
  await window.api.print(zHtml);
  toast('Z-Report sent to printer', 'info');
}

async function loadDayCloseHistory() {
  const el = document.getElementById('day-close-history');
  if (!el) return;
  const history = await window.api.getDayCloseHistory();
  if (!history || history.length === 0) {
    el.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:10px 0">No day closings yet</div>';
    return;
  }
  el.innerHTML = `<div class="table-wrap"><table>
    <thead><tr><th>#</th><th>Closed At</th><th>Total Sales</th><th>Expenses</th><th>Net Cash</th><th>Orders</th><th>Closed By</th></tr></thead>
    <tbody>
      ${history.map((h, i) => `<tr>
        <td class="font-mono">${i + 1}</td>
        <td style="font-size:12px;color:var(--text-muted)">${formatDateTime(h.closed_at)}</td>
        <td class="font-mono text-accent">${currency(h.total_sales)}</td>
        <td class="font-mono" style="color:var(--red)">${currency(h.total_expenses)}</td>
        <td class="font-mono" style="color:${h.net_cash >= 0 ? 'var(--green)' : 'var(--red)'}">${currency(h.net_cash)}</td>
        <td>${h.total_orders}</td>
        <td>${h.closed_by || 'Admin'}</td>
      </tr>`).join('')}
    </tbody>
  </table></div>`;
}

function buildZReport(summary, settings) {
  const { totalSales, totalExpenses, netCash, salesTotal, salesByMethod, salesByType, expensesTotal } = summary;
  const restName = settings.restaurant_name || 'AR RESTAURANT';
  const initials = (restName.replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('')).toUpperCase() || 'AR';
  const pmMap = { cash: 'Cash', online: 'Online', bank: 'Bank', wallet: 'Wallet', card: 'Card' };
  const now = new Date();

  const byMethodRows = (salesByMethod || []).map(m => `
    <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:14px">
      <span>${pmMap[m.payment_method] || m.payment_method}</span>
      <span style="font-family:monospace">${currency(m.total)} (${m.count})</span>
    </div>`).join('');

  const byTypeRows = (salesByType || []).map(t => `
    <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;color:#555">
      <span>${orderTypeLabel(t.order_type)}</span>
      <span style="font-family:monospace">${currency(t.total)}</span>
    </div>`).join('');

  return `
  <html><head><link rel="stylesheet" href="css/print.css"></head><body>
    <div class="print-container receipt-card">
      <div class="receipt-topbar">
        <div class="header-row">
          <div class="header-logo">
            <div class="receipt-logo-circle" style="width:48px;height:48px;font-size:18px;font-weight:900;">${initials}</div>
          </div>
          <div class="brand-box">
            <div class="brand-name">${restName.toUpperCase()}</div>
            ${settings.restaurant_address ? `<div class="brand-contact">${settings.restaurant_address}</div>` : ''}
          </div>
        </div>
      </div>

      <div style="text-align:center;padding:10px 0;border-bottom:2px solid #000;border-top:1px dashed #ddd">
        <div style="font-size:22px;font-weight:900;letter-spacing:4px">Z-REPORT</div>
        <div style="font-size:12px;color:#555">End of Day Summary</div>
        <div style="font-size:12px;color:#777;margin-top:4px">${now.toLocaleString()}</div>
      </div>

      <div style="padding:10px 0;border-bottom:1px dashed #ddd">
        <div style="font-weight:800;font-size:13px;margin-bottom:8px;text-transform:uppercase;color:#555">By Payment Method</div>
        ${byMethodRows || '<div style="color:#999;font-size:12px">No paid orders</div>'}
      </div>

      ${byTypeRows ? `
      <div style="padding:10px 0;border-bottom:1px dashed #ddd">
        <div style="font-weight:800;font-size:13px;margin-bottom:8px;text-transform:uppercase;color:#555">By Order Type</div>
        ${byTypeRows}
      </div>` : ''}

      <div style="padding:12px 0">
        <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:15px;font-weight:700">
          <span>Total Sales</span><span style="font-family:monospace">${currency(totalSales)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:15px">
          <span>Total Expenses</span><span style="font-family:monospace;color:#cc0000">-${currency(totalExpenses)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:10px 0 6px;font-size:20px;font-weight:900;border-top:2px solid #000;border-bottom:2px solid #000;margin-top:8px">
          <span>NET CASH</span><span style="font-family:monospace">${currency(netCash)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:13px;color:#555">
          <span>Total Orders Closed</span><span>${salesTotal?.count || 0}</span>
        </div>
      </div>

      <div style="text-align:center;padding-top:10px;border-top:1px dashed #ddd;font-size:12px;color:#888">
        <div style="font-weight:700;color:#555">Session Closed</div>
        <div>${now.toLocaleString()}</div>
        <div style="margin-top:6px">Powered by <strong style="color:#FF6B35">Mohsin Bhalli</strong></div>
      </div>
    </div>
  </body></html>`;
}

// Offline/Online Handlers
window.addEventListener('offline', () => {
  toast('You are currently offline. Local features will work, but online orders & sync are paused.', 'warning');
  const title = document.getElementById('app-title');
  if (title && !title.querySelector('.offline-badge')) {
    title.insertAdjacentHTML('beforeend', ' <span class="offline-badge" style="color:var(--danger);font-size:12px">(Offline)</span>');
  }
});

window.addEventListener('online', () => {
  toast('You are back online. Syncing...', 'success');
  const title = document.getElementById('app-title');
  if (title) title.innerHTML = APP.settings.restaurant_name ? APP.settings.restaurant_name.toUpperCase().replace('&', '<span>&amp;</span>') : 'AR RESTAURANT';
  // Re-start listeners if admin/manager
  if (APP.user && APP.user.role !== 'cashier') {
    if (typeof startLiveUpdates === 'function') startLiveUpdates();
  }
});
