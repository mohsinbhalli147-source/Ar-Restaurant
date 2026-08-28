// POS State Management for FOOD DESK
const POS = {
  currentOrder: null,
  cart: [],
  selectedCategoryId: null,
  allItems: [],
  categories: [],
  tables: [],
  orderType: null,
  tableId: null,
  customerId: null,
  customerName: '',
  customerPhone: '',
  customerAddress: '',
  searchQuery: '',
  counterSession: null,
  dailyOrderNumber: null,
  currentTime: new Date(),
  softwareName: 'FOOD DESK'
};

// Initialize POS
async function initPOS() {
  try {
    // Load branding information
    try {
      const brandingResponse = await window.api.getBranding();
      if (brandingResponse.success) {
        POS.branding = brandingResponse.branding;
      }
    } catch (err) {
      console.log('Using default branding');
      POS.branding = {
        external_name: 'FOOD DESK',
        internal_name: 'AR Restaurant',
        contact_phone: '+923314541452',
        chef_icon: '👨‍🍳 𝓐𝓡',
        developer_credit: 'Software developed by FOOD DESK'
      };
    }

    // Load categories
    const categoriesSnapshot = await get(ref(db, 'categories'));
    const categoriesData = categoriesSnapshot.val();
    POS.categories = categoriesData ? Object.entries(categoriesData).map(([id, v]) => ({ id, ...v })) : [];

    // Load menu items
    const menuSnapshot = await get(ref(db, 'menu_items'));
    const menuData = menuSnapshot.val();
    POS.allItems = menuData ? Object.entries(menuData).map(([id, v]) => ({ id, ...v })) : [];

    // Load tables
    const tablesSnapshot = await get(ref(db, 'tables'));
    const tablesData = tablesSnapshot.val();
    POS.tables = tablesData ? Object.entries(tablesData).map(([id, v]) => ({ id, ...v })) : [];

    // Get current counter session
    try {
      const sessionResponse = await window.api.getCurrentSession();
      if (sessionResponse.success) {
        POS.counterSession = sessionResponse.session;
      }
    } catch (err) {
      console.log('No active counter session');
    }

    // Start live time update
    startTimeUpdate();

    renderPOS();
  } catch (error) {
    console.error('Error initializing POS:', error);
  }
}

// Start live time update
function startTimeUpdate() {
  setInterval(() => {
    POS.currentTime = new Date();
    updateTimeDisplay();
  }, 1000);
}

// Update time display in UI
function updateTimeDisplay() {
  const timeDisplay = document.getElementById('live-time-display');
  if (timeDisplay) {
    const now = new Date();
    timeDisplay.textContent = now.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      hour12: true 
    });
  }
}

