/**
 * Database Connection - Web Storage Version
 * Thin wrapper over web-storage (localStorage for Web).
 *
 * NOTE: This is the web-only version. Electron support has been removed.
 * All handlers now use the store API directly.
 */

const {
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
} = require('./web-storage');

/**
 * Initialize database connection
 */
async function initDatabase(app) {
  try {
    const initialized = await initStorage(app);
    if (initialized) {
      console.log('Simple storage system initialized successfully');
      return true;
    }
    console.error('Failed to initialize storage system');
    return false;
  } catch (err) {
    console.error('Storage init error:', err);
    return false;
  }
}

/**
 * Kept for API compatibility with backup restore flow
 */
function closeDatabase() {
  flushSync();
  clearCache();
}

module.exports = {
  initDatabase,
  closeDatabase,
  getStorage,
  getStorePath,
  getData,
  setData,
  getItemById,
  addItem,
  updateItem,
  deleteItem,
  queryItems,
  logAudit,
  hashPassword,
  verifyPassword,
  cancelOrder,
  checkOnlineStatus,
  setOnlineStatus,
  syncToFirebase,
  syncFromFirebase,
  clearCache,
  flushSync
};
