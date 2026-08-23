const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow;

// Import handlers
const { initDatabase } = require('./database/connection');
const { 
  handleLogin, 
  handleSaveUser, 
  handleDeleteUser, 
  handleGetUsers 
} = require('./ipc/auth.handlers');
const {
  handleGetOrders,
  handleGetOpenOrdersSummary,
  handleGetOrder,
  handleCreateOrder,
  handleAddOrderItems,
  handleRemoveOrderItem,
  handleUpdateOrderItemQty,
  handleGetOrderByFirebaseId,
  handleCompletePayment,
  handleCancelOrder,
  handleMarkItemsPrinted
} = require('./ipc/order.handlers');
const {
  handleGetCategories,
  handleSaveCategory,
  handleDeleteCategory,
  handleGetMenuItems,
  handleSaveMenuItem,
  handleDeleteMenuItem
} = require('./ipc/menu.handlers');
const {
  handleGetInventory,
  handleSaveInventory,
  handleDeleteInventory,
  handleAddStock,
  handleGetRecipes,
  handleSaveRecipe
} = require('./ipc/inventory.handlers');
const {
  handleGetCustomers,
  handleGetCustomerByPhone,
  handleSaveCustomer
} = require('./ipc/customer.handlers');
const {
  handleGetTables,
  handleSaveTable,
  handleDeleteTable
} = require('./ipc/table.handlers');
const {
  handleGetExpenses,
  handleSaveExpense,
  handleDeleteExpense
} = require('./ipc/expense.handlers');
const {
  handleGetDeliveries,
  handleUpdateDeliveryStatus
} = require('./ipc/delivery.handlers');
const {
  handleGetReport
} = require('./ipc/report.handlers');
const {
  handleGetSettings,
  handleSaveSettings,
  handleGetBranding
} = require('./ipc/settings.handlers');
const {
  handleBackupDb,
  handleRestoreDb
} = require('./ipc/backup.handlers');
const {
  handleOpenWhatsapp,
  handlePrint,
  handlePrintKitchenTicket
} = require('./ipc/utility.handlers');
const {
  handlePrint: handleEnhancedPrint,
  handlePrintKitchenTicket: handleEnhancedKOTPrint,
  handlePrintBill
} = require('./ipc/print.handlers');
const {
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
} = require('./ipc/firebase.handlers');
const {
  handleGetDayCloseSummary,
  handleProcessDayClose,
  handleGetDayCloseHistory
} = require('./ipc/dayclose.handlers');
const {
  handleOpenCounter,
  handleCloseCounter,
  handleGetCurrentSession,
  handleUpdateSessionSales,
  handleGetNextOrderNumber,
  handleCreateKOT,
  handleGetOrderKOTs,
  handleMarkKOTPrinted,
  handleGetSessionHistory
} = require('./ipc/counter.handlers');

/**
 * Create main application window
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    titleBarStyle: 'hidden',
    frame: false,
    backgroundColor: '#0f0f0f',
    show: false,
    title: 'FOOD DESK - Restaurant POS'
  });

  mainWindow.loadFile('src/index.html');
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    // Comment out DevTools for production
    // mainWindow.webContents.openDevTools();
  });
  
  // Error handling for window loading
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error('Failed to load:', errorDescription);
  });
  
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * Initialize application
 */
app.whenReady().then(async () => {
  try {
    const dbInitialized = await initDatabase(app);
    if (!dbInitialized) {
      console.error('Failed to initialize storage system');
      // Don't quit - try to continue with basic functionality
      console.log('Continuing without storage functionality');
    }
    
    // Initialize counter management storage
    try {
      const { initializeCounterTables } = require('./database/counter.service');
      initializeCounterTables();
    } catch (err) {
      console.error('Counter initialization failed:', err);
      // Continue anyway - this is not critical
    }
  } catch (err) {
    console.error('Critical initialization error:', err);
    // Still try to create window
  }
  
  createWindow();
  registerIPCHandlers();
  
  // Start automated background tasks (backup needs to be adapted)
  try {
    const { scheduleDailyBackup, performBackup } = require('./database/backup.service');
    scheduleDailyBackup(app);
  } catch (err) {
    console.warn('Backup service initialization failed:', err);
  }
  
  // Firebase is now handled by the simple storage system
  console.log('Firebase initialization handled by simple storage system');
});

/**
 * Handle window close
 */
