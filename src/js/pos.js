// POS State
window.POS = {
  currentOrder: null,
  cart: [],
  selectedCategoryId: null,
  allItems: [],
  categories: [],
  tables: [],
  orderType: null, // null initially, user must select first
  tableId: null,
  customerId: null,
  customerName: '',
  customerPhone: '',
  customerAddress: '',
  searchQuery: '',
  categorySearchQuery: '',
  flowStep: 'order_type', // 'order_type', 'table', 'categories'
};

// Global variable to hold pending web/android order
let pendingOnlineOrder = null;

// Hold orders storage
let heldOrders = [];

/**
 * Hold current order (save it to held orders list)
 */
function holdOrder() {
  if (POS.cart.length === 0) {
    toast('Cart is empty, nothing to hold', 'warning');
    return;
  }
  
  const heldOrder = {
    id: Date.now(),
    cart: [...POS.cart],
    orderType: POS.orderType,
    tableId: POS.tableId,
    customerId: POS.customerId,
    customerName: POS.customerName,
    customerPhone: POS.customerPhone,
    customerAddress: POS.customerAddress,
    heldAt: new Date().toISOString()
  };
  
  heldOrders.push(heldOrder);
  
  // Clear current cart
  POS.cart = [];
  POS.currentOrder = null;
  POS.orderType = null;
  POS.tableId = null;
  POS.customerId = null;
  POS.customerName = '';
  POS.customerPhone = '';
  POS.customerAddress = '';
  
  renderCart();
  toast(`Order held (${heldOrders.length} held orders)`, 'success');
}

/**
 * Retrieve held order
 */
function retrieveHeldOrder(holdId) {
  const heldOrder = heldOrders.find(h => h.id === holdId);
  if (!heldOrder) {
    toast('Held order not found', 'error');
    return;
  }
  
  // Restore order state
  POS.cart = [...heldOrder.cart];
  POS.orderType = heldOrder.orderType;
  POS.tableId = heldOrder.tableId;
  POS.customerId = heldOrder.customerId;
  POS.customerName = heldOrder.customerName;
  POS.customerPhone = heldOrder.customerPhone;
  POS.customerAddress = heldOrder.customerAddress;
  
  // Remove from held orders
  heldOrders = heldOrders.filter(h => h.id !== holdId);
  
  renderCart();
  toast('Order retrieved from hold', 'success');
}

/**
 * Show held orders modal
 */
function showHeldOrders() {
  if (heldOrders.length === 0) {
    toast('No held orders', 'info');
    return;
  }
  
  let html = `
    <div style="max-height: 400px; overflow-y: auto;">
      <div style="display: grid; gap: 12px;">
  `;
  
  heldOrders.forEach(held => {
    const total = held.cart.reduce((sum, item) => sum + (item.total_price || 0), 0);
    const time = new Date(held.heldAt).toLocaleTimeString();
    html += `
      <div style="border: 1px solid var(--border); border-radius: 8px; padding: 12px; background: var(--bg-secondary);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <strong>${held.orderType || 'Order'}</strong>
          <span style="font-size: 12px; color: var(--text-muted);">${time}</span>
        </div>
        <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">
          ${held.cart.length} items - ${currency(total)}
        </div>
        <div style="display: flex; gap: 8px;">
          <button class="btn btn-primary btn-sm" onclick="retrieveHeldOrder(${held.id}); closeModal();">Retrieve</button>
          <button class="btn btn-danger btn-sm" onclick="deleteHeldOrder(${held.id}); showHeldOrders();">Delete</button>
        </div>
      </div>
    `;
  });
  
  html += `
      </div>
    </div>
  `;
  
  openModal('Held Orders', html);
}

/**
 * Delete held order
 */
function deleteHeldOrder(holdId) {
  heldOrders = heldOrders.filter(h => h.id !== holdId);
  toast('Held order deleted', 'success');
}

// ── Renderer caches: instant repeat access (stale-while-revalidate) ──
let _tablesCache = null;
let _tablesCacheTime = 0;
let _openOrdersCache = null;
let _openOrdersCacheTime = 0;
const TABLE_CACHE_MS = 3000;
const OPEN_ORDERS_CACHE_MS = 2000;

async function ensureTablesCache() {
  const now = Date.now();
  if (_tablesCache && (now - _tablesCacheTime) < TABLE_CACHE_MS) return _tablesCache;
  const tables = await window.api.getTables();
  _tablesCache = tables || [];
  _tablesCacheTime = now;
  return _tablesCache;
}

async function ensureOpenOrdersCache() {
  const now = Date.now();
  if (_openOrdersCache && (now - _openOrdersCacheTime) < OPEN_ORDERS_CACHE_MS) return _openOrdersCache;
  const orders = window.api.getOpenOrdersSummary ? await window.api.getOpenOrdersSummary() : [];
  _openOrdersCache = orders || [];
  _openOrdersCacheTime = now;
  return _openOrdersCache;
}

function invalidateTableOrderCache() {
  _tablesCache = null;
  _openOrdersCache = null;
}

// Function to start a new order from web/android with pre-filled data
async function startNewOrderFromWebAndroid(orderData) {
  pendingOnlineOrder = orderData;
  const tables = await ensureTablesCache();
  POS.tables = tables;

  const tableOptions = tables.filter(t => t.status === 'available').map(t => 
    `<option value="${t.id}">${t.name}</option>`
  ).join('');

  // Try to determine order type from online order, default to delivery if address present, else takeaway
  let defaultOrderType = 'takeaway';
  if (orderData.orderType) {
    defaultOrderType = orderData.orderType;
  } else if (orderData.customerAddress) {
    defaultOrderType = 'delivery';
  }

  openModal('New Order - ' + (orderData.source === 'web' ? 'Web Order' : 'Android Order'), `
    <div class="form-group">
      <label>Order Type</label>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:4px">
        <button class="payment-method-btn ${defaultOrderType === 'dine_in' ? 'active' : ''}" id="ot-dine" onclick="selectOrderType('dine_in')">
          <span class="pm-icon">🪑</span>
          <span class="pm-label">Dine In</span>
        </button>
        <button class="payment-method-btn ${defaultOrderType === 'takeaway' ? 'active' : ''}" id="ot-take" onclick="selectOrderType('takeaway')">
          <span class="pm-icon">🥡</span>
          <span class="pm-label">Takeaway</span>
        </button>
        <button class="payment-method-btn ${defaultOrderType === 'delivery' ? 'active' : ''}" id="ot-del" onclick="selectOrderType('delivery')">
          <span class="pm-icon">🛵</span>
          <span class="pm-label">Delivery</span>
        </button>
      </div>
    </div>
    
    <div id="table-section" class="form-group mt-12" style="display: ${defaultOrderType === 'dine_in' ? '' : 'none'}">
      <label>Select Table</label>
      <select class="form-control" id="sel-table">
        <option value="">-- No Table --</option>
        ${tableOptions}
      </select>
    </div>
    
    <div id="customer-section" class="mt-12">
      <div class="form-group">
        <label>Customer Phone (optional)</label>
        <div style="display:flex;gap:8px">
          <input class="form-control" type="text" id="new-cust-phone" value="${orderData.customerPhone || ''}" placeholder="Phone number" oninput="lookupCustomer(this.value)">
          <button class="btn btn-secondary btn-sm" onclick="lookupCustomer(document.getElementById('new-cust-phone').value)">🔍</button>
        </div>
      </div>
      <div id="customer-lookup-result"></div>
      <div class="form-group mt-12">
        <label>Customer Name</label>
        <input class="form-control" type="text" id="new-cust-name" value="${orderData.customerName || ''}" placeholder="Customer name">
      </div>
      <div id="address-section" class="form-group mt-12" style="display: ${defaultOrderType === 'delivery' ? '' : 'none'}">
        <label>Delivery Address</label>
        <textarea class="form-control" id="new-cust-address" placeholder="Full address" rows="2">${orderData.customerAddress || ''}</textarea>
      </div>
      <div class="form-group mt-12">
        <label>Delivery Instructions / Notes</label>
        <textarea class="form-control" id="new-cust-notes" placeholder="Notes" rows="2">${orderData.deliveryInstructions || ''}</textarea>
      </div>
    </div>
    
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px">
      <button class="btn btn-secondary" onclick="closeModal(); pendingOnlineOrder = null;">Cancel</button>
      <button class="btn btn-primary" onclick="confirmNewOrderFromOnline()">Create Order</button>
    </div>
  `);

  POS.orderType = defaultOrderType;
}

