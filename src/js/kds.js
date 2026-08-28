let kdsAutoRefreshInterval = null;

async function loadKDS() {
  const el = document.getElementById('page-kds');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">👨‍🍳 Kitchen Display System (KDS)</div>
        <div class="page-subtitle">Real-time order tracking and kitchen preparation queue</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <span class="badge badge-gray" id="kds-last-updated" style="font-size:11px;">Updating...</span>
        <button class="btn btn-secondary btn-sm" onclick="loadKDS()">🔄 Refresh</button>
      </div>
    </div>
    
    <div class="kds-grid" id="kds-items" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:16px;">
      <div class="page-loading" style="grid-column:1/-1;">
        <div class="loading-spinner"></div>
        <span>Loading preparation queue...</span>
      </div>
    </div>`;

  // Clear existing interval
  if (kdsAutoRefreshInterval) {
    clearInterval(kdsAutoRefreshInterval);
    kdsAutoRefreshInterval = null;
  }

  try {
    await refreshKDSContent();
    
    // Auto-refresh every 15 seconds for real-time updates (optimized for performance)
    kdsAutoRefreshInterval = setInterval(refreshKDSContent, 15000);
  } catch (e) {
    console.error('KDS load error:', e);
  }
}

async function refreshKDSContent() {
  const kdsItems = document.getElementById('kds-items');
  const lastUpdated = document.getElementById('kds-last-updated');
  if (!kdsItems) return;

  // Skip refresh if page is not visible
  if (APP.currentPage !== 'kds') return;

  try {
    const orders = await window.api.getOrders({ status: 'open' });
    
    // Show all open orders with their items
    const activeOrders = orders.filter(o => o.status === 'open');
    
    // Get completed orders (paid/closed) - only fetch if needed
    let completedOrders = [];
    if (activeOrders.length < 10) {
      const allOrders = await window.api.getOrders({});
      completedOrders = allOrders.filter(o => o.status === 'paid' || o.status === 'closed').slice(0, 5);
    }
    
    // Update last updated time
    if (lastUpdated) {
      lastUpdated.textContent = 'Updated: ' + new Date().toLocaleTimeString();
    }
    
    let html = '';
    
    // Active Orders Section
    html += `<div style="margin-bottom:24px;">
      <div style="font-size:14px;font-weight:700;margin-bottom:12px;color:var(--accent);">🔥 Active Orders (${activeOrders.length})</div>`;
    
    if (activeOrders.length === 0) {
      html += `
        <div class="empty-state" style="padding:40px 20px;background:var(--bg-secondary);border-radius:8px;">
          <div class="empty-state-icon" style="font-size:40px;">👨‍🍳</div>
          <div class="empty-state-title">Kitchen Queue is Clear!</div>
          <div class="empty-state-desc">No active orders require preparation at this moment.</div>
        </div>`;
    } else {
      html += `<div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:16px;">`;
      
      html += activeOrders.map(o => {
        const timeDiff = Math.floor((new Date() - new Date(o.created_at)) / 60000);
        const timeSeconds = Math.floor((new Date() - new Date(o.created_at)) / 1000) % 60;
        const isUrgent = timeDiff > 15;
        const sourceLabel = o.source === 'web' ? '🌐 Web' : o.source === 'android' ? '📱 App' : '🖥️ POS';
        
        const items = o.items || [];
        
        return `
          <div class="kds-card card" style="display:flex;flex-direction:column;justify-content:space-between;border:1.5px solid ${isUrgent ? 'var(--red)' : 'var(--border)'};background:${isUrgent ? 'rgba(239,68,68,0.04)' : 'var(--bg-card)'};transition:all 0.2s;animation:scaleIn 0.2s ease;">
            <div>
              <div class="flex-between mb-8" style="padding-bottom:10px;border-bottom:1px solid var(--border-light);">
                <div>
                  <div class="font-mono fw-700 text-accent" style="font-size:16px;">#${o.order_number}</div>
                  <div style="font-size:11px;color:var(--text-muted);font-weight:600;margin-top:2px;">
                    ${orderTypeLabel(o.order_type)} · ${sourceLabel}
                    ${o.table_name ? ` · 🪑 ${o.table_name}` : ''}
                  </div>
                </div>
                <div style="font-family:var(--font-mono);font-weight:800;font-size:13px;padding:4px 8px;border-radius:6px;background:${isUrgent ? 'var(--red)' : 'var(--bg-secondary)'};color:${isUrgent ? 'white' : 'var(--text-primary)'};animation:${isUrgent ? 'pulse-accent 1.5s infinite' : 'none'};">
                  ⏳ ${timeDiff}m ${timeSeconds}s
                </div>
              </div>
              
              <!-- Customer Info for Delivery -->
              ${o.order_type === 'delivery' && (o.customer_name || o.customer_address) ? `
              <div style="background:var(--bg-secondary);padding:8px;border-radius:6px;margin-bottom:12px;border:1px solid var(--border-light);">
                <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">🛵 Delivery Info</div>
                ${o.customer_name ? `<div style="font-size:12px;font-weight:600;">👤 ${o.customer_name}</div>` : ''}
                ${o.customer_phone ? `<div style="font-size:11px;color:var(--text-muted);">📞 ${o.customer_phone}</div>` : ''}
                ${o.customer_address ? `<div style="font-size:11px;color:var(--text-muted);margin-top:4px;">📍 ${o.customer_address}</div>` : ''}
                ${o.delivery_instructions ? `<div style="font-size:11px;color:var(--accent);margin-top:4px;">📝 ${o.delivery_instructions}</div>` : ''}
              </div>
              ` : ''}
              
              <!-- Order Notes -->
              ${o.notes ? `
              <div style="background:rgba(255,107,53,0.1);padding:8px;border-radius:6px;margin-bottom:12px;border:1px solid rgba(255,107,53,0.3);">
                <div style="font-size:11px;color:var(--accent);font-weight:700;">📝 Order Notes:</div>
                <div style="font-size:12px;color:var(--text-primary);">${o.notes}</div>
              </div>
              ` : ''}
              
              <div class="kds-items" style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
                ${items.length === 0 ? '<div style="color:var(--text-muted);font-size:13px;">No items in this order</div>' : ''}
                ${items.map((item, idx) => `
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:4px 0;opacity:${item.printed ? 0.5 : 1};text-decoration:${item.printed ? 'line-through' : 'none'};">
                    <div style="font-size:13px;flex:1;">
                      <span style="font-weight:700;color:${item.printed ? 'var(--text-muted)' : 'var(--text-primary)'};">${item.item_name || item.name || 'Item'}</span>
                      ${item.size_name ? `<span style="font-size:11px;color:var(--text-muted);margin-left:4px;">(${item.size_name})</span>` : ''}
                    </div>
                    <span class="badge badge-blue" style="font-family:var(--font-mono);font-size:11px;font-weight:800;">x${item.quantity}</span>
                    <button class="btn btn-secondary btn-sm" style="padding:2px 8px;font-size:12px;" onclick="toggleItemReady(${o.id}, ${idx})">
                      ${item.printed ? '↩️ Undo' : '✅'}
                    </button>
                  </div>
                  ${item.notes ? `<div style="font-size:11px;color:var(--accent);font-weight:600;padding-left:8px;border-left:2px solid var(--accent);margin-top:-4px;margin-bottom:4px;">Note: ${item.notes}</div>` : ''}
                `).join('')}
              </div>
            </div>
            
            <div>
              <div class="divider" style="margin:12px 0;"></div>
              <div class="flex-row" style="gap:6px;">
                <button class="btn btn-secondary btn-sm flex-1" onclick="printKOT(${o.id})">🖨️ KOT</button>
                <button class="btn btn-success btn-sm flex-1" onclick="completeKDSOrder(${o.id})">✅ All Ready</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
      
      html += `</div>`;
    }
    
    html += `</div>`;
    
    // Completed Orders Section
    if (completedOrders.length > 0) {
      html += `<div style="margin-top:24px;">
        <div style="font-size:14px;font-weight:700;margin-bottom:12px;color:var(--green);">✅ Recently Completed (${completedOrders.length})</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:16px;">`;
      
      html += completedOrders.map(o => {
        const timeDiff = Math.floor((new Date() - new Date(o.created_at)) / 60000);
        const sourceLabel = o.source === 'web' ? '🌐 Web' : o.source === 'android' ? '📱 App' : '🖥️ POS';
        
        return `
          <div class="kds-card card" style="padding:16px;background:var(--bg-secondary);border:1px solid var(--border);opacity:0.7;">
            <div class="flex-between mb-8">
              <div>
                <div class="font-mono fw-700" style="font-size:14px;color:var(--green);">#${o.order_number}</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                  ${orderTypeLabel(o.order_type)} · ${sourceLabel}
                </div>
              </div>
              <span class="badge badge-green">✅ Done</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);">
              ${(o.items || []).map(i => `${i.item_name || i.name} x${i.quantity}`).join(', ')}
            </div>
          </div>
        `;
      }).join('');
      
      html += `</div></div>`;
    }
    
    kdsItems.innerHTML = html;
    
  } catch (e) {
    console.error('KDS refresh error:', e);
  }
}