app.on('window-all-closed', () => {
  try {
    const { flushSync } = require('./database/simple-storage');
    flushSync(); // persist pending debounced writes before backup/quit
  } catch (e) {
    console.warn('Flush on close failed:', e);
  }
  try {
    const { performBackup } = require('./database/backup.service');
    performBackup(app, 'on_close');
  } catch (err) {
    console.error('Failed to run on_close backup', err);
  }
  if (process.platform !== 'darwin') app.quit();
});

/**
 * Cleanup Firebase listeners on quit
 */
app.on('before-quit', () => {
  try {
    // Firebase listeners are now managed by simple storage system
    const { syncToFirebase } = require('./database/connection');
    syncToFirebase('all', null).catch(err => {
      console.error('Final sync error:', err);
    });
    
    console.log('Cleanup completed');
  } catch (err) {
    console.error('Error during cleanup:', err);
  }
});

/**
 * Register all IPC handlers
 */
function registerIPCHandlers() {
  try {
    // ========== WINDOW CONTROLS ==========
    ipcMain.on('window-minimize', () => {
      try {
        mainWindow.minimize();
      } catch (err) {
        console.error('Minimize error:', err);
      }
    });

    ipcMain.on('window-maximize', () => {
      try {
        if (mainWindow.isMaximized()) {
          mainWindow.unmaximize();
        } else {
          mainWindow.maximize();
        }
      } catch (err) {
        console.error('Maximize error:', err);
      }
    });

    ipcMain.on('window-close', () => {
      try {
        mainWindow.close();
        app.quit();
      } catch (err) {
        console.error('Close error:', err);
      }
    });

    // ========== AUTHENTICATION ==========
    ipcMain.handle('login', async (event, data) => {
      return await handleLogin(event, data);
    });

    ipcMain.handle('get-users', () => {
      return handleGetUsers();
    });

    ipcMain.handle('save-user', async (event, data) => {
      return await handleSaveUser(event, data);
    });

    ipcMain.handle('delete-user', (event, id) => {
      return handleDeleteUser(event, id);
    });

    // ========== ORDERS ==========
    ipcMain.handle('get-orders', (event, filters) => {
      return handleGetOrders(event, filters);
    });

    ipcMain.handle('get-open-orders-summary', (event) => {
      return handleGetOpenOrdersSummary(event);
    });

    ipcMain.handle('get-order', (event, id) => {
      return handleGetOrder(event, id);
    });

    ipcMain.handle('create-order', async (event, data) => {
      return await handleCreateOrder(event, data);
    });

    ipcMain.handle('add-order-items', async (event, data) => {
      return await handleAddOrderItems(event, data);
    });

    ipcMain.handle('remove-order-item', (event, itemId) => {
      return handleRemoveOrderItem(event, itemId);
    });

    ipcMain.handle('update-order-item-qty', (event, data) => {
      return handleUpdateOrderItemQty(event, data);
    });

    ipcMain.handle('get-order-by-firebase-id', (event, firebaseOrderId) => {
      return handleGetOrderByFirebaseId(event, firebaseOrderId);
    });

    ipcMain.handle('complete-payment', async (event, data) => {
      return await handleCompletePayment(event, data);
    });

    ipcMain.handle('cancel-order', (event, order_id) => {
      return handleCancelOrder(event, order_id);
    });

    ipcMain.handle('mark-items-printed', (event, order_id) => {
      return handleMarkItemsPrinted(event, order_id);
    });

    // ========== MENU ==========
    ipcMain.handle('get-categories', () => {
      return handleGetCategories();
    });

    ipcMain.handle('save-category', (event, data) => {
      return handleSaveCategory(event, data);
    });

    ipcMain.handle('delete-category', (event, id) => {
      return handleDeleteCategory(event, id);
    });

    ipcMain.handle('get-menu-items', (event, categoryId) => {
      return handleGetMenuItems(event, categoryId);
    });

    ipcMain.handle('save-menu-item', (event, data) => {
      return handleSaveMenuItem(event, data);
    });

    ipcMain.handle('delete-menu-item', (event, id) => {
      return handleDeleteMenuItem(event, id);
    });

    // ========== INVENTORY ==========
    ipcMain.handle('get-inventory', () => {
      return handleGetInventory();
    });

    ipcMain.handle('save-inventory', (event, data) => {
      return handleSaveInventory(event, data);
    });

    ipcMain.handle('delete-inventory', (event, id) => {
      return handleDeleteInventory(event, id);
    });

    ipcMain.handle('add-stock', (event, data) => {
      return handleAddStock(event, data);
    });

    ipcMain.handle('get-recipes', (event, itemId) => {
      return handleGetRecipes(event, itemId);
    });

    ipcMain.handle('save-recipe', (event, data) => {
      return handleSaveRecipe(event, data);
    });

    // ========== CUSTOMERS ==========
    ipcMain.handle('get-customers', (event, search) => {
      return handleGetCustomers(event, search);
    });

    ipcMain.handle('get-customer-by-phone', (event, phone) => {
      return handleGetCustomerByPhone(event, phone);
    });

    ipcMain.handle('save-customer', (event, data) => {
      return handleSaveCustomer(event, data);
    });

    // ========== TABLES ==========
    ipcMain.handle('get-tables', () => {
      return handleGetTables();
    });

    ipcMain.handle('save-table', (event, data) => {
      return handleSaveTable(event, data);
    });

    ipcMain.handle('delete-table', (event, id) => {
      return handleDeleteTable(event, id);
    });

    // ========== EXPENSES ==========
    ipcMain.handle('get-expenses', (event, filters) => {
      return handleGetExpenses(event, filters);
    });

    ipcMain.handle('save-expense', (event, data) => {
      return handleSaveExpense(event, data);
    });

    ipcMain.handle('delete-expense', (event, id) => {
      return handleDeleteExpense(event, id);
    });

    // ========== DELIVERY ==========
    ipcMain.handle('get-deliveries', () => {
      return handleGetDeliveries();
    });

    ipcMain.handle('update-delivery-status', (event, data) => {
      return handleUpdateDeliveryStatus(event, data);
    });

    // ========== REPORTS ==========
    ipcMain.handle('get-report', (event, data) => {
      return handleGetReport(event, data);
    });

    // ========== SETTINGS ==========
    ipcMain.handle('get-settings', () => {
      return handleGetSettings();
    });

    ipcMain.handle('save-settings', (event, data) => {
      return handleSaveSettings(event, data);
    });

    ipcMain.handle('get-branding', () => {
      return handleGetBranding();
    });

    // ========== BACKUP ==========
    ipcMain.handle('backup-db', async () => {
      return await handleBackupDb(null, mainWindow);
    });

    ipcMain.handle('restore-db', async () => {
      return await handleRestoreDb(null, mainWindow, app);
    });

    // ========== UTILITIES ==========
    ipcMain.handle('open-whatsapp', (event, data) => {
      return handleOpenWhatsapp(event, data);
    });

    ipcMain.handle('print', (event, content) => {
      return handleEnhancedPrint(event, content);
    });

    ipcMain.handle('print-kitchen-ticket', (event, data) => {
      return handleEnhancedKOTPrint(event, data);
    });

    ipcMain.handle('print-bill', (event, data) => {
      return handlePrintBill(event, data);
    });

    // ========== FIREBASE ORDERS ==========
    ipcMain.handle('get-firebase-orders', (event) => {
      return handleGetFirebaseOrders(event);
    });

    ipcMain.handle('get-web-orders', (event) => {
      return handleGetWebOrders(event);
    });

    ipcMain.handle('get-android-orders', (event) => {
      return handleGetAndroidOrders(event);
    });

    ipcMain.handle('get-firebase-order', (event, orderId) => {
      return handleGetFirebaseOrder(event, orderId);
    });

    ipcMain.handle('update-firebase-order-status', (event, data) => {
      return handleUpdateFirebaseOrderStatus(event, data);
    });

    ipcMain.handle('update-firebase-order', (event, data) => {
      return handleUpdateFirebaseOrder(event, data);
    });

    ipcMain.handle('delete-firebase-order', (event, orderId) => {
      return handleDeleteFirebaseOrder(event, orderId);
    });

    ipcMain.handle('start-order-listener', (event) => {
      return handleStartOrderListener(event);
    });

    ipcMain.handle('stop-order-listener', () => {
      return handleStopOrderListener();
    });

    // ========== FIREBASE TABLES ==========
    ipcMain.handle('get-firebase-tables', (event) => {
      return handleGetFirebaseTables(event);
    });

    ipcMain.handle('update-firebase-table', (event, data) => {
      return handleUpdateFirebaseTable(event, data);
    });

    ipcMain.handle('start-table-listener', (event) => {
      return handleStartTableListener(event);
    });

    ipcMain.handle('stop-table-listener', () => {
      return handleStopTableListener();
    });

    // ========== EVENT PROCESSING ==========
    ipcMain.handle('is-event-processed', (event, eventId) => {
      return handleIsEventProcessed(event, eventId);
    });

    ipcMain.handle('mark-event-processed', (event, eventId) => {
      return handleMarkEventProcessed(event, eventId);
    });

    // ========== POS ORDERS SYNC ==========
    ipcMain.handle('get-pos-orders', (event) => {
      return handleGetPOSOrders(event);
    });

    ipcMain.handle('get-pos-order', (event, orderId) => {
      return handleGetPOSOrder(event, orderId);
    });

    ipcMain.handle('update-pos-order', (event, data) => {
      return handleUpdatePOSOrder(event, data);
    });

    ipcMain.handle('delete-pos-order', (event, orderId) => {
      return handleDeletePOSOrder(event, orderId);
    });

    ipcMain.handle('start-pos-order-listener', (event) => {
      return handleStartPOSOrderListener(event);
    });

    ipcMain.handle('stop-pos-order-listener', () => {
      return handleStopPOSOrderListener();
    });

    // ========== MENU SYNC ==========
    ipcMain.handle('get-firebase-menu-items', (event) => {
      return handleGetFirebaseMenuItems(event);
    });

    ipcMain.handle('get-firebase-categories', (event) => {
      return handleGetFirebaseCategories(event);
    });

    ipcMain.handle('sync-menu-items', (event) => {
      return handleSyncMenuItems(event);
    });

    ipcMain.handle('sync-categories', (event) => {
      return handleSyncCategories(event);
    });

    // ========== REPORTS SYNC FOR ONLINE DASHBOARD ==========
    ipcMain.handle('sync-daily-report', (event, data) => {
      return handleSyncDailyReport(event, data);
    });

    ipcMain.handle('sync-monthly-report', (event, data) => {
      return handleSyncMonthlyReport(event, data);
    });

    ipcMain.handle('get-daily-report', (event, date) => {
      return handleGetDailyReport(event, date);
    });

    ipcMain.handle('get-monthly-report', (event, month) => {
      return handleGetMonthlyReport(event, month);
    });

    ipcMain.handle('sync-realtime-stats', (event, stats) => {
      return handleSyncRealtimeStats(event, stats);
    });

    ipcMain.handle('get-realtime-stats', (event) => {
      return handleGetRealtimeStats(event);
    });

    ipcMain.handle('start-realtime-stats-listener', (event) => {
      return handleStartRealtimeStatsListener(event);
    });

    // ========== DAY CLOSE / Z-REPORT ==========
    ipcMain.handle('get-day-close-summary', () => {
      return handleGetDayCloseSummary();
    });

    ipcMain.handle('process-day-close', (event, data) => {
      return handleProcessDayClose(event, data);
    });

    ipcMain.handle('get-day-close-history', () => {
      return handleGetDayCloseHistory();
    });

    // ========== COUNTER MANAGEMENT ==========
    ipcMain.handle('open-counter', (event, data) => {
      return handleOpenCounter(event, data);
    });

    ipcMain.handle('close-counter', (event, data) => {
      return handleCloseCounter(event, data);
    });

    ipcMain.handle('get-current-session', () => {
      return handleGetCurrentSession();
    });

    ipcMain.handle('update-session-sales', (event, amount) => {
      return handleUpdateSessionSales(event, amount);
    });

    ipcMain.handle('get-next-order-number', () => {
      return handleGetNextOrderNumber();
    });

    ipcMain.handle('create-kot', (event, data) => {
      return handleCreateKOT(event, data);
    });

    ipcMain.handle('get-order-kots', (event, orderId) => {
      return handleGetOrderKOTs(event, orderId);
    });

    ipcMain.handle('mark-kot-printed', (event, kotId) => {
      return handleMarkKOTPrinted(event, kotId);
    });

    ipcMain.handle('get-session-history', (event, days) => {
      return handleGetSessionHistory(event, days);
    });

    console.log('All IPC handlers registered successfully');

  } catch (err) {
    console.error('Error registering IPC handlers:', err);
  }
}
