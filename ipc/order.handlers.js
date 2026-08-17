/**
 * Order IPC Handlers
 */
const { 
  getData, 
  getItemById, 
  addItem, 
  updateItem, 
  deleteItem, 
  queryItems,
  logAudit 
} = require('../database/connection');
const { validateOrder, validateOrderItems } = require('../utils/validators');

/**
 * Get orders with filters
 */
function handleGetOrders(event, filters) {
  try {
    let orders = getData('orders');
    const orderItems = getData('orderItems');
    const customers = getData('customers');
    const tables = getData('tables');
    
    // Apply filters
    if (filters) {
      if (filters.status) {
        orders = orders.filter(o => o.status === filters.status);
      }
      if (filters.date) {
        orders = orders.filter(o => o.created_at && o.created_at.startsWith(filters.date));
      }
      if (filters.type) {
        orders = orders.filter(o => o.order_type === filters.type);
      }
      if (filters.source) {
        orders = orders.filter(o => o.source === filters.source);
      }
      if (filters.search) {
        orders = orders.filter(o => o.order_number && o.order_number.includes(filters.search));
      }
    }
    
    // Sort by created_at descending
    orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    // Apply limit
    if (filters && filters.limit) {
      orders = orders.slice(0, filters.limit);
    }
    
    // Add related data and items
    const ordersWithDetails = orders.map(o => {
      const customer = customers.find(c => c.id === o.customer_id);
      const table = tables.find(t => t.id === o.table_id);
      const items = orderItems.filter(item => item.order_id === o.id);
      
      const orderWithDetails = {
        ...o,
        customer_name_ref: customer ? customer.name : null,
        table_name: table ? table.name : null,
        items: items
      };
      
      orderWithDetails.elapsed_time = calculateElapsedTime(o.created_at);
      orderWithDetails.elapsed_time_formatted = formatElapsedTime(orderWithDetails.elapsed_time);
      return orderWithDetails;
    });
    
    return { success: true, data: ordersWithDetails };

  } catch (err) {
    console.error('Get orders error:', err);
    return { success: false, error: 'Failed to fetch orders' };
  }
}

/**
 * Get single order by ID
 */
function handleGetOrder(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'Order ID is required' };
    }

    const order = getItemById('orders', id);
    
    if (!order) {
      return { success: false, error: 'Order not found' };
    }
    
    // Add table name
    const tables = getData('tables');
    const table = tables.find(t => t.id === order.table_id);
    if (table) {
      order.table_name = table.name;
    }
    
    // Add order items
    const orderItems = getData('orderItems');
    order.items = orderItems.filter(item => item.order_id === id);
    
    return { success: true, data: order };

  } catch (err) {
    console.error('Get order error:', err);
    return { success: false, error: 'Failed to fetch order' };
  }
}

/**
 * Create new order
 */
