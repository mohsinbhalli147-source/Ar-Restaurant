/**
 * Shared Online Orders Utilities
 * Consolidated logic for web and android order management
 * This file should be included in the HTML before android-orders.js and web-orders.js
 */

window.onlineOrdersShared = (function() {
  let onlineOrders = {};
  let isListenerActive = {};
  let pendingOrder = {};

  /**
   * Initialize online orders page
   */
  async function loadOnlineOrdersPage(source) {
  const sourceLabel = source === 'android' ? 'Android' : 'Web';
  const sourceLower = source === 'android' ? 'android' : 'web';
  
  const el = document.getElementById(`page-${sourceLower}-orders`);
  el.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title">${sourceLabel} Orders</div>
        <div class="page-subtitle">Manage online orders from ${sourceLower === 'android' ? 'Android app' : 'website'}</div>
      </div>
      <div style="display:flex;gap:10px;align-items:center">
        <select class="form-control" id="${sourceLower}-order-filter-status" onchange="filterOnlineOrders('${source}')" style="width:140px">
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="preparing">Preparing</option>
          <option value="ready">Ready</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button class="btn btn-secondary btn-sm" onclick="refreshOnlineOrders('${source}')">🔄 Refresh</button>
        <button class="btn btn-primary btn-sm" onclick="toggleRealTimeUpdates('${source}')" id="realtime-btn-${sourceLower}">🔴 Live Updates</button>
      </div>
    </div>
    
    <div class="card" style="margin-bottom:16px">
      <div class="card-title">Table Availability</div>
      <div id="table-availability-${sourceLower}">Loading...</div>
    </div>
    
    <div class="card">
      <div id="${sourceLower}-orders-table">Loading...</div>
    </div>
  `;
  
  filterOnlineOrders(source);
  loadTableAvailability(sourceLower);
  
  // Auto-start live updates for web orders
  if (source === 'web' && !isListenerActive[source]) {
    setTimeout(() => startLiveUpdates(source), 500);
  }
}

  /**
   * Filter online orders by status
   */
  async function filterOnlineOrders(source) {
  const sourceLower = source === 'android' ? 'android' : 'web';
  const status = document.getElementById(`${sourceLower}-order-filter-status`)?.value;
  
  try {
    const apiMethod = source === 'android' ? 'getAndroidOrders' : 'getWebOrders';
    let allOrders = await window.api[apiMethod]();
    if (!Array.isArray(allOrders)) allOrders = [];
    
    onlineOrders[source] = status ? allOrders.filter(o => o.status === status) : allOrders;
    renderOnlineOrdersTable(source, onlineOrders[source]);
  } catch (error) {
    console.error(`Error loading ${sourceLower} orders:`, error);
    document.getElementById(`${sourceLower}-orders-table`).innerHTML = 
      '<div style="text-align:center;padding:40px;color:var(--error)">Error loading orders. Please check Firebase configuration.</div>';
  }
}

/**
 * Load table availability display
 */
async function loadTableAvailability(sourceLower) {
  const el = document.getElementById(`table-availability-${sourceLower}`);
  if (!el) return;
  
  try {
    const tables = await window.api.getTables();
    const activeOrders = window.api.getOpenOrdersSummary ? await window.api.getOpenOrdersSummary() : await window.api.getOrders({ status: 'open' });
    
    const tableOrders = {};
    activeOrders.forEach(order => {
      if (order.table_id) {
        if (!tableOrders[order.table_id]) {
          tableOrders[order.table_id] = [];
        }
        tableOrders[order.table_id].push(order);
      }
    });
    
    const now = new Date();
    
    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:12px">
        ${tables.map(table => {
          const orders = tableOrders[table.id] || [];
          const isOccupied = orders.length > 0;
          const order = orders[0];
          
          let timeElapsed = '';
          if (isOccupied && order) {
            const orderTime = new Date(order.created_at);
            const elapsedMinutes = Math.floor((now - orderTime) / 60000);
            if (elapsedMinutes < 60) {
              timeElapsed = `${elapsedMinutes}m`;
            } else {
              const elapsedHours = Math.floor(elapsedMinutes / 60);
              timeElapsed = `${elapsedHours}h`;
            }
          }
          
          return `
            <div style="background:${isOccupied ? 'var(--bg-tertiary)' : 'var(--bg-secondary)'};border:2px solid ${isOccupied ? 'var(--orange)' : 'var(--green)'};padding:12px;border-radius:8px;text-align:center">
              <div style="font-size:24px;margin-bottom:4px">${isOccupied ? '🔒' : '🟢'}</div>
              <div style="font-weight:700;font-size:14px">${table.name}</div>
              <div style="font-size:11px;color:${isOccupied ? 'var(--orange)' : 'var(--green)'};margin-top:4px">${isOccupied ? `Occupied (${timeElapsed})` : 'Available'}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } catch (error) {
    console.error('Error loading table availability:', error);
    el.innerHTML = '<div style="text-align:center;padding:20px;color:var(--error)">Error loading table availability</div>';
  }
}

  /**
   * Render online orders table
   */
  function renderOnlineOrdersTable(source, orders) {
  const sourceLower = source === 'android' ? 'android' : 'web';
  const el = document.getElementById(`${sourceLower}-orders-table`);
  if (!el) return;
  
  if (orders.length === 0) {
    el.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-muted)">No ${sourceLower} orders found</div>`;
    return;
  }
  
  el.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Customer</th>
            <th>Phone</th>
            <th>Items</th>
            <th>Total</th>
            <th>Status</th>
            <th>Time</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${orders.map(o => `
            <tr>
              <td class="font-mono fw-700">#${escapeHtml(o.id?.substring(0, 8) || 'N/A')}</td>
              <td>${escapeHtml(o.customerName) || '<span style="color:var(--text-muted)">—</span>'}</td>
              <td>${escapeHtml(o.customerPhone) || '<span style="color:var(--text-muted)">—</span>'}</td>
              <td><span class="badge badge-gray">${o.items?.length || 0} items</span></td>
              <td class="font-mono text-accent fw-700">${formatCurrency(o.totalAmount || o.total || 0)}</td>
              <td>${onlineOrderStatusBadge(o.status)}</td>
              <td style="color:var(--text-muted);font-size:12px">${formatFirebaseDate(o.createdAt)}</td>
              <td>
                <div style="display:flex;gap:4px;flex-wrap:wrap">
                  <button class="btn btn-secondary btn-sm" onclick="viewOnlineOrderDetails('${source}', '${escapeHtml(o.id)}')">View</button>
                  ${o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready' ? `<button class="btn btn-primary btn-sm" onclick="openOnlineOrderInPOS('${source}', '${escapeHtml(o.id)}')">Edit</button>` : ''}
                  <button class="btn btn-secondary btn-sm" onclick="printOnlineOrderKitchenSlip('${source}', '${escapeHtml(o.id)}')">Print Slip</button>
                  ${o.status === 'pending' ? `<button class="btn btn-success btn-sm" onclick="updateOnlineOrderStatus('${source}', '${escapeHtml(o.id)}', 'confirmed')">Confirm & Create Bill</button>` : ''}
                  ${o.status === 'confirmed' ? `<button class="btn btn-warning btn-sm" onclick="updateOnlineOrderStatus('${source}', '${escapeHtml(o.id)}', 'preparing')">Prepare</button>` : ''}
                  ${o.status === 'preparing' ? `<button class="btn btn-info btn-sm" onclick="updateOnlineOrderStatus('${source}', '${escapeHtml(o.id)}', 'ready')">Ready</button>` : ''}
                  ${o.status === 'ready' ? `<button class="btn btn-primary btn-sm" onclick="updateOnlineOrderStatus('${source}', '${escapeHtml(o.id)}', 'delivered')">Deliver</button>` : ''}
                  ${o.status !== 'cancelled' && o.status !== 'delivered' ? `<button class="btn btn-danger btn-sm" onclick="updateOnlineOrderStatus('${source}', '${escapeHtml(o.id)}', 'cancelled')">Cancel</button>` : ''}
                </div>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

/**
 * Get status badge HTML
 */
function onlineOrderStatusBadge(status) {
  const badges = {
    pending: '<span class="badge badge-warning">Pending</span>',
    confirmed: '<span class="badge badge-info">Confirmed</span>',
    preparing: '<span class="badge badge-primary">Preparing</span>',
    ready: '<span class="badge badge-success">Ready</span>',
    delivered: '<span class="badge badge-success">Delivered</span>',
    cancelled: '<span class="badge badge-danger">Cancelled</span>'
  };
  return badges[status] || '<span class="badge badge-gray">Unknown</span>';
}

  /**
   * Format Firebase date
   */
  function formatFirebaseDate(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleString();
}

  /**
   * Format currency
   */
  function formatCurrency(amount) {
  return 'Rs. ' + (parseFloat(amount) || 0).toFixed(2);
}

  /**
   * Escape HTML to prevent XSS
   */
  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

  /**
   * View order details
   */
  async function viewOnlineOrderDetails(source, orderId) {
  try {
    const order = await window.api.getFirebaseOrder(orderId);
    if (!order) return;
    
    const sourceLabel = source === 'android' ? 'Android' : 'Web';
    
    const itemRows = (order.items || []).map(i => {
      return `<tr>
        <td>${i.name || i.itemName || 'Unknown'}</td>
        <td style="text-align:center">${i.quantity || i.qty || 1}</td>
        <td class="font-mono" style="text-align:right">${formatCurrency(i.price || 0)}</td>
        <td class="font-mono" style="text-align:right">${formatCurrency((i.price || 0) * (i.quantity || i.qty || 1))}</td>
      </tr>`;
    }).join('');
    
    openModal(`${sourceLabel} Order Details — #${escapeHtml(orderId.substring(0, 8))}`, `
      <div class="grid-2" style="margin-bottom:16px;gap:12px">
        <div><span class="text-muted text-sm">Order ID</span><br><b class="font-mono">#${escapeHtml(orderId.substring(0, 8))}</b></div>
        <div><span class="text-muted text-sm">Status</span><br>${onlineOrderStatusBadge(order.status)}</div>
        <div><span class="text-muted text-sm">Customer</span><br><b>${escapeHtml(order.customerName) || '—'}</b></div>
        <div><span class="text-muted text-sm">Phone</span><br><b>${escapeHtml(order.customerPhone) || '—'}</b></div>
        ${order.customerAddress ? `<div style="grid-column:1/-1"><span class="text-muted text-sm">Address</span><br><b>${escapeHtml(order.customerAddress)}</b></div>` : ''}
        ${order.deliveryInstructions ? `<div style="grid-column:1/-1"><span class="text-muted text-sm">Delivery Instructions</span><br><b>${escapeHtml(order.deliveryInstructions)}</b></div>` : ''}
        <div><span class="text-muted text-sm">Created</span><br>${formatFirebaseDate(order.createdAt)}</div>
        <div><span class="text-muted text-sm">Payment Method</span><br><b>${escapeHtml(order.paymentMethod) || '—'}</b></div>
      </div>
      
      <div class="table-wrap" style="margin-bottom:16px">
        <table>
          <thead><tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Total</th></tr></thead>
          <tbody>${itemRows}</tbody>
        </table>
      </div>
      
      <div style="background:var(--bg-tertiary);border-radius:8px;padding:14px">
        <div class="summary-row"><span>Subtotal</span><span class="font-mono">${formatCurrency(order.subtotal || order.totalAmount || order.total || 0)}</span></div>
        ${order.deliveryFee ? `<div class="summary-row"><span>Delivery Fee</span><span class="font-mono">${formatCurrency(order.deliveryFee)}</span></div>` : ''}
        <div class="summary-row" style="font-size:18px;font-weight:800;margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
          <span>TOTAL</span><span class="text-accent font-mono">${formatCurrency(order.totalAmount || order.total || 0)}</span>
        </div>
      </div>
      
      <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
        ${order.customerPhone ? `<button class="btn btn-success" onclick="sendWhatsAppForOnlineOrder('${source}', '${escapeHtml(orderId)}')">📱 WhatsApp Customer</button>` : ''}
        <button class="btn btn-secondary" onclick="closeModal()">Close</button>
      </div>
    `, 'modal-lg');
  } catch (error) {
    console.error('Error viewing order details:', error);
    toast('Error loading order details', 'error');
  }
}

  /**
   * Import online order to POS
   */
  async function importOnlineOrderToPOS(source, orderId) {
  try {
    const existing = await window.api.getOrderByFirebaseId(orderId);
    if (existing && existing.id) {
      return existing;
    }
  } catch (err) {
    // ignore missing local order and continue to create
  }

  const onlineOrder = await window.api.getFirebaseOrder(orderId);
  if (!onlineOrder) return null;
  
  // Check if order is already completed (for web orders)
  if (source === 'web' && (onlineOrder.payment_status === 'paid' || onlineOrder.status === 'delivered' || onlineOrder.status === 'closed' || onlineOrder.status === 'cancelled')) {
    toast('This web order is already completed and cannot be edited in POS.', 'error');
    return null;
  }

  const orderType = onlineOrder.customerAddress ? 'delivery' : 'takeaway';
  const createResult = await window.api.createOrder({
    order_type: orderType,
    table_id: null,
    customer_name: onlineOrder.customerName || 'Guest',
    customer_phone: onlineOrder.customerPhone || '',
    customer_address: onlineOrder.customerAddress || '',
    notes: onlineOrder.deliveryInstructions || '',
    source: source,
    firebase_order_id: orderId
  });

  if (!createResult.success) {
    return null;
  }

  const items = (onlineOrder.items || []).map(item => ({
    item_id: null,
    item_name: item.name || item.itemName || 'Item',
    size_name: item.size || '',
    unit_price: item.price || 0,
    quantity: item.quantity || item.qty || 1,
    extras: [],
    extras_price: 0,
    total_price: (item.price || 0) * (item.quantity || item.qty || 1),
    notes: item.size ? `Size: ${item.size}` : ''
  }));

  const addResult = await window.api.addOrderItems({ order_id: createResult.id, items });
  if (!addResult.success) {
    return null;
  }

  const order = await window.api.getOrder(createResult.id);
  return order;
}

/**
 * Update online order status
 */
async function updateOnlineOrderStatus(source, orderId, status) {
  try {
    if (status === 'confirmed') {
      // Get the order details
      const order = await window.api.getFirebaseOrder(orderId);
      pendingOrder[source] = { ...order, id: orderId, source: source };
      
      // Navigate to POS and open order creation
      navigate('pos');
      
      // Wait for POS to load and open the order with pre-filled data
      setTimeout(async () => {
        if (window.POS && typeof startNewOrderFromWebAndroid === 'function') {
          await startNewOrderFromWebAndroid(pendingOrder[source]);
        }
      }, 250);
      
      // Update Firebase status
      await window.api.updateFirebaseOrderStatus({ orderId, status });
      toast(`Opening POS for order confirmation...`, 'success');
    } else {
      await window.api.updateFirebaseOrderStatus({ orderId, status });
      toast(`Order status updated to ${status}`, 'success');
    }

    filterOnlineOrders(source);
  } catch (error) {
    console.error('Error updating order status:', error);
    toast('Error updating order status', 'error');
  }
}

  /**
   * Send WhatsApp message for order
   */
  async function sendWhatsAppForOnlineOrder(source, orderId) {
  try {
    const order = await window.api.getFirebaseOrder(orderId);
    if (!order || !order.customerPhone) return;
    
    const message = `Hello ${escapeHtml(order.customerName)}, your order #${escapeHtml(orderId.substring(0, 8))} is ${escapeHtml(order.status)}. Total: ${formatCurrency(order.totalAmount || order.total || 0)}. Thank you for your order!`;
    await window.api.openWhatsapp({ phone: order.customerPhone, message });
  } catch (error) {
    console.error('Error sending WhatsApp:', error);
    toast('Error sending WhatsApp', 'error');
  }
}

  /**
   * Refresh orders
   */
  async function refreshOnlineOrders(source) {
  filterOnlineOrders(source);
  toast('Orders refreshed', 'success');
}

  /**
   * Open online order in POS
   */
  async function openOnlineOrderInPOS(source, firebaseOrderId) {
  try {
    let localOrder = await window.api.getOrderByFirebaseId(firebaseOrderId);
    
    // Check if order is already completed (for web orders)
    if (source === 'web' && localOrder) {
      if (localOrder.payment_status === 'paid' || ['closed', 'cancelled'].includes(localOrder.status)) {
        toast('This order has already been paid or closed and cannot be edited.', 'error');
        return;
      }
    }

    if (!localOrder) {
      // If no local order exists, import it
      localOrder = await importOnlineOrderToPOS(source, firebaseOrderId);
    }
    if (localOrder) {
      navigate('pos');
      setTimeout(async () => {
        POS.currentOrder = localOrder;
        POS.cart = localOrder.items || [];
        renderCart();
      }, 100);
    }
  } catch (error) {
    console.error(`Error opening ${source} order in POS:`, error);
    toast('Error opening order', 'error');
  }
}

/**
 * Print kitchen slip for online order
 */
async function printOnlineOrderKitchenSlip(source, firebaseOrderId) {
  try {
    let localOrder = await window.api.getOrderByFirebaseId(firebaseOrderId);
    if (!localOrder) {
      localOrder = await importOnlineOrderToPOS(source, firebaseOrderId);
    }
    if (localOrder) {
      const slip = buildKitchenSlip(localOrder, localOrder.items, APP.settings);
      await window.api.print(slip);
      toast('Kitchen slip sent to printer', 'success');
    }
  } catch (error) {
    console.error('Error printing slip:', error);
    toast('Error printing slip', 'error');
  }
}

/**
 * Toggle real-time updates
 */
async function toggleRealTimeUpdates(source) {
  const sourceLower = source === 'android' ? 'android' : 'web';
  const btn = document.getElementById(`realtime-btn-${sourceLower}`);
  
  if (isListenerActive[source]) {
    await window.api.stopOrderListener();
    window.api.removeFirebaseOrdersListener();
    isListenerActive[source] = false;
    btn.textContent = '🔴 Live Updates';
    btn.classList.remove('btn-success');
    btn.classList.add('btn-primary');
    toast('Real-time updates disabled', 'info');
  } else {
    await startLiveUpdates(source);
  }
}

  /**
   * Start live updates
   */
  async function startLiveUpdates(source) {
  const sourceLower = source === 'android' ? 'android' : 'web';
  const btn = document.getElementById(`realtime-btn-${sourceLower}`);
  
  try {
    await window.api.startOrderListener();
    
    const sourceFilter = source === 'android' ? 'android' : ['web', 'website'];
    
    window.api.onFirebaseOrdersUpdate((orders) => {
      const filteredOrders = source === 'android' 
        ? orders.filter(o => o.source === 'android')
        : orders.filter(o => o.source === 'web' || o.source === 'website' || !o.source);
      
      const status = document.getElementById(`${sourceLower}-order-filter-status`)?.value;
      onlineOrders[source] = status ? filteredOrders.filter(o => o.status === status) : filteredOrders;
      renderOnlineOrdersTable(source, onlineOrders[source]);
    });
    
    isListenerActive[source] = true;
    if (btn) {
      btn.textContent = '⏸️ Stop Updates';
      btn.classList.remove('btn-primary');
      btn.classList.add('btn-success');
    }
    toast(`Live updates connected to ${sourceLower === 'android' ? 'Android app' : 'website'}`, 'success');
  } catch (error) {
    console.error('Error starting listener:', error);
    toast('Error connecting to Firebase: ' + error.message, 'error');
  }
}

  // Return public API
  return {
    loadOnlineOrdersPage,
    filterOnlineOrders,
    loadTableAvailability,
    renderOnlineOrdersTable,
    onlineOrderStatusBadge,
    formatFirebaseDate,
    formatCurrency,
    escapeHtml,
    viewOnlineOrderDetails,
    importOnlineOrderToPOS,
    updateOnlineOrderStatus,
    sendWhatsAppForOnlineOrder,
    refreshOnlineOrders,
    openOnlineOrderInPOS,
    printOnlineOrderKitchenSlip,
    toggleRealTimeUpdates,
    startLiveUpdates
  };
})();
