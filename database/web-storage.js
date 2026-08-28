/**
 * Web Storage - localStorage-based storage for web deployment
 * Replaces electron-store for browser environment
 */

const STORAGE_PREFIX = 'ar-pos-';
const WRITE_DEBOUNCE_MS = 300;

// In-memory cache
let cache = {};
let writeTimeout = null;

/**
 * Get storage key with prefix
 */
function getKey(key) {
  return STORAGE_PREFIX + key;
}

/**
 * Initialize storage
 */
async function initStorage(app) {
  try {
    // Load all data from localStorage into cache
    const keys = Object.keys(localStorage);
    keys.forEach(key => {
      if (key.startsWith(STORAGE_PREFIX)) {
        const dataKey = key.replace(STORAGE_PREFIX, '');
        try {
          cache[dataKey] = JSON.parse(localStorage.getItem(key));
        } catch (e) {
          console.error('Error parsing storage key:', key, e);
        }
      }
    });

    // Seed default data if empty
    if (Object.keys(cache).length === 0) {
      seedDefaultData();
    }

    console.log('Web storage initialized');
    return true;
  } catch (err) {
    console.error('Storage init error:', err);
    return false;
  }
}

/**
 * Seed default data
 */
function seedDefaultData() {
  const defaults = {
    users: [
      {
        id: '1',
        name: 'Admin',
        email: 'admin@fooddesk.com',
        password: btoa('admin123'),
        role: 'admin',
        active: 1
      }
    ],
    categories: [
      { id: '1', name: 'Starters', active: 1 },
      { id: '2', name: 'Main Course', active: 1 },
      { id: '3', name: 'Beverages', active: 1 },
      { id: '4', name: 'Desserts', active: 1 }
    ],
    menuItems: [],
    tables: [],
    orders: [],
    orderItems: [],
    customers: [],
    inventory: [],
    expenses: [],
    deliveryOrders: [],
    counterSessions: [],
    kotTracking: [],
    dailyOrderSequence: [],
    settings: {
      restaurant_name: 'FOOD DESK',
      restaurant_address: '',
      restaurant_phone: '',
      currency: 'PKR',
      tax_rate: 0
    },
    auditLog: []
  };

  Object.keys(defaults).forEach(key => {
    cache[key] = defaults[key];
    debouncedWrite(key);
  });

  console.log('Default data seeded');
}

/**
 * Debounced write to localStorage
 */
function debouncedWrite(key) {
  if (writeTimeout) {
    clearTimeout(writeTimeout);
  }
  writeTimeout = setTimeout(() => {
    try {
      localStorage.setItem(getKey(key), JSON.stringify(cache[key]));
    } catch (e) {
      console.error('Error writing to localStorage:', e);
    }
  }, WRITE_DEBOUNCE_MS);
}

/**
 * Get storage instance
 */
function getStorage() {
  return cache;
}

/**
 * Get store path (for compatibility)
 */
function getStorePath() {
  return 'localStorage';
}

/**
 * Get data from cache
 */
function getData(key) {
  return cache[key] || [];
}

/**
 * Set data in cache
 */
function setData(key, value) {
  cache[key] = value;
  debouncedWrite(key);
}

/**
 * Get item by ID
 */
function getItemById(key, id) {
  const items = cache[key] || [];
  return items.find(item => item.id === id);
}

/**
 * Add item to array
 */
function addItem(key, item) {
  if (!cache[key]) cache[key] = [];
  const newItem = { ...item, id: item.id || Date.now().toString(), created_at: new Date().toISOString() };
  cache[key].push(newItem);
  debouncedWrite(key);
  return newItem;
}

/**
 * Update item in array
 */
function updateItem(key, id, updates) {
  if (!cache[key]) cache[key] = [];
  const index = cache[key].findIndex(item => item.id === id);
  if (index !== -1) {
    cache[key][index] = { ...cache[key][index], ...updates, updated_at: new Date().toISOString() };
    debouncedWrite(key);
    return cache[key][index];
  }
  return null;
}

/**
 * Delete item from array
 */
function deleteItem(key, id) {
  if (!cache[key]) cache[key] = [];
  cache[key] = cache[key].filter(item => item.id !== id);
  debouncedWrite(key);
}

/**
 * Query items
 */
function queryItems(key, predicate) {
  const items = cache[key] || [];
  return items.filter(predicate);
}

/**
 * Hash password (simple base64 for demo)
 */
function hashPassword(password) {
  return btoa(password);
}

/**
 * Verify password
 */
function verifyPassword(password, hash) {
  return btoa(password) === hash;
}

/**
 * Log audit
 */
function logAudit(userId, action, entityType, entityId) {
  if (!cache.auditLog) cache.auditLog = [];
  cache.auditLog.push({
    id: Date.now().toString(),
    user_id: userId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    timestamp: new Date().toISOString()
  });
  debouncedWrite('auditLog');
}

/**
 * Cancel order
 */
function cancelOrder(orderId) {
  const order = getItemById('orders', orderId);
  if (order) {
    updateItem('orders', orderId, { status: 'cancelled', cancelled_at: new Date().toISOString() });
    // Free table if dine-in
    if (order.order_type === 'dine_in' && order.table_id) {
      updateItem('tables', order.table_id, { status: 'available' });
    }
    return { success: true };
  }
  return { success: false, error: 'Order not found' };
}

/**
 * Check online status
 */
function checkOnlineStatus() {
  return navigator.onLine;
}

/**
 * Set online status
 */
function setOnlineStatus(status) {
  // For tracking purposes
  console.log('Online status:', status);
}

/**
 * Sync to Firebase (placeholder)
 */
async function syncToFirebase() {
  console.log('Firebase sync not configured');
  return { success: true, offline: true };
}

/**
 * Sync from Firebase (placeholder)
 */
async function syncFromFirebase() {
  console.log('Firebase sync not configured');
  return { success: true, offline: true };
}

/**
 * Clear cache
 */
function clearCache() {
  cache = {};
}

/**
 * Flush sync (write immediately)
 */
function flushSync() {
  if (writeTimeout) {
    clearTimeout(writeTimeout);
    writeTimeout = null;
  }
  Object.keys(cache).forEach(key => {
    try {
      localStorage.setItem(getKey(key), JSON.stringify(cache[key]));
    } catch (e) {
      console.error('Error flushing to localStorage:', e);
    }
  });
}

module.exports = {
  initStorage,
  getStorage,
  getStorePath,
  getData,
  setData,
  getItemById,
  addItem,
  updateItem,
  deleteItem,
  queryItems,
  hashPassword,
  verifyPassword,
  logAudit,
  cancelOrder,
  checkOnlineStatus,
  setOnlineStatus,
  syncToFirebase,
  syncFromFirebase,
  clearCache,
  flushSync
};