async function handleCreateOrder(event, data) {
  try {
    const validation = validateOrder(data);
    if (!validation.valid) return { success: false, error: validation.error };

    if (data.firebase_order_id) {
      const existing = queryItems('orders', o => o.firebase_order_id === data.firebase_order_id);
      if (existing.length > 0) return { success: false, error: 'Order with this firebase ID already exists' };
    }

    let orderId = null;
    let num = '';
    let firebaseOrderId = null;

    // Generate order number
    const today = new Date().toISOString().split('T')[0];
    const orders = getData('orders');
    const todayOrders = orders.filter(o => o.created_at && o.created_at.startsWith(today));
    const nextOrderNum = todayOrders.length + 1;
    num = `${today.replace(/-/g, '')}-${String(nextOrderNum).padStart(3, '0')}`;
    
    // Create order
    const order = addItem('orders', {
      order_number: num,
      order_type: data.order_type || 'dine_in',
      table_id: data.table_id || null,
      customer_id: data.customer_id || null,
      customer_name: data.customer_name || '',
      customer_phone: data.customer_phone || '',
      customer_address: data.customer_address || '',
      notes: data.notes || '',
      source: data.source || 'pos',
      firebase_order_id: data.firebase_order_id || null,
      created_by: data.user_id || null,
      status: 'open',
      payment_status: 'unpaid',
      subtotal: 0,
      tax: 0,
      discount: 0,
      total: 0,
      amount_paid: 0,
      change_amount: 0,
      is_day_closed: 0
    });
    
    orderId = order.id;
    firebaseOrderId = data.firebase_order_id;

    // Update table status if dine-in
    if (data.order_type === 'dine_in' && data.table_id) {
      updateItem('tables', data.table_id, { status: 'occupied' });
      try {
        const { lockTableWithTransaction } = require('../firebase-service');
        lockTableWithTransaction(data.table_id.toString(), orderId).catch(e => console.error('Firebase table lock error:', e));
      } catch (err) {
        console.error('Error locking Firebase table:', err);
      }
    }

    logAudit(data.user_id, 'create_order', 'orders', orderId, null, { order_number: num, order_type: data.order_type });

    // Sync to Firebase for multi-device support
    try {
      const { createPOSOrder } = require('../firebase-service');
      const orderForFirebase = {
        order_number: num,
        order_type: data.order_type,
        table_id: data.table_id,
        customer_id: data.customer_id,
        customer_name: data.customer_name,
        customer_phone: data.customer_phone,
        customer_address: data.customer_address,
        notes: data.notes,
        source: data.source || 'pos',
        local_order_id: orderId,
        created_by: data.user_id,
        status: 'open',
        payment_status: 'unpaid',
        items: []
      };
      const firebaseResult = await createPOSOrder(orderForFirebase);
      if (firebaseResult.success) {
        firebaseOrderId = firebaseResult.id;
        // Update local order with Firebase ID
        db.prepare('UPDATE orders SET firebase_order_id = ? WHERE id = ?').run(firebaseOrderId, orderId);
      }
    } catch (err) {
      console.error('Error syncing order to Firebase:', err);
    }

    return { success: true, id: orderId, order_number: num, firebase_order_id: firebaseOrderId };
  } catch (err) {
    console.error('Create order error:', err);
    return { success: false, error: 'Failed to create order' };
  }
}

function canModifyOrder(order) {
  return order && order.payment_status !== 'paid' && order.status !== 'closed' && order.status !== 'cancelled';
}

/**
 * Add items to order
 */
