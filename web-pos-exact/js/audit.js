// ===== AUDIT LOG SYSTEM =====
// Tracks critical cashier actions for accountability and enterprise compliance

const AUDIT_STORAGE_KEY = 'maxro_audit_logs';
const MAX_AUDIT_LOGS = 1000; // Keep last 1000 entries

/**
 * Log an audit event
 * @param {string} action - Action type (e.g. 'payment_complete', 'order_void', 'discount_applied')
 * @param {object} details - Additional details to log
 */
window.logAudit = function(action, details = {}) {
  try {
    const logs = getAuditLogs();
    const entry = {
      id: Date.now() + Math.random().toString(36).substr(2, 5),
      timestamp: new Date().toISOString(),
      action,
      user: window.APP?.user?.name || 'Unknown',
      role: window.APP?.user?.role || 'unknown',
      details
    };
    logs.unshift(entry); // newest first
    // Trim to max size
    if (logs.length > MAX_AUDIT_LOGS) logs.length = MAX_AUDIT_LOGS;
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(logs));
  } catch (err) {
    console.warn('Audit log error:', err);
  }
};

function getAuditLogs() {
  try {
    return JSON.parse(localStorage.getItem(AUDIT_STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

// Audit action labels and icons
const AUDIT_ACTION_META = {
  'login': { label: 'User Login', icon: '🔑', color: 'var(--blue)' },
  'logout': { label: 'User Logout', icon: '🚪', color: 'var(--text-muted)' },
  'payment_complete': { label: 'Payment Completed', icon: '✅', color: 'var(--green)' },
  'order_void': { label: 'Order Voided', icon: '🗑️', color: 'var(--red)' },
  'order_created': { label: 'Order Created', icon: '📋', color: 'var(--accent)' },
  'discount_applied': { label: 'Discount Applied', icon: '🏷️', color: 'var(--yellow)' },
  'item_removed': { label: 'Item Removed from Order', icon: '❌', color: 'var(--red)' },
  'refund': { label: 'Refund Issued', icon: '💸', color: 'var(--red)' },
  'day_close': { label: 'Day Close / Z-Report', icon: '🔐', color: 'var(--purple)' },
  'settings_changed': { label: 'Settings Changed', icon: '⚙️', color: 'var(--text-secondary)' },
  'kot_print': { label: 'KOT Printed', icon: '🖨️', color: 'var(--text-secondary)' },
  'receipt_print': { label: 'Receipt Printed', icon: '🧾', color: 'var(--text-secondary)' },
};

function getActionMeta(action) {
  return AUDIT_ACTION_META[action] || { label: action, icon: '📝', color: 'var(--text-secondary)' };
}

window.loadAuditLogs = async function loadAuditLogs() {
  const el = document.getElementById('page-audit');
  if (!el) return;

  const logs = getAuditLogs();

  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">🔍 Audit Log</div>
        <div class="page-subtitle">Track all critical cashier and management actions for compliance and accountability</div>
      </div>
      <div class="page-header-actions">
        <input class="form-control" type="text" id="audit-search" placeholder="🔍 Search actions, users..." oninput="filterAuditLogs()" style="width:240px;">
        <select class="form-control" id="audit-filter-action" onchange="filterAuditLogs()" style="width:180px;">
          <option value="">All Actions</option>
          ${Object.entries(AUDIT_ACTION_META).map(([k,v]) => `<option value="${k}">${v.icon} ${v.label}</option>`).join('')}
        </select>
        <button class="btn btn-secondary btn-sm" onclick="exportAuditCSV()">📥 Export CSV</button>
        <button class="btn btn-danger btn-sm" onclick="clearAuditLogs()">🗑️ Clear Logs</button>
      </div>
    </div>

    <div id="audit-log-container">
      ${renderAuditTable(logs)}
    </div>
  `;
}

function renderAuditTable(logs) {
  if (!logs || logs.length === 0) {
    return `
      <div class="empty-state">
        <div class="empty-state-icon">🔍</div>
        <div class="empty-state-title">No Audit Logs</div>
        <div class="empty-state-desc">Actions will appear here as cashiers and managers perform operations.</div>
      </div>`;
  }

  return `
    <div class="card">
      <div class="flex-between mb-12">
        <div class="card-title" style="margin:0;"><span class="card-title-icon">📋</span>Activity Log (${logs.length} entries)</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>User</th>
              <th>Role</th>
              <th>Action</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            ${logs.map(log => {
              const meta = getActionMeta(log.action);
              const time = new Date(log.timestamp);
              const detailsStr = Object.entries(log.details || {})
                .map(([k, v]) => `<span style="color:var(--text-muted);font-size:11px;">${k}:</span> <span style="font-weight:600;font-size:11px;">${v}</span>`)
                .join(' &nbsp;|&nbsp; ');
              return `
                <tr>
                  <td style="white-space:nowrap;font-size:12px;color:var(--text-muted);">
                    <div style="font-weight:600;color:var(--text-secondary);">${time.toLocaleDateString('en-GB')}</div>
                    <div style="font-family:var(--font-mono);">${time.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</div>
                  </td>
                  <td style="font-weight:700;">${log.user}</td>
                  <td><span class="badge badge-gray" style="text-transform:uppercase;font-size:10px;">${log.role}</span></td>
                  <td>
                    <span style="display:inline-flex;align-items:center;gap:6px;">
                      <span>${meta.icon}</span>
                      <span style="font-weight:700;color:${meta.color};font-size:13px;">${meta.label}</span>
                    </span>
                  </td>
                  <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    ${detailsStr || '<span style="color:var(--text-muted);font-size:12px;">—</span>'}
                  </td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

window.filterAuditLogs = function() {
  const query = document.getElementById('audit-search')?.value.toLowerCase() || '';
  const actionFilter = document.getElementById('audit-filter-action')?.value || '';
  let logs = getAuditLogs();

  if (actionFilter) logs = logs.filter(l => l.action === actionFilter);
  if (query) {
    logs = logs.filter(l =>
      l.user?.toLowerCase().includes(query) ||
      l.action?.toLowerCase().includes(query) ||
      JSON.stringify(l.details || {}).toLowerCase().includes(query)
    );
  }

  const container = document.getElementById('audit-log-container');
  if (container) container.innerHTML = renderAuditTable(logs);
};

window.clearAuditLogs = function() {
  if (!confirm('Are you sure you want to clear all audit logs? This cannot be undone.')) return;
  localStorage.removeItem(AUDIT_STORAGE_KEY);
  loadAuditLogs();
  toast('Audit logs cleared', 'info');
};

window.exportAuditCSV = function() {
  const logs = getAuditLogs();
  if (!logs.length) { toast('No logs to export', 'warning'); return; }

  const rows = [
    ['Timestamp', 'User', 'Role', 'Action', 'Details'],
    ...logs.map(l => [
      l.timestamp,
      l.user,
      l.role,
      l.action,
      JSON.stringify(l.details || {})
    ])
  ];

  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit_log_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Audit log exported as CSV', 'success');
};