// Render POS Interface
function renderPOS() {
  const pageElement = document.getElementById('page-pos');
  if (!pageElement) return;

  const branding = POS.branding || {
    chef_icon: '👨‍🍳 𝓐𝓡',
    internal_name: 'AR Restaurant',
    developer_credit: 'Software developed by FOOD DESK'
  };

  pageElement.innerHTML = `
    <div class="page-header">
      <div class="page-title">${branding.chef_icon} ${branding.internal_name} POS</div>
      <div class="page-subtitle">${branding.developer_credit}</div>
      <div class="live-time" id="live-time-display">${POS.currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</div>
    </div>

    <div class="grid-2" style="gap: 24px;">
      <!-- Left Side - Menu -->
      <div>
        <!-- Counter Status -->
        <div class="card" id="counter-status-card">
          <div class="card-title">Counter Status</div>
          ${POS.counterSession ? `
            <div class="status-badge status-success">
              <span style="font-size: 20px;">🟢</span>
              <span>Counter Open</span>
            </div>
            <div style="margin-top: 12px; font-size: 14px; color: var(--text-secondary);">
              <div>Opened: ${new Date(POS.counterSession.opening_time).toLocaleTimeString()}</div>
              <div>Opening Cash: Rs. ${POS.counterSession.opening_cash}</div>
              <div>Today's Orders: ${POS.counterSession.total_orders}</div>
            </div>
          ` : `
            <div class="status-badge status-warning">
              <span style="font-size: 20px;">🔴</span>
              <span>Counter Closed</span>
            </div>
            <button class="btn btn-primary btn-sm" style="margin-top: 12px;" onclick="openCounterModal()">
              Open Counter
            </button>
          `}
        </div>

        <!-- Order Type Selection -->
        <div class="card" id="order-type-card">
          <div class="card-title">Select Order Type</div>
          <div class="grid-3">
            <button class="btn btn-secondary" onclick="selectOrderType('dine_in')" id="btn-dine-in">
              <div style="font-size: 24px; margin-bottom: 8px;">🪑</div>
              <div>Dine In</div>
            </button>
            <button class="btn btn-secondary" onclick="selectOrderType('takeaway')" id="btn-takeaway">
              <div style="font-size: 24px; margin-bottom: 8px;">🥡</div>
              <div>Takeaway</div>
            </button>
            <button class="btn btn-secondary" onclick="selectOrderType('delivery')" id="btn-delivery">
              <div style="font-size: 24px; margin-bottom: 8px;">🛵</div>
              <div>Delivery</div>
            </button>
          </div>
        </div>

        <!-- Table Selection (for Dine-in) -->
        <div class="card" id="table-card" style="display: none;">
          <div class="card-title">Select Table</div>
          <div class="table-grid" id="table-grid">
            ${POS.tables.map(t => `
              <div class="table-card ${t.status === 'available' ? 'table-available' : 'table-occupied'}" 
                   onclick="selectTable('${t.id}', '${t.name}', '${t.status}')"
                   data-table-id="${t.id}">
                <div class="table-number">${t.name}</div>
                <div class="table-status">
                  ${t.status === 'available' ? '🟢 Available' : `🔴 ${t.occupancy_info || 'Occupied'}`}
                </div>
                ${t.order_id ? `<div class="table-order">Order #${t.order_number}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Customer Info (for Delivery) -->
        <div class="card" id="customer-card" style="display: none;">
          <div class="card-title">Customer Information</div>
          <div class="form-group" style="margin-bottom: 16px;">
            <label>Customer Name</label>
            <input type="text" class="form-control" id="customer-name" placeholder="Enter name">
          </div>
          <div class="form-group" style="margin-bottom: 16px;">
            <label>Phone Number</label>
            <input type="text" class="form-control" id="customer-phone" placeholder="Enter phone">
          </div>
          <div class="form-group" style="margin-bottom: 16px;">
            <label>Delivery Address</label>
            <textarea class="form-control" id="customer-address" placeholder="Enter address" rows="2"></textarea>
          </div>
        </div>

        <!-- Categories -->
        <div class="card">
          <div class="card-title">Categories</div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px;">
            <button class="btn btn-secondary btn-sm" onclick="filterCategory(null)">All</button>
            ${POS.categories.map(cat => 
              `<button class="btn btn-secondary btn-sm" onclick="filterCategory('${cat.id}')">${cat.name}</button>`
            ).join('')}
          </div>
          
          <!-- Search -->
          <input type="text" class="form-control" placeholder="Search items..." 
                 oninput="searchItems(this.value)" style="margin-bottom: 16px;">
        </div>

        <!-- Menu Items -->
        <div class="card">
          <div class="card-title">Menu Items</div>
          <div class="grid-3" id="menu-items-grid">
            ${renderMenuItems()}
          </div>
        </div>
      </div>

      <!-- Right Side - Cart -->
      <div>
        <div class="card" style="position: sticky; top: 24px;">
          <div class="card-title">Current Order</div>
          
          <div id="cart-items">
            <div class="empty-state">
              <div class="empty-state-icon">🛒</div>
              <div class="empty-state-title">Cart is empty</div>
            </div>
          </div>

          <div id="cart-summary" style="display: none; margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border);">
            <div class="flex-between" style="margin-bottom: 12px;">
              <strong>Subtotal:</strong>
              <span id="subtotal">Rs. 0</span>
            </div>
            <div class="flex-between" style="margin-bottom: 12px;">
              <strong>Tax (5%):</strong>
              <span id="tax">Rs. 0</span>
            </div>
            <div class="flex-between" style="margin-bottom: 16px; font-size: 18px; font-weight: 800;">
              <strong>Total:</strong>
              <span id="total" style="color: var(--accent);">Rs. 0</span>
            </div>

            <div class="form-group" style="margin-bottom: 16px;">
              <label>Payment Method</label>
              <select class="form-control" id="payment-method">
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="online">Online Payment</option>
                <option value="wallet">Wallet</option>
              </select>
            </div>

            <div class="grid-2">
              <button class="btn btn-secondary" onclick="clearCart()">Clear</button>
              <button class="btn btn-primary" onclick="submitOrder()">Submit Order</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Select Order Type
window.selectOrderType = function(type) {
  POS.orderType = type;
  
  // Update button styles
  const buttons = document.querySelectorAll('#order-type-card .btn');
  buttons.forEach(btn => {
    btn.classList.remove('btn-primary');
    btn.classList.add('btn-secondary');
  });
  
  const selectedBtn = document.getElementById(`btn-${type}`);
  if (selectedBtn) {
    selectedBtn.classList.remove('btn-secondary');
    selectedBtn.classList.add('btn-primary');
  }

  // Show/hide relevant sections
  const tableCard = document.getElementById('table-card');
  const customerCard = document.getElementById('customer-card');
  
  if (tableCard) {
    tableCard.style.display = type === 'dine_in' ? 'block' : 'none';
  }
  if (customerCard) {
    customerCard.style.display = type === 'delivery' ? 'block' : 'none';
  }
};

// Select Table
window.selectTable = function(tableId, tableName, status) {
  if (status !== 'available') {
    showNotification('This table is already occupied', 'error');
    return;
  }
  
  POS.tableId = tableId;
  
  // Update table card styles
  const tableCards = document.querySelectorAll('.table-card');
  tableCards.forEach(card => {
    card.classList.remove('table-selected');
  });
  
  const selectedCard = document.querySelector(`[data-table-id="${tableId}"]`);
  if (selectedCard) {
    selectedCard.classList.add('table-selected');
  }
  
  showNotification(`Selected Table ${tableName}`, 'success');
};

// Open Counter Modal
window.openCounterModal = function() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content" style="max-width: 400px;">
      <div class="modal-header">
        <h3>Open Counter</h3>
        <button class="btn-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div class="form-group" style="margin-bottom: 16px;">
          <label>Opening Cash Amount</label>
          <input type="number" class="form-control" id="opening-cash" placeholder="Enter opening cash" value="0">
        </div>
        <div class="form-group" style="margin-bottom: 16px;">
          <label>Notes (Optional)</label>
          <textarea class="form-control" id="counter-notes" placeholder="Any notes..." rows="2"></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="confirmOpenCounter()">Open Counter</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

// Confirm Open Counter
window.confirmOpenCounter = async function() {
  const openingCash = parseFloat(document.getElementById('opening-cash').value) || 0;
  const notes = document.getElementById('counter-notes').value || '';
  
  try {
    const response = await window.api.openCounter({ openingCash, notes });
    if (response.success) {
      document.querySelector('.modal-overlay').remove();
      // Refresh POS to show updated counter status
      const sessionResponse = await window.api.getCurrentSession();
      if (sessionResponse.success) {
        POS.counterSession = sessionResponse.session;
        renderPOS();
      }
      showNotification('Counter opened successfully', 'success');
    } else {
      showNotification(response.message || 'Failed to open counter', 'error');
    }
  } catch (error) {
    console.error('Error opening counter:', error);
    showNotification('Failed to open counter', 'error');
  }
};

// Show notification
function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 16px 24px;
    background: ${type === 'success' ? 'var(--green)' : type === 'error' ? 'var(--red)' : 'var(--blue)'};
    color: white;
    border-radius: 8px;
    z-index: 10000;
    animation: slideIn 0.3s ease;
  `;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 3000);
}