// Confirm order creation for online orders and auto-add items
async function confirmNewOrderFromOnline() {
  if (!pendingOnlineOrder) {
    toast('No pending online order', 'error');
    return;
  }

  const phone = document.getElementById('new-cust-phone')?.value?.trim();
  const name = document.getElementById('new-cust-name')?.value?.trim();
  const address = document.getElementById('new-cust-address')?.value?.trim();
  const notes = document.getElementById('new-cust-notes')?.value?.trim();
  const tableId = document.getElementById('sel-table')?.value;

  let customerId = null;
  if (phone || name) {
    if (POS._foundCustomer) {
      customerId = POS._foundCustomer.id;
    } else if (phone || name) {
      const res = await window.api.saveCustomer({ name: name || 'Guest', phone: phone || null, address: address || '' });
      customerId = res.id;
    }
  }

  // Create the order with source and firebase_order_id
  const result = await window.api.createOrder({
    order_type: POS.orderType,
    table_id: tableId ? parseInt(tableId) : null,
    customer_id: customerId,
    customer_name: name || '',
    customer_phone: phone || '',
    customer_address: address || '',
    notes: notes || '',
    source: pendingOnlineOrder.source,
    firebase_order_id: pendingOnlineOrder.id
  });

  if (result.success) {
    POS.currentOrder = { 
      id: result.id, 
      order_number: result.order_number, 
      order_type: POS.orderType, 
      table_id: tableId ? parseInt(tableId) : null, 
      customer_name: name || '', 
      customer_phone: phone || '',
      source: pendingOnlineOrder.source
    };
    POS.cart = [];
    POS.flowStep = 'categories';
    closeModal();

    // Now auto-add items from the online order
    await addOnlineOrderItemsToCart(pendingOnlineOrder);
    
    pendingOnlineOrder = null;
    toast('Order created! Items added to cart.', 'success');
    renderCart();
    renderCategories(); // Show categories after online order creation
  }
}

// Add items from online order to cart
async function addOnlineOrderItemsToCart(orderData) {
  // Defensive validation
  if (!orderData || !Array.isArray(orderData.items)) {
    if (typeof isDev !== 'undefined' && isDev) console.warn('Invalid orderData passed to addOnlineOrderItemsToCart', orderData);
    return;
  }

  // Helper to map any incoming item structure to POS cart schema, preserving every field
  const mapItem = (item) => {
    return {
      item_id: null,
      item_name: item.name || item.itemName || item.title || 'Item',
      category: item.category || '',
      variant: item.variant || '',
      size_name: item.size || item.sizeName || '',
      unit_price: item.price != null ? item.price : (item.unit_price ?? 0),
      quantity: item.quantity != null ? item.quantity : (item.qty ?? 1),
      extras: item.extras || item.addOns || item.modifiers || item.toppings || item.sauces || [],
      extras_price: item.extras_price ?? 0,
      total_price: (item.price != null ? item.price : (item.unit_price ?? 0)) * (item.quantity != null ? item.quantity : (item.qty ?? 1)),
      notes: item.notes || item.specialNotes || item.kitchenNotes || (item.size ? `Size: ${item.size}` : ''),
      tax: item.tax ?? 0,
      discount: item.discount ?? 0,
      discount_type: item.discount_type ?? 'fixed',
      kitchen_notes: item.kitchen_notes || ''
    };
  };

  const items = orderData.items.map(mapItem);

  if (items.length > 0) {
    const addResult = await window.api.addOrderItems({ order_id: POS.currentOrder.id, items });
    if (addResult.success) {
      const order = await window.api.getOrder(POS.currentOrder.id);
      POS.cart = order.items;
      POS.currentOrder = { ...POS.currentOrder, ...order };
      renderCart();
    } else if (typeof isDev !== 'undefined' && isDev) {
      console.warn('Failed to add items to cart', addResult);
    }
  }
}

async function loadPOS() {
  const el = document.getElementById('page-pos');
  el.innerHTML = `
    <div class="pos-layout" style="height:calc(100vh - var(--titlebar-height))">
      <!-- COLUMN 1: Categories -->
      <div class="pos-left">
        <!-- Categories Search and List -->
        <div style="padding:12px;background:var(--bg-secondary);border-bottom:1px solid var(--border);" id="pos-category-search-section">
          <div style="display:flex;gap:8px;align-items:center">
            <input 
              type="text" 
              id="pos-category-search" 
              class="form-control" 
              placeholder="🔍 Search categories..." 
              oninput="handleCategorySearch(this.value)"
              style="flex:1"
            />
          </div>
        </div>
        <div class="pos-categories" id="pos-categories"></div>
      </div>

      <!-- COLUMN 2: Items -->
      <div class="pos-middle">
        <!-- Items Search and List -->
        <div style="padding:12px;background:var(--bg-secondary);border-bottom:1px solid var(--border);" id="pos-search-section">
          <div style="display:flex;gap:8px;align-items:center">
            <input 
              type="text" 
              id="pos-search" 
              class="form-control" 
              placeholder="🔍 Search menu items..." 
              oninput="handleSearch(this.value)"
              style="flex:1"
            />
          </div>
        </div>
        <div class="pos-items" id="pos-items" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(140px, 1fr));gap:12px;align-content:start;padding:12px;"></div>
      </div>

      <!-- COLUMN 3: Cart -->
      <div class="pos-right">
        <div class="pos-order-header" id="pos-order-header">
          <div class="flex-between" style="margin-bottom:8px">
            <div style="font-weight:700;font-size:14px" id="order-title">No Active Order</div>
            <button class="btn btn-primary btn-sm" onclick="resetPOSFlow()">+ New Order</button>
          </div>
          <div class="order-meta" id="order-meta"></div>
        </div>
        <div class="pos-cart" id="pos-cart">
          <div class="cart-empty">
            <span style="font-size:40px">🛒</span>
            <span>Start a new order</span>
          </div>
        </div>
        <div class="pos-summary" id="pos-summary" style="display:none">
          <div class="summary-row"><span class="text-muted">Subtotal</span><span class="font-mono" id="s-subtotal">0</span></div>
          <div class="summary-row" id="s-tax-row" style="display:none"><span class="text-muted">Tax</span><span class="font-mono" id="s-tax">0</span></div>
          <div class="summary-row" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border)">
            <span style="font-weight:700">TOTAL</span>
            <span class="summary-total" id="s-total">0</span>
          </div>
        </div>
        <div class="pos-actions" id="pos-actions" style="display:none">
          <button class="btn btn-secondary" onclick="printKitchenSlip()">🖨️ Kitchen Slip</button>
          <button class="btn btn-secondary" onclick="addMoreItems()">➕ Add Items</button>
          <button class="btn btn-warning btn-sm" onclick="holdOrder()">⏸️ Hold</button>
          <button class="btn btn-info btn-sm" onclick="showHeldOrders()">📋 Held (${heldOrders.length})</button>
          <button class="btn btn-danger btn-sm" onclick="cancelCurrentOrder()">✕ Cancel</button>
          <button class="btn btn-success" onclick="openPaymentModal()">💳 Pay</button>
        </div>
      </div>
    </div>
  `;
  
  await refreshPOSData();
  await loadTables();
  if (POS.currentOrder) {
    renderCart();
    showCategoriesAfterOrder();
  } else {
    renderOrderTypeSelection();
  }
}

