const {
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
} = require('../firebase-service');
const { getDB } = require('../database/connection');

let orderListener = null;
let tableListener = null;
let posOrderListener = null;

/**
 * Save Firebase order to local database
 */
function saveFirebaseOrderToLocal(order) {
  try {
    const db = getDB();
    
    // Check if order already exists
    const existing = db.prepare("SELECT id FROM orders WHERE firebase_order_id = ?").get(order.id);
    if (existing) {
      // Update existing order
      db.prepare(`
        UPDATE orders 
        SET status = ?, payment_status = ?, total = ?, subtotal = ?
        WHERE firebase_order_id = ?
      `).run(
        order.status === 'delivered' ? 'closed' : order.status,
        order.status === 'delivered' ? 'paid' : 'unpaid',
        order.totalAmount || order.total || 0,
        order.subtotal || order.totalAmount || order.total || 0,
        order.id
      );
      // If order is delivered/closed and has a table, unlock the table using Firebase transaction
      if (order.status === 'delivered' && order.tableNum) {
        const tableId = parseInt(order.tableNum);
        db.prepare("UPDATE tables SET status='available' WHERE id=?").run(tableId);
        try {
          unlockTableWithTransaction(order.tableNum.toString()).catch(e => console.error(e));
        } catch (err) {
          console.error('Error syncing table unlock to Firebase:', err);
        }
      }
      return { id: existing.id, isNew: false };
    }
    
    // Generate order number for Firebase orders
    const now = new Date();
    const prefix = `FB${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`;
    const last = db.prepare("SELECT order_number FROM orders WHERE order_number LIKE ? ORDER BY id DESC LIMIT 1").get(`${prefix}%`);
    const seq = last ? parseInt(last.order_number.substring(10)) + 1 : 1;
    const orderNumber = `${prefix}${String(seq).padStart(4, '0')}`;
    
    // Insert new order
    const result = db.prepare(`
      INSERT INTO orders (
        order_number, order_type, source, firebase_order_id,
        customer_name, customer_phone, customer_address,
        status, payment_status, payment_method,
        subtotal, total, notes, created_at, table_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderNumber,
      order.orderType === 'Dine-in' ? 'dine_in' : (order.source === 'android' ? 'delivery' : 'takeaway'),
      order.source || 'web',
      order.id,
      order.customerName || '',
      order.customerPhone || '',
      order.customerAddress || '',
      order.status === 'delivered' ? 'closed' : order.status,
      order.status === 'delivered' ? 'paid' : 'unpaid',
      order.paymentMethod || 'online',
      order.subtotal || order.totalAmount || order.total || 0,
      order.totalAmount || order.total || 0,
      order.deliveryInstructions || order.notes || '',
      order.createdAt || new Date().toISOString(),
      order.tableNum ? parseInt(order.tableNum) : null
    );
    
    // Lock table for Dine-In orders when created using Firebase transaction
    if (order.orderType && order.orderType.toLowerCase() === 'dine-in' && order.tableNum) {
      const tableId = parseInt(order.tableNum);
      db.prepare("UPDATE tables SET status='occupied' WHERE id=?").run(tableId);
      try {
        lockTableWithTransaction(order.tableNum.toString(), result.lastInsertRowid).catch(e => console.error(e));
      } catch (err) {
        console.error('Error syncing table lock to Firebase:', err);
      }
    }

    // If this is a new order that's delivered immediately, unlock table using Firebase transaction
    if (order.status === 'delivered' && order.tableNum) {
      const tableId = parseInt(order.tableNum);
      db.prepare("UPDATE tables SET status='available' WHERE id=?").run(tableId);
      try {
        unlockTableWithTransaction(order.tableNum.toString()).catch(e => console.error(e));
      } catch (err) {
        console.error('Error syncing table unlock to Firebase:', err);
      }
    }
    
    const orderId = result.lastInsertRowid;
    // Insert order items
    if (order.items && order.items.length > 0) {
      const ins = db.prepare(`
        INSERT INTO order_items (order_id, item_name, unit_price, quantity, total_price, notes, extras, extras_price)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      order.items.forEach(item => {
        ins.run(
          orderId,
          item.name || item.itemName || 'Unknown',
          item.price || 0,
          item.quantity || item.qty || 1,
          (item.price || 0) * (item.quantity || item.qty || 1),
          // Store size as part of notes (if any)
          item.size ? `Size: ${item.size}` : '',
          // Preserve extras information
          JSON.stringify(item.extras || []),
          // Extras price if provided, else 0
          item.extras_price || 0
        );
      });
    }
    
    return { id: orderId, isNew: true };
  } catch (err) {
    console.error('Error saving Firebase order to local DB:', err);
    return null;
  }
}

