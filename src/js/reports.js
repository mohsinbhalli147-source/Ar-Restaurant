async function loadReports() {
  const el = document.getElementById('page-reports');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">📈 Analytics &amp; Reports</div>
        <div class="page-subtitle">Track restaurant performance, sales data, profit metrics, and business reports</div>
      </div>
    </div>
    
    <div class="report-tabs flex-row" style="margin-bottom:20px;gap:8px;">
      <button class="report-tab active" onclick="showReportTab('daily', this)">📅 Daily Report</button>
      <button class="report-tab" onclick="showReportTab('monthly', this)">📆 Monthly Report</button>
      <button class="report-tab" onclick="showReportTab('range', this)">📊 Date Range</button>
      <button class="report-tab" onclick="showReportTab('sales_detail', this)">📋 Sales Detail</button>
    </div>
    
    <div class="card" style="margin-bottom:20px;padding:16px 20px;">
      <div id="report-controls" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
        <div id="single-date-control">
          <input class="form-control" type="date" id="report-date" value="${today()}" onchange="loadReportData()" style="width:180px;">
        </div>
        <div id="range-date-controls" style="display:none;gap:12px;align-items:center;">
          <input class="form-control" type="date" id="report-start-date" value="${today()}" onchange="loadReportData()" style="width:180px;">
          <span style="color:var(--text-secondary);font-weight:600;">to</span>
          <input class="form-control" type="date" id="report-end-date" value="${today()}" onchange="loadReportData()" style="width:180px;">
        </div>
        <button class="btn btn-primary" onclick="loadReportData()">📊 Generate Report</button>
        <div style="flex:1;"></div>
        <button class="btn btn-secondary btn-sm" onclick="exportReportCSV()" title="Export report as CSV spreadsheet">📥 Export CSV</button>
        <button class="btn btn-secondary btn-sm" onclick="exportReportPDF()" title="Print or save as PDF">🖨️ Print / PDF</button>
      </div>
    </div>
    
    <div id="report-content-area">
      <div class="page-loading"><div class="loading-spinner"></div><span>Generating report data...</span></div>
    </div>
  `;
  
  window._reportTab = 'daily';
  loadReportData();
}

window.showReportTab = function(tab, btn) {
  window._reportTab = tab;
  document.querySelectorAll('.report-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  
  const singleDateControl = document.getElementById('single-date-control');
  const rangeDateControls = document.getElementById('range-date-controls');
  const dateEl = document.getElementById('report-date');
  
  if (!singleDateControl || !rangeDateControls || !dateEl) return;
  
  if (tab === 'range' || tab === 'sales_detail') {
    singleDateControl.style.display = 'none';
    rangeDateControls.style.display = 'flex';
  } else {
    singleDateControl.style.display = 'block';
    rangeDateControls.style.display = 'none';
    
    if (tab === 'monthly') {
      dateEl.type = 'month';
      dateEl.value = today().substring(0, 7);
    } else {
      dateEl.type = 'date';
      dateEl.value = today();
    }
  }
  loadReportData();
};

async function loadReportData() {
  const tab = window._reportTab || 'daily';
  
  let startDate, endDate;
  
  if (tab === 'range' || tab === 'sales_detail') {
    startDate = document.getElementById('report-start-date')?.value;
    endDate = document.getElementById('report-end-date')?.value;
    if (!startDate || !endDate) return;
  } else {
    startDate = document.getElementById('report-date')?.value;
    if (!startDate) return;
  }
  
  const el = document.getElementById('report-content-area');
  if (!el) return;
  el.innerHTML = '<div class="page-loading"><div class="loading-spinner"></div><span>Fetching data...</span></div>';
  
  const report = await window.api.getReport({ type: tab, startDate, endDate });
  
  if (tab === 'daily') renderDailyReport(report, startDate);
  else if (tab === 'monthly') renderMonthlyReport(report, startDate);
  else if (tab === 'sales_detail') renderSalesDetailReport(report, startDate, endDate);
  else renderRangeReport(report, startDate, endDate);
}

function renderDailyReport(report, date) {
  const el = document.getElementById('report-content-area');
  if (!el) return;
  
  el.innerHTML = `
    <div style="margin-bottom:12px;color:var(--text-secondary);font-size:14px;font-weight:600;">
      📅 Report Date: <span class="text-accent">${formatDate(date)}</span>
    </div>
    
    ${buildFinancialStatsHTML(report)}
    
    <div class="grid-2" style="margin-bottom:20px;">
      <!-- By Order Type -->
      <div class="card">
        <div class="card-title"><span class="card-title-icon">🍔</span>Sales by Order Type</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order Type</th>
                <th style="text-align:center;">Orders</th>
                <th style="text-align:right;">Subtotal</th>
                <th style="text-align:right;">Tax</th>
                <th style="text-align:right;">Discount</th>
                <th style="text-align:right;">Total Revenue</th>
              </tr>
            </thead>
            <tbody>
              ${['dine_in','takeaway','delivery'].map(type => {
                const t = (report.byType || []).find(x => x.order_type === type) || { count: 0, subtotal: 0, tax: 0, discount: 0, total: 0 };
                return `
                <tr>
                  <td><b>${orderTypeLabel(type)}</b></td>
                  <td style="text-align:center;"><span class="badge badge-gray">${t.count}</span></td>
                  <td class="font-mono" style="text-align:right;">${currency(t.subtotal)}</td>
                  <td class="font-mono text-red" style="text-align:right;">${currency(t.tax)}</td>
                  <td class="font-mono text-green" style="text-align:right;">-${currency(t.discount)}</td>
                  <td class="font-mono text-accent fw-700" style="text-align:right;">${currency(t.total)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
      
      <!-- Top Performing Items -->
      <div class="card">
        <div class="card-title"><span class="card-title-icon">🔥</span>Top Selling Items</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Item Name</th>
                <th style="text-align:center;">Quantity Sold</th>
                <th style="text-align:right;">Revenue</th>
              </tr>
            </thead>
            <tbody>
              ${(report.topItems || []).length === 0 
                ? '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:20px;">No items sold on this day</td></tr>'
                : (report.topItems || []).slice(0, 10).map((item, idx) => `
                  <tr>
                    <td><span style="font-weight:800;color:var(--accent);">#${idx+1}</span></td>
                    <td><b>${item.item_name}</b></td>
                    <td style="text-align:center;"><span class="badge badge-blue" style="font-size:12px;font-weight:800;">${item.qty}</span></td>
                    <td class="font-mono text-accent fw-700" style="text-align:right;">${currency(item.total_price || 0)}</td>
                  </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    
    ${buildOrdersListHTML(report.ordersList)}
  `;
}

function renderMonthlyReport(report, monthStr) {
  const el = document.getElementById('report-content-area');
  if (!el) return;
  
  const [year, month] = monthStr.split('-');
  const dateObj = new Date(year, parseInt(month) - 1, 1);
  const formattedMonth = dateObj.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  
  el.innerHTML = `
    <div style="margin-bottom:12px;color:var(--text-secondary);font-size:14px;font-weight:600;">
      📆 Report Month: <span class="text-accent">${formattedMonth}</span>
    </div>
    
    ${buildFinancialStatsHTML(report)}
    
    ${buildOrdersListHTML(report.ordersList)}
  `;
}

function renderRangeReport(report, start, end) {
  const el = document.getElementById('report-content-area');
  if (!el) return;
  
  el.innerHTML = `
    <div style="margin-bottom:12px;color:var(--text-secondary);font-size:14px;font-weight:600;">
      📊 Date Range: <span class="text-accent">${formatDate(start)} to ${formatDate(end)}</span>
    </div>
    
    ${buildFinancialStatsHTML(report)}
    
    ${buildOrdersListHTML(report.ordersList)}
  `;
}

function buildFinancialStatsHTML(report) {
  const sales = report.sales || { total: 0, count: 0 };
  const expenses = report.expenses || { total: 0, count: 0 };
  const profit = (sales.total || 0) - (expenses.total || 0);
  
  const pmMap = {};
  (report.byPaymentMethod || []).forEach(pm => { 
    const method = pm.payment_method ? pm.payment_method.toLowerCase() : 'cash';
    pmMap[method] = (pmMap[method] || 0) + pm.total; 
  });
  const cashIn = pmMap['cash'] || 0;
  const onlineIn = (pmMap['online'] || 0) + (pmMap['bank'] || 0) + (pmMap['wallet'] || 0) + (pmMap['card'] || 0);
  
  return `
    <div class="stats-grid" style="margin-bottom:20px;">
      <div class="stat-card accent">
        <span class="stat-icon">💰</span>
        <span class="stat-label">Total Sales</span>
        <span class="stat-value">${currency(sales.total || 0)}</span>
        <span class="stat-sub">${sales.count || 0} completed orders</span>
      </div>
      <div class="stat-card green">
        <span class="stat-icon">💵</span>
        <span class="stat-label">Cash Revenue</span>
        <span class="stat-value" style="color:var(--green);">${currency(cashIn)}</span>
        <span class="stat-sub">Paid in Cash</span>
      </div>
      <div class="stat-card blue">
        <span class="stat-icon">💳</span>
        <span class="stat-label">Card / Digital</span>
        <span class="stat-value" style="color:var(--blue);">${currency(onlineIn)}</span>
        <span class="stat-sub">Bank, Wallets, Cards</span>
      </div>
      <div class="stat-card yellow">
        <span class="stat-icon">💸</span>
        <span class="stat-label">Total Expenses</span>
        <span class="stat-value" style="color:var(--red);">${currency(expenses.total || 0)}</span>
        <span class="stat-sub">${expenses.count || 0} expense entries</span>
      </div>
      <div class="stat-card ${profit >= 0 ? 'purple' : 'accent'}">
        <span class="stat-icon">${profit >= 0 ? '📈' : '📉'}</span>
        <span class="stat-label">Net Profit</span>
        <span class="stat-value" style="color:${profit >= 0 ? 'var(--green)' : 'var(--red)'};">${currency(profit)}</span>
        <span class="stat-sub">Sales - Expenses</span>
      </div>
    </div>
  `;
}

function buildOrdersListHTML(ordersList) {
  if (!ordersList || ordersList.length === 0) return '';
  
  // Group by source then type
  const grouped = {
    web: { dine_in: [], takeaway: [], delivery: [] },
    android: { dine_in: [], takeaway: [], delivery: [] },
    local: { dine_in: [], takeaway: [], delivery: [] }
  };
  
  ordersList.forEach(o => {
    const src = o.source || 'local';
    const type = o.order_type || 'takeaway';
    if(grouped[src] && grouped[src][type]) {
      grouped[src][type].push(o);
    }
  });

  const sourceLabels = { web: '🌐 Website Orders', android: '📱 Android App Orders', local: '🏪 Branch POS Orders' };
  
  let html = '<div class="card" style="margin-top:20px;">';
  html += '<div class="card-title"><span class="card-title-icon">📋</span>All Orders History &amp; Breakdown</div>';
  
  let hasAnyOrders = false;
  
  ['local', 'web', 'android'].forEach(src => {
    const srcOrders = [...grouped[src].dine_in, ...grouped[src].takeaway, ...grouped[src].delivery];
    if (srcOrders.length === 0) return;
    
    hasAnyOrders = true;
    html += `<div style="margin-top:16px;margin-bottom:8px;font-weight:800;font-size:14px;color:var(--accent);border-bottom:1px solid var(--border-light);padding-bottom:4px;">${sourceLabels[src]} (${srcOrders.length})</div>`;
    
    ['dine_in', 'takeaway', 'delivery'].forEach(type => {
      const orders = grouped[src][type];
      if (orders.length === 0) return;
      
      html += `
        <div style="margin-bottom:6px;font-size:12px;font-weight:700;color:var(--text-secondary);margin-top:8px;">
          ${orderTypeLabel(type)} (${orders.length})
        </div>
        <div class="table-wrap" style="margin-bottom:16px;">
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Paid Time</th>
                <th>Table</th>
                <th>Customer</th>
                <th>Payment</th>
                <th style="text-align:right;">Total Bill</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${orders.map(o => `
                <tr>
                  <td class="font-mono" style="font-weight:700;color:var(--accent);">#${o.order_number}</td>
                  <td style="font-size:12px;color:var(--text-muted);">${formatTime(o.paid_at || o.created_at)}</td>
                  <td>${o.table_name ? '🪑 ' + o.table_name : '<span style="color:var(--text-muted);">—</span>'}</td>
                  <td><b>${o.customer_name || 'Guest'}</b></td>
                  <td><span class="badge badge-gray" style="text-transform:uppercase;">${o.payment_method || 'cash'}</span></td>
                  <td class="font-mono text-accent fw-700" style="text-align:right;font-size:14px;">${currency(o.total)}</td>
                  <td style="text-align:right;"><button class="btn btn-secondary btn-sm" onclick="viewOrderDetails(${o.id})">👁️ View</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>`;
    });
  });
  
  if (!hasAnyOrders) {
    html += '<div style="text-align:center;padding:20px;color:var(--text-muted);">No orders recorded in this timeframe</div>';
  }
  
  html += '</div>';
  return html;
}

function renderSalesDetailReport(report, startDate, endDate) {
  const el = document.getElementById('report-content-area');
  if (!el) return;
  const itemDetails = report.itemDetails || [];
  
  el.innerHTML = `
    <div style="margin-bottom:12px;color:var(--text-secondary);font-size:14px;font-weight:600;">
      📋 Sales Detail: <span class="text-accent">${formatDate(startDate)} to ${formatDate(endDate)}</span>
    </div>
    
    <div style="margin-bottom:20px;">
      <div style="display:flex;gap:8px;margin-bottom:16px;">
        <button class="btn btn-secondary btn-sm active" id="detail-btn-item" onclick="showSalesDetailView('item', '${startDate}', '${endDate}')">📦 Item-wise Sales</button>
        <button class="btn btn-secondary btn-sm" id="detail-btn-bill" onclick="showSalesDetailView('bill', '${startDate}', '${endDate}')">🧾 Bill-wise Sales</button>
      </div>
      
      <div id="sales-detail-content">
        ${renderItemWiseView(itemDetails)}
      </div>
    </div>
  `;
}

window.showSalesDetailView = async function(view, startDate, endDate) {
  const report = await window.api.getReport({ type: 'sales_detail', startDate, endDate });
  const contentEl = document.getElementById('sales-detail-content');
  if (!contentEl) return;
  
  if (view === 'item') {
    contentEl.innerHTML = renderItemWiseView(report.itemDetails || []);
    document.getElementById('detail-btn-item')?.classList.add('active');
    document.getElementById('detail-btn-bill')?.classList.remove('active');
  } else {
    contentEl.innerHTML = renderBillWiseView(report.ordersList || []);
    document.getElementById('detail-btn-item')?.classList.remove('active');
    document.getElementById('detail-btn-bill')?.classList.add('active');
  }
};

function renderItemWiseView(itemDetails) {
  if (!itemDetails || itemDetails.length === 0) {
    return '<div class="empty-state"><div class="empty-state-icon">📦</div><div class="empty-state-title">No Item Sales</div></div>';
  }
  
  // Group by item name
  const grouped = {};
  itemDetails.forEach(item => {
    const key = item.item_name;
    if (!grouped[key]) {
      grouped[key] = {
        item_name: key,
        total_qty: 0,
        total_revenue: 0,
      };
    }
    grouped[key].total_qty += item.quantity;
    grouped[key].total_revenue += item.total_price;
  });
  
  const sortedItems = Object.values(grouped).sort((a, b) => b.total_qty - a.total_qty);
  
  return `
    <div class="card">
      <div class="card-title"><span class="card-title-icon">📦</span>Item-wise Sales Summary (${sortedItems.length} items)</div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Item Name</th>
              <th style="text-align:center;">Quantity Sold</th>
              <th style="text-align:right;">Total Revenue</th>
              <th style="text-align:right;">Average Unit Price</th>
            </tr>
          </thead>
          <tbody>
            ${sortedItems.map((item, idx) => `
              <tr>
                <td><span style="font-weight:800;color:var(--accent);">#${idx+1}</span></td>
                <td><b>${item.item_name}</b></td>
                <td style="text-align:center;"><span class="badge badge-blue" style="font-size:12px;font-weight:800;">${item.total_qty}</span></td>
                <td style="text-align:right;" class="font-mono text-accent fw-700">${currency(item.total_revenue)}</td>
                <td style="text-align:right;" class="font-mono text-muted">${currency(item.total_revenue / item.total_qty)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderBillWiseView(ordersList) {
  if (!ordersList || ordersList.length === 0) {
    return '<div class="empty-state"><div class="empty-state-icon">🧾</div><div class="empty-state-title">No Orders Found</div></div>';
  }
  
  return `
    <div class="card">
      <div class="card-title"><span class="card-title-icon">🧾</span>Bill-wise Detailed Orders (${ordersList.length} orders)</div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Date/Time</th>
              <th>Type</th>
              <th>Table</th>
              <th>Customer</th>
              <th style="text-align:center;">Items Count</th>
              <th style="text-align:right;">Total Bill</th>
              <th>Payment Status</th>
            </tr>
          </thead>
          <tbody>
            ${ordersList.map(order => `
              <tr>
                <td class="font-mono fw-700" style="color:var(--accent);font-size:13px;">#${order.order_number}</td>
                <td style="font-size:12px;color:var(--text-muted);">${formatDateTime(order.created_at)}</td>
                <td style="font-weight:600;">${orderTypeLabel(order.order_type)}</td>
                <td>${order.table_name ? '🪑 ' + order.table_name : '<span style="color:var(--text-muted);">—</span>'}</td>
                <td><b>${order.customer_name || 'Guest'}</b></td>
                <td style="text-align:center;"><span class="badge badge-gray">${order.items?.length || 0}</span></td>
                <td style="text-align:right;" class="font-mono text-accent fw-700">${currency(order.total)}</td>
                <td><span class="badge badge-gray" style="text-transform:uppercase;">${order.payment_method || 'cash'}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-GB') + ' ' + date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ===== EXPORT FUNCTIONS =====
window.exportReportCSV = async function() {
  const tab = window._reportTab || 'daily';
  let startDate, endDate;

  if (tab === 'range' || tab === 'sales_detail') {
    startDate = document.getElementById('report-start-date')?.value;
    endDate = document.getElementById('report-end-date')?.value;
  } else {
    startDate = document.getElementById('report-date')?.value;
    endDate = startDate;
  }

  if (!startDate) { toast('Please generate a report first', 'warning'); return; }

  try {
    toast('Preparing CSV export...', 'info');
    const report = await window.api.getReport({ type: tab, startDate, endDate });
    const orders = report.ordersList || [];

    if (!orders.length) { toast('No data to export', 'warning'); return; }

    const rows = [
      ['Order #', 'Date/Time', 'Type', 'Table', 'Customer', 'Payment Method', 'Subtotal', 'Tax', 'Discount', 'Total'],
      ...orders.map(o => [
        o.order_number || '',
        formatDateTime(o.created_at || o.paid_at),
        o.order_type || '',
        o.table_name || '',
        o.customer_name || 'Guest',
        o.payment_method || 'cash',
        o.subtotal || 0,
        o.tax || 0,
        o.discount || 0,
        o.total || 0
      ])
    ];

    // Add summary rows at end
    const totalRevenue = orders.reduce((s, o) => s + (o.total || 0), 0);
    rows.push([]);
    rows.push(['TOTAL', '', '', '', '', '', '', '', '', totalRevenue]);

    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report_${tab}_${startDate}${endDate !== startDate ? '_to_' + endDate : ''}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Report exported as CSV ✅', 'success');
  } catch (err) {
    console.error('CSV export error:', err);
    toast('Export failed: ' + err.message, 'error');
  }
};

window.exportReportPDF = function() {
  const contentEl = document.getElementById('report-content-area');
  if (!contentEl || !contentEl.innerHTML.trim()) {
    toast('Please generate a report first', 'warning');
    return;
  }

  const dateLabel = document.getElementById('report-date')?.value
    || (document.getElementById('report-start-date')?.value + ' to ' + document.getElementById('report-end-date')?.value)
    || '';

  const printWindow = window.open('', '_blank', 'width=900,height=700');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Report — ${dateLabel}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; font-size: 12px; color: #222; padding: 20px; }
        h1 { font-size: 18px; font-weight: 800; margin-bottom: 4px; }
        .subtitle { color: #666; font-size: 12px; margin-bottom: 20px; }
        .stat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
        .stat-box { border: 1px solid #ddd; border-radius: 8px; padding: 12px; }
        .stat-label { font-size: 11px; color: #888; text-transform: uppercase; }
        .stat-value { font-size: 18px; font-weight: 800; }
        .stat-sub { font-size: 11px; color: #888; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
        th { background: #f0f0f0; padding: 6px 10px; text-align: left; font-size: 11px; text-transform: uppercase; border-bottom: 2px solid #ddd; }
        td { padding: 6px 10px; border-bottom: 1px solid #eee; font-size: 12px; }
        tr:last-child td { border-bottom: none; }
        .section-title { font-size: 14px; font-weight: 800; margin: 20px 0 8px; color: #333; border-bottom: 2px solid #FF6B35; padding-bottom: 4px; display: inline-block; }
        .footer { margin-top: 30px; text-align: center; color: #999; font-size: 11px; border-top: 1px dashed #ddd; padding-top: 12px; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <h1>📈 ${APP.settings.restaurant_name || 'MAXRO POS'} — Sales Report</h1>
      <div class="subtitle">Generated: ${new Date().toLocaleString()} | Period: ${dateLabel}</div>
      ${contentEl.innerHTML
        .replace(/class="stat-card[^"]*"/g, 'class="stat-box"')
        .replace(/class="card[^"]*"/g, 'style="margin-bottom:16px;"')
        .replace(/class="card-title[^"]*"/g, 'class="section-title"')
        .replace(/<button[^>]*>.*?<\/button>/gs, '')
        .replace(/style="[^"]*color:var\([^)]+\)[^"]*"/g, '')
      }
      <div class="footer">
        Printed by ${APP.user?.name || 'Manager'} | ${APP.settings.restaurant_name || 'MAXRO POS'} Restaurant Management System
      </div>
    </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => { printWindow.print(); }, 500);
};