function goBackToCategories() {
  POS.selectedCategoryId = null;
  POS.searchQuery = '';
  renderCategories();
  renderItems();
}

function resetPOSFlow() {
  POS.currentOrder = null;
  POS.cart = [];
  POS.orderType = null;
  POS.tableId = null;
  POS.flowStep = 'order_type';
  renderOrderTypeSelection();
  renderCart();
  updateOrderTypeHeader();
  hideCategoriesAfterOrder();
}

function showCategoriesAfterOrder() {
  // Now categories and items are always visible
  renderCategories();
}

function hideCategoriesAfterOrder() {
  const orderTypeHeader = document.getElementById('pos-order-type-header');
  const tablesSection = document.getElementById('pos-tables-section');
  const customerSection = document.getElementById('pos-customer-section');
  const categorySearchSection = document.getElementById('pos-category-search-section');
  const searchSection = document.getElementById('pos-search-section');
  const categoriesEl = document.getElementById('pos-categories');
  const itemsEl = document.getElementById('pos-items');

  if (orderTypeHeader) orderTypeHeader.style.display = 'block';
  if (tablesSection) tablesSection.style.display = POS.orderType === 'dine_in' ? 'block' : 'none';
  if (customerSection) customerSection.style.display = (POS.orderType === 'takeaway' || POS.orderType === 'delivery') ? 'block' : 'none';
  if (categorySearchSection) categorySearchSection.style.display = 'none';
  if (searchSection) searchSection.style.display = 'none';
  if (categoriesEl) categoriesEl.style.display = 'none';
  if (itemsEl) itemsEl.style.display = 'none';
}

async function loadTables() {
  const tables = await ensureTablesCache();
  POS.tables = tables;
  renderTablesGrid();
}

async function renderTablesGrid() {
  const el = document.getElementById('pos-tables-grid');
  if (!el) return;

  const activeOrders = await ensureOpenOrdersCache();
  const tableOrders = {};
  activeOrders.forEach(order => {
    if (order.table_id) {
      if (!tableOrders[order.table_id]) {
        tableOrders[order.table_id] = [];
      }
      tableOrders[order.table_id].push(order);
    }
  });

  const now = new Date();

  el.innerHTML = POS.tables.map(table => {
    const orders = tableOrders[table.id] || [];
    const isOccupied = orders.length > 0;
    const isSelected = POS.tableId === table.id;
    const order = orders[0];

    let statusBadge = '';
    let timeElapsed = '';
    let orderInfo = '';

    if (isOccupied && order) {
      const statusColors = {
        pending: 'var(--orange)',
        preparing: 'var(--blue)',
        ready: 'var(--green)',
        paid: 'var(--accent)'
      };
      const statusColor = statusColors[order.status] || 'var(--text-muted)';
      statusBadge = `<div style="background:${statusColor}22;color:${statusColor};padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;margin-top:4px;text-transform:capitalize">${order.status}</div>`;

      const orderTime = new Date(order.created_at);
      const elapsedMinutes = Math.floor((now - orderTime) / 60000);
      if (elapsedMinutes < 60) {
        timeElapsed = `${elapsedMinutes}m ago`;
      } else {
        const elapsedHours = Math.floor(elapsedMinutes / 60);
        timeElapsed = `${elapsedHours}h ${elapsedMinutes % 60}m ago`;
      }

      orderInfo = `
        <div style="font-size:11px;color:var(--text-muted);margin-top:2px">Order #${order.order_number}</div>
        ${statusBadge}
        <div style="font-size:10px;color:var(--text-muted);margin-top:2px">${timeElapsed}</div>
      `;
    }

    return `
      <button class="table-card ${isOccupied ? 'occupied' : ''} ${isSelected ? 'selected' : ''}" onclick="selectTableForOrder(${table.id})" style="background:${isSelected ? 'var(--accent-glow)' : (isOccupied ? 'var(--bg-tertiary)' : 'var(--bg-card)')};border:2px solid ${isSelected ? 'var(--accent)' : (isOccupied ? 'var(--orange)' : 'var(--border)')};padding:12px;border-radius:12px;cursor:pointer;transition:all 0.2s;text-align:center;opacity:${isOccupied ? '0.8' : '1'}">
        <div style="font-size:24px;margin-bottom:4px">${isOccupied ? '🔒' : (isSelected ? '✅' : '🟢')}</div>
        <div style="font-weight:900;font-size:18px;color:${isOccupied ? 'var(--red)' : 'var(--text-primary)'}">${table.name}</div>
        ${orderInfo || `<div style="font-size:10px;color:${isSelected ? 'var(--accent)' : 'var(--green)'};margin-top:2px">${isSelected ? 'Selected' : 'Available'}</div>`}
      </button>
    `;
  }).join('');
}

function selectTableForOrder(tableId) {
  const table = POS.tables.find(t => t.id === tableId);
  if (!table) return;

  // Check if table is already occupied by another order
  const activeOrders = ensureOpenOrdersCache();
  const tableOrders = activeOrders.filter(order => order.table_id === tableId && order.status === 'open');
  
  if (tableOrders.length > 0 && !POS.currentOrder) {
    toast(`Table ${table.name} is already occupied by Order #${tableOrders[0].order_number}`, 'error');
    return;
  }

  POS.tableId = tableId;
  
  // Show selected table info
  const selectedTableInfo = document.getElementById('selected-table-info');
  const selectedTableName = document.getElementById('selected-table-name');
  
  if (selectedTableInfo) {
    selectedTableInfo.style.display = 'block';
  }
  if (selectedTableName) {
    selectedTableName.textContent = table.name;
  }
  
  // Re-render tables to show selection
  renderTablesGrid();
}

async function createOrderForSelectedTable() {
  if (!POS.tableId) {
    toast('Please select a table first', 'error');
    return;
  }

  const table = POS.tables.find(t => t.id === POS.tableId);
  if (!table) return;

  const result = await window.api.createOrder({
    order_type: 'dine_in',
    table_id: POS.tableId,
  });

  if (result.success) {
    invalidateTableOrderCache();
    POS.currentOrder = {
      id: result.id,
      order_number: result.order_number,
      order_type: 'dine_in',
      table_id: POS.tableId,
      table_name: table.name
    };
    POS.cart = [];
    POS.flowStep = 'categories';
    showCategoriesAfterOrder();
    renderCart();
    renderCategories();
    toast(`Order created for ${table.name}`, 'success');
  }
}

async function createOrderFromHeader() {
  if (!POS.orderType) {
    toast('Please select an order type first', 'error');
    return;
  }

  if (POS.orderType === 'dine_in') {
    toast('Please select a table for dine-in orders', 'error');
    return;
  }

  const name = document.getElementById('pos-cust-name')?.value?.trim();
  const phone = document.getElementById('pos-cust-phone')?.value?.trim();
  const address = document.getElementById('pos-cust-address')?.value?.trim();
  const deliveryBoy = document.getElementById('pos-delivery-boy')?.value?.trim();

  if (!name && !phone) {
    toast('Please enter customer name or phone', 'error');
    return;
  }

  if (POS.orderType === 'delivery' && !address) {
    toast('Please enter delivery address', 'error');
    return;
  }

  let customerId = null;
  if (phone || name) {
    const res = await window.api.saveCustomer({ name: name || 'Guest', phone: phone || null, address: address || '' });
    customerId = res.id;
  }

  const result = await window.api.createOrder({
    order_type: POS.orderType,
    table_id: null,
    customer_id: customerId,
    customer_name: name || '',
    customer_phone: phone || '',
    customer_address: address || '',
    delivery_boy: deliveryBoy || '',
  });

  if (result.success) {
    invalidateTableOrderCache();
    POS.currentOrder = {
      id: result.id,
      order_number: result.order_number,
      order_type: POS.orderType,
      customer_name: name || '',
      customer_phone: phone || '',
      delivery_boy: deliveryBoy || ''
    };
    POS.cart = [];
    POS.flowStep = 'categories';
    showCategoriesAfterOrder();
    renderCart();
    renderCategories();
    toast('Order created: #' + result.order_number, 'success');
    
    // Clear customer fields
    document.getElementById('pos-cust-name').value = '';
    document.getElementById('pos-cust-phone').value = '';
    if (document.getElementById('pos-cust-address')) document.getElementById('pos-cust-address').value = '';
    if (document.getElementById('pos-delivery-boy')) document.getElementById('pos-delivery-boy').value = '';
  }
}