async function toggleItemReady(orderId, itemIndex) {
  try {
    const order = await window.api.getOrder(orderId);
    if (!order || !order.items) return;
    
    const item = order.items[itemIndex];
    if (!item) return;
    
    // Toggle printed status
    item.printed = !item.printed;
    
    // Update order
    await window.api.updateOrderItemQty({ id: item.id, quantity: item.quantity });
    
    toast(item.printed ? 'Item marked as ready' : 'Item unmarked', 'success');
    loadKDS();
  } catch (e) {
    toast('Error: ' + e.message, 'error');
  }
}

async function completeKDSOrder(orderId) {
  try {
    console.log('completeKDSOrder called with orderId:', orderId);
    
    // Mark all items as printed
    await window.api.markItemsPrinted(orderId);
    console.log('Items marked as printed');
    
    // Get the order
    const order = await window.api.getOrder(orderId);
    console.log('Order fetched:', order);
    
    // Use completePayment to mark order as paid (this handler already exists)
    // This will move the order to completed section
    if (order && order.total) {
      await window.api.completePayment({ 
        order_id: orderId, 
        payment_method: 'cash',
        amount_paid: order.total
      });
      console.log('Order marked as paid via completePayment');
    }
    
    toast('Order completed and moved to done section!', 'success');
    loadKDS();
  } catch (e) {
    console.error('Error in completeKDSOrder:', e);
    toast('Error: ' + e.message, 'error');
  }
}

async function printKOT(orderId) {
  try {
    console.log('printKOT called with orderId:', orderId);
    const order = await window.api.getOrder(orderId);
    console.log('Order fetched for print:', order);
    
    if (!order || !order.items) {
      toast('Order not found or has no items', 'error');
      return;
    }
    
    // Get unprinted items
    const unprintedItems = order.items.filter(item => !item.printed);
    const itemsToPrint = unprintedItems.length > 0 ? unprintedItems : order.items;
    
    const html = buildKitchenSlip(order, itemsToPrint, APP.settings);
    console.log('Kitchen slip HTML generated, length:', html.length);
    
    await window.api.print(html);
    console.log('Print command sent');
    
    // Mark items as printed
    await window.api.markItemsPrinted(orderId);
    toast('KOT Printed successfully', 'success');
    loadKDS();
  } catch (e) {
    console.error('Print error:', e);
    toast('Print Error: ' + e.message, 'error');
  }
}
