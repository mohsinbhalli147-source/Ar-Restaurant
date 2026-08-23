/**
 * Offline Queue Service
 * Queues Firebase write operations while offline and replays them
 * when connectivity is restored.
 */

const queue = [];
const MAX_QUEUE_SIZE = 500;

/**
 * Add an operation to the offline queue.
 * @param {string} type - e.g. 'update_order_status', 'update_order', 'update_table'
 * @param {string} targetId - Firebase entity id
 * @param {object} payload - data to write
 */
function queueOperation(type, targetId, payload) {
  try {
    if (!type || !targetId) {
      return { success: false, error: 'Operation type and target ID are required' };
    }
    // Coalesce duplicate operations for the same target (keep latest)
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i].type === type && queue[i].targetId === targetId) {
        queue.splice(i, 1);
        break;
      }
    }
    if (queue.length >= MAX_QUEUE_SIZE) {
      queue.shift(); // drop oldest
    }
    queue.push({ type, targetId, payload, queuedAt: Date.now() });
    return { success: true };
  } catch (err) {
    console.error('Queue operation error:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Replay all queued operations against Firebase.
 * Returns { success, processed, failed }.
 */
async function processQueue() {
  const firebaseService = require('./firebase-service');
  let processed = 0;
  let failed = 0;

  while (queue.length > 0) {
    const op = queue.shift();
    try {
      switch (op.type) {
        case 'update_order_status':
          await firebaseService.updateOrderStatus(op.targetId, op.payload.status);
          break;
        case 'update_order':
          await firebaseService.updateOrder(op.targetId, op.payload);
          break;
        case 'update_table':
          await firebaseService.updateFirebaseTable(op.targetId, op.payload);
          break;
        default:
          console.warn('Unknown queued operation type:', op.type);
      }
      processed++;
    } catch (err) {
      console.error('Failed to process queued operation:', op.type, err);
      failed++;
      // Re-queue at the end so ordering is preserved for the same target
      queue.push(op);
      break; // stop processing - likely still offline
    }
  }

  return { success: true, processed, failed, remaining: queue.length };
}

function getQueueSize() {
  return queue.length;
}

module.exports = {
  queueOperation,
  processQueue,
  getQueueSize
};