function updateOrderTypeHeader() {
  // Don't update if order already exists
  if (POS.currentOrder) return;

  const tablesSection = document.getElementById('pos-tables-section');
  const customerSection = document.getElementById('pos-customer-section');
  const orderTypeBtns = document.querySelectorAll('.order-type-btn');

  orderTypeBtns.forEach(btn => btn.classList.remove('active'));
  
  if (POS.orderType === 'dine_in') {
    orderTypeBtns[0]?.classList.add('active');
    if (tablesSection) tablesSection.style.display = 'block';
    if (customerSection) customerSection.style.display = 'none';
  } else if (POS.orderType === 'takeaway') {
    orderTypeBtns[1]?.classList.add('active');
    if (tablesSection) tablesSection.style.display = 'none';
    if (customerSection) {
      customerSection.style.display = 'block';
      const titleEl = customerSection.querySelector('div[style*="font-weight:700"]');
      if (titleEl) titleEl.textContent = 'Take Away Information';
    }
  } else if (POS.orderType === 'delivery') {
    orderTypeBtns[2]?.classList.add('active');
    if (tablesSection) tablesSection.style.display = 'none';
    if (customerSection) {
      customerSection.style.display = 'block';
      const titleEl = customerSection.querySelector('div[style*="font-weight:700"]');
      if (titleEl) titleEl.textContent = 'Delivery Information';
    }
  }
}

function resetPOSFlow() {
  POS.currentOrder = null;
  POS.cart = [];
  POS.orderType = null;
  POS.tableId = null;
  POS.flowStep = 'order_type';
  renderCart();
  renderOrderTypeSelection();
}

function showCategoriesAfterOrder() {
  // Now categories and items are always visible
  renderCategories();
}

function hideCategoriesAfterOrder() {
  // Categories and items are always visible, but we might want to clear them
}

async function renderOrderTypeSelection() {
  POS.flowStep = 'order_type';
  
  openModal('Select Order Type', `
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding:20px;">
      <button class="menu-card" style="text-align:center;padding:30px 10px;background:var(--bg-secondary)" onclick="selectPOSOrderType('dine_in')">
        <div style="font-size:40px;margin-bottom:10px">🪑</div>
        <div style="font-weight:700;font-size:16px">Dine In</div>
      </button>
      <button class="menu-card" style="text-align:center;padding:30px 10px;background:var(--bg-secondary)" onclick="selectPOSOrderType('takeaway')">
        <div style="font-size:40px;margin-bottom:10px">🥡</div>
        <div style="font-weight:700;font-size:16px">Take Away</div>
      </button>
      <button class="menu-card" style="text-align:center;padding:30px 10px;background:var(--bg-secondary)" onclick="selectPOSOrderType('delivery')">
        <div style="font-size:40px;margin-bottom:10px">🛵</div>
        <div style="font-weight:700;font-size:16px">Delivery</div>
      </button>
    </div>
  `);
}

async function selectPOSOrderType(type) {
  POS.orderType = type;
  POS.tableId = null;
  
  if (type === 'dine_in') {
    POS.flowStep = 'table';
    closeModal();
    // Prefetch in background so modal renders instantly
    renderTableSelectionModal();
  } else {
    POS.flowStep = 'categories';
    POS.selectedCategoryId = null;
    closeModal();
    showCustomerInfoModal();
  }
}

async function renderTableSelectionModal() {
  const tables = await ensureTablesCache();
  POS.tables = tables;

  // Get active orders for each table to show status
  const activeOrders = await ensureOpenOrdersCache();
  const tableOrders = {};
  activeOrders.forEach(order => {
    if (order.table_id) {
      if (!tableOrders[order.table_id]) {
        tableOrders[order.table_id] = [];
      }
      tableOrders[order.table_id].push(order);
    }
  });
  
  const now = new Date();
  
  const content = `
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:16px;max-height:60vh;overflow-y:auto;padding-right:8px;">
      ${tables.map(table => {
        const orders = tableOrders[table.id] || [];
        const isOccupied = orders.length > 0;
        const order = orders[0];
        
        let statusBadge = '';
        let timeElapsed = '';
        
        if (isOccupied && order) {
          const statusColors = {
            pending: 'var(--orange)',
            preparing: 'var(--blue)',
            ready: 'var(--green)',
            paid: 'var(--accent)'
          };
          const statusColor = statusColors[order.status] || 'var(--text-muted)';
          statusBadge = `<div style="background:${statusColor}22;color:${statusColor};padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700;margin-top:8px;text-transform:capitalize">${order.status}</div>`;
          
          const orderTime = new Date(order.created_at);
          const elapsedMinutes = Math.floor((now - orderTime) / 60000);
          if (elapsedMinutes < 60) {
            timeElapsed = `${elapsedMinutes}m ago`;
          } else {
            const elapsedHours = Math.floor(elapsedMinutes / 60);
            timeElapsed = `${elapsedHours}h ${elapsedMinutes % 60}m ago`;
          }
        }
        
        return `
        <button class="table-card ${isOccupied ? 'occupied' : ''}" onclick="selectTable(${table.id})" style="background:${isOccupied ? 'var(--bg-tertiary)' : 'var(--bg-secondary)'};border:2px solid ${isOccupied ? 'var(--orange)' : 'var(--border)'};padding:16px;border-radius:12px;cursor:pointer;transition:all 0.2s;text-align:center;opacity:${isOccupied ? '0.7' : '1'}">
          <div style="font-size:32px;margin-bottom:8px">${isOccupied ? '🔒' : '🟢'}</div>
          <div style="font-weight:700;font-size:16px">${table.name}</div>
          ${isOccupied ? `
            <div style="font-size:12px;color:var(--text-muted);margin-top:4px">Order #${order.order_number}</div>
            ${statusBadge}
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">${timeElapsed}</div>
            <div style="font-size:10px;color:var(--orange);margin-top:4px;font-weight:700">Click to view</div>
          ` : `
            <div style="font-size:12px;color:var(--green);margin-top:4px">Available</div>
            <div style="font-size:10px;color:var(--text-muted);margin-top:4px">Click to start</div>
          `}
        </button>
      `}).join('')}
    </div>
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px">
      <button class="btn btn-secondary" onclick="closeModal();renderOrderTypeSelection()">Cancel</button>
    </div>
  `;
  openModal('Select Table', content);
}

async function selectTable(tableId) {
  const table = POS.tables.find(t => t.id === tableId);
  if (!table) return;
  
  // Check if table has active order
  const activeOrders = await ensureOpenOrdersCache();
  const tableOrder = activeOrders.find(o => o.table_id === tableId && o.status !== 'closed' && o.status !== 'cancelled');
  
  if (tableOrder) {
    // Load existing order with full items (summary has no items)
    const fullOrder = window.api.getOrder ? await window.api.getOrder(tableOrder.id) : tableOrder;
    POS.currentOrder = fullOrder;
    POS.cart = fullOrder.items || [];
    POS.tableId = tableId;
    POS.flowStep = 'categories';
    showCategoriesAfterOrder();
    renderCart();
    renderCategories();
    toast(`Loaded existing order for ${table.name}`, 'info');
    closeModal();
  } else {
    // Use new flow - start order directly
    closeModal();
    startNewOrderForTable(tableId);
  }
}

