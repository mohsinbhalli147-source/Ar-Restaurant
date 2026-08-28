// Waiter App - Simplified tablet interface for order taking
let waiterCurrentOrder = null;
let waiterMenuItems = [];
let waiterCategories = [];
let waiterTables = [];

// Initialize waiter app
async function initWaiterApp() {
  try {
    // Load menu from Firebase for multi-device sync
    const [categories, menuItems, tables] = await Promise.all([
      window.api.getFirebaseCategories().catch(() => []),
      window.api.getFirebaseMenuItems().catch(() => []),
      window.api.getTables().catch(() => [])
    ]);
    
    waiterCategories = categories || [];
    waiterMenuItems = menuItems || [];
    waiterTables = tables || [];
    
    // Start listening for real-time updates
    try {
      window.api.startPOSOrderListener();
      window.api.onPOSOrdersUpdate(handlePOSOrdersUpdate);
    } catch (listenerError) {
      console.warn('POS order listener setup failed:', listenerError);
    }
    
    // Also sync local menu if Firebase is empty
    if (waiterMenuItems.length === 0) {
      try {
        const localCategories = await window.api.getCategories();
        const localMenuItems = await window.api.getMenuItems();
        waiterCategories = localCategories;
        waiterMenuItems = localMenuItems;
        
        // Sync to Firebase (skip if it fails)
        try {
          await window.api.syncCategories();
          await window.api.syncMenuItems();
        } catch (syncError) {
          console.warn('Firebase sync failed, using local data:', syncError);
        }
      } catch (localError) {
        console.warn('Local menu load failed:', localError);
      }
    }
    
    renderWaiterInterface();
  } catch (error) {
    console.error('Error initializing waiter app:', error);
    toast('Error loading waiter app', 'error');
  }
}

// Handle POS orders updates from other devices
function handlePOSOrdersUpdate(orders) {
  // Update UI if needed when orders change from other waiters/cashiers
  console.log('POS orders updated:', orders);
}