/**
 * Handle getting all Firebase orders
 */
async function handleGetFirebaseOrders(event) {
  try {
    const orders = await getFirebaseOrders();
    return { success: true, data: orders };
  } catch (error) {
    console.error('Error getting Firebase orders:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting web orders
 */
async function handleGetWebOrders(event) {
  try {
    const orders = await getOrdersBySource('web');
    return { success: true, data: orders };
  } catch (error) {
    console.error('Error getting web orders:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting android orders
 */
async function handleGetAndroidOrders(event) {
  try {
    const orders = await getOrdersBySource('android');
    return { success: true, data: orders };
  } catch (error) {
    console.error('Error getting android orders:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting a single order by ID
 */
async function handleGetFirebaseOrder(event, orderId) {
  try {
    if (!orderId) {
      return { success: false, error: 'Order ID is required' };
    }
    const order = await getOrderById(orderId);
    return { success: true, data: order };
  } catch (error) {
    console.error('Error getting Firebase order:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle updating order status
 */
async function handleUpdateFirebaseOrderStatus(event, data) {
  try {
    if (!data || !data.orderId || !data.status) {
      return { success: false, error: 'Order ID and status are required' };
    }
    const { orderId, status } = data;

    // Queue operation for offline support
    const { queueOperation } = require('../offline-queue.service');
    const queueResult = queueOperation('update_order_status', orderId, { status });
    if (!queueResult.success) {
      console.error('Queue error:', queueResult.error);
    }

    await updateOrderStatus(orderId, status);
    return { success: true };
  } catch (error) {
    console.error('Error updating Firebase order status:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle updating order
 */
async function handleUpdateFirebaseOrder(event, data) {
  try {
    if (!data || !data.orderId) {
      return { success: false, error: 'Order ID is required' };
    }
    const { orderId, ...updateData } = data;

    // Queue operation for offline support
    const { queueOperation } = require('../offline-queue.service');
    const queueResult = queueOperation('update_order', orderId, updateData);
    if (!queueResult.success) {
      console.error('Queue error:', queueResult.error);
    }

    await updateOrder(orderId, updateData);
    return { success: true };
  } catch (error) {
    console.error('Error updating Firebase order:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle deleting order
 */
async function handleDeleteFirebaseOrder(event, orderId) {
  try {
    if (!orderId) {
      return { success: false, error: 'Order ID is required' };
    }
    await deleteOrder(orderId);
    return { success: true };
  } catch (error) {
    console.error('Error deleting Firebase order:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle starting order listener
 */
function handleStartOrderListener(event) {
  try {
    if (orderListener) {
      stopListening();
    }
    
    orderListener = listenToOrders((orders) => {
      // Online orders are NOT synced to local Orders table anymore
      // They are only displayed in the Online Orders page
      // Orders are kept in Firebase only
      
      if (event.sender && !event.sender.isDestroyed()) {
        event.sender.send('firebase-orders-update', orders);
      }
    });
    
    return { success: true };
  } catch (error) {
    console.error('Error starting order listener:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle stopping order listener
 */
function handleStopOrderListener() {
  try {
    if (orderListener) {
      stopListening();
      orderListener = null;
    }
    return { success: true };
  } catch (error) {
    console.error('Error stopping order listener:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting Firebase tables
 */
async function handleGetFirebaseTables(event) {
  try {
    const tables = await getFirebaseTables();
    return { success: true, data: tables };
  } catch (error) {
    console.error('Error getting Firebase tables:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle updating Firebase table
 */
async function handleUpdateFirebaseTable(event, data) {
  try {
    if (!data || !data.tableId) {
      return { success: false, error: 'Table ID is required' };
    }
    const { tableId, updateData } = data;

    // Queue operation for offline support
    const { queueOperation } = require('../offline-queue.service');
    const queueResult = queueOperation('update_table', tableId, updateData);
    if (!queueResult.success) {
      console.error('Queue error:', queueResult.error);
    }

    await updateFirebaseTable(tableId, updateData);
    return { success: true };
  } catch (error) {
    console.error('Error updating Firebase table:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle starting table listener
 */
function handleStartTableListener(event) {
  try {
    if (tableListener) {
      stopListeningTables();
    }
    
    tableListener = listenToTables((tables) => {
      // Sync with local tables if needed, or just emit event to frontend
      if (event.sender && !event.sender.isDestroyed()) {
        event.sender.send('firebase-tables-update', tables);
      }
    });
    
    return { success: true };
  } catch (error) {
    console.error('Error starting table listener:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle stopping table listener
 */
function handleStopTableListener() {
  try {
    if (tableListener) {
      stopListeningTables();
      tableListener = null;
    }
    return { success: true };
  } catch (error) {
    console.error('Error stopping table listener:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle checking if an event has been processed
 */
function handleIsEventProcessed(event, eventId) {
  try {
    const db = getDB();
    const row = db.prepare('SELECT 1 FROM processed_events WHERE event_id = ?').get(eventId);
    return { success: true, data: !!row };
  } catch (error) {
    console.error('Error checking if event is processed:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle marking an event as processed
 */
function handleMarkEventProcessed(event, eventId) {
  try {
    const db = getDB();
    db.prepare('INSERT OR IGNORE INTO processed_events (event_id) VALUES (?)').run(eventId);
    return { success: true };
  } catch (error) {
    console.error('Error marking event as processed:', error);
    return { success: false, error: error.message };
  }
}

// --- POS ORDERS HANDLERS ---

/**
 * Handle getting all POS orders
 */
async function handleGetPOSOrders(event) {
  try {
    const orders = await getPOSOrders();
    return { success: true, data: orders };
  } catch (error) {
    console.error('Error getting POS orders:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting a single POS order
 */
async function handleGetPOSOrder(event, orderId) {
  try {
    if (!orderId) {
      return { success: false, error: 'Order ID is required' };
    }
    const order = await getPOSOrderById(orderId);
    return { success: true, data: order };
  } catch (error) {
    console.error('Error getting POS order:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle updating POS order
 */
async function handleUpdatePOSOrder(event, data) {
  try {
    if (!data || !data.orderId) {
      return { success: false, error: 'Order ID is required' };
    }
    const { orderId, ...updateData } = data;
    await updatePOSOrder(orderId, updateData);
    return { success: true };
  } catch (error) {
    console.error('Error updating POS order:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle deleting POS order
 */
async function handleDeletePOSOrder(event, orderId) {
  try {
    if (!orderId) {
      return { success: false, error: 'Order ID is required' };
    }
    await deletePOSOrder(orderId);
    return { success: true };
  } catch (error) {
    console.error('Error deleting POS order:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle starting POS order listener
 */
function handleStartPOSOrderListener(event) {
  try {
    if (posOrderListener) {
      posOrderListener();
    }
    
    posOrderListener = listenToPOSOrders((orders) => {
      if (event.sender && !event.sender.isDestroyed()) {
        event.sender.send('pos-orders-update', orders);
      }
    });
    
    return { success: true };
  } catch (error) {
    console.error('Error starting POS order listener:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle stopping POS order listener
 */
function handleStopPOSOrderListener() {
  try {
    if (posOrderListener) {
      posOrderListener();
      posOrderListener = null;
    }
    return { success: true };
  } catch (error) {
    console.error('Error stopping POS order listener:', error);
    return { success: false, error: error.message };
  }
}

// --- MENU SYNC HANDLERS ---

/**
 * Handle getting menu items from Firebase
 */
async function handleGetFirebaseMenuItems(event) {
  try {
    const items = await getMenuItems();
    return { success: true, data: items };
  } catch (error) {
    console.error('Error getting Firebase menu items:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting categories from Firebase
 */
async function handleGetFirebaseCategories(event) {
  try {
    const categories = await getCategories();
    return { success: true, data: categories };
  } catch (error) {
    console.error('Error getting Firebase categories:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle syncing menu items to Firebase
 */
async function handleSyncMenuItems(event) {
  try {
    const db = getDB();
    const allMenuItems = db.prepare('SELECT m.*, c.name as category_name FROM menu_items m LEFT JOIN categories c ON m.category_id = c.id ORDER BY c.sort_order, m.name').all();
    const getSizes = db.prepare('SELECT * FROM item_sizes WHERE item_id = ?');
    const getExtras = db.prepare('SELECT * FROM item_extras WHERE item_id = ?');
    
    const menuItemsWithDetails = allMenuItems.map(item => ({
      ...item,
      sizes: getSizes.all(item.id),
      extras: getExtras.all(item.id)
    }));
    
    await syncMenuItems(menuItemsWithDetails);
    return { success: true };
  } catch (error) {
    console.error('Error syncing menu items to Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle syncing categories to Firebase
 */
async function handleSyncCategories(event) {
  try {
    const db = getDB();
    const allCategories = db.prepare('SELECT * FROM categories ORDER BY sort_order').all();
    await syncCategories(allCategories);
    return { success: true };
  } catch (error) {
    console.error('Error syncing categories to Firebase:', error);
    return { success: false, error: error.message };
  }
}

// --- REPORTS SYNC HANDLERS ---

/**
 * Handle syncing daily report to Firebase
 */
async function handleSyncDailyReport(event, { date, reportData }) {
  try {
    await syncDailyReport(date, reportData);
    return { success: true };
  } catch (error) {
    console.error('Error syncing daily report to Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle syncing monthly report to Firebase
 */
async function handleSyncMonthlyReport(event, { month, reportData }) {
  try {
    await syncMonthlyReport(month, reportData);
    return { success: true };
  } catch (error) {
    console.error('Error syncing monthly report to Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting daily report from Firebase
 */
async function handleGetDailyReport(event, date) {
  try {
    const report = await getDailyReport(date);
    return { success: true, data: report };
  } catch (error) {
    console.error('Error getting daily report from Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting monthly report from Firebase
 */
async function handleGetMonthlyReport(event, month) {
  try {
    const report = await getMonthlyReport(month);
    return { success: true, data: report };
  } catch (error) {
    console.error('Error getting monthly report from Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle syncing realtime stats to Firebase
 */
async function handleSyncRealtimeStats(event, stats) {
  try {
    await syncRealtimeStats(stats);
    return { success: true };
  } catch (error) {
    console.error('Error syncing realtime stats to Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle getting realtime stats from Firebase
 */
async function handleGetRealtimeStats(event) {
  try {
    const stats = await getRealtimeStats();
    return { success: true, data: stats };
  } catch (error) {
    console.error('Error getting realtime stats from Firebase:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle starting realtime stats listener
 */
function handleStartRealtimeStatsListener(event) {
  try {
    const listener = listenToRealtimeStats((stats) => {
      if (event.sender && !event.sender.isDestroyed()) {
        event.sender.send('realtime-stats-update', stats);
      }
    });
    return { success: true };
  } catch (error) {
    console.error('Error starting realtime stats listener:', error);
    return { success: false, error: error.message };
  }
}

module.exports = {
  handleGetFirebaseOrders,
  handleGetWebOrders,
  handleGetAndroidOrders,
  handleGetFirebaseOrder,
  handleUpdateFirebaseOrderStatus,
  handleUpdateFirebaseOrder,
  handleDeleteFirebaseOrder,
  handleStartOrderListener,
  handleStopOrderListener,
  handleGetFirebaseTables,
  handleUpdateFirebaseTable,
  handleStartTableListener,
  handleStopTableListener,
  handleIsEventProcessed,
  handleMarkEventProcessed,
  handleGetPOSOrders,
  handleGetPOSOrder,
  handleUpdatePOSOrder,
  handleDeletePOSOrder,
  handleStartPOSOrderListener,
  handleStopPOSOrderListener,
  handleGetFirebaseMenuItems,
  handleGetFirebaseCategories,
  handleSyncMenuItems,
  handleSyncCategories,
  handleSyncDailyReport,
  handleSyncMonthlyReport,
  handleGetDailyReport,
  handleGetMonthlyReport,
  handleSyncRealtimeStats,
  handleGetRealtimeStats,
  handleStartRealtimeStatsListener
};
