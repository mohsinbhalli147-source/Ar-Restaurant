/**
 * Input Validation Utilities
 */

// Validate phone number (Pakistani format)
function validatePhone(phone) {
  if (!phone) return { valid: true }; // Optional
  const cleaned = phone.replace(/[^0-9]/g, '');
  if (cleaned.length < 10 || cleaned.length > 13) {
    return { valid: false, error: 'Invalid phone number format' };
  }
  return { valid: true };
}

// Validate email
function validateEmail(email) {
  if (!email) return { valid: true }; // Optional
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!regex.test(email)) {
    return { valid: false, error: 'Invalid email format' };
  }
  return { valid: true };
}

// Validate price/amount
function validateAmount(value, fieldName = 'amount') {
  const num = parseFloat(value);
  if (isNaN(num) || num < 0) {
    return { valid: false, error: `${fieldName} must be a positive number` };
  }
  return { valid: true, value: num };
}

// Validate required string
function validateRequiredString(value, fieldName) {
  if (!value || typeof value !== 'string' || value.trim().length === 0) {
    return { valid: false, error: `${fieldName} is required` };
  }
  return { valid: true, value: value.trim() };
}

// Validate order data
function validateOrder(data) {
  if (!data) return { valid: false, error: 'Order data is required' };
  
  const errors = [];
  
  if (!data.order_type || !['dine_in', 'takeaway', 'delivery'].includes(data.order_type)) {
    errors.push('Invalid order type');
  }
  
  if (data.table_id && isNaN(data.table_id)) {
    errors.push('Invalid table ID');
  }
  
  return errors.length === 0 ? { valid: true } : { valid: false, error: errors.join(', ') };
}

// Validate order items
function validateOrderItems(items) {
  if (!items || !Array.isArray(items) || items.length === 0) {
    return { valid: false, error: 'At least one item is required' };
  }
  
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item.item_name || item.unit_price === undefined || item.quantity === undefined) {
      return { valid: false, error: `Item ${i + 1} is missing required fields` };
    }
    if (item.quantity < 1) {
      return { valid: false, error: `Item ${i + 1} quantity must be at least 1` };
    }
    if (item.unit_price < 0) {
      return { valid: false, error: `Item ${i + 1} has invalid price` };
    }
  }
  
  return { valid: true };
}

// Validate menu item
function validateMenuItem(data) {
  const errors = [];
  
  if (!data.name || data.name.trim().length === 0) {
    errors.push('Item name is required');
  }
  
  if (!data.category_id || isNaN(data.category_id)) {
    errors.push('Valid category is required');
  }
  
  if (data.base_price !== undefined) {
    const priceCheck = validateAmount(data.base_price, 'base price');
    if (!priceCheck.valid) errors.push(priceCheck.error);
  }
  
  if (data.sizes && Array.isArray(data.sizes)) {
    for (let i = 0; i < data.sizes.length; i++) {
      const size = data.sizes[i];
      if (!size.name || size.price === undefined) {
        errors.push(`Size ${i + 1} is missing required fields`);
      }
    }
  }
  
  return errors.length === 0 ? { valid: true } : { valid: false, error: errors.join(', ') };
}

// Validate customer data
function validateCustomer(data) {
  const errors = [];
  
  if (!data.name || data.name.trim().length === 0) {
    errors.push('Customer name is required');
  }
  
  const phoneCheck = validatePhone(data.phone);
  if (!phoneCheck.valid) errors.push(phoneCheck.error);
  
  return errors.length === 0 ? { valid: true } : { valid: false, error: errors.join(', ') };
}

// Validate user data
function validateUser(data) {
  const errors = [];
  
  if (!data.name || data.name.trim().length === 0) {
    errors.push('User name is required');
  }
  
  if (!data.username || data.username.trim().length === 0) {
    errors.push('Username is required');
  }
  
  if (!data.id && !data.password) {
    errors.push('Password is required for new users');
  }
  
  if (data.password && data.password.length < 6) {
    errors.push('Password must be at least 6 characters');
  }
  
  if (!['admin', 'manager', 'cashier'].includes(data.role)) {
    errors.push('Invalid role');
  }
  
  return errors.length === 0 ? { valid: true } : { valid: false, error: errors.join(', ') };
}

// Validate inventory item
function validateInventory(data) {
  const errors = [];
  
  if (!data.name || data.name.trim().length === 0) {
    errors.push('Item name is required');
  }
  
  const qtyCheck = validateAmount(data.quantity, 'quantity');
  if (!qtyCheck.valid) errors.push(qtyCheck.error);
  
  const minQtyCheck = validateAmount(data.min_quantity, 'min quantity');
  if (!minQtyCheck.valid) errors.push(minQtyCheck.error);
  
  const costCheck = validateAmount(data.cost_per_unit, 'cost per unit');
  if (!costCheck.valid) errors.push(costCheck.error);
  
  return errors.length === 0 ? { valid: true } : { valid: false, error: errors.join(', ') };
}

module.exports = {
  validatePhone,
  validateEmail,
  validateAmount,
  validateRequiredString,
  validateOrder,
  validateOrderItems,
  validateMenuItem,
  validateCustomer,
  validateUser,
  validateInventory
};
