/**
 * Delivery IPC Handlers
 */
const {
  getData,
  addItem,
  updateItem,
  queryItems,
  logAudit
} = require('../database/connection');

/**
 * Get all delivery orders (joined with open orders)
 */
function handleGetDeliveries() {
  try {
    const deliveries = getData('deliveryOrders');
    const orders = getData('orders');
    const ordersById = new Map(orders.map(o => [o.id, o]));

    const result = deliveries
      .map(d => {
        const o = ordersById.get(d.order_id);
        if (!o) return null;
        return {
          ...d,
          order_number: o.order_number,
          order_status: o.status,
          customer_name: o.customer_name,
          customer_phone: o.customer_phone,
          customer_address: o.customer_address,
          total: o.total
        };
      })
      .filter(d => d && d.order_status === 'open')
      .sort((a, b) => (b.id || 0) - (a.id || 0));

    return { success: true, data: result };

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

    const existing = queryItems('deliveryOrders', d => d.order_id == order_id)[0];

    if (existing) {
      updateItem('deliveryOrders', existing.id, {
        status,
        rider_name: rider_name || existing.rider_name || ''
      });

      logAudit(null, 'update_delivery_status', 'deliveryOrders', existing.id, existing, { status, rider_name });
    } else {
      const result = addItem('deliveryOrders', {
        order_id,
        status,
        rider_name: rider_name || ''
      });

      logAudit(null, 'create_delivery_order', 'deliveryOrders', result.id, null, { order_id, status, rider_name });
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
