// Firebase API - Replaces Electron window.api
window.api = {};

// Ensure we have the database reference
const db = window.firebaseDatabase;

// ------------------------------
// Authentication
// ------------------------------
window.api.login = async ({ username, password }) => {
  // First, check users in Firebase
  const usersSnapshot = await db.ref('users').once('value');
  const users = usersSnapshot.val() || {};
  
  // Find user by username
  let foundUser = null;
  for (const [id, user] of Object.entries(users)) {
    if (user.username === username && user.password === password) {
      foundUser = { id, ...user };
      break;
    }
  }
  
  // If no user found in database, check for default admin
  if (!foundUser) {
    if (username === 'admin' && password === 'admin123') {
      // Create default admin user if not exists
      const defaultAdmin = {
        username: 'admin',
        password: 'admin123',
        name: 'Administrator',
        role: 'admin',
        createdAt: Date.now()
      };
      const newRef = db.ref('users').push();
      await newRef.set(defaultAdmin);
      foundUser = { id: newRef.key, ...defaultAdmin };
    }
  }
  
  return foundUser || null;
};

// ------------------------------
// Settings
// ------------------------------
window.api.getSettings = async () => {
  const snapshot = await db.ref('settings').once('value');
  let settings = snapshot.val();
  if (!settings) {
    // Default settings
    settings = {
      restaurant_name: 'CHEF & CHOICE',
      restaurant_address: '',
      restaurant_phone: '',
      currency: 'Rs.',
      theme: 'dark'
    };
    await db.ref('settings').set(settings);
  }
  return settings;
};

window.api.saveSettings = async (newSettings) => {
  const currentSettings = await window.api.getSettings();
  await db.ref('settings').set({ ...currentSettings, ...newSettings });
  return true;
};

// ------------------------------
// Menu (Categories & Items)
// ------------------------------
window.api.getCategories = async () => {
  const snapshot = await db.ref('categories').once('value');
  const categories = snapshot.val() || {};
  return Object.entries(categories).map(([id, cat]) => ({ id, ...cat }));
};

window.api.getFirebaseCategories = window.api.getCategories;

window.api.getMenuItems = async (categoryId = null) => {
  let snapshot;
  if (categoryId) {
    snapshot = await db.ref('items').orderByChild('categoryId').equalTo(categoryId).once('value');
  } else {
    snapshot = await db.ref('items').once('value');
  }
  const items = snapshot.val() || {};
  return Object.entries(items).map(([id, item]) => ({ id, ...item }));
};

window.api.getFirebaseMenuItems = window.api.getMenuItems;

window.api.addCategory = async (category) => {
  const newRef = db.ref('categories').push();
  await newRef.set(category);
  return { id: newRef.key, ...category };
};

window.api.updateCategory = async (id, category) => {
  await db.ref('categories/' + id).update(category);
  return true;
};

window.api.deleteCategory = async (id) => {
  await db.ref('categories/' + id).remove();
  // Also delete related items
  const itemsSnapshot = await db.ref('items').orderByChild('categoryId').equalTo(id).once('value');
  const items = itemsSnapshot.val() || {};
  for (const itemId of Object.keys(items)) {
    await db.ref('items/' + itemId).remove();
  }
  return true;
};

window.api.addMenuItem = async (item) => {
  const newRef = db.ref('items').push();
  await newRef.set(item);
  return { id: newRef.key, ...item };
};

window.api.updateMenuItem = async (id, item) => {
  await db.ref('items/' + id).update(item);
  return true;
};

window.api.deleteMenuItem = async (id) => {
  await db.ref('items/' + id).remove();
  return true;
};

// ------------------------------
// Orders
// ------------------------------
window.api.getOrders = async (filters = {}) => {
  const snapshot = await db.ref('orders').once('value');
  const orders = snapshot.val() || {};
  let orderList = Object.entries(orders).map(([id, order]) => ({ id, ...order }));
  
  // Apply filters
  if (filters.status) {
    orderList = orderList.filter(o => o.status === filters.status);
  }
  
  return orderList.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
};

window.api.getOrder = async (id) => {
  const snapshot = await db.ref('orders/' + id).once('value');
  return snapshot.val() ? { id, ...snapshot.val() } : null;
};

