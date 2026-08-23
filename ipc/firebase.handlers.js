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
const { getData, addItem, updateItem, queryItems } = require('../database/connection');

let orderListener = null;
let tableListener = null;
let posOrderListener = null;

/**
 * Save Firebase order to local database
 */
function saveFirebaseOrderToLocal(order) {
  try {
    // Check if order already exists
    const existing = queryItems('orders', o => o.firebase_order_id === order.id)[0];
    if (existing) {
      // Update existing order
      updateItem('orders', existing.id, {
        status: order.status === 'delivered' ? 'closed' : order.status,
        payment_status: order.status === 'delivered' ? 'paid' : 'unpaid',
        total: order.totalAmount || order.total || 0,
        subtotal: order.subtotal || order.totalAmount || order.total || 0
      });
      // If order is delivered/closed and has a table, unlock the table using Firebase transaction
      if (order.status === 'delivered' && order.tableNum) {
        updateItem('tables', parseInt(order.tableNum), { status: 'available' });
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
    const maxSeq = getData('orders').reduce((max, o) => {
      if (o.order_number && o.order_number.startsWith(prefix)) {
        const seq = parseInt(o.order_number.substring(prefix.length), 10);
        return isNaN(seq) ? max : Math.max(max, seq);
      }
      return max;
    }, 0);
    const orderNumber = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;

    // Insert new order
    const newOrder = addItem('orders', {
      order_number: orderNumber,
      order_type: order.orderType === 'Dine-in' ? 'dine_in' : (order.source === 'android' ? 'delivery' : 'takeaway'),
      source: order.source || 'web',
      firebase_order_id: order.id,
      customer_name: order.customerName || '',
      customer_phone: order.customerPhone || '',
      customer_address: order.customerAddress || '',
      status: order.status === 'delivered' ? 'closed' : (order.status || 'open'),
      payment_status: order.status === 'delivered' ? 'paid' : 'unpaid',
      payment_method: order.paymentMethod || 'online',
      subtotal: order.subtotal || order.totalAmount || order.total || 0,
      total: order.totalAmount || order.total || 0,
      notes: order.deliveryInstructions || order.notes || '',
      created_at: order.createdAt || new Date().toISOString(),
      table_id: order.tableNum ? parseInt(order.tableNum) : null,
      is_day_closed: 0
    });

    // Lock table for Dine-In orders when created using Firebase transaction
    if (order.orderType && order.orderType.toLowerCase() === 'dine-in' && order.tableNum) {
      updateItem('tables', parseInt(order.tableNum), { status: 'occupied' });
      try {
        lockTableWithTransaction(order.tableNum.toString(), newOrder.id).catch(e => console.error(e));
      } catch (err) {
        console.error('Error syncing table lock to Firebase:', err);
      }
    }

    // If this is a new order that's delivered immediately, unlock table using Firebase transaction
    if (order.status === 'delivered' && order.tableNum) {
      updateItem('tables', parseInt(order.tableNum), { status: 'available' });
      try {
        unlockTableWithTransaction(order.tableNum.toString()).catch(e => console.error(e));
      } catch (err) {
        console.error('Error syncing table unlock to Firebase:', err);
      }
    }

    // Insert order items
    if (order.items && order.items.length > 0) {
      order.items.forEach(item => {
        const qty = item.quantity || item.qty || 1;
        const price = item.price || 0;
        const extrasPrice = item.extras_price || 0;
        addItem('orderItems', {
          order_id: newOrder.id,
          item_id: null,
          item_name: item.name || item.itemName || 'Unknown',
          size_name: item.size || null,
          unit_price: price,
          quantity: qty,
          extras: JSON.stringify(item.extras || []),
          extras_price: extrasPrice,
          total_price: (price + extrasPrice) * qty,
          notes: item.size ? `Size: ${item.size}` : '',
          printed: 0
        });
      });
    }

    return { id: newOrder.id, isNew: true };
  } catch (err) {
    console.error('Error saving Firebase order to local DB:', err);
    return null;
  }
}

function isOfflineError(error) {
  return /not initialized/i.test(error && error.message || '');
}

/**
 * Handle getting all Firebase orders
 */
async function handleGetFirebaseOrders(event) {
  try {
    const orders = await getFirebaseOrders();
    return { success: true, data: orders };
  } catch (error) {
    if (isOfflineError(error)) return { success: true, data: [] };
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
    if (isOfflineError(error)) return { success: true, data: [] };    console.error('Error getting web orders:', error);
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
    if (isOfflineError(error)) return { success: true, data: [] };    console.error('Error getting android orders:', error);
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
    if (isOfflineError(error)) return { success: true, offline: true };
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
    if (isOfflineError(error)) return { success: true, data: [] };    console.error('Error getting Firebase tables:', error);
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
    if (isOfflineError(error)) return { success: true, offline: true };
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
    const found = getData('processedEvents').some(e => e.event_id === eventId);
    return { success: true, data: found };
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
    const events = getData('processedEvents');
    if (!events.some(e => e.event_id === eventId)) {
      addItem('processedEvents', { event_id: eventId, processed_at: new Date().toISOString() });
    }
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
    if (isOfflineError(error)) return { success: true, data: [] };    console.error('Error getting POS orders:', error);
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
    if (isOfflineError(error)) return { success: true, offline: true };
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
    if (isOfflineError(error)) return { success: true, data: [] };    console.error('Error getting Firebase menu items:', error);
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
    if (isOfflineError(error)) return { success: true, data: [] };    console.error('Error getting Firebase categories:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Handle syncing menu items to Firebase
 */
async function handleSyncMenuItems(event) {
  try {
    const allMenuItems = getData('menuItems');
    const categories = getData('categories');
    const itemSizes = getData('itemSizes');
    const itemExtras = getData('itemExtras');
    const categoriesById = new Map(categories.map(c => [c.id, c]));

    const menuItemsWithDetails = allMenuItems
      .map(item => {
        const cat = categoriesById.get(item.category_id);
        return {
          ...item,
          category_name: cat ? cat.name : null,
          _sortOrder: cat ? (cat.sort_order || 0) : 0,
          sizes: itemSizes.filter(s => s.item_id == item.id),
          extras: itemExtras.filter(e => e.item_id == item.id)
        };
      })
      .sort((a, b) => (a._sortOrder - b._sortOrder) || (a.name || '').localeCompare(b.name || ''))
      .map(({ _sortOrder, ...item }) => item);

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
    const allCategories = [...getData('categories')]
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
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
    if (isOfflineError(error)) return { success: true, data: null };    console.error('Error getting daily report from Firebase:', error);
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
    if (isOfflineError(error)) return { success: true, data: null };    console.error('Error getting monthly report from Firebase:', error);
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
    if (isOfflineError(error)) return { success: true, data: null };    console.error('Error getting realtime stats from Firebase:', error);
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
