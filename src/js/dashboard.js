async function loadDashboard() {
  const el = document.getElementById('page-dashboard');
  
  // Show skeleton while loading
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title skeleton" style="width:180px;height:30px;"></div>
        <div class="page-subtitle skeleton" style="width:260px;height:16px;margin-top:6px;"></div>
      </div>
    </div>
    <div class="stats-grid">
      ${Array(4).fill('<div class="stat-card skeleton" style="height:120px;"></div>').join('')}
    </div>
    <div class="dashboard-grid-3">
      ${Array(3).fill('<div class="card skeleton" style="height:200px;"></div>').join('')}
    </div>
  `;

  try {
    const [report, openOrders, lowStockItems, session] = await Promise.all([
      window.api.getReport({ type: 'daily', startDate: today() }),
      window.api.getOrders({ status: 'open' }),
      window.api.getInventory(),
      window.api.getDayCloseSummary(),
    ]);

    // Build hourly sales data from orders
    const ordersList = report.ordersList || [];
    const hourlyData = Array(24).fill(0);
    ordersList.forEach(o => {
      if (o.paid_at || o.created_at) {
        const hour = new Date(o.paid_at || o.created_at).getHours();
        if (hour >= 0 && hour < 24) hourlyData[hour] += (o.total || 0);
      }
    });
    const currentHour = new Date().getHours();

    const low = lowStockItems.filter(i => i.quantity <= i.min_quantity);
    const totalSales   = session?.salesTotal?.total  || 0;
    const totalOrders  = session?.salesTotal?.count  || 0;
    const expenses     = session?.expensesTotal?.total || 0;
    const profit       = totalSales - expenses;

    const typeMap = {};
    (report.byType || []).forEach(t => { typeMap[t.order_type] = t; });

    const orderTypeIcons = { dine_in: '🪑', takeaway: '🥡', delivery: '🛵' };

    el.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <div class="page-title">📊 Dashboard</div>
          <div class="page-subtitle">
            ${new Date().toLocaleDateString('en-GB', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}
          </div>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-secondary btn-sm" onclick="loadDashboard()">🔄 Refresh</button>
          <button class="btn btn-danger btn-sm" onclick="openDayCloseModal()">🔐 End of Day</button>
        </div>
      </div>

      <!-- KPI STATS -->
      <div class="stats-grid">
        <div class="stat-card accent">
          <span class="stat-icon">💰</span>
          <span class="stat-label">Today's Revenue</span>
          <span class="stat-value">${currency(totalSales)}</span>
          <span class="stat-sub">${totalOrders} orders completed</span>
        </div>
        <div class="stat-card green">
          <span class="stat-icon">📋</span>
          <span class="stat-label">Live Orders</span>
          <span class="stat-value">${openOrders.length}</span>
          <span class="stat-sub">Currently active</span>
        </div>
        <div class="stat-card blue">
          <span class="stat-icon">💸</span>
          <span class="stat-label">Expenses</span>
          <span class="stat-value">${currency(expenses)}</span>
          <span class="stat-sub">Today's total</span>
        </div>
        <div class="stat-card ${profit >= 0 ? 'purple' : 'yellow'}">
          <span class="stat-icon">${profit >= 0 ? '📈' : '📉'}</span>
          <span class="stat-label">Net Profit</span>
          <span class="stat-value" style="color:${profit >= 0 ? 'var(--green)' : 'var(--red)'};">${currency(profit)}</span>
          <span class="stat-sub">Revenue minus expenses</span>
        </div>
      </div>

      <!-- ROW 2: Summary Cards -->
      <div class="dashboard-grid-3">
        <!-- By Order Type -->
        <div class="card">
          <div class="card-title"><span class="card-title-icon">📊</span>By Order Type</div>
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${['dine_in','takeaway','delivery'].map(t => {
              const d = typeMap[t] || { total: 0, count: 0 };
              const pct = totalSales > 0 ? Math.round((d.total / totalSales) * 100) : 0;
              return `
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <span style="font-size:13px;font-weight:600;">${orderTypeIcons[t]} ${orderTypeLabel(t)}</span>
                  <div style="text-align:right;">
                    <span style="font-weight:700;font-family:var(--font-mono);font-size:14px;">${currency(d.total)}</span>
                    <span style="font-size:11px;color:var(--text-muted);margin-left:6px;">${d.count || 0} orders</span>
                  </div>
                </div>
                <div class="stock-level-bar">
                  <div class="stock-level-fill ok" style="width:${pct}%;background:var(--accent);"></div>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <!-- Top Items -->
        <div class="card">
          <div class="card-title"><span class="card-title-icon">🔥</span>Top Items Today</div>
          ${(report.topItems || []).length === 0 
            ? '<div class="empty-state" style="padding:20px 0;"><div class="empty-state-icon" style="font-size:32px;">🍽️</div><div class="empty-state-desc">No sales yet today</div></div>'
            : `<div style="display:flex;flex-direction:column;gap:8px;">
                ${(report.topItems || []).slice(0,6).map((item, i) => `
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span style="width:22px;height:22px;border-radius:50%;background:${i===0?'var(--accent)':i===1?'var(--text-secondary)':'var(--bg-tertiary)'};color:${i<2?'white':'var(--text-muted)'};font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${i+1}</span>
                    <span style="flex:1;font-size:13px;font-weight:600;">${item.item_name}</span>
                    <span style="font-size:12px;color:var(--accent);font-weight:700;">${item.qty}×</span>
                  </div>`).join('')}
              </div>`
          }
        </div>

        <!-- Stock Alerts -->
        <div class="card">
          <div class="card-title" style="color:${low.length > 0 ? 'var(--red)' : 'var(--text-muted)'};">
            <span class="card-title-icon">${low.length > 0 ? '⚠️' : '✅'}</span>
            Stock Alerts (${low.length})
          </div>
          ${low.length === 0
            ? '<div class="empty-state" style="padding:20px 0;"><div class="empty-state-icon" style="font-size:32px;">✅</div><div class="empty-state-desc">All stock levels OK</div></div>'
            : `<div style="display:flex;flex-direction:column;gap:8px;">
                ${low.map(i => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:8px;background:rgba(239,68,68,0.06);border-radius:8px;border:1px solid rgba(239,68,68,0.15);">
                    <span style="font-size:13px;font-weight:600;">${i.name}</span>
                    <span class="badge badge-red">${i.quantity} ${i.unit}</span>
                  </div>`).join('')}
              </div>`
          }
        </div>
      </div>

      <!-- REVENUE CHART -->
      <div class="card" style="margin-bottom:20px;">
        <div class="flex-between mb-12">
          <div class="card-title" style="margin:0;"><span class="card-title-icon">📈</span>Hourly Revenue Today</div>
          <div style="font-size:12px;color:var(--text-muted);">Auto-refreshes every 2 min</div>
        </div>
        <div style="position:relative;height:160px;">
          <canvas id="revenue-chart" style="width:100%;height:160px;border-radius:8px;"></canvas>
          ${hourlyData.every(v => v === 0) ? '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:13px;">No sales recorded today yet</div>' : ''}
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:6px;padding:0 4px;">
          ${[0,4,8,12,16,20,23].map(h => `<span style="font-size:10px;color:var(--text-muted);">${h.toString().padStart(2,'0')}:00</span>`).join('')}
        </div>
      </div>

      <!-- ROW 3: Recent Orders + Quick Actions -->
      <div class="dashboard-grid">
        <!-- Recent Orders -->
        <div class="card">
          <div class="flex-between mb-12">
            <div class="card-title" style="margin:0;"><span class="card-title-icon">📋</span>Recent Open Orders</div>
            <button class="btn btn-secondary btn-sm" onclick="navigate('orders')">View All →</button>
          </div>
          ${openOrders.length === 0
            ? '<div class="empty-state" style="padding:30px 0;"><div class="empty-state-icon" style="font-size:40px;">🎉</div><div class="empty-state-title">All Clear!</div><div class="empty-state-desc">No open orders right now.</div></div>'
            : `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#Order</th>
                      <th>Type</th>
                      <th>Customer</th>
                      <th style="text-align:right;">Total</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${openOrders.slice(0,10).map(o => `
                      <tr>
                        <td class="font-mono" style="font-weight:700;color:var(--accent);">#${o.order_number}</td>
                        <td style="font-size:13px;">${orderTypeIcons[o.order_type]||''} ${orderTypeLabel(o.order_type)}</td>
                        <td style="font-size:12px;color:var(--text-secondary);">${o.customer_name || (o.table_name ? '🪑 '+o.table_name : '—')}</td>
                        <td class="font-mono text-accent" style="text-align:right;font-weight:700;">${currency(o.total)}</td>
                        <td>${orderStatusBadge(o.status)}</td>
                        <td><button class="btn btn-secondary btn-sm" onclick="navigate('pos')">Open →</button></td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>`
          }
        </div>

        <!-- Quick Actions -->
        <div class="card">
          <div class="card-title"><span class="card-title-icon">⚡</span>Quick Actions</div>
          <div class="quick-action-grid">
            <button class="quick-action-btn" onclick="navigate('pos')">
              <span class="qa-icon">🛒</span>
              <span class="qa-label">New Order</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('orders')">
              <span class="qa-icon">📋</span>
              <span class="qa-label">Orders</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('kds')">
              <span class="qa-icon">👨‍🍳</span>
              <span class="qa-label">Kitchen</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('delivery')">
              <span class="qa-icon">🛵</span>
              <span class="qa-label">Delivery</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('inventory')">
              <span class="qa-icon">📦</span>
              <span class="qa-label">Inventory</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('reports')">
              <span class="qa-icon">📈</span>
              <span class="qa-label">Reports</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('expenses')">
              <span class="qa-icon">💸</span>
              <span class="qa-label">Expenses</span>
            </button>
            <button class="quick-action-btn" onclick="navigate('customers')">
              <span class="qa-icon">👥</span>
              <span class="qa-label">Customers</span>
            </button>
          </div>
          <button class="btn btn-danger w-full mt-16" onclick="openDayCloseModal()">
            🔐 End of Day (Z-Report)
          </button>
        </div>
      </div>
    `;

    // Draw hourly revenue chart after DOM is ready
    requestAnimationFrame(() => drawRevenueChart(hourlyData, currentHour));

    // Auto-refresh dashboard every 5 minutes (optimized for performance)
    if (window._dashboardRefreshTimer) clearTimeout(window._dashboardRefreshTimer);
    window._dashboardRefreshTimer = setTimeout(() => {
      if (APP.currentPage === 'dashboard') loadDashboard();
    }, 300000);

  } catch (e) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">⚠️</div>
        <div class="empty-state-title">Failed to Load Dashboard</div>
        <div class="empty-state-desc">${e.message}</div>
        <button class="btn btn-primary" onclick="loadDashboard()">🔄 Try Again</button>
      </div>`;
  }
}