window.api.createOrder = async (order) => {
  const newRef = db.ref('orders').push();
  // Generate order number
  const date = new Date();
  const orderNumber = date.getFullYear().toString().slice(-2) + 
                      (date.getMonth() + 1).toString().padStart(2, '0') + 
                      date.getDate().toString().padStart(2, '0') + 
                      date.getHours().toString().padStart(2, '0') + 
                      date.getMinutes().toString().padStart(2, '0') + 
                      date.getSeconds().toString().padStart(2, '0');
  const orderData = {
    ...order,
    order_number: orderNumber,
    orderNumber: orderNumber,
    createdAt: Date.now(),
    created_at: Date.now(),
    status: order.status || 'open'
  };
  await newRef.set(orderData);
  return { id: newRef.key, ...orderData };
};

window.api.updateOrder = async (id, order) => {
  await db.ref('orders/' + id).update(order);
  return true;
};

window.api.markItemsPrinted = async (orderId) => {
  const order = await window.api.getOrder(orderId);
  if (order && order.items) {
    const updatedItems = order.items.map(item => ({ ...item, printed: true }));
    await db.ref('orders/' + orderId + '/items').set(updatedItems);
  }
  return true;
};

// ------------------------------
// Customers
// ------------------------------
window.api.getCustomers = async () => {
  const snapshot = await db.ref('customers').once('value');
  const customers = snapshot.val() || {};
  return Object.entries(customers).map(([id, cust]) => ({ id, ...cust }));
};

window.api.addCustomer = async (customer) => {
  const newRef = db.ref('customers').push();
  await newRef.set(customer);
  return { id: newRef.key, ...customer };
};

window.api.updateCustomer = async (id, customer) => {
  await db.ref('customers/' + id).update(customer);
  return true;
};

window.api.deleteCustomer = async (id) => {
  await db.ref('customers/' + id).remove();
  return true;
};

// ------------------------------
// Tables
// ------------------------------
window.api.getTables = async () => {
  const snapshot = await db.ref('tables').once('value');
  const tables = snapshot.val() || {};
  return Object.entries(tables).map(([id, table]) => ({ id, ...table }));
};

window.api.addTable = async (table) => {
  const newRef = db.ref('tables').push();
  await newRef.set(table);
  return { id: newRef.key, ...table };
};

window.api.updateTable = async (id, table) => {
  await db.ref('tables/' + id).update(table);
  return true;
};

window.api.deleteTable = async (id) => {
  await db.ref('tables/' + id).remove();
  return true;
};

// ------------------------------
// Expenses
// ------------------------------
window.api.getExpenses = async () => {
  const snapshot = await db.ref('expenses').once('value');
  const expenses = snapshot.val() || {};
  return Object.entries(expenses).map(([id, exp]) => ({ id, ...exp }));
};

window.api.addExpense = async (expense) => {
  const newRef = db.ref('expenses').push();
  await newRef.set({ ...expense, createdAt: Date.now(), created_at: Date.now() });
  return { id: newRef.key, ...expense };
};

window.api.deleteExpense = async (id) => {
  await db.ref('expenses/' + id).remove();
  return true;
};

// ------------------------------
// Users
// ------------------------------
window.api.getUsers = async () => {
  const snapshot = await db.ref('users').once('value');
  const users = snapshot.val() || {};
  return Object.entries(users).map(([id, user]) => ({ id, ...user }));
};

window.api.addUser = async (user) => {
  const newRef = db.ref('users').push();
  await newRef.set(user);
  return { id: newRef.key, ...user };
};

window.api.updateUser = async (id, user) => {
  await db.ref('users/' + id).update(user);
  return true;
};

window.api.deleteUser = async (id) => {
  await db.ref('users/' + id).remove();
  return true;
};

// ------------------------------
// Reports
// ------------------------------
window.api.getDayCloseSummary = async () => {
  const orders = await window.api.getOrders();
  const paidOrders = orders.filter(o => o.payment_status === 'paid' || o.paymentStatus === 'paid');
  
  // Calculate sales total
  const totalSales = paidOrders.reduce((sum, o) => sum + (parseFloat(o.total) || 0), 0);
  const totalOrders = paidOrders.length;
  
  // Get expenses
  const expenses = await window.api.getExpenses();
  const totalExpenses = expenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
  
  // Group by payment method
  const salesByMethod = {};
  paidOrders.forEach(order => {
    const method = order.payment_method || order.paymentMethod || 'cash';
    if (!salesByMethod[method]) {
      salesByMethod[method] = { payment_method: method, paymentMethod: method, total: 0, count: 0 };
    }
    salesByMethod[method].total += parseFloat(order.total) || 0;
    salesByMethod[method].count += 1;
  });
  
  // Group by order type
  const salesByType = {};
  paidOrders.forEach(order => {
    const type = order.order_type || order.orderType || 'dine-in';
    if (!salesByType[type]) {
      salesByType[type] = { order_type: type, orderType: type, total: 0, count: 0 };
    }
    salesByType[type].total += parseFloat(order.total) || 0;
    salesByType[type].count += 1;
  });
  
  return {
    salesTotal: { total: totalSales, count: totalOrders },
    salesByMethod: Object.values(salesByMethod),
    salesByType: Object.values(salesByType),
    expensesTotal: { total: totalExpenses },
    unpaidOrders: { count: orders.filter(o => (o.payment_status !== 'paid' && o.paymentStatus !== 'paid')).length }
  };
};

