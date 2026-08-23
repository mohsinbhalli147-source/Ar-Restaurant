const { initializeApp } = require('firebase/app');
const {
  getDatabase,
  ref,
  get,
  onValue,
  update,
  remove,
  off,
  runTransaction,
  push
} = require('firebase/database');
// firebase-config.js is optional: the app works fully offline without it.
// Copy firebase-config.example.js -> firebase-config.js and fill in your keys to enable sync.
let firebaseConfig = null;
try {
  const cfg = require('./firebase-config');
  firebaseConfig = cfg.firebaseConfig || cfg;
} catch (e) {
  console.warn('firebase-config.js not found — online/Firebase sync is disabled (offline mode).');
}

let db = null;
let ordersRef = null;
let tablesRef = null;
let listenerFn = null;
let tablesListenerFn = null;

function initializeFirebase() {
  try {
    if (db) return true;
    if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.databaseURL) {
      return false; // offline mode
    }
    const app = initializeApp(firebaseConfig);
    db = getDatabase(app, firebaseConfig.databaseURL);
    console.log('Firebase Realtime Database connected:', firebaseConfig.databaseURL);
    return true;
  } catch (error) {
    console.error('Firebase initialization error:', error);
    return false;
  }
}

function ensureDb() {
  if (!db && !initializeFirebase()) {
    throw new Error('Firebase not initialized');
  }
  return db;
}

/** Map website order format → POS display format */
function normalizeOrder(id, raw) {
  if (!raw) return null;
  const posStatus = { new: 'pending', done: 'delivered' };
  const status = posStatus[raw.status] || raw.status || 'pending';
  return {
    id,
    source: raw.source || 'web',
    customerName: raw.customerName || '',
    customerPhone: raw.customerPhone || raw.phone || '',
    customerAddress: raw.customerAddress || raw.address || '',
    deliveryInstructions: raw.deliveryInstructions || raw.notes || '',
    items: (raw.items || []).map(i => ({
      name: i.name || i.itemName || 'Item',
      quantity: i.qty || i.quantity || 1,
      price: i.price || 0,
      size: i.size || null
    })),
    total: raw.total || raw.totalAmount || 0,
    totalAmount: raw.totalAmount || raw.total || 0,
    status,
    createdAt: raw.createdAt || (raw.timestamp ? new Date(raw.timestamp).toISOString() : new Date().toISOString()),
    timestamp: raw.timestamp || Date.now()
  };
}

function parseOrdersSnapshot(snap) {
  const data = snap.val();
  if (!data) return [];
  const orders = Object.entries(data).map(([id, v]) => normalizeOrder(id, v)).filter(Boolean);
  orders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  return orders;
}

async function getFirebaseOrders() {
  ensureDb();
  const snap = await get(ref(db, 'orders'));
  return parseOrdersSnapshot(snap);
}

async function getOrdersBySource(source) {
  const all = await getFirebaseOrders();
  if (source === 'web') {
    return all.filter(o => o.source === 'web' || o.source === 'website');
  }
  if (source === 'android') {
    return all.filter(o => o.source === 'android');
  }
  return all.filter(o => o.source === source);
}

async function getOrderById(orderId) {
  ensureDb();
  const snap = await get(ref(db, 'orders/' + orderId));
  if (!snap.exists()) throw new Error('Order not found');
  return normalizeOrder(orderId, snap.val());
}

function toRtdbStatus(posStatus) {
  const map = { pending: 'new', delivered: 'done' };
  return map[posStatus] || posStatus;
}

async function updateOrderStatus(orderId, status) {
  ensureDb();
  await update(ref(db, 'orders/' + orderId), {
    status: toRtdbStatus(status),
    updatedAt: new Date().toISOString()
  });
  return { success: true };
}

async function updateOrder(orderId, data) {
  ensureDb();
  const payload = { ...data, updatedAt: new Date().toISOString() };
  if (payload.status) payload.status = toRtdbStatus(payload.status);
  await update(ref(db, 'orders/' + orderId), payload);
  return { success: true };
}

async function deleteOrder(orderId) {
  ensureDb();
  await remove(ref(db, 'orders/' + orderId));
  return { success: true };
}

function listenToOrders(callback) {
  ensureDb();
  stopListening();
  ordersRef = ref(db, 'orders');
  listenerFn = (snap) => {
    try {
      callback(parseOrdersSnapshot(snap));
    } catch (err) {
      console.error('Order listener error:', err);
    }
  };
  onValue(ordersRef, listenerFn);
  return stopListening;
}

function stopListening() {
  if (ordersRef && listenerFn) {
    try {
      off(ordersRef, 'value', listenerFn);
    } catch (err) {
      console.error('Error stopping order listener:', err);
    }
    ordersRef = null;
    listenerFn = null;
  }
}

