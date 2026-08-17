async function loadDelivery() {
  const el = document.getElementById('page-delivery');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">🛵 Delivery Management</div>
        <div class="page-subtitle">Track active delivery orders, assign riders, and monitor statuses</div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="loadDelivery()">🔄 Refresh</button>
    </div>
    
    <div id="delivery-list-container">
      <div class="page-loading">
        <div class="loading-spinner"></div>
        <span>Loading delivery orders...</span>
      </div>
    </div>
  `;
  
  await refreshDeliveries();
}

async function refreshDeliveries() {
  const deliveries = await window.api.getDeliveries();
  const el = document.getElementById('delivery-list-container');
  if (!el) return;
  
  // Also get open delivery orders that might not have a delivery record
  const allOrders = await window.api.getOrders({ status: 'open', type: 'delivery' });
  
  // Create a map of delivery records
  const deliveryMap = {};
  deliveries.forEach(d => { deliveryMap[d.order_id] = d; });
  
  if (allOrders.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" style="font-size:56px;">🛵</div>
        <div class="empty-state-title">No Active Deliveries</div>
        <div class="empty-state-desc">There are no open delivery orders right now. Create a new delivery order in POS.</div>
        <button class="btn btn-primary btn-sm mt-8" onclick="navigate('pos')">🛒 New Order</button>
      </div>`;
    return;
  }
  
  el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(360px, 1fr));gap:16px;">
    ${allOrders.map(order => {
      const del = deliveryMap[order.id] || {};
      const status = del.status || 'preparing';
      const steps = ['preparing', 'out_for_delivery', 'delivered'];
      const currentStep = steps.indexOf(status);
      
      const statusLabels = { preparing: 'Preparing 🍳', out_for_delivery: 'Out for Delivery 🛵', delivered: 'Delivered ✅' };
      const statusColors = { preparing: 'var(--yellow)', out_for_delivery: 'var(--accent)', delivered: 'var(--green)' };
      
      return `
      <div class="delivery-card card" style="display:flex;flex-direction:column;justify-content:space-between;border:1px solid var(--border);transition:all 0.2s;">
        <div>
          <div class="flex-between mb-8">
            <span class="font-mono fw-700" style="color:var(--accent);font-size:16px;">#${order.order_number}</span>
            <span class="font-mono text-accent fw-800" style="font-size:16px;">${currency(order.total)}</span>
          </div>
          
          <div style="background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:16px;">
            <div style="font-weight:700;font-size:14px;color:var(--text-primary);">${order.customer_name || 'Walk-in Guest'}</div>
            ${order.customer_phone ? `<div style="font-size:12px;color:var(--text-muted);font-family:var(--font-mono);margin-top:2px;">📞 ${order.customer_phone}</div>` : ''}
            <div style="font-size:12px;color:var(--text-secondary);margin-top:6px;line-height:1.4;">📍 ${order.customer_address || 'No address provided'}</div>
          </div>
        </div>
        
        <!-- Delivery Steps -->
        <div style="display:flex;margin:8px 0 20px 0;position:relative;">
          ${steps.map((step, i) => {
            const isDone = i < currentStep;
            const isActive = i === currentStep;
            return `
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;position:relative;">
              ${i > 0 ? `<div style="position:absolute;top:11px;left:-50%;width:100%;height:2.5px;background:${isDone ? 'var(--green)' : 'var(--border)'};z-index:0;"></div>` : ''}
              <div style="width:24px;height:24px;border-radius:50%;border:2px solid ${isActive ? statusColors[step] : isDone ? 'var(--green)' : 'var(--border)'};background:${isActive ? statusColors[step] : isDone ? 'var(--green)' : 'var(--bg-tertiary)'};z-index:1;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:bold;color:${isActive || isDone ? 'white' : 'var(--text-muted)'};">
                ${isDone ? '✓' : i + 1}
              </div>
              <div style="font-size:10px;color:var(--text-muted);margin-top:4px;text-align:center;font-weight:600;">${statusLabels[step].split(' ')[0]}</div>
            </div>`;
          }).join('')}
        </div>
        
        <div class="divider" style="margin:12px 0;"></div>
        
        <div style="display:flex;gap:8px;flex-direction:column;">
          <div class="form-group">
            <label style="font-size:11px;">Rider Name / ID</label>
            <input class="form-control" placeholder="Assign rider..." value="${del.rider_name || ''}" id="rider-${order.id}" style="font-size:12px;padding:8px 12px;">
          </div>
          <div class="flex-row" style="gap:6px;margin-top:4px;">
            <button class="btn btn-secondary btn-sm flex-1" onclick="setDeliveryStatus(${order.id}, 'preparing')" ${status === 'preparing' ? 'style="border-color:var(--yellow);color:var(--yellow);background:rgba(245,158,11,0.05);"' : ''}>🍳 Prep</button>
            <button class="btn btn-secondary btn-sm flex-1" onclick="setDeliveryStatus(${order.id}, 'out_for_delivery')" ${status === 'out_for_delivery' ? 'style="border-color:var(--accent);color:var(--accent);background:rgba(255,107,53,0.05);"' : ''}>🛵 Out</button>
            <button class="btn btn-success btn-sm flex-1" onclick="setDeliveryStatus(${order.id}, 'delivered')">✅ Delivered</button>
          </div>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

async function setDeliveryStatus(orderId, status) {
  const riderInput = document.getElementById(`rider-${orderId}`);
  const riderName = riderInput?.value?.trim() || '';
  await window.api.updateDeliveryStatus({ order_id: orderId, status, rider_name: riderName });
  toast(`Delivery status updated successfully`, 'success');
  refreshDeliveries();
}
