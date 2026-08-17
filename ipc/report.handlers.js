/**
 * Report IPC Handlers
 */
const { getDB } = require('../database/connection');

/**
 * Get report data
 */
function handleGetReport(event, { type, startDate, endDate }) {
  try {
    if (!type || !['daily', 'monthly', 'range', 'sales_detail'].includes(type)) {
      return { success: false, error: 'Valid report type (daily, monthly, range, sales_detail) is required' };
    }
    const db = getDB();

    let reportData = null;
    let syncKey = null;

    if (type === 'daily') {
      const d = new Date();
      const localToday = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
      const date = startDate || localToday;
      syncKey = date;
      const sales = db.prepare("SELECT SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at)=?").get(date);
      const byType = db.prepare("SELECT order_type, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at)=? GROUP BY order_type").all(date);
      const bySource = db.prepare("SELECT source, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at)=? GROUP BY source").all(date);
      const topItems = db.prepare(`
        SELECT oi.item_name, SUM(oi.quantity) as qty, SUM(oi.total_price) as revenue
        FROM order_items oi JOIN orders o ON oi.order_id=o.id 
        WHERE payment_status='paid' AND date(o.paid_at)=?
        GROUP BY oi.item_name ORDER BY qty DESC LIMIT 10
      `).all(date);
      const expenses = db.prepare("SELECT SUM(amount) as total FROM expenses WHERE date=?").get(date);
      const byPaymentMethod = db.prepare("SELECT payment_method, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at)=? GROUP BY payment_method").all(date);
      const ordersList = db.prepare("SELECT o.*, t.name as table_name FROM orders o LEFT JOIN tables t ON o.table_id = t.id WHERE o.payment_status='paid' AND date(o.paid_at)=? ORDER BY o.created_at DESC").all(date);
      
      reportData = { sales, byType, bySource, topItems, expenses, byPaymentMethod, ordersList };
    }

    if (type === 'monthly') {
      const month = startDate ? startDate.substring(0, 7) : new Date().toISOString().substring(0, 7);
      syncKey = month;
      const sales = db.prepare("SELECT SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND strftime('%Y-%m', paid_at)=?").get(month);
      const daily = db.prepare("SELECT date(paid_at) as date, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND strftime('%Y-%m', paid_at)=? GROUP BY date(paid_at) ORDER BY date").all(month);
      const bySource = db.prepare("SELECT source, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND strftime('%Y-%m', paid_at)=? GROUP BY source").all(month);
      const topItems = db.prepare(`
        SELECT oi.item_name, SUM(oi.quantity) as qty, SUM(oi.total_price) as revenue
        FROM order_items oi JOIN orders o ON oi.order_id=o.id 
        WHERE payment_status='paid' AND strftime('%Y-%m', o.paid_at)=?
        GROUP BY oi.item_name ORDER BY qty DESC LIMIT 10
      `).all(month);
      const expenses = db.prepare("SELECT SUM(amount) as total FROM expenses WHERE strftime('%Y-%m', date)=?").get(month);
      const byPaymentMethod = db.prepare("SELECT payment_method, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND strftime('%Y-%m', paid_at)=? GROUP BY payment_method").all(month);
      const ordersList = db.prepare("SELECT o.*, t.name as table_name FROM orders o LEFT JOIN tables t ON o.table_id = t.id WHERE o.payment_status='paid' AND strftime('%Y-%m', o.paid_at)=? ORDER BY o.created_at DESC").all(month);
      
      reportData = { sales, daily, bySource, topItems, expenses, byPaymentMethod, ordersList };
    }

    if (type === 'range') {
      const start = startDate || new Date().toISOString().split('T')[0];
      const end = endDate || start;
      syncKey = `${start}_${end}`;
      const sales = db.prepare("SELECT SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at) BETWEEN ? AND ?").get(start, end);
      const daily = db.prepare("SELECT date(paid_at) as date, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at) BETWEEN ? AND ? GROUP BY date(paid_at) ORDER BY date").all(start, end);
      const topItems = db.prepare(`
        SELECT oi.item_name, SUM(oi.quantity) as qty, SUM(oi.total_price) as revenue
        FROM order_items oi JOIN orders o ON oi.order_id=o.id
        WHERE payment_status='paid' AND date(o.paid_at) BETWEEN ? AND ?
        GROUP BY oi.item_name ORDER BY qty DESC LIMIT 10
      `).all(start, end);
      const expenses = db.prepare("SELECT SUM(amount) as total FROM expenses WHERE date BETWEEN ? AND ?").get(start, end);
      const byPaymentMethod = db.prepare("SELECT payment_method, SUM(total) as total, COUNT(*) as count FROM orders WHERE payment_status='paid' AND date(paid_at) BETWEEN ? AND ? GROUP BY payment_method").all(start, end);
      const ordersList = db.prepare("SELECT o.*, t.name as table_name FROM orders o LEFT JOIN tables t ON o.table_id = t.id WHERE o.payment_status='paid' AND date(o.paid_at) BETWEEN ? AND ? ORDER BY o.created_at DESC").all(start, end);

      reportData = { sales, daily, topItems, expenses, byPaymentMethod, ordersList };
    }

    if (type === 'sales_detail') {
      const start = startDate || new Date().toISOString().split('T')[0];
      const end = endDate || start;
      syncKey = `${start}_${end}`;
      const ordersList = db.prepare("SELECT o.*, t.name as table_name FROM orders o LEFT JOIN tables t ON o.table_id = t.id WHERE o.payment_status='paid' AND date(o.paid_at) BETWEEN ? AND ? ORDER BY o.created_at DESC").all(start, end);

      reportData = { ordersList };
    }

    // Auto-sync to Firebase for online dashboard
    if (reportData && syncKey) {
      try {
        const { syncDailyReport, syncMonthlyReport } = require('../firebase-service');
        if (type === 'daily') {
          syncDailyReport(syncKey, reportData).catch(err => console.warn('Firebase daily report sync failed:', err));
        } else if (type === 'monthly') {
          syncMonthlyReport(syncKey, reportData).catch(err => console.warn('Firebase monthly report sync failed:', err));
        }
      } catch (syncErr) {
        console.warn('Firebase sync not available:', syncErr);
      }
    }

    return { success: true, data: reportData };

  } catch (err) {
    console.error('Get report error:', err);
    return { success: false, error: 'Failed to generate report' };
  }
}

module.exports = {
  handleGetReport
};
