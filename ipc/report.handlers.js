/**
 * Report IPC Handlers
 * All aggregations computed in JS over the in-memory store (fast, no SQL)
 */
const { getData } = require('../database/connection');

/** Convert an ISO timestamp to a local 'YYYY-MM-DD' string */
function localDateStr(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
}

function getPaidOrders() {
  return getData('orders').filter(o => o.payment_status === 'paid');
}

function attachTableNames(ordersList) {
  const tablesById = new Map(getData('tables').map(t => [t.id, t]));
  return ordersList.map(o => {
    const t = tablesById.get(o.table_id);
    return { ...o, table_name: t ? t.name : null };
  });
}

function sumBy(ordersList, keyFn) {
  const map = new Map();
  for (const o of ordersList) {
    const key = keyFn(o) || 'other';
    const cur = map.get(key) || { total: 0, count: 0, subtotal: 0, tax: 0, discount: 0 };
    cur.total += o.total || 0;
    cur.count += 1;
    cur.subtotal += o.subtotal || 0;
    cur.tax += o.tax || 0;
    cur.discount += o.discount || 0;
    map.set(key, cur);
  }
  return Array.from(map.entries()).map(([k, v]) => ({ ...v, ...keyToObj(k, keyFn) }));
}

function keyToObj(key, keyFn) {
  // Produce the right field name based on the grouping
  if (keyFn === kType) return { order_type: key };
  if (keyFn === kSource) return { source: key };
  if (keyFn === kPayment) return { payment_method: key };
  return { key };
}
const kType = o => o.order_type;
const kSource = o => o.source;
const kPayment = o => o.payment_method;

function computeTopItems(ordersList) {
  const orderIds = new Set(ordersList.map(o => o.id));
  const agg = new Map();
  for (const item of getData('orderItems')) {
    if (!orderIds.has(item.order_id)) continue;
    const name = item.item_name || 'Unknown';
    const cur = agg.get(name) || { item_name: name, qty: 0, revenue: 0 };
    cur.qty += item.quantity || 0;
    cur.revenue += item.total_price || 0;
    agg.set(name, cur);
  }
  return Array.from(agg.values())
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 10);
}

function expensesBetween(dateFilterFn) {
  const list = getData('expenses').filter(e => dateFilterFn((e.date || '').substring(0, 10)));
  return {
    total: list.reduce((s, e) => s + (e.amount || 0), 0),
    count: list.length
  };
}

/**
 * Get report data
 */
function handleGetReport(event, { type, startDate, endDate }) {
  try {
    if (!type || !['daily', 'monthly', 'range', 'sales_detail'].includes(type)) {
      return { success: false, error: 'Valid report type (daily, monthly, range, sales_detail) is required' };
    }

    const d = new Date();
    const localToday = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

    const paidOrders = getPaidOrders();
    let reportData = null;
    let syncKey = null;

    if (type === 'daily') {
      const date = startDate || localToday;
      syncKey = date;
      const ordersList = attachTableNames(
        paidOrders.filter(o => localDateStr(o.paid_at) === date)
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      );

      reportData = {
        sales: { total: ordersList.reduce((s, o) => s + (o.total || 0), 0), count: ordersList.length },
        byType: sumBy(ordersList, kType),
        bySource: sumBy(ordersList, kSource),
        topItems: computeTopItems(ordersList),
        expenses: expensesBetween(ed => ed === date),
        byPaymentMethod: sumBy(ordersList, kPayment),
        ordersList
      };
    }

    if (type === 'monthly') {
      const month = startDate ? startDate.substring(0, 7) : localToday.substring(0, 7);
      syncKey = month;
      const monthOrders = paidOrders.filter(o => localDateStr(o.paid_at).startsWith(month));
      const ordersList = attachTableNames(
        monthOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      );

      const dailyMap = new Map();
      for (const o of monthOrders) {
        const day = localDateStr(o.paid_at);
        const cur = dailyMap.get(day) || { date: day, total: 0, count: 0 };
        cur.total += o.total || 0;
        cur.count += 1;
        dailyMap.set(day, cur);
      }

      reportData = {
        sales: { total: monthOrders.reduce((s, o) => s + (o.total || 0), 0), count: monthOrders.length },
        daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        byType: sumBy(ordersList, kType),
        bySource: sumBy(ordersList, kSource),
        topItems: computeTopItems(ordersList),
        expenses: expensesBetween(ed => ed.startsWith(month)),
        byPaymentMethod: sumBy(ordersList, kPayment),
        ordersList
      };
    }

    if (type === 'range') {
      const start = startDate || localToday;
      const end = endDate || start;
      syncKey = `${start}_${end}`;
      const rangeOrders = paidOrders.filter(o => {
        const pd = localDateStr(o.paid_at);
        return pd >= start && pd <= end;
      });
      const ordersList = attachTableNames(
        rangeOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      );

      const dailyMap = new Map();
      for (const o of rangeOrders) {
        const day = localDateStr(o.paid_at);
        const cur = dailyMap.get(day) || { date: day, total: 0, count: 0 };
        cur.total += o.total || 0;
        cur.count += 1;
        dailyMap.set(day, cur);
      }

      reportData = {
        sales: { total: rangeOrders.reduce((s, o) => s + (o.total || 0), 0), count: rangeOrders.length },
        daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        topItems: computeTopItems(ordersList),
        expenses: expensesBetween(ed => ed >= start && ed <= end),
        byPaymentMethod: sumBy(ordersList, kPayment),
        ordersList
      };
    }

    if (type === 'sales_detail') {
      const start = startDate || localToday;
      const end = endDate || start;
      syncKey = `${start}_${end}`;
      const rangeOrders = paidOrders.filter(o => {
        const pd = localDateStr(o.paid_at);
        return pd >= start && pd <= end;
      });
      const ordersList = attachTableNames(
        rangeOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      );

      const orderIds = new Set(rangeOrders.map(o => o.id));
      const itemDetails = getData('orderItems').filter(i => orderIds.has(i.order_id));

      reportData = { ordersList, itemDetails };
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