window.api.processDayClose = async (data) => {
  const newRef = db.ref('dayCloses').push();
  await newRef.set({
    ...data,
    closed_at: Date.now(),
    createdAt: Date.now(),
    ...(await window.api.getDayCloseSummary())
  });
  return true;
};

window.api.getDayCloseHistory = async () => {
  const snapshot = await db.ref('dayCloses').once('value');
  const history = snapshot.val() || {};
  return Object.entries(history).map(([id, h]) => ({ id, ...h }));
};

// ------------------------------
// Inventory
// ------------------------------
window.api.getInventoryItems = async () => {
  const snapshot = await db.ref('inventory').once('value');
  const items = snapshot.val() || {};
  return Object.entries(items).map(([id, item]) => ({ id, ...item }));
};

window.api.addInventoryItem = async (item) => {
  const newRef = db.ref('inventory').push();
  await newRef.set(item);
  return { id: newRef.key, ...item };
};

window.api.updateInventoryItem = async (id, item) => {
  await db.ref('inventory/' + id).update(item);
  return true;
};

window.api.deleteInventoryItem = async (id) => {
  await db.ref('inventory/' + id).remove();
  return true;
};

// ------------------------------
// Audit Log
// ------------------------------
window.api.getAuditLogs = async () => {
  const snapshot = await db.ref('audit').once('value');
  const logs = snapshot.val() || {};
  return Object.entries(logs).map(([id, log]) => ({ id, ...log }));
};

window.api.addAuditLog = async (log) => {
  const newRef = db.ref('audit').push();
  await newRef.set({ ...log, timestamp: Date.now(), createdAt: Date.now() });
  return { id: newRef.key, ...log };
};

// ------------------------------
// Printing
// ------------------------------
window.api.print = async (htmlContent) => {
  // For web, open print dialog
  const printWindow = window.open('', '_blank');
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.print();
  return true;
};

// ------------------------------
// Real-time listeners
// ------------------------------
let orderListenerRef = null;
let tableListenerRef = null;
let posOrderCallback = null;

window.api.onNewOnlineOrderReceived = (callback) => {
  db.ref('orders')
    .orderByChild('source')
    .startAt('web')
    .endAt('web\uf8ff')
    .on('child_added', (snapshot) => {
      callback([snapshot.key]);
    });
  // Also listen for android orders
  db.ref('orders')
    .orderByChild('source')
    .startAt('android')
    .endAt('android\uf8ff')
    .on('child_added', (snapshot) => {
      callback([snapshot.key]);
    });
};

window.api.removeFirebaseOrdersListener = () => {
  if (orderListenerRef) {
    db.ref('orders').off('value', orderListenerRef);
  }
  db.ref('orders').off();
};

window.api.removeFirebaseTablesListener = () => {
  if (tableListenerRef) {
    db.ref('tables').off('value', tableListenerRef);
  }
};

window.api.startPOSOrderListener = () => {
  orderListenerRef = db.ref('orders').on('value', (snapshot) => {
    if (posOrderCallback) {
      const orders = snapshot.val() || {};
      posOrderCallback(Object.entries(orders).map(([id, o]) => ({ id, ...o })));
    }
  });
};

window.api.onPOSOrdersUpdate = (callback) => {
  posOrderCallback = callback;
};

// ------------------------------
// Sync Functions
// ------------------------------
window.api.syncCategories = async () => {
  // No-op for web (already using Firebase)
  return true;
};
window.api.syncMenuItems = async () => {
  // No-op for web (already using Firebase)
  return true;
};
window.api.syncTables = async () => {
  // No-op for web (already using Firebase)
  return true;
};

// ------------------------------
// Utility functions
// ------------------------------
window.api.minimize = () => { /* no-op for web */ };
window.api.maximize = () => { /* no-op for web */ };
window.api.close = () => { /* no-op for web */ };

console.log('Firebase API initialized!');