async function startNewOrderForTable(tableId) {
  const table = POS.tables.find(t => t.id === tableId);
  
  const result = await window.api.createOrder({
    order_type: 'dine_in',
    table_id: tableId,
  });
  
  if (result.success) {
    invalidateTableOrderCache();
    POS.currentOrder = { 
      id: result.id, 
      order_number: result.order_number, 
      order_type: 'dine_in', 
      table_id: tableId,
      table_name: table.name
    };
    POS.cart = [];
    POS.flowStep = 'categories';

    // Ensure menu data is ready so items show instantly after order creation
    if (!POS.categories || POS.categories.length === 0) {
      await refreshPOSData();
    }

    renderCart();
    renderCategories();
    renderItems(); // Ensure items are rendered too
    toast(`Order created for ${table.name}`, 'success');
  } else {
    toast(result.error || 'Failed to create order', 'error');
  }
}

async function refreshPOSData() {
  const categoriesEl = document.getElementById('pos-categories');
  const itemsEl = document.getElementById('pos-items');
  
  if (categoriesEl) {
    categoriesEl.innerHTML = Array(6).fill('<div class="cat-btn skeleton" style="height:40px;width:100%"></div>').join('');
  }
  if (itemsEl) {
    itemsEl.innerHTML = Array(8).fill('<div class="menu-card skeleton" style="height:120px;width:100%"></div>').join('');
  }

  const [categories, allItems] = await Promise.all([
    window.api.getCategories(),
    window.api.getMenuItems()
  ]);
  
  POS.categories = categories.filter(c => c.active);
  POS.allItems = allItems.filter(i => i.active);
  
  renderCategories();
  renderItems();
}

