/**
 * Day Close / Z-Report IPC Handlers
 */
const { getDB, logAudit } = require('../database/connection');

/**
 * Get current session summary (all unclosed orders + expenses)
 */
function handleGetDayCloseSummary() {
  try {
    const db = getDB();

    // Total sales by payment method (only paid & unclosed)
    const salesByMethod = db.prepare(`
      SELECT payment_method, SUM(total) as total, COUNT(*) as count
      FROM orders
      WHERE payment_status='paid' AND is_day_closed=0
      GROUP BY payment_method
    `).all();

    // Total sales summary
    const salesTotal = db.prepare(`
      SELECT SUM(total) as total, COUNT(*) as count
      FROM orders
      WHERE payment_status='paid' AND is_day_closed=0
    `).get();

    // Unpaid / Open orders count
    const unpaidOrders = db.prepare(`
      SELECT COUNT(*) as count FROM orders
      WHERE payment_status='unpaid' AND status='open' AND is_day_closed=0
    `).get();

    // Sales by type
    const salesByType = db.prepare(`
      SELECT order_type, SUM(total) as total, COUNT(*) as count
      FROM orders
      WHERE payment_status='paid' AND is_day_closed=0
      GROUP BY order_type
    `).all();

    // Expenses total (unclosed)
    const expensesTotal = db.prepare(`
      SELECT SUM(amount) as total, COUNT(*) as count
      FROM expenses
      WHERE is_day_closed=0
    `).get();

    // Top items in current session
    const topItems = db.prepare(`
      SELECT oi.item_name, SUM(oi.quantity) as qty, SUM(oi.total_price) as revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.payment_status='paid' AND o.is_day_closed=0
      GROUP BY oi.item_name
      ORDER BY qty DESC
      LIMIT 10
    `).all();

    // Previous day closings list
    const history = db.prepare(`
      SELECT * FROM day_closing ORDER BY closed_at DESC LIMIT 10
    `).all();

    return {
      success: true,
      data: {
        salesTotal,
        salesByMethod,
        salesByType,
        expensesTotal,
        unpaidOrders,
        topItems,
        history
      }
    };
  } catch (err) {
    console.error('Get day close summary error:', err);
    return { success: false, error: 'Failed to get summary' };
  }
}

/**
 * Process Day Close: save to history, mark orders & expenses as closed
 */
function handleProcessDayClose(event, data) {
  try {
    if (!data) {
      return { success: false, error: 'Data is required' };
    }
    const { closed_by, notes } = data;
    const db = getDB();

    // Gather final summary before closing
    const salesTotal = db.prepare(`
      SELECT SUM(total) as total, COUNT(*) as count
      FROM orders
      WHERE payment_status='paid' AND is_day_closed=0
    `).get();

    const expensesTotal = db.prepare(`
      SELECT SUM(amount) as total FROM expenses WHERE is_day_closed=0
    `).get();

    const cashSales = db.prepare(`
      SELECT SUM(total) as total FROM orders
      WHERE payment_method='cash' AND payment_status='paid' AND is_day_closed=0
    `).get();

    const totalSales = salesTotal.total || 0;
    const totalExpenses = expensesTotal.total || 0;
    const netCash = (cashSales.total || 0) - totalExpenses;

    // Insert into day_closing history
    const result = db.prepare(`
      INSERT INTO day_closing (
        total_sales, total_orders, total_expenses, net_cash, closed_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(totalSales, salesTotal.count || 0, totalExpenses, netCash, closed_by || 'Admin', notes || '');

    const closingId = result.lastInsertRowid;

    // Mark all paid orders as day-closed
    db.prepare(`
      UPDATE orders SET is_day_closed=1 WHERE payment_status='paid' AND is_day_closed=0
    `).run();

    // Mark cancelled orders as closed too
    db.prepare(`
      UPDATE orders SET is_day_closed=1 WHERE status='cancelled' AND is_day_closed=0
    `).run();

    // Mark all expenses as day-closed
    db.prepare(`
      UPDATE expenses SET is_day_closed=1 WHERE is_day_closed=0
    `).run();

    logAudit(null, 'day_close', 'day_closing', closingId, null, {
      total_sales: totalSales,
      total_orders: salesTotal.count || 0,
      total_expenses: totalExpenses
    });

    return {
      success: true,
      data: {
        closing_id: closingId,
        total_sales: totalSales,
        total_orders: salesTotal.count || 0,
        total_expenses: totalExpenses,
        net_cash: netCash
      }
    };
  } catch (err) {
    console.error('Process day close error:', err);
    return { success: false, error: 'Failed to close day' };
  }
}

/**
 * Get all previous day closings (history)
 */
function handleGetDayCloseHistory() {
  try {
    const db = getDB();
    const history = db.prepare(`
      SELECT * FROM day_closing ORDER BY closed_at DESC LIMIT 30
    `).all();
    return { success: true, data: history };
  } catch (err) {
    return { success: false, error: 'Failed to get history' };
  }
}

module.exports = {
  handleGetDayCloseSummary,
  handleProcessDayClose,
  handleGetDayCloseHistory
};
