/**
 * Simple Storage System with Firebase Sync
 * electron-store backed, with an in-memory working set and debounced
 * disk writes for performance.
 *
 * All reads/writes go through an in-memory cache. Disk writes are batched
 * (300ms debounce) so rapid operations (order items, audit logs, inventory
 * deductions) don't rewrite the JSON file on every single change.
 */
const Store = require('electron-store');
const bcrypt = require('bcryptjs');

// Initialize electron-store
const store = new Store({
  name: 'food-desk-pos',
  encryptionKey: 'food-desk-pos-encryption-key',
  defaults: {
    users: [],
    categories: [],
    menuItems: [],
    itemSizes: [],
    itemExtras: [],
    tables: [],
    customers: [],
    orders: [],
    orderItems: [],
    inventory: [],
    inventoryLog: [],
    recipes: [],
    expenses: [],
    deliveryOrders: [],
    auditLogs: [],
    dayClosing: [],
    counterSessions: [],
    dailyOrderSequence: [],
    kotTracking: [],
    processedEvents: [],
    settings: {
      restaurant_name: 'AR Restaurant',
      restaurant_address: '123 Food Street, City',
      restaurant_phone: '0300-1234567',
      currency: 'Rs.',
      tax_rate: '0',
      tax_description: 'GST',
      receipt_footer: 'Thank you for visiting AR Restaurant!',
      menu_seeded: 'true'
    },
    lastSync: null
  }
});

let isOnline = true;
let firebaseService = null;

// ===== IN-MEMORY CACHE WITH DEBOUNCED PERSISTENCE =====
const memCache = new Map();      // key -> data (live working copy)
const dirtyKeys = new Set();     // keys pending disk write
let flushTimer = null;
const FLUSH_DELAY_MS = 300;

// Debounced Firebase sync for heavy collections
const syncTimers = new Map();
const FIREBASE_SYNC_DELAY_MS = 2000;

function loadKey(key) {
  const data = store.get(key, key === 'settings' ? {} : []);
  memCache.set(key, data);
  return data;
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(flushNow, FLUSH_DELAY_MS);
}

function flushNow() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (dirtyKeys.size === 0) return;
  const keys = Array.from(dirtyKeys);
  dirtyKeys.clear();
  for (const key of keys) {
    try {
      store.set(key, memCache.get(key));
    } catch (err) {
      console.error(`Failed to persist "${key}":`, err);
      dirtyKeys.add(key); // retry on next flush
    }
  }
}

function scheduleFirebaseSync(key) {
  if (!isOnline || !firebaseService) return;
  if (!['menuItems', 'categories'].includes(key)) return;
  if (syncTimers.has(key)) return; // already scheduled
  const timer = setTimeout(async () => {
    syncTimers.delete(key);
    try {
      await syncToFirebase(key, memCache.get(key));
    } catch (err) {
      console.error('Firebase sync error:', err);
    }
  }, FIREBASE_SYNC_DELAY_MS);
  syncTimers.set(key, timer);
}

/**
 * Initialize storage system
 */
async function initStorage(app) {
  try {
    console.log('Initializing simple storage system...');

    // Try to initialize Firebase (async, don't block)
    setTimeout(async () => {
      try {
        firebaseService = require('../firebase-service');
        const firebaseInitialized = firebaseService.initializeFirebase();
        if (firebaseInitialized) {
          console.log('Firebase initialized successfully');
          isOnline = true;
          // Replay any queued offline operations, then pull latest data
          try {
            const { processQueue } = require('../offline-queue.service');
            await processQueue();
          } catch (err) {
            console.warn('Offline queue replay failed:', err);
          }
          syncFromFirebase().catch(err => {
            console.warn('Background sync failed:', err);
          });
        } else {
          console.warn('Firebase initialization returned false, working in offline mode');
          isOnline = false;
        }
      } catch (err) {
        console.warn('Firebase initialization failed, working in offline mode:', err);
        isOnline = false;
      }
    }, 100);

    // Seed default data if needed
    try {
      await seedDefaultData();
      flushNow(); // make sure seeded data survives a crash
    } catch (err) {
      console.warn('Default data seeding failed:', err);
    }

    console.log('Simple storage system initialized');
    return true;
  } catch (err) {
    console.error('Storage initialization error:', err);
    return false;
  }
}

/**
 * Get storage instance
 */
function getStorage() {
  return store;
}

/**
 * Get the absolute path of the underlying store file (for backup/restore)
 */
function getStorePath() {
  return store.path;
}

/**
 * Check if online
 */
function checkOnlineStatus() {
  return isOnline;
}

/**
 * Set online status
 */
function setOnlineStatus(status) {
  isOnline = status;
}

/**
 * Get data from in-memory cache (loads from disk once per key)
 */
function getData(key) {
  if (!memCache.has(key)) {
    return loadKey(key);
  }
  return memCache.get(key);
}