function renderCategories() {
  const el = document.getElementById('pos-categories');
  const searchSection = document.getElementById('pos-search-section');
  const itemsEl = document.getElementById('pos-items');
  
  if (!el) return;
  
  const filteredCategories = POS.categories.filter(c => 
    c.name.toLowerCase().includes(POS.categorySearchQuery.toLowerCase())
  );

  el.innerHTML = filteredCategories.map(c => `
    <button class="cat-btn ${POS.selectedCategoryId === c.id ? 'active' : ''}" onclick="selectCategory(${c.id})" style="border-left: 4px solid ${c.color}">
      <span class="cat-icon">${c.icon}</span>
      <span class="cat-label">${c.name}</span>
    </button>
  `).join('');

  el.style.display = 'flex'; // Always show categories
  el.style.flexDirection = 'column';
  el.style.gap = '8px';
  el.style.padding = '12px';
  
  if (searchSection) {
    searchSection.style.display = POS.selectedCategoryId ? 'block' : 'none';
  }
  
  if (itemsEl) {
    itemsEl.style.display = 'flex'; // Always show items section
  }
  
  // Auto-select first category if none selected
  if (!POS.selectedCategoryId && filteredCategories.length > 0) {
    selectCategory(filteredCategories[0].id);
  } else if (!POS.selectedCategoryId) {
    itemsEl.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--text-muted)">
        <span style="font-size:48px">👈</span>
        <span style="margin-top:16px;font-weight:700">Select a category</span>
      </div>
    `;
  }

  if (POS.selectedCategoryId) {
    renderItems();
  }
}

function handleSearch(query) {
  POS.searchQuery = query.toLowerCase();
  renderItems();
}

function handleCategorySearch(query) {
  POS.categorySearchQuery = query;
  renderCategories();
}

function selectCategory(id) {
  POS.selectedCategoryId = id;
  POS.searchQuery = '';
  renderCategories();
}

function goBackToCategories() {
  POS.selectedCategoryId = null;
  POS.searchQuery = '';
  renderCategories();
}

function renderItems() {
  const el = document.getElementById('pos-items');
  if (!el || !POS.selectedCategoryId) return;
  
  let items = POS.allItems.filter(i => i.category_id === POS.selectedCategoryId);
  
  // Apply search filter if query exists
  if (POS.searchQuery) {
    items = items.filter(i => 
      i.name.toLowerCase().includes(POS.searchQuery) || 
      (i.description && i.description.toLowerCase().includes(POS.searchQuery))
    );
  }
  
  if (items.length === 0) {
    el.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:40px;grid-column:1/-1">No items found</div>';
    return;
  }
  
  // Grid layout
  el.style.display = 'grid';
  el.style.gridTemplateColumns = 'repeat(auto-fill, minmax(140px, 1fr))';
  el.style.gap = '12px';
  el.style.alignContent = 'start';
  el.style.padding = '12px';

  el.innerHTML = items.map(item => {
    const price = item.has_sizes && item.sizes.length > 0 ? `From ${currency(Math.min(...item.sizes.map(s => s.price)))}` : currency(item.base_price);
    return `
    <div class="menu-card" onclick="addItemToCart(${item.id})">
      ${item.image ? `<img src="${item.image}" alt="${item.name}" class="item-image" onerror="this.style.display='none'">` : `<span class="item-emoji">${getCategoryIcon(item.category_id)}</span>`}
      <div class="item-name">${item.name}</div>
      <div class="item-price">${price}</div>
    </div>`;
  }).join('');
}

function getCategoryIcon(catId) {
  const cat = POS.categories.find(c => c.id === catId);
  return cat ? cat.icon : '🍽️';
}

async function startNewOrder() {
  // This function is now called from resetPOSFlow, which shows order type selection
  // For takeaway/delivery, we need customer info modal
  if (POS.orderType === 'takeaway' || POS.orderType === 'delivery') {
    await showCustomerInfoModal();
  } else {
    // Dine-in should go through table selection
    renderOrderTypeSelection();
  }
}

async function showCustomerInfoModal() {
  openModal('Customer Information', `
    <div class="form-group">
      <label>Customer Phone (optional)</label>
      <div style="display:flex;gap:8px">
        <input class="form-control" type="text" id="new-cust-phone" placeholder="Phone number" oninput="lookupCustomer(this.value)">
        <button class="btn btn-secondary btn-sm" onclick="lookupCustomer(document.getElementById('new-cust-phone').value)">🔍</button>
      </div>
    </div>
    <div id="customer-lookup-result"></div>
    <div class="form-group mt-12">
      <label>Customer Name</label>
      <input class="form-control" type="text" id="new-cust-name" placeholder="Customer name">
    </div>
    ${POS.orderType === 'delivery' ? `
    <div class="form-group mt-12">
      <label>Delivery Address</label>
      <textarea class="form-control" id="new-cust-address" placeholder="Full address" rows="2"></textarea>
    </div>
    <div class="form-group mt-12">
      <label>Delivery Boy Name</label>
      <input class="form-control" type="text" id="new-delivery-boy" placeholder="Delivery boy name">
    </div>
    ` : ''}
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px">
      <button class="btn btn-secondary" onclick="closeModal();renderOrderTypeSelection()">Cancel</button>
      <button class="btn btn-primary" onclick="confirmTakeawayDeliveryOrder()">Create Order</button>
    </div>
  `);
}

async function confirmTakeawayDeliveryOrder() {
  const phone = document.getElementById('new-cust-phone')?.value?.trim();
  const name = document.getElementById('new-cust-name')?.value?.trim();
  const address = document.getElementById('new-cust-address')?.value?.trim();
  const deliveryBoy = document.getElementById('new-delivery-boy')?.value?.trim();
  
  let customerId = null;
  if (phone || name) {
    if (POS._foundCustomer) {
      customerId = POS._foundCustomer.id;
    } else if (phone || name) {
      const res = await window.api.saveCustomer({ name: name || 'Guest', phone: phone || null, address: address || '' });
      customerId = res ? res.id : null;
    }
  }
  
  const result = await window.api.createOrder({
    order_type: POS.orderType,
    table_id: null,
    customer_id: customerId,
    customer_name: name || '',
    customer_phone: phone || '',
    customer_address: address || '',
    delivery_boy: deliveryBoy || '',
  });
  
  if (result.success) {
    POS.currentOrder = { 
      id: result.id, 
      order_number: result.order_number, 
      order_type: POS.orderType, 
      customer_name: name || '', 
      customer_phone: phone || '',
      delivery_boy: deliveryBoy || ''
    };
    POS.cart = [];
    closeModal();
    POS.flowStep = 'categories';
    showCategoriesAfterOrder();
    renderCart();
    renderCategories();
    updateOrderTypeHeader();
    toast('Order created: #' + result.order_number, 'success');
  }
}

function selectOrderType(type) {
  POS.orderType = type;
  document.querySelectorAll('#ot-dine, #ot-take, #ot-del').forEach(b => b.classList.remove('active'));
  const map = { dine_in: 'ot-dine', takeaway: 'ot-take', delivery: 'ot-del' };
  document.getElementById(map[type])?.classList.add('active');
  
  document.getElementById('table-section').style.display = type === 'dine_in' ? '' : 'none';
  document.getElementById('address-section').style.display = type === 'delivery' ? '' : 'none';
}

async function lookupCustomer(phone) {
  if (!phone || phone.length < 5) return;
  const cust = await window.api.getCustomerByPhone(phone);
  const el = document.getElementById('customer-lookup-result');
  if (cust) {
    el.innerHTML = `<div style="background:var(--accent-glow);border:1px solid var(--accent);border-radius:8px;padding:10px;margin-top:8px">
      <div style="font-weight:700;color:var(--accent)">✅ Returning Customer</div>
      <div style="font-size:13px;margin-top:4px">${cust.name} | ${cust.total_orders} orders | ${currency(cust.total_spent)} spent</div>
    </div>`;
    document.getElementById('new-cust-name').value = cust.name;
    if (cust.address) document.getElementById('new-cust-address').value = cust.address;
    POS._foundCustomer = cust;
  } else {
    el.innerHTML = `<div style="color:var(--text-muted);font-size:12px;margin-top:4px">New customer</div>`;
    POS._foundCustomer = null;
  }
}

async function confirmNewOrder() {
  const phone = document.getElementById('new-cust-phone')?.value?.trim();
  const name = document.getElementById('new-cust-name')?.value?.trim();
  const address = document.getElementById('new-cust-address')?.value?.trim();
  const tableId = document.getElementById('sel-table')?.value;
  
  let customerId = null;
  if (phone || name) {
    if (POS._foundCustomer) {
      customerId = POS._foundCustomer.id;
    } else if (phone || name) {
      const res = await window.api.saveCustomer({ name: name || 'Guest', phone: phone || null, address: address || '' });
      customerId = res.id;
    }
  }
  
  const result = await window.api.createOrder({
    order_type: POS.orderType,
    table_id: tableId ? parseInt(tableId) : null,
    customer_id: customerId,
    customer_name: name || '',
    customer_phone: phone || '',
    customer_address: address || '',
  });
  
  if (result.success) {
    POS.currentOrder = { id: result.id, order_number: result.order_number, order_type: POS.orderType, table_id: tableId ? parseInt(tableId) : null, customer_name: name || '', customer_phone: phone || '' };
    POS.cart = [];
    closeModal();
    renderCart();
    renderCategories(); // Show categories after order creation
    toast('Order created: #' + result.order_number, 'success');
  }
}

function canModifyPOSOrder(order = POS.currentOrder) {
  if (!order) return false;
  return order.payment_status !== 'paid' && order.status !== 'closed' && order.status !== 'cancelled';
}

async function addItemToCart(itemId) {
  if (!POS.currentOrder) {
    toast('Please create an order first', 'error');
    return;
  }
  if (!canModifyPOSOrder()) {
    toast('This order cannot be edited because it is already paid or closed.', 'error');
    return;
  }
  
  const item = POS.allItems.find(i => i.id === itemId);
  if (!item) return;
  
  // If item has sizes, show size picker
  if (item.has_sizes && item.sizes.length > 0) {
    showSizePicker(item);
    return;
  }
  
  // If item has extras
  if (item.extras && item.extras.length > 0) {
    showExtrasPicker(item, null, item.base_price);
    return;
  }
  
  // Direct add
  await addToCartFinal(item, null, item.base_price, []);
}

function showSizePicker(item) {
  const sizeButtons = item.sizes.map(s => `
    <button class="payment-method-btn" onclick="selectSize(${item.id}, ${s.id}, '${s.name}', ${s.price})">
      <span class="pm-icon" style="font-size:18px">${s.name}</span>
      <span class="pm-label">${currency(s.price)}</span>
    </button>`).join('');
  
  openModal(`Select Size — ${item.name}`, `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:10px">
      ${sizeButtons}
    </div>
    <div style="margin-top:16px;text-align:right">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    </div>
  `);
  
  window._pendingItem = item;
}

function selectSize(itemId, sizeId, sizeName, sizePrice) {
  const item = window._pendingItem;
  closeModal();
  
  if (item.extras && item.extras.length > 0) {
    showExtrasPicker(item, sizeName, sizePrice);
  } else {
    addToCartFinal(item, sizeName, sizePrice, []);
  }
}

function showExtrasPicker(item, sizeName, basePrice) {
  const selectedExtras = [];
  
  const extraRows = item.extras.map(ex => `
    <label style="display:flex;align-items:center;gap:10px;padding:8px;background:var(--bg-tertiary);border-radius:8px;cursor:pointer">
      <input type="checkbox" onchange="toggleExtra(this, ${ex.id}, '${ex.name}', ${ex.price})" style="width:16px;height:16px;accent-color:var(--accent)">
      <span style="flex:1">${ex.name}</span>
      <span style="color:var(--accent);font-weight:700">+${currency(ex.price)}</span>
    </label>`).join('');
  
  openModal(`Extras — ${item.name}`, `
    <p style="color:var(--text-muted);margin-bottom:12px;font-size:13px">Select optional extras:</p>
    <div style="display:flex;flex-direction:column;gap:6px" id="extras-list">
      ${extraRows}
    </div>
    <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="confirmExtras(${item.id}, '${sizeName || ''}', ${basePrice})">Add to Order</button>
    </div>
  `);
  
  window._pendingItem = item;
  window._selectedExtras = [];
}

window.toggleExtra = function(checkbox, id, name, price) {
  if (!window._selectedExtras) window._selectedExtras = [];
  if (checkbox.checked) {
    window._selectedExtras.push({ id, name, price });
  } else {
    window._selectedExtras = window._selectedExtras.filter(e => e.id !== id);
  }
};

async function confirmExtras(itemId, sizeName, basePrice) {
  const item = POS.allItems.find(i => i.id === itemId);
  const extras = window._selectedExtras || [];
  closeModal();
  await addToCartFinal(item, sizeName || null, basePrice, extras);
}

async function addToCartFinal(item, sizeName, price, extras) {
  const extrasPrice = extras.reduce((s, e) => s + e.price, 0);
  const totalPrice = price + extrasPrice;
  
  const cartItem = {
    item_id: item.id,
    item_name: item.name,
    size_name: sizeName,
    unit_price: price,
    quantity: 1,
    extras: extras,
    extras_price: extrasPrice,
    total_price: totalPrice,
  };
  
  const result = await window.api.addOrderItems({ order_id: POS.currentOrder.id, items: [cartItem] });
  if (result.success) {
    // Refresh order from DB
    const order = await window.api.getOrder(POS.currentOrder.id);
    POS.cart = order.items;
    POS.currentOrder = { ...POS.currentOrder, ...order };
    renderCart();
  }
}

function renderCart() {
  const headerEl = document.getElementById('pos-order-header');
  const cartEl = document.getElementById('pos-cart');
  const summaryEl = document.getElementById('pos-summary');
  const actionsEl = document.getElementById('pos-actions');
  if (!cartEl) return;
  
  if (!POS.currentOrder) {
    document.getElementById('order-title').textContent = 'No Active Order';
    document.getElementById('order-meta').innerHTML = '';
    cartEl.innerHTML = `<div class="cart-empty"><span style="font-size:40px">🛒</span><span>Start a new order</span></div>`;
    summaryEl.style.display = 'none';
    actionsEl.style.display = 'none';
    return;
  }
  
  const orderReadOnly = !canModifyPOSOrder();
  document.getElementById('order-title').textContent = `Order #${POS.currentOrder.order_number}${orderReadOnly ? ' — Read-only' : ''}`;
  
  const typeBadgeColors = { dine_in: 'var(--accent)', takeaway: 'var(--blue)', delivery: 'var(--purple)' };
  document.getElementById('order-meta').innerHTML = `
    <span class="badge" style="background:${typeBadgeColors[POS.currentOrder.order_type]}22;color:${typeBadgeColors[POS.currentOrder.order_type]}">${orderTypeLabel(POS.currentOrder.order_type)}</span>
    ${POS.currentOrder.customer_name ? `<span style="font-size:12px;color:var(--text-muted)">👤 ${POS.currentOrder.customer_name}</span>` : ''}
    ${POS.currentOrder.table_id ? `<span class="badge badge-blue">🪑 Table ${POS.currentOrder.table_id}</span>` : ''}
    ${orderReadOnly ? `<span style="font-size:12px;color:var(--orange);font-weight:700;margin-left:8px">Read-only order</span>` : ''}
  `;
  
  if (!POS.cart || POS.cart.length === 0) {
    cartEl.innerHTML = `<div class="cart-empty"><span style="font-size:30px">🛒</span><span style="font-size:13px">Add items from menu</span></div>`;
  } else {
    cartEl.innerHTML = POS.cart.map(item => {
      const extrasText = item.extras ? (() => { try { const e = Array.isArray(item.extras) ? item.extras : JSON.parse(item.extras); return e.map(x => x.name).join(', '); } catch { return ''; } })() : '';
      return `
      <div class="cart-item">
        <div style="flex:1;min-width:0">
          <div class="cart-item-name">${item.item_name}</div>
          ${item.size_name ? `<div class="cart-item-size">${item.size_name}</div>` : ''}
          ${extrasText ? `<div class="cart-item-extras">+${extrasText}</div>` : ''}
        </div>
        <div class="cart-qty-btns">
          ${orderReadOnly ? `<span class="qty-display">${item.quantity}</span>` : `
            <button class="qty-btn" onclick="changeQty(${item.id}, ${item.quantity - 1})">−</button>
            <span class="qty-display">${item.quantity}</span>
            <button class="qty-btn" onclick="changeQty(${item.id}, ${item.quantity + 1})">+</button>
          `}
        </div>
        <span class="cart-item-price">${currency(item.total_price)}</span>
        ${orderReadOnly ? '' : `<button class="remove-item-btn" onclick="removeCartItem(${item.id})">✕</button>`}
      </div>`;
    }).join('');
  }
  
  // Update summary
  const subtotal = POS.currentOrder.subtotal || 0;
  const tax = POS.currentOrder.tax || 0;
  const total = POS.currentOrder.total || 0;
  
  document.getElementById('s-subtotal').textContent = currency(subtotal);
  document.getElementById('s-tax').textContent = currency(tax);
  document.getElementById('s-tax-row').style.display = tax > 0 ? '' : 'none';
  document.getElementById('s-total').textContent = currency(total);
  
  summaryEl.style.display = '';
  actionsEl.style.display = orderReadOnly ? 'none' : '';
}