// Render main waiter interface
function renderWaiterInterface() {
  const el = document.getElementById('page-waiter-app');
  if (!el) return;
  
  el.innerHTML = `
    <div class="waiter-container">
      <!-- Header -->
      <div class="waiter-header">
        <div class="waiter-title">🍽️ Waiter App</div>
        <div class="waiter-table-selector">
          <select id="waiter-table-select" class="form-control" onchange="selectTable()">
            <option value="">Select Table</option>
            ${waiterTables.map(t => `<option value="${t.id}">${t.name} (${t.status})</option>`).join('')}
          </select>
        </div>
        <div class="waiter-actions">
          <button class="btn btn-secondary" onclick="showWaiterOrders()">📋 My Orders</button>
          <button class="btn btn-primary" onclick="startNewOrder()">➕ New Order</button>
        </div>
      </div>
      
      <!-- Main Content -->
      <div class="waiter-content">
        <!-- Categories -->
        <div class="waiter-categories">
          <button class="category-btn active" onclick="filterCategory('all')">All</button>
          ${waiterCategories.map(c => `
            <button class="category-btn" onclick="filterCategory('${c.id}')">${c.icon || '🍴'} ${c.name}</button>
          `).join('')}
        </div>
        
        <!-- Menu Items Grid -->
        <div class="waiter-menu-grid" id="waiter-menu-grid">
          ${renderMenuItems('all')}
        </div>
        
        <!-- Current Order Panel -->
        <div class="waiter-order-panel" id="waiter-order-panel">
          <div class="order-panel-header">
            <div class="order-panel-title">Current Order</div>
            <div class="order-panel-total" id="order-total">Rs. 0.00</div>
          </div>
          <div class="order-panel-items" id="order-items">
            <div class="empty-order">No items added yet</div>
          </div>
          <div class="order-panel-actions">
            <button class="btn btn-danger" onclick="clearOrder()">Clear</button>
            <button class="btn btn-success" onclick="submitOrder()">✅ Submit Order</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Render menu items grid
function renderMenuItems(categoryId) {
  let items = waiterMenuItems;
  if (categoryId !== 'all') {
    items = items.filter(item => item.category_id == categoryId);
  }
  
  return items.map(item => `
    <div class="menu-item-card" onclick="addToOrder('${item.id}')">
      ${item.image_url ? `<img src="${item.image_url}" class="menu-item-image" alt="${item.name}">` : '<div class="menu-item-placeholder">🍽️</div>'}
      <div class="menu-item-info">
        <div class="menu-item-name">${item.name}</div>
        <div class="menu-item-price">Rs. ${parseFloat(item.base_price || item.price || 0).toFixed(2)}</div>
      </div>
    </div>
  `).join('');
}

// Filter by category
function filterCategory(categoryId) {
  // Update active button
  document.querySelectorAll('.category-btn').forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');
  
  // Re-render menu
  document.getElementById('waiter-menu-grid').innerHTML = renderMenuItems(categoryId);
}

// Select table
function selectTable() {
  const tableSelect = document.getElementById('waiter-table-select');
  if (!tableSelect) {
    console.error('Table select element not found');
    return;
  }
  const tableId = tableSelect.value;
  if (tableId) {
    toast(`Table ${waiterTables.find(t => t.id == tableId)?.name} selected`, 'success');
  }
}

// Add item to current order
function addToOrder(itemId) {
  const item = waiterMenuItems.find(i => i.id == itemId);
  if (!item) return;
  
  if (!waiterCurrentOrder) {
    waiterCurrentOrder = {
      items: [],
      table_id: document.getElementById('waiter-table-select')?.value || null
    };
  }
  
  // Check if item already exists
  const existingItem = waiterCurrentOrder.items.find(i => i.item_id == itemId);
  if (existingItem) {
    existingItem.quantity++;
    existingItem.total_price = existingItem.quantity * existingItem.unit_price;
  } else {
    waiterCurrentOrder.items.push({
      item_id: item.id,
      item_name: item.name,
      unit_price: parseFloat(item.base_price || item.price || 0),
      quantity: 1,
      total_price: parseFloat(item.base_price || item.price || 0),
      extras: [],
      extras_price: 0,
      notes: ''
    });
  }
  
  updateOrderPanel();
}

// Update order panel display
function updateOrderPanel() {
  const itemsContainer = document.getElementById('order-items');
  const totalContainer = document.getElementById('order-total');
  
  if (!waiterCurrentOrder || waiterCurrentOrder.items.length === 0) {
    itemsContainer.innerHTML = '<div class="empty-order">No items added yet</div>';
    totalContainer.textContent = 'Rs. 0.00';
    return;
  }
  
  itemsContainer.innerHTML = waiterCurrentOrder.items.map((item, index) => `
    <div class="order-item">
      <div class="order-item-details">
        <div class="order-item-name">${item.item_name}</div>
        <div class="order-item-qty">x${item.quantity}</div>
      </div>
      <div class="order-item-price">Rs. ${item.total_price.toFixed(2)}</div>
      <div class="order-item-actions">
        <button class="btn btn-sm btn-secondary" onclick="updateItemQty(${index}, -1)">-</button>
        <button class="btn btn-sm btn-secondary" onclick="updateItemQty(${index}, 1)">+</button>
        <button class="btn btn-sm btn-danger" onclick="removeItem(${index})">×</button>
      </div>
    </div>
  `).join('');
  
  const total = waiterCurrentOrder.items.reduce((sum, item) => sum + item.total_price, 0);
  totalContainer.textContent = `Rs. ${total.toFixed(2)}`;
}

// Update item quantity
function updateItemQty(index, change) {
  const item = waiterCurrentOrder.items[index];
  item.quantity += change;
  
  if (item.quantity <= 0) {
    waiterCurrentOrder.items.splice(index, 1);
  } else {
    item.total_price = item.quantity * item.unit_price;
  }
  
  updateOrderPanel();
}

// Remove item from order
function removeItem(index) {
  waiterCurrentOrder.items.splice(index, 1);
  updateOrderPanel();
}

// Clear current order
function clearOrder() {
  if (waiterCurrentOrder && waiterCurrentOrder.items.length > 0) {
    if (confirm('Are you sure you want to clear the current order?')) {
      waiterCurrentOrder = null;
      updateOrderPanel();
    }
  }
}

// Submit order to kitchen/cashier
async function submitOrder() {
  if (!waiterCurrentOrder || waiterCurrentOrder.items.length === 0) {
    toast('Please add items to the order', 'warning');
    return;
  }
  
  const tableId = document.getElementById('waiter-table-select')?.value;
  if (!tableId) {
    toast('Please select a table', 'warning');
    return;
  }
  
  try {
    const orderData = {
      order_type: 'dine_in',
      table_id: parseInt(tableId),
      customer_name: 'Table ' + waiterTables.find(t => t.id == tableId)?.name,
      source: 'waiter',
      notes: ''
    };
    
    const result = await window.api.createOrder(orderData);
    
    if (result.success) {
      // Add items to the order
      await window.api.addOrderItems({
        order_id: result.id,
        items: waiterCurrentOrder.items
      });
      
      toast('Order submitted successfully!', 'success');
      waiterCurrentOrder = null;
      updateOrderPanel();
    } else {
      toast('Error submitting order: ' + result.error, 'error');
    }
  } catch (error) {
    console.error('Error submitting order:', error);
    toast('Error submitting order', 'error');
  }
}

// Start new order
function startNewOrder() {
  waiterCurrentOrder = null;
  updateOrderPanel();
  document.getElementById('waiter-table-select').value = '';
  toast('New order started', 'info');
}

// Show waiter's orders
async function showWaiterOrders() {
  try {
    const orders = await window.api.getOrders({ status: 'open' });
    // Display orders in a modal
    const ordersHtml = orders.data?.map(order => `
      <div class="waiter-order-card">
        <div class="order-card-header">
          <span>Order #${order.order_number}</span>
          <span class="badge">${order.status}</span>
        </div>
        <div class="order-card-details">
          <div>Table: ${order.table_name || 'N/A'}</div>
          <div>Items: ${order.items?.length || 0}</div>
          <div>Total: Rs. ${order.total?.toFixed(2) || '0.00'}</div>
        </div>
      </div>
    `).join('') || '<div class="empty-state">No active orders</div>';
    
    openModal('My Orders', `<div class="waiter-orders-list">${ordersHtml}</div>`);
  } catch (error) {
    console.error('Error loading orders:', error);
    toast('Error loading orders', 'error');
  }
}

// Add CSS styles for waiter app
function addWaiterStyles() {
  const style = document.createElement('style');
  style.textContent = `
    .waiter-container {
      display: flex;
      flex-direction: column;
      height: 100vh;
      background: var(--bg-primary);
    }
    
    .waiter-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 24px;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border);
    }
    
    .waiter-title {
      font-size: 24px;
      font-weight: 700;
    }
    
    .waiter-table-selector select {
      width: 200px;
    }
    
    .waiter-actions {
      display: flex;
      gap: 8px;
    }
    
    .waiter-content {
      display: flex;
      flex: 1;
      overflow: hidden;
    }
    
    .waiter-categories {
      width: 200px;
      padding: 16px;
      background: var(--bg-secondary);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    
    .category-btn {
      padding: 12px 16px;
      border: 1px solid var(--border);
      background: var(--bg-primary);
      border-radius: 8px;
      cursor: pointer;
      text-align: left;
      transition: all 0.2s;
    }
    
    .category-btn:hover {
      background: var(--bg-tertiary);
    }
    
    .category-btn.active {
      background: var(--accent);
      color: white;
      border-color: var(--accent);
    }
    
    .waiter-menu-grid {
      flex: 1;
      padding: 16px;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 16px;
      overflow-y: auto;
    }
    
    .menu-item-card {
      background: var(--bg-secondary);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    
    .menu-item-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    }
    
    .menu-item-image {
      width: 100%;
      height: 120px;
      object-fit: cover;
    }
    
    .menu-item-placeholder {
      width: 100%;
      height: 120px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 48px;
      background: var(--bg-tertiary);
    }
    
    .menu-item-info {
      padding: 12px;
    }
    
    .menu-item-name {
      font-weight: 600;
      margin-bottom: 4px;
    }
    
    .menu-item-price {
      color: var(--accent);
      font-weight: 700;
    }
    
    .waiter-order-panel {
      width: 350px;
      background: var(--bg-secondary);
      border-left: 1px solid var(--border);
      display: flex;
      flex-direction: column;
    }
    
    .order-panel-header {
      padding: 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    
    .order-panel-title {
      font-weight: 700;
      font-size: 18px;
    }
    
    .order-panel-total {
      font-size: 20px;
      font-weight: 700;
      color: var(--accent);
    }
    
    .order-panel-items {
      flex: 1;
      padding: 16px;
      overflow-y: auto;
    }
    
    .empty-order {
      text-align: center;
      color: var(--text-muted);
      padding: 32px;
    }
    
    .order-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px;
      background: var(--bg-primary);
      border-radius: 8px;
      margin-bottom: 8px;
    }
    
    .order-item-details {
      flex: 1;
    }
    
    .order-item-name {
      font-weight: 600;
    }
    
    .order-item-qty {
      color: var(--text-muted);
      font-size: 14px;
    }
    
    .order-item-price {
      font-weight: 700;
      margin-right: 12px;
    }
    
    .order-item-actions {
      display: flex;
      gap: 4px;
    }
    
    .order-panel-actions {
      padding: 16px;
      border-top: 1px solid var(--border);
      display: flex;
      gap: 8px;
    }
    
    .order-panel-actions button {
      flex: 1;
    }
    
    .waiter-orders-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 16px;
    }
    
    .waiter-order-card {
      background: var(--bg-secondary);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
    }
    
    .order-card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      font-weight: 700;
    }
    
    .order-card-details {
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: var(--text-secondary);
    }
  `;
  document.head.appendChild(style);
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
  addWaiterStyles();
  
  // Check if we're on the waiter app page
  if (document.getElementById('page-waiter-app')) {
    initWaiterApp();
  }
});
