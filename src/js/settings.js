async function loadSettings() {
  const el = document.getElementById('page-settings');
  el.innerHTML = `<div class="page-loading"><div class="loading-spinner"></div><span>Loading settings...</span></div>`;

  const s = await window.api.getSettings();

  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">⚙️ Settings</div>
        <div class="page-subtitle">Configure your restaurant and system preferences</div>
      </div>
      <button class="btn btn-primary" onclick="saveSettingsForm()">💾 Save Settings</button>
    </div>

    <div class="grid-2" style="gap:16px;align-items:start;">
      <!-- Restaurant Info -->
      <div class="card">
        <div class="card-title"><span class="card-title-icon">🏪</span>Restaurant Information</div>
        <div class="form-group">
          <label>Restaurant Name</label>
          <input class="form-control" id="set-name" value="${s.restaurant_name || ''}" placeholder="e.g. MAXRO Pizza">
        </div>
        <div class="form-group mt-12">
          <label>Address</label>
          <input class="form-control" id="set-address" value="${s.restaurant_address || ''}" placeholder="Full address">
        </div>
        <div class="form-group mt-12">
          <label>Phone Number</label>
          <input class="form-control" id="set-phone" value="${s.restaurant_phone || ''}" placeholder="+92 300 0000000">
        </div>
        <div class="form-group mt-12">
          <label>Receipt Footer Message</label>
          <textarea class="form-control" id="set-footer" rows="2" placeholder="Thank you for dining with us!">${s.receipt_footer || ''}</textarea>
          <span class="form-hint">Printed at the bottom of every receipt</span>
        </div>
      </div>

      <!-- Financial Settings -->
      <div class="card">
        <div class="card-title"><span class="card-title-icon">💰</span>Financial Settings</div>
        <div class="form-group">
          <label>Currency Symbol</label>
          <input class="form-control" id="set-currency" value="${s.currency || 'Rs.'}" placeholder="Rs.">
          <span class="form-hint">Shown before all prices</span>
        </div>
        <div class="form-group mt-12">
          <label>Tax Rate (%)</label>
          <input class="form-control" type="number" id="set-tax" value="${s.tax_rate || 0}" min="0" max="100" step="0.1">
          <span class="form-hint">Set to 0 to disable tax</span>
        </div>
        <div class="form-group mt-12">
          <label>Tax Label</label>
          <input class="form-control" id="set-tax-desc" value="${s.tax_description || 'GST'}" placeholder="GST, Sales Tax, VAT...">
          <span class="form-hint">Label displayed on receipts</span>
        </div>

        <div class="divider"></div>
        <div class="card-title mt-12"><span class="card-title-icon">🖨️</span>Print Settings</div>
        <div class="setting-row" style="border:none;padding:0;">
          <div>
            <div class="setting-label">Print Logo on Receipt</div>
            <div class="setting-desc">Shows restaurant name prominently</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="set-print-logo" ${s.print_logo != false ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="setting-row mt-12" style="border:none;padding:0;">
          <div>
            <div class="setting-label">Auto-Print on Order Save</div>
            <div class="setting-desc">Automatically prints KOT when order is saved</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="set-auto-print" ${s.auto_print_kot ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>

    <!-- Backup & Restore -->
    <div class="card mt-16">
      <div class="card-title"><span class="card-title-icon">💾</span>Database Backup &amp; Restore</div>
      <p style="color:var(--text-secondary);font-size:13px;margin-bottom:16px;line-height:1.6;">
        Keep regular backups of your data. Restore from a backup if something goes wrong.
        <strong style="color:var(--red);">Restoring will overwrite all current data.</strong>
      </p>
      <div class="flex-row" style="gap:10px;flex-wrap:wrap;">
        <button class="btn btn-success" onclick="doBackup()">⬆️ Backup Database</button>
        <button class="btn btn-danger" onclick="doRestore()">⬇️ Restore from Backup</button>
      </div>
    </div>

    <!-- Table Management -->
    <div class="card mt-16">
      <div class="flex-between mb-16">
        <div class="card-title" style="margin:0;"><span class="card-title-icon">🪑</span>Table Management</div>
        <button class="btn btn-primary btn-sm" onclick="addTable()">+ Add Table</button>
      </div>
      <div id="tables-grid-settings" class="tables-grid"></div>
    </div>

    <!-- Day Close History -->
    <div class="card mt-16">
      <div class="flex-between mb-16">
        <div class="card-title" style="margin:0;"><span class="card-title-icon">🔐</span>Day Close History</div>
        <button class="btn btn-danger btn-sm" onclick="openDayCloseModal()">🔐 End of Day Now</button>
      </div>
      <div id="day-close-history">
        <div class="page-loading" style="height:80px;"><div class="loading-spinner"></div></div>
      </div>
    </div>
  `;

  loadTablesSettings();
  loadDayCloseHistory();
}

async function saveSettingsForm() {
  const data = {
    restaurant_name: document.getElementById('set-name').value.trim(),
    restaurant_address: document.getElementById('set-address').value.trim(),
    restaurant_phone: document.getElementById('set-phone').value.trim(),
    receipt_footer: document.getElementById('set-footer').value.trim(),
    currency: document.getElementById('set-currency').value.trim(),
    tax_rate: parseFloat(document.getElementById('set-tax').value || 0),
    tax_description: document.getElementById('set-tax-desc').value.trim(),
    print_logo: document.getElementById('set-print-logo')?.checked,
    auto_print_kot: document.getElementById('set-auto-print')?.checked,
  };

  await window.api.saveSettings(data);
  APP.settings = { ...APP.settings, ...data };

  // Update title bar
  const appTitleEl = document.getElementById('app-title');
  if (appTitleEl && data.restaurant_name) {
    appTitleEl.innerHTML = data.restaurant_name.toUpperCase().replace('&', '<span>&amp;</span>');
  }

  toast('Settings saved successfully', 'success');
}

async function doBackup() {
  const btn = (typeof event !== 'undefined') ? event.target : null;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Saving...'; }
  try {
    const res = await window.api.backupDb();
    if (res.success) toast('Backup saved successfully', 'success');
    else toast('Backup cancelled or failed', 'info');
  } catch (err) {
    toast('Backup failed: ' + (err.message || err), 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⬆️ Backup Database'; }
  }
}

async function doRestore() {
  if (!confirm('⚠️ Restore database?\n\nThis will OVERWRITE all current data with the backup file. This cannot be undone.\n\nContinue?')) return;
  const res = await window.api.restoreDb();
  if (res.success) {
    toast('Database restored! Please restart the application.', 'success');
  } else {
    toast('Restore cancelled', 'info');
  }
}

async function loadTablesSettings() {
  const tables = await window.api.getTables();
  const el = document.getElementById('tables-grid-settings');
  if (!el) return;

  if (tables.length === 0) {
    el.innerHTML = `
      <div class="empty-state" style="padding:20px 0;">
        <div class="empty-state-icon" style="font-size:32px;">🪑</div>
        <div class="empty-state-desc">No tables added yet. Add tables for dine-in orders.</div>
        <button class="btn btn-primary btn-sm mt-8" onclick="addTable()">+ Add First Table</button>
      </div>`;
    return;
  }

  el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;">
    ${tables.map(t => `
      <div style="background:var(--bg-secondary);border:2px solid var(--border);border-radius:var(--radius);padding:16px;text-align:center;transition:all 0.2s;" onmouseenter="this.style.borderColor='var(--accent)'" onmouseleave="this.style.borderColor='var(--border)'">
        <div style="font-size:28px;margin-bottom:8px;">🪑</div>
        <div style="font-weight:700;font-size:14px;">${t.name}</div>
        <div style="font-size:11px;color:var(--text-muted);margin-bottom:10px;">${t.capacity || 4} seats</div>
        <div class="flex-row" style="gap:6px;justify-content:center;">
          <button class="btn btn-secondary btn-sm" onclick="editTableModal(${t.id}, '${t.name.replace(/'/g,"\\'")}', ${t.capacity || 4})" style="padding:4px 8px;font-size:11px;">✏️</button>
          <button class="btn btn-danger btn-sm" onclick="deleteTableItem(${t.id})" style="padding:4px 8px;font-size:11px;">🗑️</button>
        </div>
      </div>`).join('')}
  </div>`;
}

function addTable() { editTableModal(null, '', 4); }

function editTableModal(id, name, capacity) {
  openModal(id ? 'Edit Table' : 'Add Table', `
    <div class="form-group">
      <label>Table Name *</label>
      <input class="form-control" id="tbl-name" value="${name || ''}" placeholder="e.g. Table 1, VIP Room">
    </div>
    <div class="form-group mt-12">
      <label>Seating Capacity</label>
      <input class="form-control" type="number" id="tbl-cap" value="${capacity || 4}" min="1" max="50">
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveTable(${id || 'null'})">💾 Save Table</button>
    </div>
  `);
}

async function saveTable(id) {
  const data = {
    id: id || null,
    name: document.getElementById('tbl-name').value.trim(),
    capacity: parseInt(document.getElementById('tbl-cap').value || 4),
  };
  if (!data.name) { toast('Table name is required', 'error'); return; }
  await window.api.saveTable(data);
  closeModal();
  toast('Table saved', 'success');
  loadTablesSettings();
}

async function deleteTableItem(id) {
  if (!confirm('Delete this table? Any existing orders will not be affected.')) return;
  await window.api.deleteTable(id);
  toast('Table deleted', 'success');
  loadTablesSettings();
}
