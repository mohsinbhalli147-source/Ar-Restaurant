/**
 * Enhanced Offline Operation Queue Service for FOOD DESK
 * Queues Firebase operations when offline and retries when connection is restored
 * Supports multi-device synchronization with conflict resolution
 */

const { getDB } = require('./database/connection');
const { initializeFirebase } = require('./firebase-service');

let queueInterval = null;
let isProcessing = false;
let isOnline = true;
const RETRY_DELAY = 3000; // 3 seconds between retries
const MAX_RETRIES = 15;

/**
 * Initialize the offline queue system
 */
function initializeOfflineQueue() {
  // Create offline_operations table if it doesn't exist
  const db = getDB();
  db.prepare(`
    CREATE TABLE IF NOT EXISTS offline_operations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      operation_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      retry_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      device_id TEXT,
      priority INTEGER DEFAULT 0,
      UNIQUE(operation_type, target_id)
    )
  `).run();

  // Create device sync table for tracking multi-device operations
  db.prepare(`
    CREATE TABLE IF NOT EXISTS device_sync (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      last_sync TIMESTAMP,
      pending_operations INTEGER DEFAULT 0,
      UNIQUE(device_id)
    )
  `).run();

  // Generate or get device ID
  const deviceId = getOrCreateDeviceId(db);
  
  // Start processing queue
  startQueueProcessor();
  
  // Listen for Firebase connection status
  listenToConnectionStatus();
  
  console.log(`Offline queue initialized for device: ${deviceId}`);
}

/**
 * Get or create device ID for this installation
 */
function getOrCreateDeviceId(db) {
  const { randomUUID } = require('crypto');
  let deviceId = null;
  
  try {
    const row = db.prepare('SELECT device_id FROM device_sync WHERE id = 1').get();
    if (row && row.device_id) {
      deviceId = row.device_id;
    } else {
      deviceId = randomUUID();
      db.prepare('INSERT OR REPLACE INTO device_sync (id, device_id, last_sync) VALUES (1, ?, CURRENT_TIMESTAMP)').run(deviceId);
    }
  } catch (err) {
    console.error('Error getting device ID:', err);
    deviceId = randomUUID();
  }
  
  return deviceId;
}

/**
 * Add an operation to the offline queue
 */