// Select Table
window.selectTable = function(tableId) {
  POS.tableId = tableId;
};

// Filter Category
window.filterCategory = function(categoryId) {
  POS.selectedCategoryId = categoryId;
  renderMenuItems();
};

// Search Items
window.searchItems = function(query) {
  POS.searchQuery = query.toLowerCase();
  renderMenuItems();
};

// Render Menu Items
function renderMenuItems() {
  let items = POS.allItems;
  
  // Filter by category
  if (POS.selectedCategoryId) {
    items = items.filter(item => item.category_id == POS.selectedCategoryId);
  }
  
  // Filter by search
  if (POS.searchQuery) {
    items = items.filter(item => 
      item.name.toLowerCase().includes(POS.searchQuery)
    );
  }

  const grid = document.getElementById('menu-items-grid');
  if (!grid) return;

  if (items.length === 0) {
    grid.innerHTML = '<div class="empty-state"><div class="empty-state-title">No items found</div></div>';
    return;
  }

  grid.innerHTML = items.map(item => `
    <div class="card" style="margin-bottom: 0; cursor: pointer; transition: var(--transition);" 
         onclick="addToCart('${item.id}')" 
         onmouseover="this.style.transform='translateY(-4px)'" 
         onmouseout="this.style.transform='translateY(0)'">
      <div style="font-weight: 600; margin-bottom: 8px;">${item.name}</div>
      <div style="color: var(--accent); font-weight: 700;">Rs. ${parseFloat(item.price || 0).toFixed(2)}</div>
    </div>
  `).join('');
}

// Add to Cart
window.addToCart = function(itemId) {
  if (!POS.orderType) {
    alert('Please select an order type first');
    return;
  }

  const item = POS.allItems.find(i => i.id == itemId);
  if (!item) return;

  const existingItem = POS.cart.find(i => i.item_id == itemId);
  if (existingItem) {
    existingItem.quantity++;
    existingItem.total_price = existingItem.quantity * existingItem.unit_price;
  } else {
    POS.cart.push({
      item_id: item.id,
      item_name: item.name,
      unit_price: parseFloat(item.price || 0),
      quantity: 1,
      total_price: parseFloat(item.price || 0)
    });
  }

  renderCart();
};

