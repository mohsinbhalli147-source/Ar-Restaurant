async function loadOrders() {
  const el = document.getElementById('page-orders');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">📋 Orders Management</div>
        <div class="page-subtitle">Search, view details, print receipt, and manage customer bills</div>
      </div>
    </div>
    
    <!-- Filters & Search Bar -->
    <div class="card" style="margin-bottom:16px;padding:14px 20px;">
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <select class="form-control" id="order-filter-type" onchange="filterOrders()" style="width:140px">
          <option value="">All Types</option>
          <option value="dine_in">Dine In 🪑</option>
          <option value="takeaway">Takeaway 🥡</option>
          <option value="delivery">Delivery 🛵</option>
        </select>
        <select class="form-control" id="order-filter-status" onchange="filterOrders()" style="width:130px">
          <option value="">All Status</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <input class="form-control" type="date" id="order-filter-date" value="" onchange="filterOrders()" style="width:150px">
        <button class="btn btn-secondary btn-sm" onclick="document.getElementById('order-filter-date').value='';filterOrders()">Clear Date</button>
        
        <div class="search-bar" style="flex:1;min-width:200px;">
          <span class="search-icon">🔍</span>
          <input type="text" id="order-filter-search" placeholder="Search by Order # or Customer..." onkeyup="if(event.key==='Enter') filterOrders()">
        </div>
        <button class="btn btn-primary btn-sm" onclick="filterOrders()">Filter</button>
      </div>
    </div>
    
    <div id="orders-list-container">
      <div class="page-loading">
        <div class="loading-spinner"></div>
        <span>Loading orders history...</span>
      </div>
    </div>
  `;
  
  filterOrders();
}

async function filterOrders() {
  const type = document.getElementById('order-filter-type')?.value;
  const status = document.getElementById('order-filter-status')?.value;
  const date = document.getElementById('order-filter-date')?.value;
  const search = document.getElementById('order-filter-search')?.value;
  
  const filters = {};
  if (type) filters.type = type;
  if (status) filters.status = status;
  if (date) filters.date = date;
  if (search) filters.search = search;
  
  const orders = await window.api.getOrders(filters);
  renderOrdersTable(orders);
}

let ordersAutoRefreshInterval = null;

function renderOrdersTable(orders) {
  const el = document.getElementById('orders-list-container');
  if (!el) return;
  
  if (orders.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-title">No Orders Found</div>
        <div class="empty-state-desc">No orders match the selected filters or search query.</div>
      </div>`;
    return;
  }
  
  const orderTypeIcons = { dine_in: '🪑', takeaway: '🥡', delivery: '🛵' };
  
  el.innerHTML = `
    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Type</th>
              <th>Source</th>
              <th>Table</th>
              <th>Customer</th>
              <th>Items</th>
              <th style="text-align:right;">Total</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Elapsed Time</th>
              <th>Time</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="orders-table-body">
            ${orders.map(o => {
              const sourceLabel = o.source === 'web' ? '🌐 Web' : o.source === 'android' ? '📱 App' : '<span style="color:var(--text-muted)">—</span>';
              const elapsedMinutes = Math.floor((new Date() - new Date(o.created_at)) / 60000);
              const elapsedSeconds = Math.floor((new Date() - new Date(o.created_at)) / 1000) % 60;
              const isUrgent = elapsedMinutes > 20;
              return `
              <tr data-order-id="${o.id}" data-created-at="${o.created_at}" data-status="${o.status}">
                <td class="font-mono fw-700" style="color:var(--accent);font-size:14px;">#${o.order_number}</td>
                <td style="font-weight:600;">${orderTypeIcons[o.order_type] || ''} ${orderTypeLabel(o.order_type)}</td>
                <td>${sourceLabel}</td>
                <td>${o.table_name ? `<b>🪑 ${o.table_name}</b>` : '<span style="color:var(--text-muted)">—</span>'}</td>
                <td>
                  <div style="font-weight:600;">${o.customer_name || 'Guest'}</div>
                  ${o.customer_phone ? `<div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);">${o.customer_phone}</div>` : ''}
                </td>
                <td><span class="badge badge-gray">${o.items?.length || 0} items</span></td>
                <td class="font-mono text-accent fw-700" style="text-align:right;font-size:14px;">${currency(o.total)}</td>
                <td>${paymentStatusBadge(o.payment_status)}</td>
                <td>${orderStatusBadge(o.status)}</td>
                <td class="elapsed-time" style="font-family:var(--font-mono);font-weight:700;font-size:13px;color:${isUrgent ? 'var(--red)' : 'var(--text-primary)'};animation:${isUrgent ? 'pulse-accent 1.5s infinite' : 'none'};">
                  ${elapsedMinutes}m ${elapsedSeconds}s
                </td>
                <td style="color:var(--text-muted);font-size:12px;white-space:nowrap;">${formatDateTime(o.created_at)}</td>
                <td>
                  <div class="flex-row" style="gap:4px;">
                    <button class="btn btn-secondary btn-sm" onclick="viewOrderDetails(${o.id})">👁️ View</button>
                    ${o.status === 'open' ? `<button class="btn btn-primary btn-sm" onclick="openOrderInPOS(${o.id})">✏️ POS</button>` : ''}
                    <button class="btn btn-secondary btn-sm" onclick="reprintReceipt(${o.id})" title="Print Bill">🖨️</button>
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  
  // Start auto-refresh for elapsed time (optimized to 5 seconds)
  if (ordersAutoRefreshInterval) clearInterval(ordersAutoRefreshInterval);
  ordersAutoRefreshInterval = setInterval(updateElapsedTimes, 5000);
}

