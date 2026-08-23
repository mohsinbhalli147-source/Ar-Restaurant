async function loadKDS() {
  const el = document.getElementById('page-kds');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">👨‍🍳 Kitchen Display System (KDS)</div>
        <div class="page-subtitle">Real-time order tracking and kitchen preparation queue</div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="loadKDS()">🔄 Refresh Queue</button>
    </div>
    
    <div class="kds-grid" id="kds-items" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:16px;">
      <div class="page-loading" style="grid-column:1/-1;">
        <div class="loading-spinner"></div>
        <span>Loading preparation queue...</span>
      </div>
    </div>`;

  try {
    const orders = await window.api.getOrders({ status: 'open' });
    const kdsItems = document.getElementById('kds-items');
    if (!kdsItems) return;
    
    // Show only open orders that still have items pending for the kitchen.
    // When every item is marked printed/ready, the card leaves the queue;
    // if new items are added later, the card comes back automatically.
    const activeOrders = orders.filter(o =>
      o.status === 'open' &&
      (o.items || []).some(item => !item.printed)
    );
    
    if (activeOrders.length === 0) {
      kdsItems.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;padding:60px 20px;">
          <div class="empty-state-icon" style="font-size:56px;">👨‍🍳</div>
          <div class="empty-state-title">Kitchen Queue is Clear!</div>
          <div class="empty-state-desc">No active orders require preparation at this moment.</div>
        </div>`;
      return;
    }

    kdsItems.innerHTML = activeOrders.map(o => {
      const timeDiff = Math.floor((new Date() - new Date(o.created_at)) / 60000);
      const isUrgent = timeDiff > 15;
      const sourceLabel = o.source === 'web' ? '🌐 Web' : o.source === 'android' ? '📱 App' : '🖥️ POS';
      
      return `
        <div class="kds-card card" style="display:flex;flex-direction:column;justify-content:space-between;border:1.5px solid ${isUrgent ? 'var(--red)' : 'var(--border)'};background:${isUrgent ? 'rgba(239,68,68,0.04)' : 'var(--bg-card)'};transition:all 0.2s;animation:scaleIn 0.2s ease;">
          <div>
            <div class="flex-between mb-8" style="padding-bottom:10px;border-bottom:1px solid var(--border-light);">
              <div>
                <div class="font-mono fw-700 text-accent" style="font-size:16px;">#${o.order_number}</div>
                <div style="font-size:11px;color:var(--text-muted);font-weight:600;margin-top:2px;">
                  ${orderTypeLabel(o.order_type)} · ${sourceLabel}
                </div>
              </div>
              <div style="font-family:var(--font-mono);font-weight:800;font-size:13px;padding:4px 8px;border-radius:6px;background:${isUrgent ? 'var(--red)' : 'var(--bg-secondary)'};color:${isUrgent ? 'white' : 'var(--text-primary)'};animation:${isUrgent ? 'pulse-accent 1.5s infinite' : 'none'};">
                ⏳ ${timeDiff}m
              </div>
            </div>
            
            <div class="kds-items" style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
              ${o.items.map(item => `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:4px 0;">
                  <div style="font-size:13px;">
                    <span style="font-weight:700;color:var(--text-primary);">${item.item_name}</span>
                    ${item.size_name ? `<span style="font-size:11px;color:var(--text-muted);margin-left:4px;">(${item.size_name})</span>` : ''}
                  </div>
                  <span class="badge badge-blue" style="font-family:var(--font-mono);font-size:11px;font-weight:800;">x${item.quantity}</span>
                </div>
                ${item.notes ? `<div style="font-size:11px;color:var(--accent);font-weight:600;padding-left:8px;border-left:2px solid var(--accent);margin-top:-4px;margin-bottom:4px;">Note: ${item.notes}</div>` : ''}
              `).join('')}
            </div>
          </div>
          
          <div>
            <div class="divider" style="margin:12px 0;"></div>
            <div class="flex-row" style="gap:6px;">
              <button class="btn btn-secondary btn-sm flex-1" onclick="printKOT(${o.id})">🖨️ KOT</button>
              <button class="btn btn-success btn-sm flex-1" onclick="completeKDSOrder(${o.id})">✅ Ready</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
    
  } catch (e) {
    console.error('KDS load error:', e);
  }
}

async function completeKDSOrder(orderId) {
  try {
    await window.api.markItemsPrinted(orderId);
    toast('Order marked as ready!', 'success');
    loadKDS();
  } catch (e) {
    toast('Error: ' + e.message, 'error');
  }
}

async function printKOT(orderId) {
  try {
    const order = await window.api.getOrder(orderId);
    const html = buildKitchenSlip(order, order.items, APP.settings);
    await window.api.print(html);
    toast('KOT Printed successfully', 'success');
  } catch (e) {
    toast('Print Error: ' + e.message, 'error');
  }
}