/**
 * Set data - updates memory immediately, disk write is debounced
 */
function setData(key, data) {
  memCache.set(key, data);
  dirtyKeys.add(key);
  scheduleFlush();
  scheduleFirebaseSync(key);
}

/**
 * Force all pending writes to disk immediately (call before app quit)
 */
function flushSync() {
  flushNow();
}

/**
 * Get single item by ID
 */
function getItemById(collection, id) {
  const items = getData(collection);
  // Loose comparison: ids may be stored as numbers but looked up as strings
  return items.find(item => item.id == id);
}

/**
 * Add item to collection
 */
function addItem(collection, item) {
  const items = getData(collection);

  // Generate ID if not provided
  if (item.id === undefined || item.id === null) {
    const maxId = items.length > 0 ? Math.max(...items.map(i => (typeof i.id === 'number' ? i.id : 0) || 0)) : 0;
    item.id = maxId + 1;
  }

  // Add timestamps
  if (!item.created_at) {
    item.created_at = new Date().toISOString();
  }

  items.push(item);
  setData(collection, items);

  return item;
}

/**
 * Update item in collection
 */
function updateItem(collection, id, updates) {
  const items = getData(collection);
  const index = items.findIndex(item => item.id == id);

  if (index === -1) {
    return null;
  }

  items[index] = { ...items[index], ...updates };
  setData(collection, items);

  return items[index];
}

/**
 * Delete item from collection
 */
function deleteItem(collection, id) {
  const items = getData(collection);
  const filtered = items.filter(item => item.id != id);
  setData(collection, filtered);

  return filtered.length < items.length;
}

/**
 * Query items with filter function
 */
function queryItems(collection, filterFn) {
  const items = getData(collection);
  return items.filter(filterFn);
}

/**
 * Clear in-memory cache for a key (forces reload from disk on next read)
 */
function clearCache(key) {
  if (key) {
    memCache.delete(key);
  } else {
    memCache.clear();
  }
}

/**
 * Sync data to Firebase
 */
async function syncToFirebase(key, data) {
  if (!firebaseService || !isOnline) return;

  try {
    switch (key) {
      case 'menuItems':
        await firebaseService.syncMenuItems(data);
        break;
      case 'categories':
        await firebaseService.syncCategories(data);
        break;
      default:
        // Orders/tables sync is handled explicitly by Firebase handlers
        break;
    }
  } catch (err) {
    console.error('Firebase sync error:', err);
  }
}

/**
 * Sync data from Firebase
 */
async function syncFromFirebase() {
  if (!firebaseService || !isOnline) return;

  try {
    console.log('Syncing data from Firebase...');

    // Sync menu items
    try {
      const firebaseMenuItems = await firebaseService.getMenuItems();
      if (firebaseMenuItems && firebaseMenuItems.length > 0) {
        setData('menuItems', firebaseMenuItems);
        console.log('Menu items synced from Firebase');
      }
    } catch (err) {
      console.error('Menu items sync error:', err);
    }

    // Sync categories
    try {
      const firebaseCategories = await firebaseService.getCategories();
      if (firebaseCategories && firebaseCategories.length > 0) {
        setData('categories', firebaseCategories);
        console.log('Categories synced from Firebase');
      }
    } catch (err) {
      console.error('Categories sync error:', err);
    }

    // Sync tables
    try {
      const firebaseTables = await firebaseService.getFirebaseTables();
      if (firebaseTables && firebaseTables.length > 0) {
        setData('tables', firebaseTables);
        console.log('Tables synced from Firebase');
      }
    } catch (err) {
      console.error('Tables sync error:', err);
    }

    setData('lastSync', new Date().toISOString());
    console.log('Firebase sync completed');
  } catch (err) {
    console.error('Firebase sync error:', err);
  }
}

/**
 * Seed default data
 */
