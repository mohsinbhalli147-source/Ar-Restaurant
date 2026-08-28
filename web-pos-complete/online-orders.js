// Online Orders Management (Website + Android)
let onlineOrders = [];
let isOnlineListenerActive = false;
let lastKnownPendingCount = 0;

// Sound notification system
function playOrderNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    const notes = [523.25, 659.25, 783.99];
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
    
    setTimeout(() => { try { ctx.close(); } catch(e){} }, 1000);
  } catch (err) {
    console.warn('Sound notification error:', err);
  }
}

function checkForNewOrders(freshOrders) {
  const newPendingCount = freshOrders.filter(o => o.status === 'pending').length;
  if (newPendingCount > lastKnownPendingCount) {
    const diff = newPendingCount - lastKnownPendingCount;
    playOrderNotificationSound();
    alert(`🔔 ${diff} new online order${diff > 1 ? 's' : ''} received!`);
  }
  lastKnownPendingCount = newPendingCount;
}

async function initOnlineOrders() {
  try {
    const container = document.getElementById('page-online-orders');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Online Orders</div>
        <div class="page-subtitle">Website and Android app orders</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="flex-row">
            <select class="form-control" id="online-order-filter-source" onchange="filterOnlineOrders()" style="width: 150px;">
              <option value="">All Channels</option>
              <option value="web">🌐 Website</option>
              <option value="android">📱 App</option>
            </select>
            <select class="form-control" id="online-order-filter-status" onchange="filterOnlineOrders()" style="width: 150px;">
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="preparing">Preparing</option>
              <option value="ready">Ready</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div class="flex-row">
            <button class="btn btn-secondary" onclick="refreshOnlineOrders()">🔄 Refresh</button>
            <button class="btn btn-primary" onclick="toggleRealTimeUpdates()" id="realtime-btn">🔴 Live Sync</button>
          </div>
        </div>

        <div id="online-orders-list">
          <div class="loading">Loading online orders...</div>
        </div>
      </div>
    `;

    await filterOnlineOrders();
    if (!isOnlineListenerActive) {
      setTimeout(() => startLiveUpdates(), 500);
    }
  } catch (error) {
    console.error('Error initializing online orders:', error);
  }
}

async function filterOnlineOrders() {
  const status = document.getElementById('online-order-filter-status')?.value;
  const source = document.getElementById('online-order-filter-source')?.value;

  try {
    // Get web orders
    const webOrdersSnapshot = await get(ref(db, 'web_orders'));
    const webOrdersData = webOrdersSnapshot.val();
    const webOrders = webOrdersData ? Object.entries(webOrdersData).map(([id, v]) => ({ id, ...v, source: 'web' })) : [];

    // Get android orders
    const androidOrdersSnapshot = await get(ref(db, 'android_orders'));
    const androidOrdersData = androidOrdersSnapshot.val();
    const androidOrders = androidOrdersData ? Object.entries(androidOrdersData).map(([id, v]) => ({ id, ...v, source: 'android' })) : [];

    // Combine all orders
    let allOrders = [...webOrders, ...androidOrders];
    allOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // Apply filters
    if (status) {
      allOrders = allOrders.filter(o => o.status === status);
    }
    if (source) {
      allOrders = allOrders.filter(o => o.source === source);
    }

    onlineOrders = allOrders;
    renderOnlineOrders(allOrders);
    checkForNewOrders(allOrders);
  } catch (error) {
    console.error('Error filtering online orders:', error);
    document.getElementById('online-orders-list').innerHTML = `<div class="error">Error loading orders: ${error.message}</div>`;
  }
}

function renderOnlineOrders(orders) {
  const container = document.getElementById('online-orders-list');
  if (!container) return;

  if (orders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🌐</div>
        <div class="empty-state-title">No online orders found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="grid-2">
      ${orders.map(order => `
        <div class="card" style="margin-bottom: 0; border-left: 4px solid ${getStatusColor(order.status)};">
          <div class="flex-between" style="margin-bottom: 12px;">
            <div>
              <strong>${order.source === 'web' ? '🌐 Website' : '📱 App'} Order</strong>
              <div style="font-size: 12px; color: var(--text-secondary);">${formatTime(order.created_at)}</div>
            </div>
            <span class="badge ${getStatusBadge(order.status)}">${order.status || 'pending'}</span>
          </div>
          
          <div style="margin-bottom: 12px;">
            <strong>Customer:</strong> ${order.customer_name || 'N/A'}<br>
            <strong>Phone:</strong> ${order.customer_phone || 'N/A'}<br>
            ${order.customer_address ? `<strong>Address:</strong> ${order.customer_address}<br>` : ''}
          </div>

          <div style="margin-bottom: 12px;">
            <strong>Items:</strong>
            ${(order.items || []).map(item => `
              <div style="font-size: 13px; margin-top: 4px;">
                ${item.item_name} × ${item.quantity} - Rs. ${(item.unit_price * item.quantity).toFixed(2)}
              </div>
            `).join('')}
          </div>

          <div class="flex-between" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border);">
            <strong>Total: Rs. ${parseFloat(order.total || 0).toFixed(2)}</strong>
            <div class="flex-row">
              ${getStatusActions(order)}
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function getStatusColor(status) {
  switch(status) {
    case 'pending': return 'var(--yellow)';
    case 'confirmed': return 'var(--blue)';
    case 'preparing': return 'var(--purple)';
    case 'ready': return 'var(--green)';
    case 'delivered': return 'var(--green)';
    case 'cancelled': return 'var(--red)';
    default: return 'var(--border)';
  }
}

function getStatusBadge(status) {
  switch(status) {
    case 'pending': return 'badge-yellow';
    case 'confirmed': return 'badge-blue';
    case 'preparing': return 'badge-purple';
    case 'ready': return 'badge-green';
    case 'delivered': return 'badge-green';
    case 'cancelled': return 'badge-red';
    default: return 'badge-gray';
  }
}

function getStatusActions(order) {
  const actions = [];
  
  if (order.status === 'pending') {
    actions.push(`<button class="btn btn-primary btn-sm" onclick="updateOrderStatus('${order.id}', '${order.source}', 'confirmed')">Confirm</button>`);
    actions.push(`<button class="btn btn-danger btn-sm" onclick="updateOrderStatus('${order.id}', '${order.source}', 'cancelled')">Cancel</button>`);
  } else if (order.status === 'confirmed') {
    actions.push(`<button class="btn btn-primary btn-sm" onclick="updateOrderStatus('${order.id}', '${order.source}', 'preparing')">Start Preparing</button>`);
    actions.push(`<button class="btn btn-danger btn-sm" onclick="updateOrderStatus('${order.id}', '${order.source}', 'cancelled')">Cancel</button>`);
  } else if (order.status === 'preparing') {
    actions.push(`<button class="btn btn-primary btn-sm" onclick="updateOrderStatus('${order.id}', '${order.source}', 'ready')">Mark Ready</button>`);
  } else if (order.status === 'ready') {
    actions.push(`<button class="btn btn-success btn-sm" onclick="updateOrderStatus('${order.id}', '${order.source}', 'delivered')">Delivered</button>`);
  }

  return actions.join('');
}

function formatTime(dateStr) {
  if (!dateStr) return 'N/A';
  const date = new Date(dateStr);
  return date.toLocaleString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    hour: '2-digit', 
    minute: '2-digit' 
  });
}