async function changeQty(itemId, newQty) {
  if (!canModifyPOSOrder()) {
    toast('This order cannot be edited because it is already paid or closed.', 'error');
    return;
  }
  if (newQty < 1) {
    removeCartItem(itemId);
    return;
  }
  await window.api.updateOrderItemQty({ id: itemId, quantity: newQty });
  const order = await window.api.getOrder(POS.currentOrder.id);
  POS.cart = order.items;
  POS.currentOrder = { ...POS.currentOrder, ...order };
  renderCart();
}

async function removeCartItem(itemId) {
  if (!canModifyPOSOrder()) {
    toast('This order cannot be edited because it is already paid or closed.', 'error');
    return;
  }
  await window.api.removeOrderItem(itemId);
  const order = await window.api.getOrder(POS.currentOrder.id);
  POS.cart = order.items;
  POS.currentOrder = { ...POS.currentOrder, ...order };
  renderCart();
}

async function printKitchenSlip() {
  if (!POS.currentOrder) return;
  const order = await window.api.getOrder(POS.currentOrder.id);
  const unprintedItems = order.items.filter(i => !i.printed);
  
  if (unprintedItems.length === 0) {
    toast('No new items to print', 'info');
    return;
  }
  
  // Get KOT count for this order to determine slip number
  const kotResult = await window.api.getOrderKOTs(order.id);
  const kotCount = kotResult.success ? (kotResult.kots?.length || 0) : 0;
  const kotNumber = kotCount + 1;
  
  // Create KOT record
  await window.api.createKOT({
    orderId: order.id,
    tableNumber: order.table_name || order.table_id,
    items: unprintedItems.map(i => ({ id: i.id, name: i.item_name, qty: i.quantity }))
  });
  
  const slip = buildKitchenSlip(order, unprintedItems, APP.settings, kotNumber);
  
  executePrint(slip, { onSuccess: async () => {
    await window.api.markItemsPrinted(order.id);
    const updatedOrder = await window.api.getOrder(order.id);
    
    // Auto-remove from cart and move to orders
    POS.currentOrder = null;
    POS.cart = [];
    POS.flowStep = 'order_type';
    renderCart();
    renderOrderTypeSelection();
    
    toast(`KOT Slip #${kotNumber} printed! Order moved to All Orders.`, 'success');
  }});
}

function addMoreItems() {
  if (!POS.currentOrder) {
    toast('No active order to edit', 'error');
    return;
  }
  
  // Show categories and items for adding more items
  POS.flowStep = 'categories';
  renderCategories();
  renderItems();
  toast('Select items from the menu to add to this order', 'info');
}

async function cancelCurrentOrder() {
  if (!POS.currentOrder) return;
  if (!canModifyPOSOrder()) {
    toast('This order cannot be cancelled because it is already paid or closed.', 'error');
    return;
  }
  if (confirm('Cancel this order?')) {
    await window.api.cancelOrder(POS.currentOrder.id);
    POS.currentOrder = null;
    POS.cart = [];
    renderCart();
    toast('Order cancelled', 'info');
  }
}