// ===== HOURLY REVENUE CHART =====
function drawRevenueChart(hourlyData, currentHour) {
  const canvas = document.getElementById('revenue-chart');
  if (!canvas) return;

  // Dark theme is the default; light theme adds 'light-theme' class to body
  const isDark = !document.body.classList.contains('light-theme');
  const accentColor = '#FF6B35';
  const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
  const textColor = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.35)';
  const bgColor = isDark ? '#1a1a2e' : '#ffffff';

  // Scale canvas for device pixel ratio
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = rect.width || canvas.offsetParent?.clientWidth || 600;
  const H = 160;

  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const padL = 40, padR = 12, padT = 12, padB = 24;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  // Background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  // Only draw data up to currentHour
  const data = hourlyData.slice(0, currentHour + 1);
  const maxVal = Math.max(...data, 1);
  const numPoints = data.length;

  if (numPoints < 2) {
    ctx.fillStyle = textColor;
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Not enough data for chart', W / 2, H / 2);
    return;
  }

  const xStep = chartW / (numPoints - 1);

  // Grid lines (5 horizontal)
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padT + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + chartW, y);
    ctx.stroke();

    // Y-axis labels
    const val = maxVal - (maxVal / 4) * i;
    ctx.fillStyle = textColor;
    ctx.font = `10px Arial`;
    ctx.textAlign = 'right';
    ctx.fillText(val >= 1000 ? (val / 1000).toFixed(1) + 'k' : Math.round(val), padL - 4, y + 3);
  }

  // Gradient fill
  const grad = ctx.createLinearGradient(0, padT, 0, padT + chartH);
  grad.addColorStop(0, 'rgba(255,107,53,0.35)');
  grad.addColorStop(1, 'rgba(255,107,53,0.02)');

  // Area path
  ctx.beginPath();
  data.forEach((val, i) => {
    const x = padL + i * xStep;
    const y = padT + chartH - (val / maxVal) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  // Close path for fill
  ctx.lineTo(padL + (numPoints - 1) * xStep, padT + chartH);
  ctx.lineTo(padL, padT + chartH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  data.forEach((val, i) => {
    const x = padL + i * xStep;
    const y = padT + chartH - (val / maxVal) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Data point dots + peak label
  let peakIdx = 0;
  data.forEach((v, i) => { if (v > data[peakIdx]) peakIdx = i; });

  data.forEach((val, i) => {
    if (val === 0) return;
    const x = padL + i * xStep;
    const y = padT + chartH - (val / maxVal) * chartH;

    ctx.beginPath();
    ctx.arc(x, y, i === peakIdx ? 5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = i === peakIdx ? accentColor : 'rgba(255,107,53,0.6)';
    ctx.fill();
    ctx.strokeStyle = bgColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Peak label
    if (i === peakIdx && val > 0) {
      ctx.fillStyle = accentColor;
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.fillText((APP.settings.currency || 'Rs.') + ' ' + Math.round(val).toLocaleString(), x, y - 10);
    }
  });

  // Hour labels on x-axis (every 4 hours)
  ctx.fillStyle = textColor;
  ctx.font = '9px Arial';
  ctx.textAlign = 'center';
  for (let h = 0; h < numPoints; h += 4) {
    const x = padL + h * xStep;
    ctx.fillText(`${h}h`, x, padT + chartH + 14);
  }
}
