const { contextBridge, ipcRenderer } = require('electron');

// Helper to unwrap response for backward compatibility
async function unwrapResponse(promise) {
  const result = await promise;
  if (result && typeof result === 'object' && 'success' in result) {
    if (!result.success) {
      throw new Error(result.error || 'Operation failed');
    }
    if (result.data !== undefined) return result.data;
    if (result.user !== undefined) return result.user;
    if (result.settings !== undefined) return result.settings;
    return result;
  }
  return result;
}

contextBridge.exposeInMainWorld('api', {
  // Window
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),

  // Auth
  login: (data) => unwrapResponse(ipcRenderer.invoke('login', data)),

  // Settings
  getSettings: () => unwrapResponse(ipcRenderer.invoke('get-settings')),
  saveSettings: (data) => unwrapResponse(ipcRenderer.invoke('save-settings', data)),
  getBranding: () => unwrapResponse(ipcRenderer.invoke('get-branding')),

  // Categories
  getCategories: () => unwrapResponse(ipcRenderer.invoke('get-categories')),
  saveCategory: (data) => unwrapResponse(ipcRenderer.invoke('save-category', data)),
  deleteCategory: (id) => unwrapResponse(ipcRenderer.invoke('delete-category', id)),

  // Menu Items
  getMenuItems: (categoryId) => unwrapResponse(ipcRenderer.invoke('get-menu-items', categoryId)),
  saveMenuItem: (data) => unwrapResponse(ipcRenderer.invoke('save-menu-item', data)),
  deleteMenuItem: (id) => unwrapResponse(ipcRenderer.invoke('delete-menu-item', id)),

  // Tables
  getTables: () => unwrapResponse(ipcRenderer.invoke('get-tables')),
  saveTable: (data) => unwrapResponse(ipcRenderer.invoke('save-table', data)),
  deleteTable: (id) => unwrapResponse(ipcRenderer.invoke('delete-table', id)),

  // Orders
  getOrders: (filters) => unwrapResponse(ipcRenderer.invoke('get-orders', filters)),
  getOrder: (id) => unwrapResponse(ipcRenderer.invoke('get-order', id)),
  createOrder: (data) => unwrapResponse(ipcRenderer.invoke('create-order', data)),
  addOrderItems: (data) => unwrapResponse(ipcRenderer.invoke('add-order-items', data)),
  removeOrderItem: (id) => unwrapResponse(ipcRenderer.invoke('remove-order-item', id)),
  updateOrderItemQty: (data) => unwrapResponse(ipcRenderer.invoke('update-order-item-qty', data)),
  completePayment: (data) => unwrapResponse(ipcRenderer.invoke('complete-payment', data)),
  cancelOrder: (id) => unwrapResponse(ipcRenderer.invoke('cancel-order', id)),
  markItemsPrinted: (id) => unwrapResponse(ipcRenderer.invoke('mark-items-printed', id)),

  // Customers
  getCustomers: (search) => unwrapResponse(ipcRenderer.invoke('get-customers', search)),
  getCustomerByPhone: (phone) => unwrapResponse(ipcRenderer.invoke('get-customer-by-phone', phone)),
  saveCustomer: (data) => unwrapResponse(ipcRenderer.invoke('save-customer', data)),

  // Inventory
  getInventory: () => unwrapResponse(ipcRenderer.invoke('get-inventory')),
  saveInventory: (data) => unwrapResponse(ipcRenderer.invoke('save-inventory', data)),
  deleteInventory: (id) => unwrapResponse(ipcRenderer.invoke('delete-inventory', id)),
  addStock: (data) => unwrapResponse(ipcRenderer.invoke('add-stock', data)),

  // Recipes
  getRecipes: (itemId) => unwrapResponse(ipcRenderer.invoke('get-recipes', itemId)),
  saveRecipe: (data) => unwrapResponse(ipcRenderer.invoke('save-recipe', data)),

  // Expenses
  getExpenses: (filters) => unwrapResponse(ipcRenderer.invoke('get-expenses', filters)),
  saveExpense: (data) => unwrapResponse(ipcRenderer.invoke('save-expense', data)),
  deleteExpense: (id) => unwrapResponse(ipcRenderer.invoke('delete-expense', id)),

  // Delivery
  getDeliveries: () => unwrapResponse(ipcRenderer.invoke('get-deliveries')),
  updateDeliveryStatus: (data) => unwrapResponse(ipcRenderer.invoke('update-delivery-status', data)),

  // Users
  getUsers: () => unwrapResponse(ipcRenderer.invoke('get-users')),
  saveUser: (data) => unwrapResponse(ipcRenderer.invoke('save-user', data)),
  deleteUser: (id) => unwrapResponse(ipcRenderer.invoke('delete-user', id)),

  // Reports
  getReport: (data) => unwrapResponse(ipcRenderer.invoke('get-report', data)),

  // Backup
  backupDb: () => unwrapResponse(ipcRenderer.invoke('backup-db')),
  restoreDb: () => unwrapResponse(ipcRenderer.invoke('restore-db')),

  // WhatsApp
  openWhatsapp: (data) => unwrapResponse(ipcRenderer.invoke('open-whatsapp', data)),

  // Print
  print: (content) => unwrapResponse(ipcRenderer.invoke('print', content)),

  // Firebase Orders
  getFirebaseOrders: () => unwrapResponse(ipcRenderer.invoke('get-firebase-orders')),
  getWebOrders: () => unwrapResponse(ipcRenderer.invoke('get-web-orders')),
  getAndroidOrders: () => unwrapResponse(ipcRenderer.invoke('get-android-orders')),
  getFirebaseOrder: (orderId) => unwrapResponse(ipcRenderer.invoke('get-firebase-order', orderId)),
  updateFirebaseOrderStatus: (data) => unwrapResponse(ipcRenderer.invoke('update-firebase-order-status', data)),
  updateFirebaseOrder: (data) => unwrapResponse(ipcRenderer.invoke('update-firebase-order', data)),
  deleteFirebaseOrder: (orderId) => unwrapResponse(ipcRenderer.invoke('delete-firebase-order', orderId)),
  startOrderListener: () => unwrapResponse(ipcRenderer.invoke('start-order-listener')),
  stopOrderListener: () => unwrapResponse(ipcRenderer.invoke('stop-order-listener')),
  getFirebaseTables: () => unwrapResponse(ipcRenderer.invoke('get-firebase-tables')),
  updateFirebaseTable: (data) => unwrapResponse(ipcRenderer.invoke('update-firebase-table', data)),
  startTableListener: () => unwrapResponse(ipcRenderer.invoke('start-table-listener')),
  stopTableListener: () => unwrapResponse(ipcRenderer.invoke('stop-table-listener')),
  getOrderByFirebaseId: (firebaseOrderId) => unwrapResponse(ipcRenderer.invoke('get-order-by-firebase-id', firebaseOrderId)),

  // POS Orders Sync
  getPOSOrders: () => unwrapResponse(ipcRenderer.invoke('get-pos-orders')),
  getPOSOrder: (orderId) => unwrapResponse(ipcRenderer.invoke('get-pos-order', orderId)),
  updatePOSOrder: (data) => unwrapResponse(ipcRenderer.invoke('update-pos-order', data)),
  deletePOSOrder: (orderId) => unwrapResponse(ipcRenderer.invoke('delete-pos-order', orderId)),
  startPOSOrderListener: () => unwrapResponse(ipcRenderer.invoke('start-pos-order-listener')),
  stopPOSOrderListener: () => unwrapResponse(ipcRenderer.invoke('stop-pos-order-listener')),

  // Menu Sync
  getFirebaseMenuItems: () => unwrapResponse(ipcRenderer.invoke('get-firebase-menu-items')),
  getFirebaseCategories: () => unwrapResponse(ipcRenderer.invoke('get-firebase-categories')),
  syncMenuItems: () => unwrapResponse(ipcRenderer.invoke('sync-menu-items')),
  syncCategories: () => unwrapResponse(ipcRenderer.invoke('sync-categories')),

  // Reports Sync for Online Dashboard
  syncDailyReport: (data) => unwrapResponse(ipcRenderer.invoke('sync-daily-report', data)),
  syncMonthlyReport: (data) => unwrapResponse(ipcRenderer.invoke('sync-monthly-report', data)),
  getDailyReport: (date) => unwrapResponse(ipcRenderer.invoke('get-daily-report', date)),
  getMonthlyReport: (month) => unwrapResponse(ipcRenderer.invoke('get-monthly-report', month)),
  syncRealtimeStats: (stats) => unwrapResponse(ipcRenderer.invoke('sync-realtime-stats', stats)),
  getRealtimeStats: () => unwrapResponse(ipcRenderer.invoke('get-realtime-stats')),
  onRealtimeStatsUpdate: (callback) => ipcRenderer.on('realtime-stats-update', (event, stats) => callback(stats)),

  // Firebase Order Updates (real-time)
  onFirebaseOrdersUpdate: (callback) => ipcRenderer.on('firebase-orders-update', (event, orders) => callback(orders)),
  onNewOnlineOrderReceived: (callback) => ipcRenderer.on('new-online-order-received', (event, localOrderIds) => callback(localOrderIds)),
  removeFirebaseOrdersListener: () => ipcRenderer.removeAllListeners('firebase-orders-update'),
  listenToOnlineOrders: (callback) => ipcRenderer.on('firebase-orders-update', (event, orders) => callback(orders)),
  stopListeningToOnlineOrders: () => ipcRenderer.removeAllListeners('firebase-orders-update'),

  // POS Orders Updates (real-time)
  onPOSOrdersUpdate: (callback) => ipcRenderer.on('pos-orders-update', (event, orders) => callback(orders)),
  removePOSOrdersListener: () => ipcRenderer.removeAllListeners('pos-orders-update'),

  // Firebase Tables
  getFirebaseTables: () => unwrapResponse(ipcRenderer.invoke('get-firebase-tables')),
  updateFirebaseTable: (data) => unwrapResponse(ipcRenderer.invoke('update-firebase-table', data)),
  startTableListener: () => unwrapResponse(ipcRenderer.invoke('start-table-listener')),
  stopTableListener: () => unwrapResponse(ipcRenderer.invoke('stop-table-listener')),
  onFirebaseTablesUpdate: (callback) => ipcRenderer.on('firebase-tables-update', (event, tables) => callback(tables)),
  removeFirebaseTablesListener: () => ipcRenderer.removeAllListeners('firebase-tables-update'),

  // Event Processing
  isEventProcessed: (eventId) => unwrapResponse(ipcRenderer.invoke('is-event-processed', eventId)),
  markEventProcessed: (eventId) => unwrapResponse(ipcRenderer.invoke('mark-event-processed', eventId)),

  // Day Close / Z-Report
  getDayCloseSummary: () => unwrapResponse(ipcRenderer.invoke('get-day-close-summary')),
  processDayClose: (data) => unwrapResponse(ipcRenderer.invoke('process-day-close', data)),
  getDayCloseHistory: () => unwrapResponse(ipcRenderer.invoke('get-day-close-history')),

  // Counter Management
  openCounter: (data) => unwrapResponse(ipcRenderer.invoke('open-counter', data)),
  closeCounter: (data) => unwrapResponse(ipcRenderer.invoke('close-counter', data)),
  getCurrentSession: () => unwrapResponse(ipcRenderer.invoke('get-current-session')),
  updateSessionSales: (amount) => unwrapResponse(ipcRenderer.invoke('update-session-sales', amount)),
  getNextOrderNumber: () => unwrapResponse(ipcRenderer.invoke('get-next-order-number')),
  createKOT: (data) => unwrapResponse(ipcRenderer.invoke('create-kot', data)),
  getOrderKOTs: (orderId) => unwrapResponse(ipcRenderer.invoke('get-order-kots', orderId)),
  markKOTPrinted: (kotId) => unwrapResponse(ipcRenderer.invoke('mark-kot-printed', kotId)),
  getSessionHistory: (days) => unwrapResponse(ipcRenderer.invoke('get-session-history', days)),
});
