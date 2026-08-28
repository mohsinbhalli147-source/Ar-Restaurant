let counterAutoRefreshInterval = null;

// Helper functions
function currency(amount) {
  const sym = APP.settings.currency || 'Rs.';
  return `${sym} ${parseFloat(amount || 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

async function loadCounter() {
  const el = document.getElementById('page-counter');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">💰 Counter Management</div>
        <div class="page-subtitle">Daily cash tracking, session management, and shift reports</div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="loadCounter()">🔄 Refresh</button>
    </div>
    
    <div id="counter-content">
      <div class="page-loading">
        <div class="loading-spinner"></div>
        <span>Loading counter status...</span>
      </div>
    </div>
  `;
  
  // Clear existing auto-refresh interval
  if (counterAutoRefreshInterval) {
    clearInterval(counterAutoRefreshInterval);
    counterAutoRefreshInterval = null;
  }
  
  await refreshCounterContent();
  
  // Auto-refresh every 60 seconds (optimized for performance)
  counterAutoRefreshInterval = setInterval(refreshCounterContent, 60000);
}

async function refreshCounterContent() {
  const el = document.getElementById('counter-content');
  if (!el) return;
  
  // Skip refresh if page is not visible
  if (APP.currentPage !== 'counter') return;
  
  try {
    const sessionResult = await window.api.getCurrentSession();
    
    // Check if result is valid
    if (!sessionResult) {
      renderOpenCounterForm();
      return;
    }
    
    if (!sessionResult.success || !sessionResult.session) {
      // Counter not open - show open form
      renderOpenCounterForm();
    } else {
      // Counter is open - show session details
      renderSessionDetails(sessionResult.session);
    }
  } catch (error) {
    console.error('Error loading counter:', error);
    // If there's an error, assume counter is not open and show open form
    renderOpenCounterForm();
  }
}

function renderOpenCounterForm() {
  const el = document.getElementById('counter-content');
  if (!el) return;
  
  el.innerHTML = `
    <div class="card" style="max-width:500px;margin:0 auto;padding:24px;">
      <div style="text-align:center;margin-bottom:24px;">
        <div style="font-size:48px;margin-bottom:12px;">📋</div>
        <div style="font-size:20px;font-weight:700;">Start New Shift</div>
        <div style="color:var(--text-muted);margin-top:4px;">Record opening cash to begin the day</div>
      </div>
      
      <div class="form-group">
        <label>Opening Cash Amount</label>
        <input type="number" id="opening-cash" class="form-control" placeholder="0.00" min="0" step="0.01" style="font-size:18px;font-weight:700;">
      </div>
      
      <div class="form-group">
        <label>Notes (optional)</label>
        <textarea id="opening-notes" class="form-control" placeholder="Any notes about this shift..." rows="2"></textarea>
      </div>
      
      <button class="btn btn-primary" style="width:100%;padding:12px;font-size:16px;font-weight:700;" onclick="openCounter()">
        🚀 Open Counter
      </button>
      
      <div style="margin-top:24px;padding-top:24px;border-top:1px solid var(--border);">
        <button class="btn btn-secondary" style="width:100%;" onclick="loadSessionHistory()">
          📊 View Session History
        </button>
      </div>
    </div>
  `;
}

