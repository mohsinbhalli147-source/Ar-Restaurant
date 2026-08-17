/**
 * Counter Management IPC Handlers for FOOD DESK
 * Handles counter open/close, daily cash tracking, and order numbering
 */

const { 
  openCounter, 
  closeCounter, 
  getCurrentSession, 
  updateSessionSales,
  getNextOrderNumber,
  createKOT,
  getOrderKOTs,
  markKOTPrinted,
  getSessionHistory
} = require('../database/counter.service');

/**
 * Open counter for the day
 */
function handleOpenCounter(event, { openingCash, notes }) {
  try {
    const result = openCounter(openingCash, notes);
    return result;
  } catch (err) {
    console.error('Open counter error:', err);
    return { success: false, error: 'Failed to open counter' };
  }
}

/**
 * Close counter for the day
 */
function handleCloseCounter(event, { closingCash, notes }) {
  try {
    const result = closeCounter(closingCash, notes);
    return result;
  } catch (err) {
    console.error('Close counter error:', err);
    return { success: false, error: 'Failed to close counter' };
  }
}

/**
 * Get current counter session
 */
function handleGetCurrentSession() {
  try {
    const result = getCurrentSession();
    return result;
  } catch (err) {
    console.error('Get current session error:', err);
    return { success: false, error: 'Failed to get current session' };
  }
}

/**
 * Update session sales when order is completed
 */
function handleUpdateSessionSales(event, orderAmount) {
  try {
    const result = updateSessionSales(orderAmount);
    return result;
  } catch (err) {
    console.error('Update session sales error:', err);
    return { success: false, error: 'Failed to update session sales' };
  }
}

/**
 * Get next daily order number
 */
function handleGetNextOrderNumber() {
  try {
    const result = getNextOrderNumber();
    return result;
  } catch (err) {
    console.error('Get next order number error:', err);
    return { success: false, error: 'Failed to get next order number' };
  }
}

/**
 * Create KOT (Kitchen Order Ticket)
 */
function handleCreateKOT(event, { orderId, tableNumber, items }) {
  try {
    const result = createKOT(orderId, tableNumber, items);
    return result;
  } catch (err) {
    console.error('Create KOT error:', err);
    return { success: false, error: 'Failed to create KOT' };
  }
}

/**
 * Get KOTs for an order
 */
function handleGetOrderKOTs(event, orderId) {
  try {
    const result = getOrderKOTs(orderId);
    return result;
  } catch (err) {
    console.error('Get order KOTs error:', err);
    return { success: false, error: 'Failed to get order KOTs' };
  }
}

/**
 * Mark KOT as printed
 */
function handleMarkKOTPrinted(event, kotId) {
  try {
    const result = markKOTPrinted(kotId);
    return result;
  } catch (err) {
    console.error('Mark KOT printed error:', err);
    return { success: false, error: 'Failed to mark KOT as printed' };
  }
}

/**
 * Get counter session history
 */
function handleGetSessionHistory(event, days) {
  try {
    const result = getSessionHistory(days || 30);
    return result;
  } catch (err) {
    console.error('Get session history error:', err);
    return { success: false, error: 'Failed to get session history' };
  }
}

module.exports = {
  handleOpenCounter,
  handleCloseCounter,
  handleGetCurrentSession,
  handleUpdateSessionSales,
  handleGetNextOrderNumber,
  handleCreateKOT,
  handleGetOrderKOTs,
  handleMarkKOTPrinted,
  handleGetSessionHistory
};