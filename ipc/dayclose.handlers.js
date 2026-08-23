/**
 * Day Close / Z-Report IPC Handlers
 */
const { getData, addItem, updateItem, logAudit } = require('../database/connection');

function computeSummary() {
  const orders = getData('orders');
  const expenses = getData('expenses');
  const orderItems = getData('orderItems');

  // Paid & not yet day-closed orders
  const paidOpen = orders.filter(o => o.payment_status === 'paid' && !o.is_day_closed);

  const salesTotal = {
    total: paidOpen.reduce((s, o) => s + (o.total || 0), 0),
    count: paidOpen.length
  };

  // Sales by payment method
  const methodMap = new Map();
  for (const o of paidOpen) {
    const m = (o.payment_method || 'cash').toLowerCase();
    const cur = methodMap.get(m) || { payment_method: m, total: 0, count: 0 };
    cur.total += o.total || 0;
    cur.count += 1;
    methodMap.set(m, cur);
  }
  const salesByMethod = Array.from(methodMap.values());

  // Sales by order type
  const typeMap = new Map();
  for (const o of paidOpen) {
    const t = o.order_type || 'takeaway';
    const cur = typeMap.get(t) || { order_type: t, total: 0, count: 0 };
    cur.total += o.total || 0;
    cur.count += 1;
    typeMap.set(t, cur);
  }
  const salesByType = Array.from(typeMap.values());

  // Unpaid / open orders count
  const unpaidOrders = {
    count: orders.filter(o => o.payment_status === 'unpaid' && o.status === 'open' && !o.is_day_closed).length
  };

  // Expenses total (unclosed)
  const openExpenses = expenses.filter(e => !e.is_day_closed);
  const expensesTotal = {
    total: openExpenses.reduce((s, e) => s + (e.amount || 0), 0),
    count: openExpenses.length
  };

  // Top items in current session
  const orderIds = new Set(paidOpen.map(o => o.id));
  const itemAgg = new Map();
  for (const item of orderItems) {
    if (!orderIds.has(item.order_id)) continue;
    const name = item.item_name || 'Unknown';
    const cur = itemAgg.get(name) || { item_name: name, qty: 0, revenue: 0 };
    cur.qty += item.quantity || 0;
    cur.revenue += item.total_price || 0;
    itemAgg.set(name, cur);
  }
  const topItems = Array.from(itemAgg.values())
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 10);

  return { salesTotal, salesByMethod, salesByType, expensesTotal, unpaidOrders, topItems };
}

/**
 * Get current session summary (all unclosed orders + expenses)
 */
function handleGetDayCloseSummary() {
  try {
    const summary = computeSummary();
    const history = [...getData('dayClosing')]
      .sort((a, b) => new Date(b.closed_at) - new Date(a.closed_at))
      .slice(0, 10);

    return {
      success: true,
      data: { ...summary, history }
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

    const summary = computeSummary();
    const totalSales = summary.salesTotal.total || 0;
    const totalExpenses = summary.expensesTotal.total || 0;
    const cashSales = summary.salesByMethod.find(m => m.payment_method === 'cash');
    const netCash = (cashSales ? cashSales.total : 0) - totalExpenses;

    // Insert into day closing history
    const closing = addItem('dayClosing', {
      total_sales: totalSales,
      total_orders: summary.salesTotal.count || 0,
      total_expenses: totalExpenses,
      net_cash: netCash,
      closed_by: closed_by || 'Admin',
      notes: notes || '',
      closed_at: new Date().toISOString()
    });

    // Mark all paid orders as day-closed
    for (const o of getData('orders')) {
      if ((o.payment_status === 'paid' || o.status === 'cancelled') && !o.is_day_closed) {
        updateItem('orders', o.id, { is_day_closed: 1 });
      }
    }

    // Mark all expenses as day-closed
    for (const e of getData('expenses')) {
      if (!e.is_day_closed) {
        updateItem('expenses', e.id, { is_day_closed: 1 });
      }
    }

    logAudit(null, 'day_close', 'dayClosing', closing.id, null, {
      total_sales: totalSales,
      total_orders: summary.salesTotal.count || 0,
      total_expenses: totalExpenses
    });

    return {
      success: true,
      data: {
        closing_id: closing.id,
        total_sales: totalSales,
        total_orders: summary.salesTotal.count || 0,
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
    const history = [...getData('dayClosing')]
      .sort((a, b) => new Date(b.closed_at) - new Date(a.closed_at))
      .slice(0, 30);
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