// --- TABLES SYNC ---

async function getFirebaseTables() {
  ensureDb();
  const snap = await get(ref(db, 'tables'));
  const data = snap.val();
  if (!data) return [];
  return Object.entries(data).map(([id, v]) => ({ id, ...v }));
}

async function updateFirebaseTable(tableId, data) {
  ensureDb();
  await update(ref(db, 'tables/' + tableId), data);
  return { success: true };
}

/**
 * Lock table using Firebase transaction to prevent race conditions
 * Only locks for Dine-In orders
 */
async function lockTableWithTransaction(tableId, orderId) {
  ensureDb();
  const tableRef = ref(db, 'tables/' + tableId);
  
  return new Promise((resolve, reject) => {
    runTransaction(tableRef, (tableData) => {
      if (!tableData) return null;
      
      // Only lock if available and not already locked
      if (tableData.status === 'available' || !tableData.status) {
        return { ...tableData, status: 'occupied', locked_by: orderId, locked_at: Date.now() };
      }
      
      // Table already occupied, reject transaction
      return; // This will abort the transaction
    }, (error, committed, snapshot) => {
      if (error) {
        reject(error);
      } else if (!committed) {
        reject(new Error('Table already occupied or not available'));
      } else {
        resolve({ success: true, table: snapshot.val() });
      }
    });
  });
}

/**
 * Unlock table using Firebase transaction
 */
async function unlockTableWithTransaction(tableId) {
  ensureDb();
  const tableRef = ref(db, 'tables/' + tableId);
  
  return new Promise((resolve, reject) => {
    runTransaction(tableRef, (tableData) => {
      if (!tableData) return null;
      return { ...tableData, status: 'available', locked_by: null, locked_at: null };
    }, (error, committed, snapshot) => {
      if (error) {
        reject(error);
      } else {
        resolve({ success: true, table: snapshot.val() });
      }
    });
  });
}

function listenToTables(callback) {
  ensureDb();
  stopListeningTables();
  tablesRef = ref(db, 'tables');
  tablesListenerFn = (snap) => {
    try {
      const data = snap.val();
      const tables = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })) : [];
      callback(tables);
    } catch (err) {
      console.error('Table listener error:', err);
    }
  };
  onValue(tablesRef, tablesListenerFn);
  return stopListeningTables;
}

function stopListeningTables() {
  if (tablesRef && tablesListenerFn) {
    try {
      off(tablesRef, 'value', tablesListenerFn);
    } catch (err) {
      console.error('Error stopping table listener:', err);
    }
    tablesRef = null;
    tablesListenerFn = null;
  }
}

// --- POS ORDERS SYNC (for multi-device waiter/cashier) ---

async function createPOSOrder(orderData) {
  ensureDb();
  const posOrdersRef = ref(db, 'pos_orders');
  const newOrderRef = push(posOrdersRef);
  const orderId = newOrderRef.key;
  
  const payload = {
    ...orderData,
    id: orderId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  await update(ref(db, 'pos_orders/' + orderId), payload);
  return { success: true, id: orderId };
}

async function updatePOSOrder(orderId, data) {
  ensureDb();
  const payload = { ...data, updatedAt: new Date().toISOString() };
  await update(ref(db, 'pos_orders/' + orderId), payload);
  return { success: true };
}

async function deletePOSOrder(orderId) {
  ensureDb();
  await remove(ref(db, 'pos_orders/' + orderId));
  return { success: true };
}

async function getPOSOrders() {
  ensureDb();
  const snap = await get(ref(db, 'pos_orders'));
  const data = snap.val();
  if (!data) return [];
  return Object.entries(data).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

async function getPOSOrderById(orderId) {
  ensureDb();
  const snap = await get(ref(db, 'pos_orders/' + orderId));
  if (!snap.exists()) throw new Error('POS Order not found');
  return { id: orderId, ...snap.val() };
}

function listenToPOSOrders(callback) {
  ensureDb();
  const posOrdersRef = ref(db, 'pos_orders');
  const listener = (snap) => {
    try {
      const data = snap.val();
      const orders = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })) : [];
      callback(orders);
    } catch (err) {
      console.error('POS order listener error:', err);
    }
  };
  onValue(posOrdersRef, listener);
  return () => off(posOrdersRef, 'value', listener);
}

// --- MENU ITEMS SYNC ---

async function syncMenuItems(menuItems) {
  ensureDb();
  const menuRef = ref(db, 'menu_items');
  const payload = {};
  menuItems.forEach(item => {
    payload[item.id] = {
      id: item.id,
      name: item.name,
      category_id: item.category_id,
      price: item.price,
      cost_price: item.cost_price,
      is_available: item.is_available,
      image_url: item.image_url,
      description: item.description,
      updated_at: new Date().toISOString()
    };
  });
  await update(menuRef, payload);
  return { success: true };
}