async function renderSessionDetails(session) {
  const el = document.getElementById('counter-content');
  if (!el) return;
  
  // Fetch today's expenses
  let todayExpenses = 0;
  try {
    const expenses = await window.api.getExpenses();
    const today = new Date().toISOString().split('T')[0];
    todayExpenses = expenses
      .filter(e => e.date && e.date.startsWith(today))
      .reduce((sum, e) => sum + (e.amount || 0), 0);
  } catch (err) {
    console.error('Error fetching expenses:', err);
  }
  
  const now = new Date();
  const openingTime = new Date(session.opening_time);
  const elapsedHours = Math.floor((now - openingTime) / 3600000);
  const elapsedMinutes = Math.floor((now - openingTime) / 60000) % 60;
  
  const expectedCash = (session.opening_cash || 0) + (session.total_sales || 0) - todayExpenses;
  
  el.innerHTML = `
    <div class="grid-2" style="gap:16px;margin-bottom:16px;">
      <!-- Session Status Card -->
      <div class="card" style="padding:20px;background:linear-gradient(135deg, var(--accent-glow), var(--bg-card));border:2px solid var(--accent);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <div style="font-size:14px;color:var(--text-muted);font-weight:600;">CURRENT SESSION</div>
          <span class="badge badge-green" style="font-size:12px;font-weight:700;">OPEN</span>
        </div>
        
        <div style="font-size:32px;font-weight:800;color:var(--accent);margin-bottom:8px;">
          ${currency(session.total_sales || 0)}
        </div>
        <div style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">Total Sales Today</div>
        
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <div style="font-size:11px;color:var(--text-muted);">Orders</div>
            <div style="font-size:18px;font-weight:700;">${session.total_orders || 0}</div>
          </div>
          <div>
            <div style="font-size:11px;color:var(--text-muted);">Duration</div>
            <div style="font-size:18px;font-weight:700;">${elapsedHours}h ${elapsedMinutes}m</div>
          </div>
        </div>
      </div>
      
      <!-- Cash Summary Card -->
      <div class="card" style="padding:20px;">
        <div style="font-size:14px;color:var(--text-muted);font-weight:600;margin-bottom:16px;">CASH SUMMARY</div>
        
        <div style="margin-bottom:12px;">
          <div style="font-size:11px;color:var(--text-muted);">Opening Cash</div>
          <div style="font-size:18px;font-weight:700;">${currency(session.opening_cash || 0)}</div>
        </div>
        
        <div style="margin-bottom:12px;">
          <div style="font-size:11px;color:var(--text-muted);">Sales (Cash)</div>
          <div style="font-size:18px;font-weight:700;color:var(--green);">+${currency(session.total_sales || 0)}</div>
        </div>
        
        <div style="margin-bottom:12px;">
          <div style="font-size:11px;color:var(--text-muted);">Expenses Today</div>
          <div style="font-size:18px;font-weight:700;color:var(--red);">-${currency(todayExpenses)}</div>
        </div>
        
        <div style="padding-top:12px;border-top:1px solid var(--border);">
          <div style="font-size:11px;color:var(--text-muted);">Expected Cash (After Expenses)</div>
          <div style="font-size:24px;font-weight:800;color:var(--accent);">
            ${currency(expectedCash)}
          </div>
        </div>
      </div>
    </div>
    
    <!-- Session Info -->
    <div class="card" style="padding:20px;margin-bottom:16px;">
      <div style="font-size:14px;color:var(--text-muted);font-weight:600;margin-bottom:12px;">SESSION DETAILS</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;">
        <div>
          <div style="font-size:11px;color:var(--text-muted);">Date</div>
          <div style="font-weight:600;">${session.session_date}</div>
        </div>
        <div>
          <div style="font-size:11px;color:var(--text-muted);">Opened At</div>
          <div style="font-weight:600;">${formatDateTime(session.opening_time)}</div>
        </div>
        <div>
          <div style="font-size:11px;color:var(--text-muted);">Today's Expenses</div>
          <div style="font-weight:700;color:var(--red);">${currency(todayExpenses)}</div>
        </div>
        ${session.notes ? `
        <div style="grid-column:1/-1;">
          <div style="font-size:11px;color:var(--text-muted);">Notes</div>
          <div style="font-weight:600;">${session.notes}</div>
        </div>` : ''}
      </div>
    </div>
    
    <!-- Close Counter Form -->
    <div class="card" style="padding:20px;background:var(--bg-tertiary);border:2px solid var(--border);">
      <div style="font-size:16px;font-weight:700;margin-bottom:16px;">🔴 End Shift / Close Counter</div>
      
      <div class="form-group">
        <label>Count Cash in Drawer</label>
        <input type="number" id="closing-cash" class="form-control" placeholder="0.00" min="0" step="0.01" style="font-size:18px;font-weight:700;">
      </div>
      
      <div class="form-group">
        <label>Closing Notes (optional)</label>
        <textarea id="closing-notes" class="form-control" placeholder="Any discrepancies or notes..." rows="2"></textarea>
      </div>
      
      <div style="display:flex;gap:12px;">
        <button class="btn btn-secondary flex-1" onclick="loadSessionHistory()">📊 History</button>
        <button class="btn btn-primary flex-1" onclick="printFullReport()">🖨️ Print Report</button>
        <button class="btn btn-danger flex-1" onclick="closeCounter()">🔒 Close Counter</button>
      </div>
    </div>
  `;
}