window.updateOrderStatus = async function(orderId, source, newStatus) {
  try {
    const collection = source === 'web' ? 'web_orders' : 'android_orders';
    await update(ref(db, `${collection}/${orderId}`), {
      status: newStatus,
      updated_at: new Date().toISOString()
    });
    
    refreshOnlineOrders();
  } catch (error) {
    console.error('Error updating order status:', error);
    alert('Error updating order status');
  }
};

window.refreshOnlineOrders = function() {
  filterOnlineOrders();
};

window.toggleRealTimeUpdates = function() {
  const btn = document.getElementById('realtime-btn');
  
  if (isOnlineListenerActive) {
    isOnlineListenerActive = false;
    btn.textContent = '🔴 Live Sync';
    btn.classList.remove('btn-success');
    btn.classList.add('btn-primary');
  } else {
    startLiveUpdates();
    btn.textContent = '🟢 Sync Active';
    btn.classList.remove('btn-primary');
    btn.classList.add('btn-success');
  }
};

function startLiveUpdates() {
  if (isOnlineListenerActive) return;
  
  isOnlineListenerActive = true;
  
  // Listen to web orders
  const webOrdersRef = ref(db, 'web_orders');
  onValue(webOrdersRef, (snapshot) => {
    filterOnlineOrders();
  });
  
  // Listen to android orders
  const androidOrdersRef = ref(db, 'android_orders');
  onValue(androidOrdersRef, (snapshot) => {
    filterOnlineOrders();
  });
}

// Export
window.initOnlineOrders = initOnlineOrders;