async function getMenuItems() {
  ensureDb();
  const snap = await get(ref(db, 'menu_items'));
  const data = snap.val();
  if (!data) return [];
  return Object.entries(data).map(([id, v]) => ({ id, ...v }));
}

async function syncCategories(categories) {
  ensureDb();
  const catRef = ref(db, 'categories');
  const payload = {};
  categories.forEach(cat => {
    if (!cat || !cat.id) return; // Skip invalid categories
    payload[cat.id] = {
      id: cat.id,
      name: cat.name || '',
      display_order: cat.display_order !== undefined ? cat.display_order : (cat.sort_order !== undefined ? cat.sort_order : 0),
      is_active: cat.is_active !== undefined ? cat.is_active : (cat.active !== undefined ? cat.active : 1),
      updated_at: new Date().toISOString()
    };
  });
  await update(catRef, payload);
  return { success: true };
}

async function getCategories() {
  ensureDb();
  const snap = await get(ref(db, 'categories'));
  const data = snap.val();
  if (!data) return [];
  return Object.entries(data).map(([id, v]) => ({ id, ...v }));
}

// --- REPORTS SYNC FOR ONLINE DASHBOARD ---

async function syncDailyReport(date, reportData) {
  ensureDb();
  const reportRef = ref(db, `reports/daily/${date}`);
  const payload = {
    date,
    sales: reportData.sales || { total: 0, count: 0 },
    byType: reportData.byType || [],
    bySource: reportData.bySource || [],
    topItems: reportData.topItems || [],
    expenses: reportData.expenses || { total: 0 },
    byPaymentMethod: reportData.byPaymentMethod || [],
    updatedAt: new Date().toISOString()
  };
  await update(reportRef, payload);
  return { success: true };
}

async function syncMonthlyReport(month, reportData) {
  ensureDb();
  const reportRef = ref(db, `reports/monthly/${month}`);
  const payload = {
    month,
    sales: reportData.sales || { total: 0, count: 0 },
    daily: reportData.daily || [],
    bySource: reportData.bySource || [],
    topItems: reportData.topItems || [],
    expenses: reportData.expenses || { total: 0 },
    byPaymentMethod: reportData.byPaymentMethod || [],
    updatedAt: new Date().toISOString()
  };
  await update(reportRef, payload);
  return { success: true };
}

async function getDailyReport(date) {
  ensureDb();
  const snap = await get(ref(db, `reports/daily/${date}`));
  if (!snap.exists()) return null;
  return snap.val();
}

async function getMonthlyReport(month) {
  ensureDb();
  const snap = await get(ref(db, `reports/monthly/${month}`));
  if (!snap.exists()) return null;
  return snap.val();
}

async function syncRealtimeStats(stats) {
  ensureDb();
  const statsRef = ref(db, 'realtime_stats');
  const payload = {
    todaySales: stats.todaySales || 0,
    todayOrders: stats.todayOrders || 0,
    activeTables: stats.activeTables || 0,
    pendingOrders: stats.pendingOrders || 0,
    lastUpdated: new Date().toISOString()
  };
  await update(statsRef, payload);
  return { success: true };
}

async function getRealtimeStats() {
  ensureDb();
  const snap = await get(ref(db, 'realtime_stats'));
  if (!snap.exists()) return null;
  return snap.val();
}

function listenToRealtimeStats(callback) {
  ensureDb();
  const statsRef = ref(db, 'realtime_stats');
  const listener = (snap) => {
    try {
      const data = snap.val();
      callback(data || {});
    } catch (err) {
      console.error('Realtime stats listener error:', err);
    }
  };
  onValue(statsRef, listener);
  return () => off(statsRef, 'value', listener);
}

module.exports = {
  initializeFirebase,
  getFirebaseOrders,
  getOrdersBySource,
  getOrderById,
  updateOrderStatus,
  updateOrder,
  deleteOrder,
  listenToOrders,
  stopListening,
  getFirebaseTables,
  updateFirebaseTable,
  listenToTables,
  stopListeningTables,
  lockTableWithTransaction,
  unlockTableWithTransaction,
  createPOSOrder,
  updatePOSOrder,
  deletePOSOrder,
  getPOSOrders,
  getPOSOrderById,
  listenToPOSOrders,
  syncMenuItems,
  getMenuItems,
  syncCategories,
  getCategories,
  syncDailyReport,
  syncMonthlyReport,
  getDailyReport,
  getMonthlyReport,
  syncRealtimeStats,
  getRealtimeStats,
  listenToRealtimeStats
};
