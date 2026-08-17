/**
 * Delivery IPC Handlers
 */
const { getDB, logAudit } = require('../database/connection');

/**
 * Get all delivery orders
 */
function handleGetDeliveries() {
  try {
    const db = getDB();
    const deliveries = db.prepare(`
      SELECT d.*, o.order_number, o.customer_name, o.customer_phone, o.customer_address, o.total
      FROM delivery_orders d JOIN orders o ON d.order_id=o.id
      WHERE o.status='open' ORDER BY d.id DESC
    `).all();
    
    return { success: true, data: deliveries };

  } catch (err) {
    console.error('Get deliveries error:', err);
    return { success: false, error: 'Failed to fetch deliveries' };
  }
}

/**
 * Update delivery status
 */
function handleUpdateDeliveryStatus(event, { order_id, status, rider_name }) {
  try {
    if (!order_id || !status) {
      return { success: false, error: 'Order ID and status are required' };
    }

    const db = getDB();
    const existing = db.prepare('SELECT * FROM delivery_orders WHERE order_id=?').get(order_id);
    
    if (existing) {
      db.prepare('UPDATE delivery_orders SET status=?, rider_name=? WHERE order_id=?')
        .run(status, rider_name || existing.rider_name, order_id);
      
      logAudit(null, 'update_delivery_status', 'delivery_orders', existing.id, existing, { status, rider_name });
    } else {
      const result = db.prepare('INSERT INTO delivery_orders (order_id, status, rider_name) VALUES (?, ?, ?)')
        .run(order_id, status, rider_name || '');
      
      logAudit(null, 'create_delivery_order', 'delivery_orders', result.lastInsertRowid, null, { order_id, status, rider_name });
    }

    return { success: true };

  } catch (err) {
    console.error('Update delivery status error:', err);
    return { success: false, error: 'Failed to update delivery status' };
  }
}

module.exports = {
  handleGetDeliveries,
  handleUpdateDeliveryStatus
};
