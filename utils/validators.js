/**
 * Input validators for IPC handlers
 * Each validator returns { valid: true } or { valid: false, error: string }
 */

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isPositiveNumber(v) {
  return typeof v === 'number' && !isNaN(v) && v >= 0;
}

function validateOrder(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Order data is required' };
  }
  const validTypes = ['dine_in', 'takeaway', 'delivery'];
  if (data.order_type && !validTypes.includes(data.order_type)) {
    return { valid: false, error: 'Invalid order type' };
  }
  if (data.order_type === 'dine_in' && data.table_id !== undefined && data.table_id !== null && isNaN(parseInt(data.table_id))) {
    return { valid: false, error: 'Invalid table ID' };
  }
  return { valid: true };
}

function validateOrderItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, error: 'At least one item is required' };
  }
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      return { valid: false, error: 'Invalid item' };
    }
    if (!isNonEmptyString(item.item_name || '') && !item.item_id) {
      return { valid: false, error: 'Item name is required' };
    }
    if (!isPositiveNumber(Number(item.quantity)) || Number(item.quantity) <= 0) {
      return { valid: false, error: 'Item quantity must be positive' };
    }
    if (!isPositiveNumber(Number(item.unit_price))) {
      return { valid: false, error: 'Item price must be a valid number' };
    }
  }
  return { valid: true };
}

function validateUser(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'User data is required' };
  }
  if (!isNonEmptyString(data.name)) {
    return { valid: false, error: 'Name is required' };
  }
  if (!isNonEmptyString(data.username)) {
    return { valid: false, error: 'Username is required' };
  }
  if (!data.id && !isNonEmptyString(data.password)) {
    return { valid: false, error: 'Password is required for new users' };
  }
  if (data.password && String(data.password).length < 4) {
    return { valid: false, error: 'Password must be at least 4 characters' };
  }
  const validRoles = ['admin', 'manager', 'cashier', 'waiter'];
  if (data.role && !validRoles.includes(data.role)) {
    return { valid: false, error: 'Invalid role' };
  }
  return { valid: true };
}

function validateInventory(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Inventory data is required' };
  }
  if (!isNonEmptyString(data.name)) {
    return { valid: false, error: 'Item name is required' };
  }
  if (data.quantity !== undefined && !isPositiveNumber(Number(data.quantity))) {
    return { valid: false, error: 'Quantity must be a valid number' };
  }
  if (data.min_quantity !== undefined && !isPositiveNumber(Number(data.min_quantity))) {
    return { valid: false, error: 'Minimum quantity must be a valid number' };
  }
  if (data.cost_per_unit !== undefined && !isPositiveNumber(Number(data.cost_per_unit))) {
    return { valid: false, error: 'Cost per unit must be a valid number' };
  }
  return { valid: true };
}

function validateCustomer(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Customer data is required' };
  }
  if (!isNonEmptyString(data.name)) {
    return { valid: false, error: 'Customer name is required' };
  }
  return { valid: true };
}

function validateMenuItem(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Menu item data is required' };
  }
  if (!isNonEmptyString(data.name)) {
    return { valid: false, error: 'Item name is required' };
  }
  if (data.category_id === undefined || data.category_id === null || isNaN(parseInt(data.category_id))) {
    return { valid: false, error: 'Category is required' };
  }
  if (!data.has_sizes && !isPositiveNumber(Number(data.base_price))) {
    return { valid: false, error: 'Base price must be a valid number' };
  }
  return { valid: true };
}

module.exports = {
  validateOrder,
  validateOrderItems,
  validateUser,
  validateInventory,
  validateCustomer,
  validateMenuItem
};
