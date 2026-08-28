// Reports & Analytics
async function initReports() {
  try {
    const reportsContainer = document.getElementById('page-reports');
    if (!reportsContainer) return;

    reportsContainer.innerHTML = `
      <div class="page-header">
        <div class="page-title">Reports & Analytics</div>
        <div class="page-subtitle">Business intelligence and insights</div>
      </div>

      <div class="card">
        <div class="flex-row" style="margin-bottom: 20px; gap: 8px;">
          <button class="btn btn-primary" onclick="showReportTab('daily')" id="tab-daily">📅 Daily Report</button>
          <button class="btn btn-secondary" onclick="showReportTab('monthly')" id="tab-monthly">📆 Monthly Report</button>
          <button class="btn btn-secondary" onclick="showReportTab('range')" id="tab-range">📊 Date Range</button>
        </div>

        <div id="daily-controls" style="margin-bottom: 20px;">
          <div class="flex-row">
            <label style="margin-right: 8px;">Date:</label>
            <input type="date" class="form-control" id="report-date" style="width: 180px;" onchange="loadReport()">
            <button class="btn btn-primary" onclick="loadReport()">Generate</button>
          </div>
        </div>

        <div id="monthly-controls" style="margin-bottom: 20px; display: none;">
          <div class="flex-row">
            <label style="margin-right: 8px;">Month:</label>
            <input type="month" class="form-control" id="report-month" style="width: 180px;" onchange="loadReport()">
            <button class="btn btn-primary" onclick="loadReport()">Generate</button>
          </div>
        </div>

        <div id="range-controls" style="margin-bottom: 20px; display: none;">
          <div class="flex-row">
            <label style="margin-right: 8px;">From:</label>
            <input type="date" class="form-control" id="report-start" style="width: 180px;">
            <label style="margin-right: 8px; margin-left: 16px;">To:</label>
            <input type="date" class="form-control" id="report-end" style="width: 180px;">
            <button class="btn btn-primary" onclick="loadReport()">Generate</button>
          </div>
        </div>

        <div id="report-content">
          <div class="loading">Loading report data...</div>
        </div>
      </div>
    `;

    // Set default dates
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = new Date().toISOString().substring(0, 7);
    document.getElementById('report-date').value = today;
    document.getElementById('report-month').value = currentMonth;
    document.getElementById('report-start').value = today;
    document.getElementById('report-end').value = today;

    window.currentReportTab = 'daily';
    loadReport();
  } catch (error) {
    console.error('Error initializing reports:', error);
  }
}

window.showReportTab = function(tab) {
  window.currentReportTab = tab;
  
  // Update tab buttons
  document.querySelectorAll('#page-reports .btn').forEach(btn => {
    if (btn.id && btn.id.startsWith('tab-')) {
      btn.classList.remove('btn-primary');
      btn.classList.add('btn-secondary');
    }
  });
  const tabBtn = document.getElementById(`tab-${tab}`);
  if (tabBtn) {
    tabBtn.classList.remove('btn-secondary');
    tabBtn.classList.add('btn-primary');
  }

  // Show/hide controls
  const dailyControls = document.getElementById('daily-controls');
  if (dailyControls) {
    dailyControls.style.display = tab === 'daily' ? 'block' : 'none';
  }
  document.getElementById('monthly-controls').style.display = tab === 'monthly' ? 'block' : 'none';
  document.getElementById('range-controls').style.display = tab === 'range' ? 'block' : 'none';

  loadReport();
};

async function loadReport() {
  const tab = window.currentReportTab || 'daily';
  const container = document.getElementById('report-content');
  
  if (!container) return;
  container.innerHTML = '<div class="loading">Loading report data...</div>';

  try {
    let reportData = null;

    if (tab === 'daily') {
      const date = document.getElementById('report-date').value;
      reportData = await getDailyReport(date);
    } else if (tab === 'monthly') {
      const month = document.getElementById('report-month').value;
      reportData = await getMonthlyReport(month);
    } else if (tab === 'range') {
      const start = document.getElementById('report-start').value;
      const end = document.getElementById('report-end').value;
      reportData = await getRangeReport(start, end);
    }

    if (!reportData) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-title">No report data available</div></div>';
      return;
    }

    renderReport(reportData, tab);
  } catch (error) {
    console.error('Error loading report:', error);
    container.innerHTML = `<div class="error">Error loading report: ${error.message}</div>`;
  }
}

async function getDailyReport(date) {
  try {
    const snapshot = await get(ref(db, `reports/daily/${date}`));
    return snapshot.val();
  } catch (error) {
    console.error('Error getting daily report:', error);
    return null;
  }
}

async function getMonthlyReport(month) {
  try {
    const snapshot = await get(ref(db, `reports/monthly/${month}`));
    return snapshot.val();
  } catch (error) {
    console.error('Error getting monthly report:', error);
    return null;
  }
}

