// Delivery Management
async function initDelivery() {
  try {
    const container = document.getElementById('page-delivery');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Delivery Management</div>
        <div class="page-subtitle">Track active delivery orders and assign riders</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <select class="form-control" id="delivery-filter" onchange="filterDelivery()" style="width: 150px;">
            <option value="all">All Status</option>
            <option value="preparing">Preparing</option>
            <option value="out_for_delivery">Out for Delivery</option>
            <option value="delivered">Delivered</option>
          </select>
          <button class="btn btn-secondary" onclick="refreshDelivery()">🔄 Refresh</button>
        </div>

        <div id="delivery-list">
          <div class="loading">Loading delivery orders...</div>
        </div>
      </div>
    `;

    await filterDelivery();
  } catch (error) {
    console.error('Error initializing delivery:', error);
  }
}

let allDeliveries = [];

async function filterDelivery() {
  const filter = document.getElementById('delivery-filter')?.value || 'all';

  try {
    // Get delivery orders from POS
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

    // Combine all delivery orders
    let allOrders = [...posOrders, ...webOrders, ...androidOrders];
    allOrders = allOrders.filter(o => o.order_type === 'delivery');

    // Apply status filter
    if (filter !== 'all') {
      allOrders = allOrders.filter(o => o.delivery_status === filter);
    }

    // Sort by time (newest first)
    allOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    renderDelivery(allOrders);
  } catch (error) {
    console.error('Error filtering delivery orders:', error);
    document.getElementById('delivery-list').innerHTML = `<div class="error">Error loading delivery orders: ${error.message}</div>`;
  }
}

function renderDelivery(orders) {
  const container = document.getElementById('delivery-list');
  if (!container) return;

  if (orders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🛵</div>
        <div class="empty-state-title">No delivery orders found</div>
      </div>
    `;
    return;
  }

  const steps = ['preparing', 'out_for_delivery', 'delivered'];
  const statusLabels = { preparing: 'Preparing 🍳', out_for_delivery: 'Out for Delivery 🛵', delivered: 'Delivered ✅' };

  container.innerHTML = `
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 20px;">
      ${orders.map(order => {
        const status = order.delivery_status || 'preparing';
        const currentStep = steps.indexOf(status);
        const sourceLabel = order.source === 'web' ? '🌐 Web' : order.source === 'android' ? '📱 App' : '🖥️ POS';

        return `
          <div class="card" style="margin-bottom: 0;">
            <div style="padding: 16px;">
              <div class="flex-between" style="margin-bottom: 12px;">
                <div>
                  <div style="font-family: var(--font-mono); font-weight: 800; font-size: 16px; color: var(--accent);">
                    #${order.id?.substring(0, 8)}
                  </div>
                  <div style="font-size: 12px; color: var(--text-secondary);">${sourceLabel}</div>
                </div>
                <div style="font-weight: 800; font-size: 18px; color: var(--accent);">
                  Rs. ${parseFloat(order.total || 0).toFixed(2)}
                </div>
              </div>

              <div style="background: var(--bg-tertiary); padding: 12px; border-radius: 8px; margin-bottom: 16px;">
                <div style="font-weight: 700; font-size: 14px;">${order.customer_name || 'Guest'}</div>
                ${order.customer_phone ? `<div style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">📞 ${order.customer_phone}</div>` : ''}
                <div style="font-size: 12px; color: var(--text-secondary); margin-top: 6px;">📍 ${order.customer_address || 'No address'}</div>
              </div>

              <!-- Delivery Steps -->
              <div style="display: flex; margin: 12px 0 20px 0; position: relative;">
                ${steps.map((step, i) => {
                  const isDone = i < currentStep;
                  const isActive = i === currentStep;
                  return `
                    <div style="flex: 1; display: flex; flex-direction: column; align-items: center; position: relative;">
                      ${i > 0 ? `<div style="position: absolute; top: 11px; left: -50%; width: 100%; height: 2px; background: ${isDone ? 'var(--green)' : 'var(--border)'}; z-index: 0;"></div>` : ''}
                      <div style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${isActive ? 'var(--accent)' : isDone ? 'var(--green)' : 'var(--border)'}; background: ${isActive ? 'var(--accent)' : isDone ? 'var(--green)' : 'var(--bg-tertiary)'}; z-index: 1; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: bold; color: ${isActive || isDone ? 'white' : 'var(--text-muted)'};">
                        ${isDone ? '✓' : i + 1}
                      </div>
                      <div style="font-size: 10px; color: var(--text-secondary); margin-top: 4px; text-align: center; font-weight: 600;">${statusLabels[step].split(' ')[0]}</div>
                    </div>`;
                }).join('')}
              </div>

              <div class="form-group" style="margin-bottom: 16px;">
                <label style="font-size: 12px;">Rider Name</label>
                <input type="text" class="form-control" id="rider-${order.id}" value="${order.rider_name || ''}" placeholder="Assign rider..." style="font-size: 13px;">
              </div>

              <div class="flex-row" style="gap: 8px;">
                <button class="btn btn-secondary" style="flex: 1;" onclick="setDeliveryStatus('${order.id}', '${order.source}', 'preparing')" ${status === 'preparing' ? 'style="border-color: var(--yellow); color: var(--yellow);"' : ''}>🍳 Prep</button>
                <button class="btn btn-secondary" style="flex: 1;" onclick="setDeliveryStatus('${order.id}', '${order.source}', 'out_for_delivery')" ${status === 'out_for_delivery' ? 'style="border-color: var(--accent); color: var(--accent);"' : ''}>🛵 Out</button>
                <button class="btn btn-success" style="flex: 1;" onclick="setDeliveryStatus('${order.id}', '${order.source}', 'delivered')">✓ Done</button>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

window.setDeliveryStatus = async function(orderId, source, newStatus) {
  try {
    let collection;
    if (source === 'pos') {
      collection = 'pos_orders';
    } else if (source === 'web') {
      collection = 'web_orders';
    } else {
      collection = 'android_orders';
    }

    const riderName = document.getElementById(`rider-${orderId}`)?.value || '';

    await update(ref(db, `${collection}/${orderId}`), {
      delivery_status: newStatus,
      rider_name: riderName,
      updated_at: new Date().toISOString()
    });

    // If delivered, also mark as paid and closed
    if (newStatus === 'delivered') {
      await update(ref(db, `${collection}/${orderId}`), {
        status: 'closed',
        payment_status: 'paid',
        closed_at: new Date().toISOString()
      });
    }

    refreshDelivery();
  } catch (error) {
    console.error('Error updating delivery status:', error);
    alert('Error updating delivery status');
  }
};

window.refreshDelivery = function() {
  filterDelivery();
};

// Export
window.initDelivery = initDelivery;
