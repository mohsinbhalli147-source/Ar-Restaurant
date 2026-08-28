let onlineOrders = [];
let isOnlineListenerActive = false;
let _lastKnownPendingCount = 0;
let onlineOrdersAutoRefreshInterval = null;

// ===== SOUND NOTIFICATION SYSTEM =====
// Uses Web Audio API - no external files needed
function playOrderNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    // Play 3 ascending beeps - distinctive restaurant order chime
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 major chord
    notes.forEach((freq, i) => {
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(freq, ctx.currentTime);
      
      const startTime = ctx.currentTime + (i * 0.18);
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.35, startTime + 0.02);
      gainNode.gain.linearRampToValueAtTime(0, startTime + 0.16);
      
      oscillator.start(startTime);
      oscillator.stop(startTime + 0.18);
    });
    
    // Cleanup context after sound
    setTimeout(() => { try { ctx.close(); } catch(e){} }, 1000);
  } catch (err) {
    console.warn('Sound notification error:', err);
  }
}

// Check if we should play alert sound (new pending orders)
function checkForNewOrders(freshOrders) {
  const newPendingCount = freshOrders.filter(o => o.status === 'pending').length;
  if (newPendingCount > _lastKnownPendingCount) {
    const diff = newPendingCount - _lastKnownPendingCount;
    playOrderNotificationSound();
    toast(`🔔 ${diff} new online order${diff > 1 ? 's' : ''} received!`, 'success', 5000);
  }
  _lastKnownPendingCount = newPendingCount;
}

async function loadOnlineOrders() {
  const el = document.getElementById('page-online-orders');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">🌐 Web &amp; Android Orders</div>
        <div class="page-subtitle">Track, confirm, prepare, and deliver orders from your website and mobile app</div>
      </div>
      <div class="page-header-actions">
        <span class="badge badge-gray" id="online-orders-last-updated" style="font-size:11px;margin-right:8px;">Updating...</span>
        <select class="form-control" id="online-order-filter-source" onchange="filterOnlineOrders()" style="width:130px;padding:8px 12px;">
          <option value="">All Channels</option>
          <option value="web">🌐 Website</option>
          <option value="android">📱 App</option>
        </select>
        <select class="form-control" id="online-order-filter-status" onchange="filterOnlineOrders()" style="width:140px;padding:8px 12px;">
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="preparing">Preparing</option>
          <option value="ready">Ready</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button class="btn btn-secondary btn-sm" onclick="refreshOnlineOrders()">🔄 Refresh</button>
        <button class="btn btn-primary btn-sm" onclick="toggleRealTimeUpdates()" id="realtime-btn">🔴 Live Sync</button>
      </div>
    </div>
    
    <div id="online-orders-list-container">
      <div class="page-loading">
        <div class="loading-spinner"></div>
        <span>Syncing with Cloud Firebase database...</span>
      </div>
    </div>
  `;
  
  // Clear existing auto-refresh interval
  if (onlineOrdersAutoRefreshInterval) {
    clearInterval(onlineOrdersAutoRefreshInterval);
    onlineOrdersAutoRefreshInterval = null;
  }
  
  await filterOnlineOrders();
  
  // Auto-refresh every 20 seconds for faster updates (optimized for performance)
  onlineOrdersAutoRefreshInterval = setInterval(async () => {
    await filterOnlineOrders();
  }, 20000);
  
  if (!isOnlineListenerActive) {
    setTimeout(() => startLiveUpdates(), 500);
  }
}

async function filterOnlineOrders() {
  // Skip refresh if page is not visible
  if (APP.currentPage !== 'online-orders') return;
  
  // Skip if elements don't exist
  if (!document.getElementById('online-orders-list')) return;
  
  const status = document.getElementById('online-order-filter-status')?.value;
  const source = document.getElementById('online-order-filter-source')?.value;
  const lastUpdatedEl = document.getElementById('online-orders-last-updated');

  try {
    let allWebOrders = await window.api.getWebOrders();
    let allAndroidOrders = await window.api.getAndroidOrders();
    if (!Array.isArray(allWebOrders)) allWebOrders = [];
    if (!Array.isArray(allAndroidOrders)) allAndroidOrders = [];
    
    let allOrders = [
      ...allWebOrders.map(o => ({ ...o, source: 'web' })),
      ...allAndroidOrders.map(o => ({ ...o, source: 'android' }))
    ];
    
    // Update last updated time
    if (lastUpdatedEl) {
      lastUpdatedEl.textContent = 'Updated: ' + new Date().toLocaleTimeString();
    }
    
    // Calculate pending orders for badge
    const pendingCount = allOrders.filter(o => o.status === 'pending').length;
    if (window.updateOnlineOrderBadge) {
      window.updateOnlineOrderBadge(pendingCount);
    }
    
    // Check for new orders and play sound notification
    checkForNewOrders(allOrders);
    
    if (source) {
      allOrders = allOrders.filter(o => o.source === source);
    }
    if (status) {
      allOrders = allOrders.filter(o => o.status === status);
    }
    
    onlineOrders = allOrders;
    renderOnlineOrdersTable(onlineOrders);
  } catch (error) {
    console.error('Error loading online orders:', error);
    const container = document.getElementById('online-orders-list-container');
    if (container) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon" style="color:var(--red);">⚠️</div>
          <div class="empty-state-title">Cloud Connection Error</div>
          <div class="empty-state-desc">Unable to establish connection with Firebase. Please verify your internet connection and cloud keys in settings.</div>
          <button class="btn btn-secondary mt-8" onclick="filterOnlineOrders()">🔄 Retry Sync</button>
        </div>`;
    }
  }
}

