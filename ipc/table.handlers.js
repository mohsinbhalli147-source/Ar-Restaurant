/**
 * Table IPC Handlers
 */
const { 
  getData, 
  getItemById, 
  addItem, 
  updateItem, 
  deleteItem, 
  logAudit 
} = require('../database/connection');

/**
 * Get all tables with enhanced information
 */
function handleGetTables() {
  try {
    const tables = getData('tables');
    const orders = getData('orders');
    
    // Filter active tables
    const activeTables = tables.filter(t => t.active === 1 || t.active === true);
    
    // Add order information
    const tablesWithOrders = activeTables.map(table => {
      const openOrder = orders.find(o => o.table_id === table.id && o.status === 'open');
      
      let elapsedMinutes = 0;
      if (openOrder && openOrder.created_at) {
        const created = new Date(openOrder.created_at);
        const now = new Date();
        elapsedMinutes = Math.floor((now - created) / (1000 * 60));
      }
      
      return {
        ...table,
        order_id: openOrder ? openOrder.id : null,
        order_number: openOrder ? openOrder.order_number : null,
        order_created_at: openOrder ? openOrder.created_at : null,
        elapsed_minutes: elapsedMinutes,
        display_name: `Table ${table.name}`,
        status_color: table.status === 'available' ? 'green' : 'red',
        occupancy_info: openOrder ? `Order #${openOrder.order_number} (${elapsedMinutes}m)` : 'Available'
      };
    });
    
    // Sort by name
    tablesWithOrders.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    
    return { success: true, data: tablesWithOrders };

  } catch (err) {
    console.error('Get tables error:', err);
    return { success: false, error: 'Failed to fetch tables' };
  }
}

/**
 * Save table
 */
function handleSaveTable(event, data) {
  try {
    if (!data || !data.name) {
      return { success: false, error: 'Table name is required' };
    }

    if (data.id) {
      const existing = getItemById('tables', data.id);
      if (!existing) {
        return { success: false, error: 'Table not found' };
      }

      updateItem('tables', data.id, {
        name: data.name,
        capacity: data.capacity
      });
      
      try {
        const { updateFirebaseTable } = require('../firebase-service');
        updateFirebaseTable(data.id.toString(), { name: data.name, capacity: data.capacity }).catch(e => console.error(e));
      } catch (err) {}
      
      logAudit(null, 'update_table', 'tables', data.id, existing, data);
    } else {
      const result = addItem('tables', {
        name: data.name,
        capacity: data.capacity,
        status: 'available',
        active: 1
      });
        
      try {
        const { updateFirebaseTable } = require('../firebase-service');
        updateFirebaseTable(result.id.toString(), { name: data.name, capacity: data.capacity, status: 'available', active: 1 }).catch(e => console.error(e));
      } catch (err) {}
      
      logAudit(null, 'create_table', 'tables', result.id, null, data);
    }

    return { success: true };

  } catch (err) {
    console.error('Save table error:', err);
    return { success: false, error: 'Failed to save table' };
  }
}

/**
 * Delete table (soft delete)
 */
function handleDeleteTable(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'Table ID is required' };
    }

    const existing = getItemById('tables', id);
    if (!existing) {
      return { success: false, error: 'Table not found' };
    }

    updateItem('tables', id, { active: 0 });
    
    try {
      const { updateFirebaseTable } = require('../firebase-service');
      updateFirebaseTable(id.toString(), { active: 0 }).catch(e => console.error(e));
    } catch (err) {}
    
    logAudit(null, 'delete_table', 'tables', id, existing, null);

    return { success: true };

  } catch (err) {
    console.error('Delete table error:', err);
    return { success: false, error: 'Failed to delete table' };
  }
}

module.exports = {
  handleGetTables,
  handleSaveTable,
  handleDeleteTable
};