// Render Cart
function renderCart() {
  const cartContainer = document.getElementById('cart-items');
  const cartSummary = document.getElementById('cart-summary');

  if (!cartContainer) return;

  if (POS.cart.length === 0) {
    cartContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🛒</div>
        <div class="empty-state-title">Cart is empty</div>
      </div>
    `;
    cartSummary.style.display = 'none';
    return;
  }

  cartContainer.innerHTML = POS.cart.map((item, index) => `
    <div class="flex-between" style="padding: 12px 0; border-bottom: 1px solid var(--border);">
      <div>
        <div style="font-weight: 600;">${item.item_name}</div>
        <div style="color: var(--text-secondary); font-size: 12px;">Rs. ${item.unit_price.toFixed(2)} × ${item.quantity}</div>
      </div>
      <div class="flex-row">
        <button class="btn btn-secondary btn-sm" onclick="updateCartQty(${index}, -1)">-</button>
        <span style="min-width: 30px; text-align: center; font-weight: 600;">${item.quantity}</span>
        <button class="btn btn-secondary btn-sm" onclick="updateCartQty(${index}, 1)">+</button>
        <button class="btn btn-danger btn-sm" onclick="removeFromCart(${index})">×</button>
      </div>
    </div>
  `).join('');

  // Calculate totals
  const subtotal = POS.cart.reduce((sum, item) => sum + item.total_price, 0);
  const tax = subtotal * 0.05;
  const total = subtotal + tax;

  document.getElementById('subtotal').textContent = `Rs. ${subtotal.toFixed(2)}`;
  document.getElementById('tax').textContent = `Rs. ${tax.toFixed(2)}`;
  document.getElementById('total').textContent = `Rs. ${total.toFixed(2)}`;

  cartSummary.style.display = 'block';
}

// Update Cart Quantity
window.updateCartQty = function(index, change) {
  const item = POS.cart[index];
  item.quantity += change;

  if (item.quantity <= 0) {
    POS.cart.splice(index, 1);
  } else {
    item.total_price = item.quantity * item.unit_price;
  }

  renderCart();
};

// Remove from Cart
window.removeFromCart = function(index) {
  POS.cart.splice(index, 1);
  renderCart();
};

// Clear Cart
window.clearCart = function() {
  if (POS.cart.length === 0) return;
  if (confirm('Are you sure you want to clear the cart?')) {
    POS.cart = [];
    renderCart();
  }
};

// Submit Order
window.submitOrder = async function() {
  if (POS.cart.length === 0) {
    alert('Please add items to the cart');
    return;
  }

  if (!POS.orderType) {
    alert('Please select an order type');
    return;
  }

  if (POS.orderType === 'dine_in' && !POS.tableId) {
    alert('Please select a table');
    return;
  }

  try {
    const subtotal = POS.cart.reduce((sum, item) => sum + item.total_price, 0);
    const tax = subtotal * 0.05;
    const total = subtotal + tax;

    const orderData = {
      order_type: POS.orderType,
      table_id: POS.orderType === 'dine_in' ? parseInt(POS.tableId) : null,
      customer_name: document.getElementById('customer-name')?.value || 'Guest',
      customer_phone: document.getElementById('customer-phone')?.value || '',
      customer_address: document.getElementById('customer-address')?.value || '',
      payment_method: document.getElementById('payment-method')?.value || 'cash',
      subtotal: subtotal,
      tax: tax,
      total: total,
      items: POS.cart,
      status: 'open',
      payment_status: 'unpaid',
      source: 'pos',
      created_at: new Date().toISOString()
    };

    // Save to Firebase
    const ordersRef = ref(db, 'pos_orders');
    const newOrderRef = push(ordersRef);
    await set(newOrderRef, {
      ...orderData,
      id: newOrderRef.key
    });

    // Update table status if dine-in
    if (POS.orderType === 'dine_in' && POS.tableId) {
      await update(ref(db, `tables/${POS.tableId}`), {
        status: 'occupied',
        occupied_at: new Date().toISOString()
      });
    }

    alert('Order submitted successfully!');
    
    // Clear cart and reset
    POS.cart = [];
    POS.orderType = null;
    POS.tableId = null;
    renderPOS();
  } catch (error) {
    console.error('Error submitting order:', error);
    alert('Error submitting order: ' + error.message);
  }
};

// Export for use in main HTML
window.POS = POS;
window.initPOS = initPOS;