function renderOnlineOrdersTable(orders) {
  const el = document.getElementById('online-orders-list-container');
  if (!el) return;
  
  if (orders.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🌐</div>
        <div class="empty-state-title">No Online Orders</div>
        <div class="empty-state-desc">No active online orders match your filter criteria at this time.</div>
      </div>`;
    return;
  }
  
  el.innerHTML = `
    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Channel</th>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Phone</th>
              <th>Items</th>
              <th style="text-align:right;">Total</th>
              <th>Status</th>
              <th>Time</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${orders.map(o => {
              const channelBadge = o.source === 'web' 
                ? '<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(59,130,246,0.1);color:var(--blue);padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">🌐 Web</span>'
                : '<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(16,185,129,0.1);color:var(--green);padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">📱 App</span>';
              
              const isPaid = o.paymentStatus === 'paid' || o.payment_status === 'paid';
              return `
              <tr>
                <td>${channelBadge}</td>
                <td class="font-mono fw-700" style="color:var(--accent);font-size:13px;">#${o.id?.substring(0, 8).toUpperCase() || 'N/A'}</td>
                <td style="font-weight:700;">${o.customerName || 'Walk-in Guest'}</td>
                <td class="font-mono">${o.customerPhone || '—'}</td>
                <td><span class="badge badge-gray">${o.items?.length || 0} items</span></td>
                <td class="font-mono text-accent fw-700" style="text-align:right;font-size:14px;">${formatCurrency(o.totalAmount || o.total || 0)}</td>
                <td>${onlineOrderStatusBadge(o.status)}</td>
                <td style="color:var(--text-muted);font-size:12px;white-space:nowrap;">${formatFirebaseDate(o.createdAt)}</td>
                <td>
                  <div class="flex-row" style="gap:4px;">
                    <button class="btn btn-secondary btn-sm" onclick="viewOnlineOrderDetails('${o.id}', '${o.source}')">👁️ View</button>
                    ${o.status !== 'cancelled' && o.status !== 'delivered' ? `<button class="btn btn-danger btn-sm" onclick="updateOnlineOrderStatus('${o.id}', '${o.source}', 'cancelled')">Cancel</button>` : ''}
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function onlineOrderStatusBadge(status) {
  const badges = {
    pending: '<span class="status-badge pending">Pending</span>',
    confirmed: '<span class="status-badge preparing">Confirmed</span>',
    preparing: '<span class="status-badge preparing">Preparing</span>',
    ready: '<span class="status-badge ready">Ready</span>',
    delivered: '<span class="status-badge paid">Delivered</span>',
    cancelled: '<span class="status-badge cancelled">Cancelled</span>'
  };
  return badges[status] || '<span class="badge badge-gray">Unknown</span>';
}

function formatFirebaseDate(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-GB') + ' ' + date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function formatCurrency(amount) {
  return (APP.settings.currency || 'Rs.') + ' ' + (parseFloat(amount) || 0).toFixed(2);
}

async function viewOnlineOrderDetails(orderId, source) {
  try {
    const order = await window.api.getFirebaseOrder(orderId);
    if (!order) return;
    
    const itemRows = (order.items || []).map(i => {
      return `<tr>
        <td>
          <span style="font-weight:700;">${i.name || i.itemName || 'Unknown'}</span>
          ${i.size ? ` <span style="font-size:11px;color:var(--text-muted)">(${i.size})</span>` : ''}
        </td>
        <td style="text-align:center;font-weight:700;">${i.quantity || i.qty || 1}</td>
        <td class="font-mono" style="text-align:right;">${formatCurrency(i.price || 0)}</td>
        <td class="font-mono text-accent fw-700" style="text-align:right;">${formatCurrency((i.price || 0) * (i.quantity || i.qty || 1))}</td>
      </tr>`;
    }).join('');
    
    openModal(`${source === 'web' ? 'Website' : 'Android'} Order — #${orderId.substring(0, 8).toUpperCase()}`, `
      <div class="grid-3" style="margin-bottom:20px;gap:12px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;padding:16px;">
        <div>
          <span class="text-muted" style="font-size:11px;">CHANNEL</span><br>
          <span style="font-weight:700;font-size:14px;">${source === 'web' ? '🌐 Website' : '📱 Android App'}</span>
        </div>
        <div>
          <span class="text-muted" style="font-size:11px;">ORDER CLOUD ID</span><br>
          <span style="font-weight:700;font-size:14px;font-family:var(--font-mono);">${orderId.substring(0, 8).toUpperCase()}</span>
        </div>
        <div>
          <span class="text-muted" style="font-size:11px;">STATUS</span><br>
          ${onlineOrderStatusBadge(order.status)}
        </div>
        <div>
          <span class="text-muted" style="font-size:11px;">CUSTOMER NAME</span><br>
          <span style="font-weight:700;font-size:14px;">${order.customerName || 'Walk-in Guest'}</span>
        </div>
        <div>
          <span class="text-muted" style="font-size:11px;">PHONE</span><br>
          <span style="font-weight:700;font-size:14px;font-family:var(--font-mono);">${order.customerPhone || '—'}</span>
        </div>
        <div>
          <span class="text-muted" style="font-size:11px;">PAYMENT METHOD</span><br>
          <span class="badge badge-gray" style="font-size:11px;font-weight:700;text-transform:uppercase;">${order.paymentMethod || 'COD'}</span>
        </div>
        ${order.customerAddress ? `
        <div style="grid-column:1/-1;">
          <span class="text-muted" style="font-size:11px;">DELIVERY ADDRESS</span><br>
          <span style="font-weight:600;font-size:13px;color:var(--text-secondary);">${order.customerAddress}</span>
        </div>` : ''}
        ${order.deliveryInstructions ? `
        <div style="grid-column:1/-1;">
          <span class="text-muted" style="font-size:11px;">DELIVERY INSTRUCTIONS</span><br>
          <span style="font-weight:600;font-size:13px;color:var(--accent);">${order.deliveryInstructions}</span>
        </div>` : ''}
      </div>
      
      <div class="table-wrap" style="margin-bottom:20px;border:1px solid var(--border);border-radius:12px;overflow:hidden;">
        <table>
          <thead>
            <tr>
              <th>Item Name</th>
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
          <span class="font-mono" style="font-weight:600;">${formatCurrency(order.subtotal || order.totalAmount || order.total || 0)}</span>
        </div>
        ${order.deliveryFee ? `
        <div class="summary-row" style="margin-bottom:6px;">
          <span style="color:var(--text-muted);">Delivery Fee</span>
          <span class="font-mono" style="font-weight:600;color:var(--red);">${formatCurrency(order.deliveryFee)}</span>
        </div>` : ''}
        <div class="divider" style="margin:10px 0;"></div>
        <div class="summary-row" style="font-size:20px;font-weight:800;">
          <span>TOTAL AMOUNT</span>
          <span class="text-accent font-mono" style="font-size:22px;">${formatCurrency(order.totalAmount || order.total || 0)}</span>
        </div>
      </div>
      
      <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
        <div style="display:flex;gap:8px;width:100%;flex-wrap:wrap;">
          ${order.customerPhone ? `<button class="btn btn-success" onclick="sendWhatsAppForOnlineOrder('${orderId}')">📱 WhatsApp</button>` : ''}
          <button class="btn btn-primary" onclick="printOnlineOrderKitchenSlip('${orderId}', '${source}')">🖨️ Kitchen Slip</button>
          <button class="btn btn-secondary" onclick="printOrderSoftForm('${orderId}', '${source}', 'customer')">🖨️ Customer Copy</button>
          <button class="btn btn-secondary" onclick="printOrderSoftForm('${orderId}', '${source}', 'kitchen')">🖨️ Kitchen Copy</button>
          <button class="btn btn-secondary" onclick="printOrderSoftForm('${orderId}', '${source}', 'admin')">🖨️ Admin Copy</button>
          <div style="flex:1;"></div>
          <button class="btn btn-secondary" onclick="closeModal()">Close</button>
        </div>
      </div>
    `, 'modal-lg');
  } catch (error) {
    console.error('Error viewing order details:', error);
    toast('Error loading order details', 'error');
  }
}

async function printOnlineOrderKitchenSlip(orderId, source) {
  try {
    const order = await window.api.getFirebaseOrder(orderId);
    if (!order) return;
    
    // Build a temporary order object for the kitchen slip
    const tempOrder = {
      id: orderId,
      order_number: orderId.substring(0, 8).toUpperCase(),
      customer_name: order.customerName || 'Walk-in',
      customer_phone: order.customerPhone || '',
      customer_address: order.customerAddress || '',
      notes: order.deliveryInstructions || '',
      order_type: order.customerAddress ? 'delivery' : 'takeaway',
      items: (order.items || []).map(i => ({
        item_name: i.name || i.itemName || 'Unknown',
        size_name: i.size || '',
        quantity: i.quantity || i.qty || 1,
        unit_price: i.price || 0,
        total_price: (i.price || 0) * (i.quantity || i.qty || 1),
        extras: [],
        extras_price: 0,
        notes: ''
      }))
    };
    
    const html = buildKitchenSlip(tempOrder, tempOrder.items, APP.settings);
    await window.api.print(html);
    toast('Kitchen slip printed successfully', 'success');
  } catch (error) {
    console.error('Error printing KOT:', error);
    toast('Print Error: ' + error.message, 'error');
  }
}

async function printOrderSoftForm(orderId, source, copyType) {
  try {
    const order = await window.api.getFirebaseOrder(orderId);
    if (!order) return;
    
    const copyNames = {
      customer: 'CUSTOMER COPY',
      kitchen: 'KITCHEN COPY',
      admin: 'ADMIN COPY'
    };
    
    const itemRows = (order.items || []).map(i => {
      return `<tr>
        <td>${i.quantity || i.qty || 1}x ${i.name || i.itemName || 'Unknown'}${i.size ? ` (${i.size})` : ''}</td>
        <td style="text-align:right;">${formatCurrency((i.price || 0) * (i.quantity || i.qty || 1))}</td>
      </tr>`;
    }).join('');
    
    const html = `
      <div style="font-family: 'Courier New', monospace; max-width: 80mm; margin: 0 auto; padding: 10px;">
        <div style="text-align: center; margin-bottom: 10px;">
          <h2 style="margin: 0; font-size: 18px;">${APP.settings.restaurant_name || 'RESTAURANT'}</h2>
          <p style="margin: 5px 0; font-size: 12px;">${APP.settings.address || ''}</p>
          <p style="margin: 5px 0; font-size: 12px;">Tel: ${APP.settings.phone || ''}</p>
        </div>
        <div style="border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 10px 0; margin: 10px 0;">
          <p style="margin: 5px 0; font-size: 14px; font-weight: bold;">${copyNames[copyType] || 'ORDER COPY'}</p>
          <p style="margin: 5px 0; font-size: 12px;">Order #: ${orderId.substring(0, 8).toUpperCase()}</p>
          <p style="margin: 5px 0; font-size: 12px;">Date: ${new Date().toLocaleString()}</p>
          <p style="margin: 5px 0; font-size: 12px;">Customer: ${order.customerName || 'Walk-in'}</p>
          <p style="margin: 5px 0; font-size: 12px;">Phone: ${order.customerPhone || '—'}</p>
          ${order.customerAddress ? `<p style="margin: 5px 0; font-size: 12px;">Address: ${order.customerAddress}</p>` : ''}
        </div>
        <table style="width: 100%; margin: 10px 0; font-size: 12px;">
          <tbody>
            ${itemRows}
          </tbody>
        </table>
        <div style="border-top: 1px dashed #000; padding-top: 10px; margin-top: 10px;">
          <p style="margin: 5px 0; font-size: 14px; font-weight: bold;">TOTAL: ${formatCurrency(order.totalAmount || order.total || 0)}</p>
          <p style="margin: 5px 0; font-size: 12px;">Payment: ${order.paymentMethod || 'COD'}</p>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 11px;">
          <p>Thank you for your order!</p>
        </div>
      </div>
    `;
    
    await window.api.print(html);
    toast(`${copyNames[copyType]} printed successfully`, 'success');
  } catch (error) {
    console.error('Error printing soft form:', error);
    toast('Print Error: ' + error.message, 'error');
  }
}

async function updateOnlineOrderStatus(orderId, source, status) {
  try {
    await window.api.updateFirebaseOrderStatus({ orderId, status });
    
    // If delivered, mark local order as paid and closed too
    if (status === 'delivered') {
      try {
        const localOrder = await window.api.getOrderByFirebaseId(orderId);
        if (localOrder && localOrder.status !== 'closed') {
          await window.api.completePayment({
            order_id: localOrder.id,
            payment_method: 'Cash',
            amount_paid: localOrder.total,
            change_amount: 0
          });
        }
      } catch (err) {
        // ignore
      }
    }
    
    toast(`Status updated: ${status.toUpperCase()}`, 'success');
    await filterOnlineOrders();
  } catch (error) {
    console.error('Error updating status:', error);
    toast('Error updating status: ' + error.message, 'error');
  }
}

async function sendWhatsAppForOnlineOrder(orderId) {
  try {
    const order = await window.api.getFirebaseOrder(orderId);
    if (!order) return;
    const msg = `Hello ${order.customerName || ''}! Your order #${orderId.substring(0, 8).toUpperCase()} totals ${formatCurrency(order.totalAmount || order.total || 0)}. We are processing it now! Thank you for ordering with us.`;
    await window.api.openWhatsapp({ phone: order.customerPhone, message: msg });
  } catch (err) {
    toast('Error sending WhatsApp', 'error');
  }
}

async function refreshOnlineOrders() {
  toast('Syncing cloud database...', 'info');
  await filterOnlineOrders();
}

function startLiveUpdates() {
  if (isOnlineListenerActive) return;
  
  try {
    window.api.listenToOnlineOrders((orders) => {
      if (Array.isArray(orders)) {
        filterOnlineOrders();
      }
    });
    isOnlineListenerActive = true;
    updateRealTimeButtonState();
  } catch (err) {
    console.error('Error starting live listener:', err);
  }
}

function toggleRealTimeUpdates() {
  if (isOnlineListenerActive) {
    window.api.stopListeningToOnlineOrders();
    isOnlineListenerActive = false;
    toast('Live sync paused', 'warning');
  } else {
    startLiveUpdates();
    toast('Live sync started', 'success');
  }
  updateRealTimeButtonState();
}

function updateRealTimeButtonState() {
  const btn = document.getElementById('realtime-btn');
  if (btn) {
    if (isOnlineListenerActive) {
      btn.innerHTML = '🔴 Live Syncing';
      btn.className = 'btn btn-primary btn-sm';
      btn.style.animation = 'pulse-accent 2s infinite';
    } else {
      btn.innerHTML = '⚪ Sync Paused';
      btn.className = 'btn btn-secondary btn-sm';
      btn.style.animation = 'none';
    }
  }
}
