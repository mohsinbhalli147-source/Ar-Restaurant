// Kitchen Display System (KDS)
async function initKDS() {
  try {
    const container = document.getElementById('page-kds');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Kitchen Display System</div>
        <div class="page-subtitle">Real-time order tracking and kitchen preparation queue</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="flex-row">
            <select class="form-control" id="kds-filter" onchange="filterKDS()" style="width: 150px;">
              <option value="all">All Orders</option>
              <option value="pending">Pending</option>
              <option value="preparing">Preparing</option>
              <option value="ready">Ready</option>
            </select>
          </div>
          <button class="btn btn-secondary" onclick="refreshKDS()">🔄 Refresh</button>
        </div>

        <div id="kds-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px;">
          <div class="loading">Loading kitchen queue...</div>
        </div>
      </div>
    `;

    await filterKDS();
    startKDSLiveUpdates();
  } catch (error) {
    console.error('Error initializing KDS:', error);
  }
}

async function filterKDS() {
  const filter = document.getElementById('kds-filter')?.value || 'all';

  try {
    // Get POS orders
    const posOrdersSnapshot = await get(ref(db, 'pos_orders'));
    const posOrdersData = posOrdersSnapshot.val();
    const posOrders = posOrdersData ? Object.entries(posOrdersData).map(([id, v]) => ({ id, ...v, source: 'pos' })) : [];

    // Get web orders
    const webOrdersSnapshot = await get(ref(db, 'web_orders'));
    const webOrdersData = webOrdersSnapshot.val();
    const webOrders = webOrdersData ? Object.entries(webOrdersData).map(([id, v]) => ({ id, ...v, source: 'web' })) : [];

    // Get android orders
    const androidOrdersSnapshot = await get(ref(db, 'android_orders'));
    const androidOrdersData = androidOrdersSnapshot.val();
    const androidOrders = androidOrdersData ? Object.entries(androidOrdersData).map(([id, v]) => ({ id, ...v, source: 'android' })) : [];

    // Combine all orders
    let allOrders = [...posOrders, ...webOrders, ...androidOrders];
    
    // Filter for kitchen-relevant orders
    allOrders = allOrders.filter(o => 
      o.status === 'open' || o.status === 'pending' || o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready'
    );

    // Apply status filter
    if (filter !== 'all') {
      allOrders = allOrders.filter(o => o.status === filter);
    }

    // Sort by time (oldest first for kitchen priority)
    allOrders.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    renderKDS(allOrders);
  } catch (error) {
    console.error('Error filtering KDS orders:', error);
    document.getElementById('kds-grid').innerHTML = `<div class="error">Error loading kitchen queue: ${error.message}</div>`;
  }
}

function renderKDS(orders) {
  const container = document.getElementById('kds-grid');
  if (!container) return;

  if (orders.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1/-1;">
        <div class="empty-state-icon">👨‍🍳</div>
        <div class="empty-state-title">Kitchen Queue is Clear!</div>
        <div class="empty-state-desc">No active orders require preparation</div>
      </div>
    `;
    return;
  }

  container.innerHTML = orders.map(order => {
    const timeDiff = Math.floor((new Date() - new Date(order.created_at)) / 60000);
    const isUrgent = timeDiff > 15;
    const sourceLabel = order.source === 'web' ? '🌐 Web' : order.source === 'android' ? '📱 App' : '🖥️ POS';
    const orderTypeLabel = order.order_type === 'dine_in' ? 'Dine In' : order.order_type === 'takeaway' ? 'Takeaway' : 'Delivery';

    return `
      <div class="card" style="margin-bottom: 0; border: 2px solid ${isUrgent ? 'var(--red)' : 'var(--border)'}; background: ${isUrgent ? 'rgba(239,68,68,0.04)' : 'var(--bg-card)'};">
        <div style="padding: 16px;">
          <div class="flex-between" style="margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--border);">
            <div>
              <div style="font-family: var(--font-mono); font-weight: 800; font-size: 18px; color: var(--accent);">
                #${order.id?.substring(0, 8)}
              </div>
              <div style="font-size: 12px; color: var(--text-secondary); font-weight: 600; margin-top: 4px;">
                ${orderTypeLabel} · ${sourceLabel}
              </div>
            </div>
            <div style="font-family: var(--font-mono); font-weight: 800; font-size: 14px; padding: 6px 10px; border-radius: 8px; background: ${isUrgent ? 'var(--red)' : 'var(--bg-secondary)'}; color: ${isUrgent ? 'white' : 'var(--text-primary)'};">
              ⏳ ${timeDiff}m
            </div>
          </div>

          <div style="margin-bottom: 16px;">
            ${(order.items || []).map(item => `
              <div style="display: flex; justify-content: space-between; align-items: flex-start; padding: 8px 0; border-bottom: 1px solid var(--border-light);">
                <div style="flex: 1;">
                  <div style="font-weight: 700; font-size: 14px;">${item.item_name}</div>
                  ${item.notes ? `<div style="font-size: 12px; color: var(--accent); font-weight: 600; margin-top: 4px;">Note: ${item.notes}</div>` : ''}
                </div>
                <span style="background: var(--accent-glow); color: var(--accent); padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 14px;">
                  ×${item.quantity}
                </span>
              </div>
            `).join('')}
          </div>

          <div class="flex-row" style="gap: 8px;">
            ${order.status === 'open' || order.status === 'pending' || order.status === 'confirmed' ? `
              <button class="btn btn-primary" style="flex: 1;" onclick="updateKDSOrder('${order.id}', '${order.source}', 'preparing')">Start Preparing</button>
            ` : ''}
            ${order.status === 'preparing' ? `
              <button class="btn btn-success" style="flex: 1;" onclick="updateKDSOrder('${order.id}', '${order.source}', 'ready')">Mark Ready</button>
            ` : ''}
            ${order.status === 'ready' ? `
              <button class="btn btn-secondary" style="flex: 1;" disabled>✓ Ready</button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.updateKDSOrder = async function(orderId, source, newStatus) {
  try {
    let collection;
    if (source === 'pos') {
      collection = 'pos_orders';
    } else if (source === 'web') {
      collection = 'web_orders';
    } else {
      collection = 'android_orders';
    }

    await update(ref(db, `${collection}/${orderId}`), {
      status: newStatus,
      updated_at: new Date().toISOString()
    });

    refreshKDS();
  } catch (error) {
    console.error('Error updating KDS order:', error);
    alert('Error updating order status');
  }
};

window.refreshKDS = function() {
  filterKDS();
};

function startKDSLiveUpdates() {
  // Listen to POS orders
  const posOrdersRef = ref(db, 'pos_orders');
  onValue(posOrdersRef, () => {
    filterKDS();
  });

  // Listen to web orders
  const webOrdersRef = ref(db, 'web_orders');
  onValue(webOrdersRef, () => {
    filterKDS();
  });

  // Listen to android orders
  const androidOrdersRef = ref(db, 'android_orders');
  onValue(androidOrdersRef, () => {
    filterKDS();
  });
}

// Export
window.initKDS = initKDS;
