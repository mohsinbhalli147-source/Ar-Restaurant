/**
 * Customer IPC Handlers
 */
const {
  getData,
  getItemById,
  addItem,
  updateItem,
  queryItems,
  logAudit
} = require('../database/connection');
const { validateCustomer } = require('../utils/validators');

/**
 * Get customers with optional search
 */
function handleGetCustomers(event, search) {
  try {
    let customers = getData('customers');

    if (search) {
      const q = String(search).toLowerCase();
      customers = customers.filter(c =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    }

    customers = [...customers].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    return { success: true, data: customers };

  } catch (err) {
    console.error('Get customers error:', err);
    return { success: false, error: 'Failed to fetch customers' };
  }
}

/**
 * Get customer by phone (exact match)
 */
function handleGetCustomerByPhone(event, phone) {
  try {
    if (!phone) {
      return { success: false, error: 'Phone number is required' };
    }

    const normalized = String(phone).trim();
    const customer = queryItems('customers', c => (c.phone || '').trim() === normalized)[0] || null;
    return { success: true, data: customer };

  } catch (err) {
    console.error('Get customer by phone error:', err);
    return { success: false, error: 'Failed to fetch customer' };
  }
}

/**
 * Save customer
 */
function handleSaveCustomer(event, data) {
  try {
    const validation = validateCustomer(data);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    if (data.id) {
      const existing = getItemById('customers', data.id);
      if (!existing) {
        return { success: false, error: 'Customer not found' };
      }

      updateItem('customers', data.id, {
        name: data.name,
        phone: data.phone,
        address: data.address
      });

      logAudit(null, 'update_customer', 'customers', data.id, existing, data);
      return { success: true, id: data.id };
    }

    const result = addItem('customers', {
      name: data.name,
      phone: data.phone,
      address: data.address,
      total_orders: 0,
      total_spent: 0
    });

    logAudit(null, 'create_customer', 'customers', result.id, null, data);
    return { success: true, id: result.id };

  } catch (err) {
    console.error('Save customer error:', err);
    return { success: false, error: 'Failed to save customer' };
  }
}

module.exports = {
  handleGetCustomers,
  handleGetCustomerByPhone,
  handleSaveCustomer
};
