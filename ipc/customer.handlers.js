/**
 * Customer IPC Handlers
 */
const { getDB, logAudit } = require('../database/connection');
const { validateCustomer } = require('../utils/validators');

/**
 * Get customers with optional search
 */
function handleGetCustomers(event, search) {
  try {
    const db = getDB();
    let customers;
    
    if (search) {
      customers = db.prepare("SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? ORDER BY name")
        .all(`%${search}%`, `%${search}%`);
    } else {
      customers = db.prepare('SELECT * FROM customers ORDER BY name').all();
    }
    
    return { success: true, data: customers };

  } catch (err) {
    console.error('Get customers error:', err);
    return { success: false, error: 'Failed to fetch customers' };
  }
}

/**
 * Get customer by phone
 */
function handleGetCustomerByPhone(event, phone) {
  try {
    if (!phone) {
      return { success: false, error: 'Phone number is required' };
    }

    const db = getDB();
    const customer = db.prepare('SELECT * FROM customers WHERE phone=?').get(phone) || null;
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

    const db = getDB();

    if (data.id) {
      const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(data.id);
      if (!existing) {
        return { success: false, error: 'Customer not found' };
      }

      db.prepare('UPDATE customers SET name=?, phone=?, address=? WHERE id=?')
        .run(data.name, data.phone, data.address, data.id);
      
      logAudit(null, 'update_customer', 'customers', data.id, existing, data);
      return { success: true, id: data.id };
    } else {
      const result = db.prepare('INSERT INTO customers (name, phone, address) VALUES (?, ?, ?)')
        .run(data.name, data.phone, data.address);
      
      logAudit(null, 'create_customer', 'customers', result.lastInsertRowid, null, data);
      return { success: true, id: result.lastInsertRowid };
    }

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