async function openCounter() {
  const openingCash = document.getElementById('opening-cash')?.value;
  const notes = document.getElementById('opening-notes')?.value;
  
  if (openingCash === '' || openingCash === null) {
    toast('Please enter opening cash amount', 'error');
    return;
  }
  
  try {
    const result = await window.api.openCounter({ openingCash: parseFloat(openingCash), notes });
    
    if (result.success) {
      toast('Counter opened successfully!', 'success');
      await refreshCounterContent();
    } else {
      toast(result.message || result.error || 'Failed to open counter', 'error');
    }
  } catch (error) {
    console.error('Error opening counter:', error);
    toast('Error: ' + error.message, 'error');
  }
}

async function closeCounter() {
  const closingCash = document.getElementById('closing-cash')?.value;
  const notes = document.getElementById('closing-notes')?.value;
  
  if (closingCash === '' || closingCash === null) {
    toast('Please enter closing cash amount', 'error');
    return;
  }
  
  if (!confirm('Are you sure you want to close the counter? This will end the current shift.')) {
    return;
  }
  
  try {
    const result = await window.api.closeCounter({ closingCash: parseFloat(closingCash), notes });
    
    if (result.success) {
      const diff = result.difference || 0;
      const diffColor = diff === 0 ? 'var(--green)' : diff > 0 ? 'var(--blue)' : 'var(--red)';
      const diffText = diff === 0 ? 'Perfect Match!' : diff > 0 ? `Over by ${currency(Math.abs(diff))}` : `Short by ${currency(Math.abs(diff))}`;
      
      // Print End of Day slip
      const eodHTML = buildEndOfDaySlip(result, APP.settings);
      await executePrint(eodHTML, {
        onSuccess: () => {
          console.log('End of Day slip printed');
        },
        onError: () => {
          toast('Shift closed — printer error', 'warning');
        }
      });
      
      openModal('Shift Closed', `
        <div style="text-align:center;padding:20px;">
          <div style="font-size:48px;margin-bottom:16px;">✅</div>
          <div style="font-size:24px;font-weight:700;margin-bottom:8px;">Shift Closed Successfully</div>
          
          <div style="background:var(--bg-secondary);border-radius:12px;padding:16px;margin:20px 0;">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
              <span>Expected Cash:</span>
              <span class="font-mono fw-700">${currency(result.expectedCash)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
              <span>Actual Cash:</span>
              <span class="font-mono fw-700">${currency(result.actualCash)}</span>
            </div>
            <div style="padding-top:8px;border-top:1px solid var(--border);margin-top:8px;">
              <div style="display:flex;justify-content:space-between;">
                <span style="font-weight:700;">Difference:</span>
                <span class="font-mono fw-700" style="color:${diffColor};">${diffText}</span>
              </div>
            </div>
          </div>
          
          <button class="btn btn-primary" onclick="closeModal();loadCounter();">Done</button>
        </div>
      `);
    } else {
      toast(result.message || result.error || 'Failed to close counter', 'error');
    }
  } catch (error) {
    console.error('Error closing counter:', error);
    toast('Error: ' + error.message, 'error');
  }
}