function openPaymentModal() {
  if (!POS.currentOrder || !POS.cart.length) {
    toast('No items in order', 'error');
    return;
  }
  if (!canModifyPOSOrder()) {
    toast('This order cannot be paid again because it is already paid or closed.', 'error');
    return;
  }
  
  // Check if all items have been printed (kitchen slip)
  const unprintedItems = POS.cart.filter(item => !item.printed);
  if (unprintedItems.length > 0) {
    toast('Please print kitchen slip first!', 'error');
    return;
  }
  
  const total = POS.currentOrder.total || 0;
  const subtotal = POS.currentOrder.subtotal || 0;
  const tax = POS.currentOrder.tax || 0;
  const defaultTaxDesc = APP.settings.tax_description || 'GST';
  
  openModal('Complete Payment', `
    <div style="text-align:center;margin-bottom:16px">
      <div style="font-size:14px;color:var(--text-muted)">Order #${POS.currentOrder.order_number}</div>
      <div style="font-size:36px;font-weight:800;color:var(--accent);font-family:var(--font-mono)" id="pay-total-display">${currency(total)}</div>
    </div>
    
    <div class="grid-2" style="gap:12px">
      <div class="form-group">
        <label>Discount Type</label>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm active" id="dt-fixed" onclick="selectDiscountType('fixed')">Fixed</button>
          <button class="btn btn-secondary btn-sm" id="dt-percent" onclick="selectDiscountType('percentage')">%</button>
        </div>
      </div>
      <div class="form-group">
        <label>Discount</label>
        <input class="form-control" type="number" id="pay-discount" value="0" min="0" oninput="updatePayCalc()">
      </div>
    </div>
    
    <div class="grid-2 mt-12" style="gap:12px">
      <div class="form-group">
        <label>Tax Description</label>
        <input class="form-control" type="text" id="pay-tax-desc" value="${defaultTaxDesc}" placeholder="e.g., GST">
      </div>
    </div>
    
    <div style="font-size:13px;color:var(--text-muted);margin:16px 0">Payment Method</div>
    <div class="payment-methods">
      <button class="payment-method-btn active" id="pm-cash" onclick="selectPM('cash')">
        <span class="pm-icon">💵</span><span class="pm-label">Cash</span>
      </button>
      <button class="payment-method-btn" id="pm-online" onclick="selectPM('online')">
        <span class="pm-icon">📱</span><span class="pm-label">Online</span>
      </button>
      <button class="payment-method-btn" id="pm-bank" onclick="selectPM('bank')">
        <span class="pm-icon">🏦</span><span class="pm-label">Bank Transfer</span>
      </button>
      <button class="payment-method-btn" id="pm-wallet" onclick="selectPM('wallet')">
        <span class="pm-icon">💳</span><span class="pm-label">Wallet</span>
      </button>
    </div>
    
    <div class="form-group mt-12">
      <label>Amount Received</label>
      <input class="form-control" type="number" id="pay-amount" value="${total}" min="0" step="1" oninput="updatePayCalc()">
    </div>
    
    <div class="change-display" id="change-display">
      <div style="font-size:12px;color:var(--text-muted)">Change</div>
      <div class="change-amount" id="change-val">${currency(0)}</div>
    </div>
    
    <div style="display:flex;gap:10px;margin-top:16px">
      <button class="btn btn-secondary" style="flex:1" onclick="closeModal()">Cancel</button>
      <button class="btn btn-secondary" style="flex:1" onclick="printDraftBill()">🖨️ Print Bill</button>
      <button class="btn btn-success" style="flex:2" onclick="processPayment()">✓ Complete Payment</button>
    </div>
  `);
  
  window._selectedPM = 'cash';
  window._discountType = 'fixed';
}

window.selectPM = function(method) {
  window._selectedPM = method;
  document.querySelectorAll('.payment-method-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`pm-${method}`)?.classList.add('active');
};

window.selectDiscountType = function(type) {
  window._discountType = type;
  document.querySelectorAll('#dt-fixed, #dt-percent').forEach(b => b.classList.remove('active'));
  document.getElementById(`dt-${type}`)?.classList.add('active');
  updatePayCalc();
};

window.updatePayCalc = function() {
  const subtotal = POS.currentOrder.subtotal || 0;
  const tax = POS.currentOrder.tax || 0;
  const originalTotal = subtotal + tax;
  const discountInput = parseFloat(document.getElementById('pay-discount')?.value || 0);
  
  let discountAmount = 0;
  let discountPercentage = 0;
  
  if (window._discountType === 'percentage') {
    discountPercentage = discountInput;
    discountAmount = (originalTotal * discountPercentage) / 100;
  } else {
    discountAmount = discountInput;
    discountPercentage = 0;
  }
  
  const finalTotal = Math.max(0, originalTotal - discountAmount);
  const paid = parseFloat(document.getElementById('pay-amount')?.value || 0);
  const change = Math.max(0, paid - finalTotal);
  
  // Update the total display
  const totalDisplay = document.getElementById('pay-total-display');
  if (totalDisplay) {
    totalDisplay.textContent = currency(finalTotal);
  }
  
  const changeEl = document.getElementById('change-val');
  if (changeEl) {
    changeEl.textContent = currency(change);
    changeEl.style.color = change > 0 ? 'var(--green)' : 'var(--text-muted)';
  }
};

window.printDraftBill = async function() {
  const discountInput = parseFloat(document.getElementById('pay-discount')?.value || 0);
  const taxDescription = document.getElementById('pay-tax-desc')?.value.trim() || APP.settings.tax_description || 'GST';
  
  const subtotal = POS.currentOrder.subtotal || 0;
  const tax = POS.currentOrder.tax || 0;
  const originalTotal = subtotal + tax;
  
  let discountAmount = 0;
  let discountPercentage = 0;
  
  if (window._discountType === 'percentage') {
    discountPercentage = discountInput;
    discountAmount = (originalTotal * discountPercentage) / 100;
  } else {
    discountAmount = discountInput;
    discountPercentage = 0;
  }
  
  const total = Math.max(0, originalTotal - discountAmount);

  const draftOrder = { ...POS.currentOrder };
  draftOrder.discount = discountAmount;
  draftOrder.discount_type = window._discountType;
  draftOrder.discount_percentage = discountPercentage;
  draftOrder.tax_description = taxDescription;
  draftOrder.total = total;
  draftOrder.payment_status = 'unpaid';
  draftOrder.payment_method = window._selectedPM;

  const receiptHTML = buildReceipt(draftOrder, APP.settings);
  openPrintPreview(receiptHTML);
};

async function processPayment() {
  const discountInput = parseFloat(document.getElementById('pay-discount')?.value || 0);
  const paid = parseFloat(document.getElementById('pay-amount')?.value || 0);
  const taxDescription = document.getElementById('pay-tax-desc')?.value.trim() || APP.settings.tax_description || 'GST';
  
  const subtotal = POS.currentOrder.subtotal || 0;
  const tax = POS.currentOrder.tax || 0;
  const originalTotal = subtotal + tax;
  
  let discountAmount = 0;
  let discountPercentage = 0;
  
  if (window._discountType === 'percentage') {
    discountPercentage = discountInput;
    discountAmount = (originalTotal * discountPercentage) / 100;
  } else {
    discountAmount = discountInput;
    discountPercentage = 0;
  }
  
  const total = Math.max(0, originalTotal - discountAmount);
  
  if (paid < total) {
    toast('Amount paid is less than total', 'error');
    return;
  }
  
  const result = await window.api.completePayment({
    order_id: POS.currentOrder.id,
    payment_method: window._selectedPM,
    amount_paid: paid,
    discount: discountAmount,
    discount_type: window._discountType,
    discount_percentage: discountPercentage,
    tax_description: taxDescription,
  });
  
  if (result.success) {
    closeModal();
    const order = await window.api.getOrder(POS.currentOrder.id);
    
    // Store order for WhatsApp later
    window._completedOrder = order;
    window._changeAmount = result.change;
    
    // Table is freed automatically by the payment handler
    if (order.order_type === 'dine_in' && order.table_id) {
      toast(`Table freed: ${order.table_name || order.table_id}`, 'info');
    }
    
    // ===== 1-CLICK SILENT PRINT =====
    const receiptHTML = buildReceipt(order, APP.settings);
    await executePrint(receiptHTML, {
      onSuccess: async () => {
        toast(`✅ Payment complete! Change: ${currency(result.change)}`, 'success');
        logAudit('payment_complete', { order_id: order.id, order_number: order.order_number, total: order.total, payment_method: order.payment_method });
      },
      onError: () => {
        toast(`Payment saved — printer error. Change: ${currency(result.change)}`, 'warning');
      }
    });
    
    // Reset POS state
    POS.currentOrder = null;
    POS.cart = [];
    renderCart();
    
    // Show WhatsApp option if phone available
    if (window._completedOrder?.customer_phone) {
      setTimeout(() => {
        if (confirm('Send bill via WhatsApp?')) {
          const msg = buildWhatsAppMessage(window._completedOrder, APP.settings);
          window.api.openWhatsapp({ phone: window._completedOrder.customer_phone, message: msg });
        }
        window._completedOrder = null;
      }, 500);
    }
  }
}
