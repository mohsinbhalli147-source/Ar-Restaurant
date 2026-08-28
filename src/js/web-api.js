/**
 * Web API Layer
 * Replaces Electron IPC with direct function calls for web deployment
 */

// Detect if running in browser
const isBrowser = typeof window !== 'undefined' && typeof process === 'undefined';

// Helper to unwrap response (same as preload.js)
function unwrapResponse(result) {
  if (!result) {
    throw new Error('No response from API');
  }
  if (!result.success) {
    throw new Error(result.error || result.message || 'Operation failed');
  }
  return result.data !== undefined ? result.data : result;
}

// Import handlers dynamically based on environment
let handlers = {};

if (isBrowser) {
  // In browser, require handlers directly
  try {
    handlers = {
      auth: require('../../ipc/auth.handlers'),
      orders: require('../../ipc/order.handlers'),
      menu: require('../../ipc/menu.handlers'),
      inventory: require('../../ipc/inventory.handlers'),
      customers: require('../../ipc/customer.handlers'),
      tables: require('../../ipc/table.handlers'),
      expenses: require('../../ipc/expense.handlers'),
      delivery: require('../../ipc/delivery.handlers'),
      reports: require('../../ipc/report.handlers'),
      settings: require('../../ipc/settings.handlers'),
      counter: require('../../ipc/counter.handlers')
    };
  } catch (err) {
    console.error('Failed to load handlers:', err);
  }
}

// Create window.api object for web
window.api = {
  // ========== AUTH ==========
  login: (credentials) => unwrapResponse(handlers.auth?.handleLogin(null, credentials)),
  saveUser: (data) => unwrapResponse(handlers.auth?.handleSaveUser(null, data)),
  deleteUser: (id) => unwrapResponse(handlers.auth?.handleDeleteUser(null, id)),
  getUsers: () => unwrapResponse(handlers.auth?.handleGetUsers()),

  // ========== ORDERS ==========
  getOrders: (filters) => unwrapResponse(handlers.orders?.handleGetOrders(null, filters)),
  getOpenOrdersSummary: () => unwrapResponse(handlers.orders?.handleGetOpenOrdersSummary()),
  getOrder: (id) => unwrapResponse(handlers.orders?.handleGetOrder(null, id)),
  createOrder: (data) => unwrapResponse(handlers.orders?.handleCreateOrder(null, data)),
  addOrderItems: (data) => unwrapResponse(handlers.orders?.handleAddOrderItems(null, data)),
  removeOrderItem: (id) => unwrapResponse(handlers.orders?.handleRemoveOrderItem(null, id)),
  updateOrderItemQty: (data) => unwrapResponse(handlers.orders?.handleUpdateOrderItemQty(null, data)),
  getOrderByFirebaseId: (firebaseId) => unwrapResponse(handlers.orders?.handleGetOrderByFirebaseId(null, firebaseId)),
  completePayment: (data) => unwrapResponse(handlers.orders?.handleCompletePayment(null, data)),
  cancelOrder: (id) => unwrapResponse(handlers.orders?.handleCancelOrder(null, id)),
  markItemsPrinted: (id) => unwrapResponse(handlers.orders?.handleMarkItemsPrinted(null, id)),

  // ========== MENU ==========
  getCategories: () => unwrapResponse(handlers.menu?.handleGetCategories()),
  saveCategory: (data) => unwrapResponse(handlers.menu?.handleSaveCategory(null, data)),
  deleteCategory: (id) => unwrapResponse(handlers.menu?.handleDeleteCategory(null, id)),
  getMenuItems: (categoryId) => unwrapResponse(handlers.menu?.handleGetMenuItems(null, categoryId)),
  saveMenuItem: (data) => unwrapResponse(handlers.menu?.handleSaveMenuItem(null, data)),
  deleteMenuItem: (id) => unwrapResponse(handlers.menu?.handleDeleteMenuItem(null, id)),

  // ========== INVENTORY ==========
  getInventory: () => unwrapResponse(handlers.inventory?.handleGetInventory()),
  saveInventory: (data) => unwrapResponse(handlers.inventory?.handleSaveInventory(null, data)),
  deleteInventory: (id) => unwrapResponse(handlers.inventory?.handleDeleteInventory(null, id)),
  addStock: (data) => unwrapResponse(handlers.inventory?.handleAddStock(null, data)),
  getRecipes: () => unwrapResponse(handlers.inventory?.handleGetRecipes()),
  saveRecipe: (data) => unwrapResponse(handlers.inventory?.handleSaveRecipe(null, data)),

  // ========== CUSTOMERS ==========
  getCustomers: (search) => unwrapResponse(handlers.customers?.handleGetCustomers(null, search)),
  getCustomerByPhone: (phone) => unwrapResponse(handlers.customers?.handleGetCustomerByPhone(null, phone)),
  saveCustomer: (data) => unwrapResponse(handlers.customers?.handleSaveCustomer(null, data)),

  // ========== TABLES ==========
  getTables: () => unwrapResponse(handlers.tables?.handleGetTables()),
  saveTable: (data) => unwrapResponse(handlers.tables?.handleSaveTable(null, data)),
  deleteTable: (id) => unwrapResponse(handlers.tables?.handleDeleteTable(null, id)),

  // ========== EXPENSES ==========
  getExpenses: () => unwrapResponse(handlers.expenses?.handleGetExpenses()),
  saveExpense: (data) => unwrapResponse(handlers.expenses?.handleSaveExpense(null, data)),
  deleteExpense: (id) => unwrapResponse(handlers.expenses?.handleDeleteExpense(null, id)),

  // ========== DELIVERY ==========
  getDeliveries: () => unwrapResponse(handlers.delivery?.handleGetDeliveries()),
  updateDeliveryStatus: (data) => unwrapResponse(handlers.delivery?.handleUpdateDeliveryStatus(null, data)),

  // ========== REPORTS ==========
  getReport: (data) => unwrapResponse(handlers.reports?.handleGetReport(null, data)),

  // ========== SETTINGS ==========
  getSettings: () => unwrapResponse(handlers.settings?.handleGetSettings()),
  saveSettings: (data) => unwrapResponse(handlers.settings?.handleSaveSettings(null, data)),
  getBranding: () => unwrapResponse(handlers.settings?.handleGetBranding()),

  // ========== COUNTER ==========
  openCounter: (data) => unwrapResponse(handlers.counter?.handleOpenCounter(null, data)),
  closeCounter: (data) => unwrapResponse(handlers.counter?.handleCloseCounter(null, data)),
  getCurrentSession: () => unwrapResponse(handlers.counter?.handleGetCurrentSession()),
  getNextOrderNumber: () => unwrapResponse(handlers.counter?.handleGetNextOrderNumber()),
  createKOT: (data) => unwrapResponse(handlers.counter?.handleCreateKOT(null, data)),
  getOrderKOTs: (orderId) => unwrapResponse(handlers.counter?.handleGetOrderKOTs(null, orderId)),
  markKOTPrinted: (kotId) => unwrapResponse(handlers.counter?.handleMarkKOTPrinted(null, kotId)),
  getSessionHistory: (days) => unwrapResponse(handlers.counter?.handleGetSessionHistory(null, days)),

  // ========== PRINT ==========
  print: (html) => {
    return new Promise((resolve, reject) => {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        reject(new Error('Failed to open print window'));
        return;
      }
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.onload = () => {
        printWindow.print();
        printWindow.close();
        resolve({ success: true });
      };
    });
  },

  printKitchenTicket: (html) => {
    return window.api.print(html);
  }
};

console.log('Web API layer initialized');