function updateElapsedTimes() {
  // Skip if orders page is not visible
  if (APP.currentPage !== 'orders') return;
  
  const rows = document.querySelectorAll('[data-order-id]');
  rows.forEach(row => {
    const orderId = row.getAttribute('data-order-id');
    const createdAt = row.getAttribute('data-created-at');
    if (!createdAt) return;
    
    const elapsedCell = row.querySelector('.elapsed-time');
    if (!elapsedCell) return;
    
    const elapsed = Math.floor((Date.now() - new Date(createdAt).getTime()) / 1000);
    const elapsedMinutes = Math.floor(elapsed / 60);
    const elapsedSeconds = elapsed % 60;
    const isUrgent = elapsedMinutes > 20;
    
    elapsedCell.textContent = `${elapsedMinutes}m ${elapsedSeconds}s`;
    elapsedCell.style.color = isUrgent ? 'var(--red)' : 'var(--text-primary)';
    elapsedCell.style.animation = isUrgent ? 'pulse-accent 1.5s infinite' : 'none';
  });
}

async function viewOrderDetails(orderId) {
  const order = await window.api.getOrder(orderId);
  if (!order) return;
  
  const itemRows = (order.items || []).map(i => {
    let extras = '';
    try { extras = JSON.parse(i.extras || '[]').map(e => e.name).join(', '); } catch {}
    return `<tr>
      <td>
        <span style="font-weight:700;">${i.item_name}</span>
        ${i.size_name ? ` <span style="font-size:11px;color:var(--text-muted)">(${i.size_name})</span>` : ''}
      </td>
      <td style="font-size:11px;color:var(--text-muted);max-width:150px;" class="truncate">${extras || '—'}</td>
      <td style="text-align:center;font-weight:700;">${i.quantity}</td>
      <td class="font-mono" style="text-align:right;">${currency(i.unit_price)}</td>
      <td class="font-mono text-accent fw-700" style="text-align:right;">${currency(i.total_price)}</td>
    </tr>`;
  }).join('');
  
  const sourceLabel = order.source === 'web' ? '🌐 Web Order' : order.source === 'android' ? '📱 Android App' : '🖥️ Desktop POS';
  
  let discountLabel = 'Discount';
  if (order.discount_type === 'percentage' && order.discount_percentage > 0) {
    discountLabel = `Discount (${order.discount_percentage}%)`;
  }
  
  openModal(`Order Details — #${order.order_number}`, `
    <div class="grid-3" style="margin-bottom:20px;gap:12px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;padding:16px;">
      <div>
        <span class="text-muted" style="font-size:11px;">ORDER TYPE</span><br>
        <span style="font-weight:700;font-size:14px;">${orderTypeLabel(order.order_type)}</span>
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">CHANNEL / SOURCE</span><br>
        <span style="font-weight:700;font-size:14px;">${sourceLabel}</span>
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">STATUS</span><br>
        ${orderStatusBadge(order.status)}
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">CUSTOMER NAME</span><br>
        <span style="font-weight:700;font-size:14px;">${order.customer_name || 'Walk-in Guest'}</span>
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">PHONE</span><br>
        <span style="font-weight:700;font-size:14px;font-family:var(--font-mono);">${order.customer_phone || '—'}</span>
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">TABLE</span><br>
        <span style="font-weight:700;font-size:14px;">${order.table_name ? '🪑 ' + order.table_name : '—'}</span>
      </div>
      ${order.customer_address ? `
      <div style="grid-column:1/-1;">
        <span class="text-muted" style="font-size:11px;">DELIVERY ADDRESS</span><br>
        <span style="font-weight:600;font-size:13px;color:var(--text-secondary);">${order.customer_address}</span>
      </div>` : ''}
      <div>
        <span class="text-muted" style="font-size:11px;">DATE &amp; TIME</span><br>
        <span style="font-weight:600;font-size:13px;">${formatDateTime(order.created_at)}</span>
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">PAYMENT STATUS</span><br>
        ${paymentStatusBadge(order.payment_status)}
      </div>
      <div>
        <span class="text-muted" style="font-size:11px;">PAYMENT METHOD</span><br>
        <span class="badge badge-gray" style="font-size:11px;font-weight:700;text-transform:uppercase;">${order.payment_method || '—'}</span>
      </div>
    </div>
    
    <div class="table-wrap" style="margin-bottom:20px;border:1px solid var(--border);border-radius:12px;overflow:hidden;">
      <table>
        <thead>
          <tr>
            <th>Item Name</th>
            <th>Extras</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Price</th>
            <th style="text-align:right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
      </table>
    </div>
    
    <div style="background:var(--bg-tertiary);border-radius:12px;padding:16px;border:1px solid var(--border);">
      <div class="summary-row" style="margin-bottom:6px;">
        <span style="color:var(--text-muted);">Subtotal</span>
        <span class="font-mono" style="font-weight:600;">${currency(order.subtotal)}</span>
      </div>
      ${order.tax > 0 ? `
      <div class="summary-row" style="margin-bottom:6px;">
        <span style="color:var(--text-muted);">${order.tax_description || 'Tax'}</span>
        <span class="font-mono" style="font-weight:600;color:var(--red);">${currency(order.tax)}</span>
      </div>` : ''}
      ${order.discount > 0 ? `
      <div class="summary-row" style="margin-bottom:6px;">
        <span style="color:var(--text-muted);">${discountLabel}</span>
        <span class="font-mono" style="font-weight:600;color:var(--green);">-${currency(order.discount)}</span>
      </div>` : ''}
      <div class="divider" style="margin:10px 0;"></div>
      <div class="summary-row" style="font-size:20px;font-weight:800;">
        <span>TOTAL</span>
        <span class="text-accent font-mono" style="font-size:22px;">${currency(order.total)}</span>
      </div>
      
      ${order.payment_status === 'paid' ? `
        <div class="divider" style="margin:10px 0;"></div>
        <div class="summary-row" style="font-size:12px;color:var(--text-muted);">
          <span>Amount Paid (${order.payment_method})</span>
          <span class="font-mono">${currency(order.amount_paid)}</span>
        </div>
        ${order.change_amount > 0 ? `
        <div class="summary-row" style="font-size:12px;color:var(--text-muted);margin-top:4px;">
          <span>Change Returned</span>
          <span class="font-mono" style="color:var(--green);font-weight:700;">${currency(order.change_amount)}</span>
        </div>` : ''}
      ` : ''}
    </div>
    
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <div style="display:flex;gap:8px;width:100%;flex-wrap:wrap;">
        <button class="btn btn-secondary" onclick="reprintReceipt(${order.id})">🖨️ Print Invoice</button>
        ${order.customer_phone && order.payment_status === 'paid' ? `
          <button class="btn btn-success" onclick="sendWhatsApp(${order.id})">📱 WhatsApp Invoice</button>
        ` : ''}
        <div style="flex:1;"></div>
        <button class="btn btn-secondary" onclick="closeModal()">Close Window</button>
      </div>
    </div>
  `, 'modal-lg');
}