async function seedDefaultData() {
  const users = getData('users');
  if (users.length === 0) {
    const hashedPassword = await bcrypt.hash('admin123', 10);
    addItem('users', {
      id: 1,
      name: 'Admin',
      username: 'admin',
      password: hashedPassword,
      role: 'admin',
      active: 1
    });
    console.log('Default admin user created');
  }

  const tables = getData('tables');
  if (tables.length === 0) {
    for (let i = 1; i <= 12; i++) {
      addItem('tables', {
        id: i,
        name: `Table ${i}`,
        capacity: 4,
        status: 'available',
        active: 1
      });
    }
    console.log('Default tables created');
  }

  const customers = getData('customers');
  if (customers.length === 0) {
    const defaultCustomers = [
      { name: 'Ahmed Khan', phone: '0300-1234567', address: 'House 123, Street 5, Lahore' },
      { name: 'Ali Hassan', phone: '0321-7654321', address: 'Apartment 4B, Block A, Islamabad' },
      { name: 'Sara Ahmed', phone: '0345-9998887', address: 'Shop 12, Main Market, Karachi' },
      { name: 'Usman Malik', phone: '0312-5556667', address: 'Office Building, Gulberg, Lahore' },
      { name: 'Fatima Sheikh', phone: '0333-4445556', address: 'House 45, Sector F, Islamabad' }
    ];

    defaultCustomers.forEach(customer => {
      addItem('customers', {
        ...customer,
        total_orders: 0,
        total_spent: 0
      });
    });
    console.log('Default customers created');
  }

  const inventory = getData('inventory');
  if (inventory.length === 0) {
    const defaultInventory = [
      { name: 'Chicken Breast', unit: 'kg', quantity: 50, min_quantity: 20, cost_per_unit: 450 },
      { name: 'Beef Mince', unit: 'kg', quantity: 30, min_quantity: 15, cost_per_unit: 550 },
      { name: 'Flour', unit: 'kg', quantity: 100, min_quantity: 50, cost_per_unit: 120 },
      { name: 'Cheese', unit: 'kg', quantity: 40, min_quantity: 20, cost_per_unit: 800 },
      { name: 'Tomatoes', unit: 'kg', quantity: 25, min_quantity: 10, cost_per_unit: 150 },
      { name: 'Onions', unit: 'kg', quantity: 30, min_quantity: 15, cost_per_unit: 80 },
      { name: 'Bell Peppers', unit: 'kg', quantity: 15, min_quantity: 10, cost_per_unit: 180 },
      { name: 'Mushrooms', unit: 'kg', quantity: 10, min_quantity: 5, cost_per_unit: 250 },
      { name: 'Olives', unit: 'kg', quantity: 8, min_quantity: 3, cost_per_unit: 400 },
      { name: 'Lettuce', unit: 'kg', quantity: 12, min_quantity: 5, cost_per_unit: 100 },
      { name: 'Burger Buns', unit: 'pcs', quantity: 200, min_quantity: 100, cost_per_unit: 25 },
      { name: 'Pizza Dough', unit: 'kg', quantity: 60, min_quantity: 30, cost_per_unit: 100 },
      { name: 'Cooking Oil', unit: 'liters', quantity: 50, min_quantity: 20, cost_per_unit: 250 },
      { name: 'Spices Mix', unit: 'kg', quantity: 20, min_quantity: 10, cost_per_unit: 300 },
      { name: 'Sauces', unit: 'liters', quantity: 15, min_quantity: 5, cost_per_unit: 200 }
    ];

    defaultInventory.forEach(item => {
      addItem('inventory', item);
    });
    console.log('Default inventory created');
  }
}

/**
 * Hash password
 */
async function hashPassword(password) {
  return await bcrypt.hash(password, 10);
}

/**
 * Verify password
 */
async function verifyPassword(password, hash) {
  try {
    return await bcrypt.compare(password, hash);
  } catch (err) {
    return false;
  }
}

/**
 * Log audit action
 */
function logAudit(userId, action, tableName, recordId, oldValues = null, newValues = null) {
  try {
    addItem('auditLogs', {
      user_id: userId,
      action,
      table_name: tableName,
      record_id: recordId,
      old_values: oldValues ? JSON.stringify(oldValues) : null,
      new_values: newValues ? JSON.stringify(newValues) : null
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

/**
 * Cancel order
 */
function cancelOrder(order_id) {
  try {
    if (!order_id) {
      return { success: false, error: 'Order ID is required' };
    }

    const order = getItemById('orders', order_id);

    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    // Only open/unpaid orders can be cancelled
    if (order.status === 'closed' || order.status === 'cancelled' || order.payment_status === 'paid') {
      return { success: false, error: `Cannot cancel an order with status "${order.status}"` };
    }

    // Update order status
    updateItem('orders', order_id, {
      status: 'cancelled',
      cancelled_at: new Date().toISOString()
    });

    // Update table status if applicable
    if (order.table_id) {
      updateItem('tables', order.table_id, { status: 'available' });

      if (isOnline && firebaseService) {
        try {
          firebaseService.updateFirebaseTable(order.table_id.toString(), { status: 'available' })
            .catch(e => console.error(e));
        } catch (err) {
          console.error('Error updating firebase table:', err);
        }
      }
    }

    logAudit(null, 'cancel_order', 'orders', order_id, { old_status: order.status }, { new_status: 'cancelled' });

    return { success: true };
  } catch (err) {
    console.error('Cancel order error:', err);
    return { success: false, error: 'Failed to cancel order' };
  }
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
  checkOnlineStatus,
  setOnlineStatus,
  syncToFirebase,
  syncFromFirebase,
  hashPassword,
  verifyPassword,
  logAudit,
  cancelOrder,
  clearCache,
  flushSync
};