async function printFullReport() {
  try {
    const sessionResult = await window.api.getCurrentSession();
    if (!sessionResult.success || !sessionResult.session) {
      toast('No active session to print report', 'error');
      return;
    }
    
    const session = sessionResult.session;
    const today = new Date().toISOString().split('T')[0];
    
    // Get all orders for today
    const allOrders = await window.api.getOrders({});
    const todayOrders = allOrders.filter(o => o.created_at && o.created_at.startsWith(today));
    
    // Get all expenses for today
    const expenses = await window.api.getExpenses();
    const todayExpenses = expenses.filter(e => e.date && e.date.startsWith(today));
    
    // Generate comprehensive report HTML
    const reportHTML = `
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; font-size: 12px; margin: 0; padding: 20px; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .header h1 { margin: 0; font-size: 24px; }
          .header p { margin: 5px 0; color: #666; }
          .section { margin-bottom: 20px; }
          .section-title { font-size: 16px; font-weight: bold; margin-bottom: 10px; border-bottom: 1px solid #ccc; padding-bottom: 5px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #f5f5f5; font-weight: bold; }
          .total-row { font-weight: bold; background-color: #f9f9f9; }
          .summary { display: flex; justify-content: space-between; margin-bottom: 10px; }
          .summary-item { text-align: center; }
          .summary-item .label { font-size: 11px; color: #666; }
          .summary-item .value { font-size: 18px; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${APP.settings.restaurant_name || 'RESTAURANT'}</h1>
          <p>${APP.settings.address || ''}</p>
          <p>${APP.settings.phone || ''}</p>
          <p><strong>COMPREHENSIVE DAILY REPORT</strong></p>
          <p>Date: ${today}</p>
        </div>
        
        <div class="section">
          <div class="section-title">SESSION SUMMARY</div>
          <div class="summary">
            <div class="summary-item">
              <div class="label">Opening Cash</div>
              <div class="value">${currency(session.opening_cash || 0)}</div>
            </div>
            <div class="summary-item">
              <div class="label">Total Sales</div>
              <div class="value">${currency(session.total_sales || 0)}</div>
            </div>
            <div class="summary-item">
              <div class="label">Total Orders</div>
              <div class="value">${session.total_orders || 0}</div>
            </div>
          </div>
          <p><strong>Session Opened:</strong> ${formatDateTime(session.opening_time)}</p>
          ${session.notes ? `<p><strong>Notes:</strong> ${session.notes}</p>` : ''}
        </div>
        
        <div class="section">
          <div class="section-title">ORDERS (${todayOrders.length})</div>
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Type</th>
                <th>Table</th>
                <th>Items</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${todayOrders.map(o => `
                <tr>
                  <td>${o.order_number}</td>
                  <td>${orderTypeLabel(o.order_type)}</td>
                  <td>${o.table_name || '-'}</td>
                  <td>${(o.items || []).length} items</td>
                  <td>${currency(o.total)}</td>
                  <td>${o.payment_method || '-'}</td>
                  <td>${o.payment_status}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td colspan="4"><strong>TOTAL</strong></td>
                <td><strong>${currency(todayOrders.reduce((sum, o) => sum + (o.total || 0), 0))}</strong></td>
                <td colspan="2"></td>
              </tr>
            </tfoot>
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">EXPENSES (${todayExpenses.length})</div>
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              ${todayExpenses.map(e => `
                <tr>
                  <td>${e.description || '-'}</td>
                  <td>${e.category || '-'}</td>
                  <td>${currency(e.amount)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td colspan="2"><strong>TOTAL EXPENSES</strong></td>
                <td><strong>${currency(todayExpenses.reduce((sum, e) => sum + (e.amount || 0), 0))}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">NET SUMMARY</div>
          <div class="summary">
            <div class="summary-item">
              <div class="label">Gross Sales</div>
              <div class="value">${currency(todayOrders.reduce((sum, o) => sum + (o.total || 0), 0))}</div>
            </div>
            <div class="summary-item">
              <div class="label">Total Expenses</div>
              <div class="value" style="color: red;">-${currency(todayExpenses.reduce((sum, e) => sum + (e.amount || 0), 0))}</div>
            </div>
            <div class="summary-item">
              <div class="label">Net Revenue</div>
              <div class="value" style="color: green;">${currency(todayOrders.reduce((sum, o) => sum + (o.total || 0), 0) - todayExpenses.reduce((sum, e) => sum + (e.amount || 0), 0))}</div>
            </div>
          </div>
        </div>
        
        <div class="section" style="text-align: center; margin-top: 30px; font-size: 10px; color: #666;">
          <p>Report generated on ${new Date().toLocaleString()}</p>
          <p>${APP.settings.restaurant_name || 'RESTAURANT'} - POS System</p>
        </div>
      </body>
      </html>
    `;
    
    await executePrint(reportHTML, {
      onSuccess: () => toast('Report printed successfully', 'success'),
      onError: () => toast('Print failed', 'error')
    });
  } catch (error) {
    console.error('Error printing report:', error);
    toast('Error: ' + error.message, 'error');
  }
}

async function loadSessionHistory() {
  try {
    const result = await window.api.getSessionHistory(30);
    
    if (!result.success || !result.sessions || result.sessions.length === 0) {
      openModal('Session History', `
        <div class="empty-state">
          <div class="empty-state-icon">📊</div>
          <div class="empty-state-title">No Session History</div>
          <div class="empty-state-desc">No counter sessions found in the last 30 days.</div>
        </div>
      `);
      return;
    }
    
    const sessionRows = result.sessions.map(s => {
      const duration = s.closing_time 
        ? Math.floor((new Date(s.closing_time) - new Date(s.opening_time)) / 3600000)
        : 'Open';
      
      const expectedCash = (s.opening_cash || 0) + (s.total_sales || 0);
      const difference = (s.closing_cash || 0) - expectedCash;
      const diffColor = difference === 0 ? 'var(--green)' : difference > 0 ? 'var(--blue)' : 'var(--red)';
      
      return `
        <tr>
          <td style="font-weight:600;">${s.session_date}</td>
          <td>${formatDateTime(s.opening_time)}</td>
          <td>${s.closing_time ? formatDateTime(s.closing_time) : '<span class="badge badge-green">Open</span>'}</td>
          <td class="font-mono">${currency(s.opening_cash || 0)}</td>
          <td class="font-mono">${currency(s.total_sales || 0)}</td>
          <td class="font-mono">${currency(s.closing_cash || 0)}</td>
          <td class="font-mono fw-700" style="color:${diffColor};">${difference === 0 ? '—' : (difference > 0 ? '+' : '') + currency(difference)}</td>
          <td class="font-mono">${s.total_orders || 0}</td>
        </tr>
      `;
    }).join('');
    
    openModal('Session History (Last 30 Days)', `
      <div class="table-wrap" style="max-height:400px;overflow-y:auto;">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Opened</th>
              <th>Closed</th>
              <th>Opening</th>
              <th>Sales</th>
              <th>Closing</th>
              <th>Difference</th>
              <th>Orders</th>
            </tr>
          </thead>
          <tbody>
            ${sessionRows}
          </tbody>
        </table>
      </div>
      <div style="margin-top:16px;text-align:right;">
        <button class="btn btn-secondary" onclick="closeModal()">Close</button>
      </div>
    `, 'modal-lg');
  } catch (error) {
    console.error('Error loading session history:', error);
    toast('Error loading history: ' + error.message, 'error');
  }
}