async function getRangeReport(start, end) {
  try {
    // For range, we'll aggregate from daily reports
    const reports = [];
    let currentDate = new Date(start);
    const endDate = new Date(end);

    while (currentDate <= endDate) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const snapshot = await get(ref(db, `reports/daily/${dateStr}`));
      const data = snapshot.val();
      if (data) {
        reports.push(data);
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Aggregate data
    const aggregated = {
      sales: { total: 0, count: 0 },
      byType: {},
      topItems: {},
      expenses: { total: 0 },
      byPaymentMethod: {},
      ordersList: []
    };

    reports.forEach(report => {
      aggregated.sales.total += report.sales?.total || 0;
      aggregated.sales.count += report.sales?.count || 0;
      aggregated.expenses.total += report.expenses?.total || 0;
      
      if (report.byType) {
        report.byType.forEach(type => {
          if (!aggregated.byType[type.order_type]) {
            aggregated.byType[type.order_type] = { total: 0, count: 0 };
          }
          aggregated.byType[type.order_type].total += type.total;
          aggregated.byType[type.order_type].count += type.count;
        });
      }

      if (report.topItems) {
        report.topItems.forEach(item => {
          if (!aggregated.topItems[item.item_name]) {
            aggregated.topItems[item.item_name] = { qty: 0, revenue: 0 };
          }
          aggregated.topItems[item.item_name].qty += item.qty;
          aggregated.topItems[item.item_name].revenue += item.revenue;
        });
      }

      if (report.byPaymentMethod) {
        report.byPaymentMethod.forEach(pm => {
          if (!aggregated.byPaymentMethod[pm.payment_method]) {
            aggregated.byPaymentMethod[pm.payment_method] = { total: 0, count: 0 };
          }
          aggregated.byPaymentMethod[pm.payment_method].total += pm.total;
          aggregated.byPaymentMethod[pm.payment_method].count += pm.count;
        });
      }

      if (report.ordersList) {
        aggregated.ordersList.push(...report.ordersList);
      }
    });

    // Convert aggregated objects to arrays
    aggregated.byType = Object.entries(aggregated.byType).map(([order_type, data]) => ({ order_type, ...data }));
    aggregated.topItems = Object.entries(aggregated.topItems)
      .map(([item_name, data]) => ({ item_name, ...data }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10);
    aggregated.byPaymentMethod = Object.entries(aggregated.byPaymentMethod)
      .map(([payment_method, data]) => ({ payment_method, ...data }));

    return aggregated;
  } catch (error) {
    console.error('Error getting range report:', error);
    return null;
  }
}

function renderReport(report, tab) {
  const container = document.getElementById('report-content');
  if (!container) return;

  const sales = report.sales || { total: 0, count: 0 };
  const expenses = report.expenses || { total: 0 };
  const profit = sales.total - expenses.total;

  let html = `
    <div class="stats-grid" style="margin-bottom: 24px;">
      <div class="stat-card">
        <div class="icon">💰</div>
        <div class="label">Total Sales</div>
        <div class="value">Rs. ${sales.total.toLocaleString()}</div>
        <div class="sub">${sales.count} orders</div>
      </div>
      <div class="stat-card">
        <div class="icon">💸</div>
        <div class="label">Expenses</div>
        <div class="value" style="color: var(--red);">Rs. ${expenses.total.toLocaleString()}</div>
        <div class="sub">Total expenses</div>
      </div>
      <div class="stat-card">
        <div class="icon">📈</div>
        <div class="label">Net Profit</div>
        <div class="value" style="color: ${profit >= 0 ? 'var(--green)' : 'var(--red)'};">Rs. ${profit.toLocaleString()}</div>
        <div class="sub">Sales - Expenses</div>
      </div>
    </div>
  `;

  // Top Items
  if (report.topItems && report.topItems.length > 0) {
    html += `
      <div class="card" style="margin-bottom: 20px;">
        <div class="card-title">🔥 Top Selling Items</div>
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Item Name</th>
              <th>Quantity Sold</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody>
            ${report.topItems.map((item, idx) => `
              <tr>
                <td><strong>#${idx + 1}</strong></td>
                <td>${item.item_name}</td>
                <td><span class="badge badge-blue">${item.qty}</span></td>
                <td>Rs. ${item.revenue.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // Sales by Type
  if (report.byType && report.byType.length > 0) {
    html += `
      <div class="card" style="margin-bottom: 20px;">
        <div class="card-title">📊 Sales by Order Type</div>
        <table>
          <thead>
            <tr>
              <th>Order Type</th>
              <th>Orders</th>
              <th>Total Revenue</th>
            </tr>
          </thead>
          <tbody>
            ${report.byType.map(type => `
              <tr>
                <td><strong>${type.order_type || 'N/A'}</strong></td>
                <td>${type.count}</td>
                <td>Rs. ${type.total.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // Payment Methods
  if (report.byPaymentMethod && report.byPaymentMethod.length > 0) {
    html += `
      <div class="card" style="margin-bottom: 20px;">
        <div class="card-title">💳 Payment Methods</div>
        <table>
          <thead>
            <tr>
              <th>Payment Method</th>
              <th>Transactions</th>
              <th>Total Amount</th>
            </tr>
          </thead>
          <tbody>
            ${report.byPaymentMethod.map(pm => `
              <tr>
                <td><strong>${pm.payment_method || 'N/A'}</strong></td>
                <td>${pm.count}</td>
                <td>Rs. ${pm.total.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  container.innerHTML = html;
}

// Export
window.initReports = initReports;