async function handleAddOrderItems(event, { order_id, items }) {
  try {
    if (!order_id || !items) {
      return { success: false, error: 'Order ID and items are required' };
    }

    const order = getItemById('orders', order_id);
    if (!order) {
      return { success: false, error: 'Order not found' };
    }
    if (!canModifyOrder(order)) {
      return { success: false, error: 'Cannot modify a paid or closed order' };
    }

    // Validate items
    const validation = validateOrderItems(items);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const orderItems = getData('orderItems');
    
    // Process each item
    for (const item of items) {
      // Check for duplicate item (same item_id, size_name, and extras)
      const existingItem = orderItems.find(oi => 
        oi.order_id === order_id && 
        oi.item_id === item.item_id && 
        oi.size_name === item.size_name && 
        oi.extras === item.extras
      );
      
      if (existingItem) {
        // Update quantity of existing item
        const newQuantity = existingItem.quantity + item.quantity;
        const newTotalPrice = newQuantity * item.unit_price + (item.extras_price || 0);
        updateItem('orderItems', existingItem.id, {
          quantity: newQuantity,
          total_price: newTotalPrice
        });
      } else {
        // Add new item
        addItem('orderItems', {
          order_id: order_id,
          item_id: item.item_id,
          item_name: item.item_name,
          size_name: item.size_name || null,
          unit_price: item.unit_price,
          quantity: item.quantity,
          extras: item.extras || null,
          extras_price: item.extras_price || 0,
          total_price: item.total_price,
          notes: item.notes || null,
          printed: 0
        });
      }
    }
    
    updateOrderTotals(order_id);
    
    // Reduce inventory
    for (const item of items) {
      reduceInventory(item.item_id, item.quantity);
    }

    logAudit(null, 'add_order_items', 'order_items', order_id, null, { item_count: items.length });

    // Sync to Firebase
    try {
      const { updatePOSOrder } = require('../firebase-service');
      const updatedOrder = getItemById('orders', order_id);
      const allOrderItems = getData('orderItems').filter(oi => oi.order_id === order_id);
      
      if (order.firebase_order_id) {
        await updatePOSOrder(order.firebase_order_id, {
          items: orderItems.map(i => ({
            item_id: i.item_id,
            item_name: i.item_name,
            size_name: i.size_name,
            unit_price: i.unit_price,
            quantity: i.quantity,
            extras: JSON.parse(i.extras || '[]'),
            extras_price: i.extras_price,
            total_price: i.total_price,
            notes: i.notes
          })),
          subtotal: updatedOrder.subtotal,
          tax: updatedOrder.tax,
          total: updatedOrder.total,
          updated_at: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error('Error syncing order items to Firebase:', err);
    }
  
    return { success: true };

  } catch (err) {
    console.error('Add order items error:', err);
    return { success: false, error: 'Failed to add items to order' };
  }
}

/**
 * Remove item from order
 */
function handleRemoveOrderItem(event, itemId) {
  try {
    if (!itemId) {
      return { success: false, error: 'Item ID is required' };
    }

    const item = getItemById('orderItems', itemId);
    
    if (!item) {
      return { success: false, error: 'Item not found' };
    }

    const order = getItemById('orders', item.order_id);
    if (!canModifyOrder(order)) {
      return { success: false, error: 'Cannot modify a paid or closed order' };
    }
    
    deleteItem('orderItems', itemId);
    updateOrderTotals(item.order_id);
    
    logAudit(null, 'remove_order_item', 'order_items', itemId, item, null);
  
    return { success: true };

  } catch (err) {
    console.error('Remove order item error:', err);
    return { success: false, error: 'Failed to remove item' };
  }
}

/**
 * Update order item quantity
 */
function handleUpdateOrderItemQty(event, { id, quantity }) {
  try {
    if (!id || quantity === undefined) {
      return { success: false, error: 'Item ID and quantity are required' };
    }

    if (quantity < 1) {
      return { success: false, error: 'Quantity must be at least 1' };
    }

    const item = getItemById('orderItems', id);
    
    if (!item) {
      return { success: false, error: 'Item not found' };
    }

    const order = getItemById('orders', item.order_id);
    if (!canModifyOrder(order)) {
      return { success: false, error: 'Cannot modify a paid or closed order' };
    }
    
    const newTotal = (item.unit_price + item.extras_price) * quantity;
    updateItem('orderItems', id, { quantity: quantity, total_price: newTotal });
    updateOrderTotals(item.order_id);
    
    logAudit(null, 'update_item_qty', 'order_items', id, { old_qty: item.quantity }, { new_qty: quantity });
  
    return { success: true };

  } catch (err) {
    console.error('Update order item qty error:', err);
    return { success: false, error: 'Failed to update quantity' };
  }
}

function handleGetOrderByFirebaseId(event, firebaseOrderId) {
  try {
    if (!firebaseOrderId) {
      return { success: false, error: 'Firebase order ID is required' };
    }

    const order = queryItems('orders', o => o.firebase_order_id === firebaseOrderId)[0];
    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    // Add table name
    const tables = getData('tables');
    const table = tables.find(t => t.id === order.table_id);
    if (table) {
      order.table_name = table.name;
    }

    // Add order items
    const orderItems = getData('orderItems');
    order.items = orderItems.filter(item => item.order_id === order.id);
    
    return { success: true, data: order };
  } catch (err) {
    console.error('Get order by firebase ID error:', err);
    return { success: false, error: 'Failed to fetch order' };
  }
}

/**
 * Complete payment
 */
function handleCompletePayment(event, { order_id, payment_method, amount_paid, discount, discount_type, discount_percentage, tax_description }) {
  try {
    if (!order_id || !payment_method || amount_paid === undefined) {
      return { success: false, error: 'Order ID, payment method, and amount are required' };
    }

    const order = getItemById('orders', order_id);
    
    if (!order) {
      return { success: false, error: 'Order not found' };
    }
  
    const discountAmt = discount || 0;
    // Calculate total based on subtotal + tax minus discount
    const total = (order.subtotal || 0) + (order.tax || 0) - discountAmt;
    const change = amount_paid - total;

    if (amount_paid < total) {
      return { success: false, error: 'Amount paid is less than total' };
    }

    updateItem('orders', order_id, {
      status: 'closed',
      payment_status: 'paid',
      payment_method: payment_method,
      amount_paid: amount_paid,
      change_amount: change,
      discount: discountAmt,
      discount_type: discount_type || 'fixed',
      discount_percentage: discount_percentage || 0,
      tax_description: tax_description || null,
      total: total,
      paid_at: new Date().toISOString()
    });
  
    if (order.table_id) {
      updateItem('tables', order.table_id, { status: 'available' });
      try {
        const { unlockTableWithTransaction } = require('../firebase-service');
        unlockTableWithTransaction(order.table_id.toString()).catch(e => console.error('Firebase table unlock error:', e));
      } catch (err) {
        console.error('Error unlocking Firebase table:', err);
      }
    }

    if (order.firebase_order_id) {
      try {
        const { updateOrder } = require('../firebase-service');
        updateOrder(order.firebase_order_id, { status: 'delivered', paymentStatus: 'paid' }).catch(e => console.error(e));
      } catch (err) {
        console.error('Error updating firebase order on payment complete:', err);
      }
    }

    // Update customer stats
    if (order.customer_id) {
      db.prepare('UPDATE customers SET total_orders=total_orders+1, total_spent=total_spent+? WHERE id=?').run(total, order.customer_id);
    }

    // Update counter session sales
    try {
      updateSessionSales(total);
    } catch (err) {
      console.error('Error updating session sales:', err);
    }

    logAudit(null, 'complete_payment', 'orders', order_id, { old_status: order.status }, { new_status: 'closed', payment_method, amount_paid });
  
    return { success: true, change };

  } catch (err) {
    console.error('Complete payment error:', err);
    return { success: false, error: 'Failed to complete payment' };
  }
}

/**
 * Cancel order
 */
function handleCancelOrder(event, order_id) {
  try {
    if (!order_id) {
      return { success: false, error: 'Order ID is required' };
    }

    const order = getItemById('orders', order_id);
    
    if (!order) {
      return { success: false, error: 'Order not found' };
    }
    if (!canModifyOrder(order)) {
      return { success: false, error: 'Cannot cancel a paid or closed order' };
    }
    
    updateItem('orders', order_id, { status: 'cancelled', cancelled_at: new Date().toISOString() });
    
    if (order && order.table_id) {
      updateItem('tables', order.table_id, { status: 'available' });
      try {
        const { unlockTableWithTransaction } = require('../firebase-service');
        unlockTableWithTransaction(order.table_id.toString()).catch(e => console.error('Firebase table unlock error:', e));
      } catch (err) {
        console.error('Error unlocking Firebase table:', err);
      }
    }

    logAudit(null, 'cancel_order', 'orders', order_id, { old_status: order.status }, { new_status: 'cancelled' });
  
    return { success: true };

  } catch (err) {
    console.error('Cancel order error:', err);
    return { success: false, error: 'Failed to cancel order' };
  }
}

/**
 * Mark items as printed
 */
function handleMarkItemsPrinted(event, order_id) {
  try {
    if (!order_id) {
      return { success: false, error: 'Order ID is required' };
    }

    const orderItems = getData('orderItems');
    orderItems.forEach(item => {
      if (item.order_id === order_id) {
        updateItem('orderItems', item.id, { printed: 1 });
      }
    });
    return { success: true };

  } catch (err) {
    console.error('Mark items printed error:', err);
    return { success: false, error: 'Failed to mark items as printed' };
  }
}

// Helper functions
function calculateElapsedTime(created_at) {
  if (!created_at) return 0;
  const created = new Date(created_at);
  const now = new Date();
  return Math.floor((now - created) / 1000); // Return seconds
}

function formatElapsedTime(seconds) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

function updateOrderTotals(order_id) {
  const settings = getData('settings');
  const taxRate = parseFloat(settings.find(s => s.key === 'tax_rate')?.value || 0) / 100;
  
  const orderItems = getData('orderItems').filter(oi => oi.order_id === order_id);
  const sub = orderItems.reduce((sum, item) => sum + (item.total_price || 0), 0);
  
  const tax = sub * taxRate;
  const total = sub + tax;
  
  updateItem('orders', order_id, { subtotal: sub, tax: tax, total: total });
}

function reduceInventory(item_id, quantity) {
  const recipes = getData('recipes').filter(r => r.menu_item_id === item_id);
  const inventory = getData('inventory');
  
  for (const recipe of recipes) {
    const invItem = inventory.find(i => i.id === recipe.inventory_id);
    if (invItem) {
      const newQuantity = Math.max(0, invItem.quantity - (recipe.quantity * quantity));
      updateItem('inventory', invItem.id, { quantity: newQuantity });
      
      // Add to inventory log
      addItem('inventoryLog', {
        inventory_id: invItem.id,
        type: 'deduction',
        quantity: recipe.quantity * quantity,
        notes: `Order item ${item_id}`,
        created_at: new Date().toISOString()
      });
    }
  }
}

module.exports = {
  handleGetOrders,
  handleGetOrder,
  handleCreateOrder,
  handleAddOrderItems,
  handleRemoveOrderItem,
  handleUpdateOrderItemQty,
  handleGetOrderByFirebaseId,
  handleCompletePayment,
  handleCancelOrder,
  handleMarkItemsPrinted
};
