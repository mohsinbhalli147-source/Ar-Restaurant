// Orders Management
async function initOrders() {
  try {
    const ordersContainer = document.getElementById('page-orders');
    if (!ordersContainer) return;

    ordersContainer.innerHTML = `
      <div class="page-header">
        <div class="page-title">Orders Management</div>
        <div class="page-subtitle">View and manage all orders</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="flex-row">
            <select class="form-control" id="order-filter" onchange="filterOrders()" style="width: 150px;">
              <option value="all">All Orders</option>
              <option value="open">Open</option>
              <option value="paid">Paid</option>
              <option value="closed">Closed</option>
            </select>
            <input type="text" class="form-control" id="order-search" placeholder="Search orders..." 
                   oninput="searchOrders(this.value)" style="width: 200px;">
          </div>
          <button class="btn btn-primary" onclick="refreshOrders()">🔄 Refresh</button>
        </div>

        <div id="orders-list">
          <div class="loading">Loading orders...</div>
        </div>
      </div>
    `;

    loadOrders();
  } catch (error) {
    console.error('Error initializing orders:', error);
  }
}

let allOrders = [];

async function loadOrders() {
  try {
    const ordersSnapshot = await get(ref(db, 'pos_orders'));
    const ordersData = ordersSnapshot.val();
    
    allOrders = ordersData ? Object.entries(ordersData).map(([id, v]) => ({ id, ...v })) : [];
    allOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    renderOrders(allOrders);
  } catch (error) {
    console.error('Error loading orders:', error);
    document.getElementById('orders-list').innerHTML = `<div class="error">Error loading orders: ${error.message}</div>`;
  }
}

function renderOrders(orders) {
  const container = document.getElementById('orders-list');
  if (!container) return;

  if (orders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-title">No orders found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Order #</th>
          <th>Type</th>
          <th>Customer</th>
          <th>Items</th>
          <th>Total</th>
          <th>Status</th>
          <th>Payment</th>
          <th>Time</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${orders.map(order => `
          <tr>
            <td><strong>${order.id?.substring(0, 8)}</strong></td>
            <td><span class="badge badge-gray">${order.order_type || 'N/A'}</span></td>
            <td>${order.customer_name || 'Guest'}</td>
            <td>${order.items?.length || 0} items</td>
            <td><strong>Rs. ${parseFloat(order.total || 0).toFixed(2)}</strong></td>
            <td><span class="badge ${getStatusBadgeClass(order.status)}">${order.status || 'open'}</span></td>
            <td><span class="badge ${getPaymentBadgeClass(order.payment_status)}">${order.payment_status || 'unpaid'}</span></td>
            <td style="font-size: 12px; color: var(--text-secondary);">${formatTime(order.created_at)}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="viewOrder('${order.id}')">View</button>
              ${order.status === 'open' ? `<button class="btn btn-primary btn-sm" onclick="markPaid('${order.id}')">Pay</button>` : ''}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function getStatusBadgeClass(status) {
  switch(status) {
    case 'open': return 'badge-yellow';
    case 'paid': return 'badge-green';
    case 'closed': return 'badge-blue';
    default: return 'badge-gray';
  }
}

function getPaymentBadgeClass(paymentStatus) {
  switch(paymentStatus) {
    case 'paid': return 'badge-green';
    case 'unpaid': return 'badge-red';
    default: return 'badge-gray';
  }
}

function formatTime(dateStr) {
  if (!dateStr) return 'N/A';
  const date = new Date(dateStr);
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

window.filterOrders = function() {
  const filter = document.getElementById('order-filter').value;
  let filtered = allOrders;
  
  if (filter !== 'all') {
    filtered = allOrders.filter(order => order.status === filter);
  }
  
  renderOrders(filtered);
};

window.searchOrders = function(query) {
  const searchLower = query.toLowerCase();
  let filtered = allOrders.filter(order => 
    order.customer_name?.toLowerCase().includes(searchLower) ||
    order.id?.toLowerCase().includes(searchLower)
  );
  
  renderOrders(filtered);
};

window.refreshOrders = function() {
  loadOrders();
};

window.viewOrder = async function(orderId) {
  try {
    const orderSnapshot = await get(ref(db, `pos_orders/${orderId}`));
    const order = orderSnapshot.val();
    
    if (!order) {
      alert('Order not found');
      return;
    }

    const orderDetails = `
      <div style="margin-bottom: 20px;">
        <strong>Order ID:</strong> ${orderId}<br>
        <strong>Type:</strong> ${order.order_type}<br>
        <strong>Customer:</strong> ${order.customer_name || 'Guest'}<br>
        <strong>Phone:</strong> ${order.customer_phone || 'N/A'}<br>
        <strong>Address:</strong> ${order.customer_address || 'N/A'}<br>
        <strong>Status:</strong> ${order.status}<br>
        <strong>Payment:</strong> ${order.payment_status}<br>
        <strong>Payment Method:</strong> ${order.payment_method}<br>
        <strong>Subtotal:</strong> Rs. ${parseFloat(order.subtotal || 0).toFixed(2)}<br>
        <strong>Tax:</strong> Rs. ${parseFloat(order.tax || 0).toFixed(2)}<br>
        <strong>Total:</strong> Rs. ${parseFloat(order.total || 0).toFixed(2)}
      </div>
      
      <h3 style="margin-bottom: 12px;">Items</h3>
      <table style="margin-bottom: 20px;">
        <thead>
          <tr>
            <th>Item</th>
            <th>Quantity</th>
            <th>Unit Price</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${(order.items || []).map(item => `
            <tr>
              <td>${item.item_name}</td>
              <td>${item.quantity}</td>
              <td>Rs. ${item.unit_price.toFixed(2)}</td>
              <td>Rs. ${item.total_price.toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        ${order.status === 'open' ? `<button class="btn btn-primary" onclick="markPaid('${orderId}')">Mark as Paid</button>` : ''}
        ${order.status === 'paid' ? `<button class="btn btn-success" onclick="closeOrder('${orderId}')">Close Order</button>` : ''}
        <button class="btn btn-secondary" onclick="closeModal()">Close</button>
      </div>
    `;

    // Simple modal implementation
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
      z-index: 10000;
    `;
    modal.innerHTML = `
      <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 600px; max-height: 80vh; overflow-y: auto;">
        <h2 style="margin-bottom: 16px;">Order Details</h2>
        ${orderDetails}
      </div>
    `;
    document.body.appendChild(modal);
    
    window.closeModal = function() {
      document.body.removeChild(modal);
    };
  } catch (error) {
    console.error('Error viewing order:', error);
    alert('Error loading order details');
  }
};

window.markPaid = async function(orderId) {
  try {
    await update(ref(db, `pos_orders/${orderId}`), {
      status: 'paid',
      payment_status: 'paid',
      paid_at: new Date().toISOString()
    });
    
    alert('Order marked as paid');
    loadOrders();
    
    // Close modal if open
    const modal = document.querySelector('[style*="position: fixed"]');
    if (modal) document.body.removeChild(modal);
  } catch (error) {
    console.error('Error marking order as paid:', error);
    alert('Error updating order');
  }
};

window.closeOrder = async function(orderId) {
  try {
    await update(ref(db, `pos_orders/${orderId}`), {
      status: 'closed',
      closed_at: new Date().toISOString()
    });
    
    alert('Order closed');
    loadOrders();
    
    // Close modal if open
    const modal = document.querySelector('[style*="position: fixed"]');
    if (modal) document.body.removeChild(modal);
  } catch (error) {
    console.error('Error closing order:', error);
    alert('Error closing order');
  }
};

// Export
window.initOrders = initOrders;