function queueOperation(operationType, targetId, payload, priority = 0) {
  const db = getDB();
  const deviceId = getOrCreateDeviceId(db);
  
  try {
    db.prepare(`
      INSERT OR REPLACE INTO offline_operations 
      (operation_type, target_id, payload, retry_count, status, updated_at, device_id, priority)
      VALUES (?, ?, ?, 0, 'pending', CURRENT_TIMESTAMP, ?, ?)
    `).run(operationType, targetId, JSON.stringify(payload), deviceId, priority);
    
    // Update device sync stats
    db.prepare(`
      UPDATE device_sync 
      SET pending_operations = (SELECT COUNT(*) FROM offline_operations WHERE status = 'pending'),
          last_sync = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run();
    
    console.log(`Queued operation: ${operationType} for ${targetId} (priority: ${priority})`);
    return { success: true };
  } catch (err) {
    console.error('Error queuing operation:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Start the queue processor
 */
function startQueueProcessor() {
  if (queueInterval) {
    clearInterval(queueInterval);
  }
  
  queueInterval = setInterval(processQueue, RETRY_DELAY);
  console.log('Offline queue processor started');
}

/**
 * Stop the queue processor
 */
function stopQueueProcessor() {
  if (queueInterval) {
    clearInterval(queueInterval);
    queueInterval = null;
    console.log('Offline queue processor stopped');
  }
}

/**
 * Process pending operations in the queue
 */
async function processQueue() {
  if (isProcessing) return;
  if (!isOnline) {
    console.log('Skipping queue processing - offline');
    return;
  }
  
  isProcessing = true;
  
  try {
    const db = getDB();
    const pendingOps = db.prepare(`
      SELECT * FROM offline_operations 
      WHERE status = 'pending' AND retry_count < ?
      ORDER BY priority DESC, created_at ASC
      LIMIT 15
    `).all(MAX_RETRIES);
    
    if (pendingOps.length === 0) {
      return;
    }
    
    console.log(`Processing ${pendingOps.length} offline operations (priority order)`);
    
    for (const op of pendingOps) {
      try {
        const payload = JSON.parse(op.payload);
        let success = false;
        
        // Execute operation based on type
        switch (op.operation_type) {
          case 'update_order_status':
            const { updateOrderStatus } = require('./firebase-service');
            await updateOrderStatus(op.target_id, payload.status);
            success = true;
            break;
            
          case 'update_order':
            const { updateOrder } = require('./firebase-service');
            await updateOrder(op.target_id, payload.data);
            success = true;
            break;
            
          case 'create_order':
            const { createPOSOrder } = require('./firebase-service');
            await createPOSOrder(payload.data);
            success = true;
            break;
            
          case 'update_table':
            const { updateFirebaseTable } = require('./firebase-service');
            await updateFirebaseTable(op.target_id, payload.data);
            success = true;
            break;
            
          case 'lock_table':
            const { lockTableWithTransaction } = require('./firebase-service');
            await lockTableWithTransaction(op.target_id, payload.orderId);
            success = true;
            break;
            
          case 'unlock_table':
            const { unlockTableWithTransaction } = require('./firebase-service');
            await unlockTableWithTransaction(op.target_id);
            success = true;
            break;
            
          case 'sync_menu':
            const { syncMenuItems } = require('./firebase-service');
            await syncMenuItems(payload.items);
            success = true;
            break;
            
          case 'sync_categories':
            const { syncCategories } = require('./firebase-service');
            await syncCategories(payload.categories);
            success = true;
            break;
            
          default:
            console.error(`Unknown operation type: ${op.operation_type}`);
            db.prepare('UPDATE offline_operations SET status=? WHERE id=?').run('failed', op.id);
        }
        
        if (success) {
          // Mark as completed
          db.prepare('DELETE FROM offline_operations WHERE id=?').run(op.id);
          console.log(`Successfully processed operation: ${op.operation_type} for ${op.target_id}`);
        }
      } catch (err) {
        // Increment retry count
        const newRetryCount = op.retry_count + 1;
        if (newRetryCount >= MAX_RETRIES) {
          db.prepare('UPDATE offline_operations SET status=?, retry_count=? WHERE id=?')
            .run('failed', newRetryCount, op.id);
          console.error(`Operation failed after ${MAX_RETRIES} retries: ${op.operation_type} for ${op.target_id}`);
        } else {
          db.prepare('UPDATE offline_operations SET retry_count=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
            .run(newRetryCount, op.id);
          console.error(`Operation retry ${newRetryCount}/${MAX_RETRIES} failed: ${op.operation_type} for ${op.target_id}`, err.message);
        }
      }
    }
    
    // Update device sync stats
    db.prepare(`
      UPDATE device_sync 
      SET pending_operations = (SELECT COUNT(*) FROM offline_operations WHERE status = 'pending'),
          last_sync = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run();
    
  } catch (err) {
    console.error('Error processing offline queue:', err);
  } finally {
    isProcessing = false;
  }
}

/**
 * Listen to Firebase connection status
 */
function listenToConnectionStatus() {
  try {
    const { getDatabase, ref, onValue, off } = require('firebase/database');
    const firebaseConfig = require('./firebase-config');
    const { initializeApp } = require('firebase/app');
    
    const app = initializeApp(firebaseConfig);
    const db = getDatabase(app);
    const connectedRef = ref(db, '.info/connected');
    
    onValue(connectedRef, (snap) => {
      const connected = snap.val();
      isOnline = connected;
      console.log('Firebase connection status:', connected ? 'CONNECTED' : 'DISCONNECTED');
      
      if (connected) {
        // Trigger immediate queue processing when connected
        console.log('Back online - processing queued operations...');
        processQueue();
      } else {
        console.log('Gone offline - operations will be queued');
      }
    });
  } catch (err) {
    console.error('Error setting up connection status listener:', err);
    // Assume online if listener fails
    isOnline = true;
  }
}

/**
 * Get queue statistics
 */
function getQueueStats() {
  const db = getDB();
  const stats = db.prepare(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) as failed,
      AVG(retry_count) as avg_retries
    FROM offline_operations
  `).get();
  
  return stats;
}

/**
 * Clear failed operations
 */
function clearFailedOperations() {
  const db = getDB();
  const result = db.prepare('DELETE FROM offline_operations WHERE status=?').run('failed');
  console.log(`Cleared ${result.changes} failed operations`);
  return { success: true, cleared: result.changes };
}

/**
 * Retry failed operations
 */
function retryFailedOperations() {
  const db = getDB();
  const result = db.prepare('UPDATE offline_operations SET status=?, retry_count=0 WHERE status=?')
    .run('pending', 'failed');
  console.log(`Retrying ${result.changes} failed operations`);
  return { success: true, retried: result.changes };
}

/**
 * Check if currently online
 */
function isOnlineStatus() {
  return isOnline;
}

/**
 * Force sync all pending operations now
 */
async function forceSync() {
  console.log('Force sync requested');
  if (!isOnline) {
    return { success: false, message: 'Currently offline - cannot sync' };
  }
  await processQueue();
  return { success: true, message: 'Sync completed' };
}

module.exports = {
  initializeOfflineQueue,
  queueOperation,
  startQueueProcessor,
  stopQueueProcessor,
  processQueue,
  getQueueStats,
  clearFailedOperations,
  retryFailedOperations,
  isOnlineStatus,
  forceSync,
  getOrCreateDeviceId
};