async function reprintReceipt(orderId) {
  const order = await window.api.getOrder(orderId);
  const html = buildReceipt(order, APP.settings);
  await window.api.print(html);
  toast('Receipt printed successfully', 'success');
}

async function sendWhatsApp(orderId) {
  const order = await window.api.getOrder(orderId);
  const msg = buildWhatsAppMessage(order, APP.settings);
  await window.api.openWhatsapp({ phone: order.customer_phone, message: msg });
}

async function openOrderInPOS(orderId) {
  const order = await window.api.getOrder(orderId);
  if (!order) return;
  
  navigate('pos');
  setTimeout(async () => {
    POS.currentOrder = order;
    POS.cart = order.items || [];
    POS.orderType = order.order_type;
    POS.tableId = order.table_id;
    POS.flowStep = 'categories';
    
    // Update order type active buttons in cart header
    const map = { dine_in: 'ot-dine', takeaway: 'ot-take', delivery: 'ot-del' };
    document.querySelectorAll('#ot-dine, #ot-take, #ot-del').forEach(b => b.classList.remove('active'));
    document.getElementById(map[order.order_type])?.classList.add('active');
    
    // Show table info or address sections if needed
    const tSection = document.getElementById('table-section');
    if (tSection) tSection.style.display = order.order_type === 'dine_in' ? 'block' : 'none';
    const aSection = document.getElementById('address-section');
    if (aSection) aSection.style.display = order.order_type === 'delivery' ? 'block' : 'none';
    
    renderCart();
    renderCategories();
    closeModal();
  }, 100);
}
