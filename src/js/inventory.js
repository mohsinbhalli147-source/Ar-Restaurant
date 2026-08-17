async function loadInventory() {
  const el = document.getElementById('page-inventory');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">📦 Inventory</div>
        <div class="page-subtitle">Track raw materials and stock levels</div>
      </div>
      <button class="btn btn-primary" onclick="editInventoryItem(null)">+ Add Item</button>
    </div>
    <div class="page-loading">
      <div class="loading-spinner"></div>
      <span>Loading inventory...</span>
    </div>
  `;
  await refreshInventory();
}

async function refreshInventory() {
  const items = await window.api.getInventory();
  const el = document.getElementById('page-inventory');
  if (!el) return;

  const lowCount   = items.filter(i => i.quantity <= i.min_quantity && i.quantity > 0).length;
  const outCount   = items.filter(i => i.quantity === 0).length;
  const okCount    = items.length - lowCount - outCount;

  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">📦 Inventory</div>
        <div class="page-subtitle">Track raw materials and stock levels</div>
      </div>
      <button class="btn btn-primary" onclick="editInventoryItem(null)">+ Add Item</button>
    </div>

    <!-- Stats -->
    <div class="stats-grid" style="margin-bottom:24px;">
      <div class="stat-card blue">
        <span class="stat-icon">📦</span>
        <span class="stat-label">Total Items</span>
        <span class="stat-value">${items.length}</span>
        <span class="stat-sub">In system</span>
      </div>
      <div class="stat-card green">
        <span class="stat-icon">✅</span>
        <span class="stat-label">In Stock</span>
        <span class="stat-value">${okCount}</span>
        <span class="stat-sub">Adequate levels</span>
      </div>
      <div class="stat-card yellow">
        <span class="stat-icon">⚠️</span>
        <span class="stat-label">Low Stock</span>
        <span class="stat-value">${lowCount}</span>
        <span class="stat-sub">Below minimum</span>
      </div>
      <div class="stat-card ${outCount > 0 ? 'accent' : 'green'}">
        <span class="stat-icon">🚫</span>
        <span class="stat-label">Out of Stock</span>
        <span class="stat-value" style="color:${outCount > 0 ? 'var(--red)' : 'var(--green)'};">${outCount}</span>
        <span class="stat-sub">Empty</span>
      </div>
    </div>

    <!-- Filter + Search -->
    <div class="card" style="margin-bottom:16px;padding:14px 20px;">
      <div class="flex-between" style="gap:12px;">
        <div class="filter-bar" style="flex:1;">
          <button class="filter-btn active" onclick="filterInventory('all', this)">All <span class="filter-count">${items.length}</span></button>
          <button class="filter-btn" onclick="filterInventory('low', this)">Low Stock <span class="filter-count">${lowCount + outCount}</span></button>
          <button class="filter-btn" onclick="filterInventory('ok', this)">In Stock <span class="filter-count">${okCount}</span></button>
        </div>
        <div class="search-bar" style="width:240px;">
          <span class="search-icon">🔍</span>
          <input type="text" id="inv-search" placeholder="Search items..." oninput="searchInventory(this.value)">
        </div>
      </div>
    </div>

    <!-- Table -->
    <div class="card">
      ${items.length === 0
        ? `<div class="empty-state">
            <div class="empty-state-icon">📦</div>
            <div class="empty-state-title">No Inventory Items</div>
            <div class="empty-state-desc">Start tracking your raw materials and ingredients.</div>
            <button class="btn btn-primary" onclick="editInventoryItem(null)">+ Add First Item</button>
          </div>`
        : `<div class="table-wrap" id="inv-table-wrap">
            <table id="inv-table">
              <thead>
                <tr>
                  <th>Item Name</th>
                  <th>Unit</th>
                  <th>In Stock</th>
                  <th>Min Level</th>
                  <th>Stock Level</th>
                  <th>Status</th>
                  <th>Cost/Unit</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="inv-tbody">
                ${items.map(i => renderInventoryRow(i)).join('')}
              </tbody>
            </table>
          </div>`
      }
    </div>
  `;

  window._inventoryItems = items;
}

function renderInventoryRow(i) {
  const isOut = i.quantity === 0;
  const isLow = !isOut && i.quantity <= i.min_quantity;
  const isOk  = !isOut && !isLow;
  const pct   = i.min_quantity > 0 ? Math.min(100, Math.round((i.quantity / (i.min_quantity * 2)) * 100)) : 100;
  const statusBadge = isOut
    ? '<span class="status-badge cancelled">Out of Stock</span>'
    : isLow
      ? '<span class="status-badge pending">⚠️ Low</span>'
      : '<span class="status-badge paid">✅ OK</span>';

  return `<tr data-stock="${isOk ? 'ok' : 'low'}" data-name="${i.name.toLowerCase()}">
    <td><span style="font-weight:700;">${i.name}</span></td>
    <td><span class="badge badge-gray">${i.unit}</span></td>
    <td class="font-mono" style="font-weight:700;color:${isOut ? 'var(--red)' : isLow ? 'var(--yellow)' : 'var(--text-primary)'};">${i.quantity}</td>
    <td class="font-mono" style="color:var(--text-muted);">${i.min_quantity}</td>
    <td style="min-width:100px;">
      <div class="stock-level-bar">
        <div class="stock-level-fill ${isOut ? 'out' : isLow ? 'low' : 'ok'}" style="width:${pct}%;"></div>
      </div>
      <span style="font-size:10px;color:var(--text-muted);">${pct}%</span>
    </td>
    <td>${statusBadge}</td>
    <td class="font-mono">${currency(i.cost_per_unit)}</td>
    <td>
      <div class="flex-row" style="gap:6px;">
        <button class="btn btn-success btn-sm" onclick="addStockModal(${i.id}, '${i.name.replace(/'/g,"\\'")}', '${i.unit}')">+ Stock</button>
        <button class="btn btn-secondary btn-sm" onclick="editInventoryItem(${i.id})">✏️</button>
        <button class="btn btn-danger btn-sm" onclick="deleteInventoryItem(${i.id})">🗑️</button>
      </div>
    </td>
  </tr>`;
}

function filterInventory(type, btn) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');

  const rows = document.querySelectorAll('#inv-tbody tr');
  rows.forEach(row => {
    const stock = row.dataset.stock;
    if (type === 'all') {
      row.style.display = '';
    } else if (type === 'low') {
      row.style.display = stock === 'low' ? '' : 'none';
    } else if (type === 'ok') {
      row.style.display = stock === 'ok' ? '' : 'none';
    }
  });
}

function searchInventory(query) {
  const q = query.toLowerCase();
  const rows = document.querySelectorAll('#inv-tbody tr');
  rows.forEach(row => {
    row.style.display = row.dataset.name.includes(q) ? '' : 'none';
  });
}

async function editInventoryItem(id) {
  const items = await window.api.getInventory();
  const item = id ? items.find(i => i.id === id) : null;

  openModal(item ? 'Edit Inventory Item' : 'Add Inventory Item', `
    <div class="form-group">
      <label>Item Name *</label>
      <input class="form-control" id="inv-name" value="${item?.name || ''}" placeholder="e.g. Tomatoes">
    </div>
    <div class="form-row mt-12">
      <div class="form-group">
        <label>Unit</label>
        <select class="form-control" id="inv-unit">
          ${['pcs','kg','g','litre','ml','box','bottle','pack'].map(u =>
            `<option value="${u}" ${item?.unit === u ? 'selected' : ''}>${u}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Current Stock</label>
        <input class="form-control" type="number" id="inv-qty" value="${item?.quantity || 0}" min="0" step="0.01">
      </div>
    </div>
    <div class="form-row mt-12">
      <div class="form-group">
        <label>Min Alert Level</label>
        <input class="form-control" type="number" id="inv-min" value="${item?.min_quantity || 10}" min="0" step="0.01">
        <span class="form-hint">Alerts when stock falls below this</span>
      </div>
      <div class="form-group">
        <label>Cost Per Unit</label>
        <input class="form-control" type="number" id="inv-cost" value="${item?.cost_per_unit || 0}" min="0" step="0.01">
      </div>
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveInventoryItem(${id || 'null'})">💾 Save Item</button>
    </div>
  `);
}

async function saveInventoryItem(id) {
  const data = {
    id: id || null,
    name: document.getElementById('inv-name').value.trim(),
    unit: document.getElementById('inv-unit').value,
    quantity: parseFloat(document.getElementById('inv-qty').value || 0),
    min_quantity: parseFloat(document.getElementById('inv-min').value || 0),
    cost_per_unit: parseFloat(document.getElementById('inv-cost').value || 0),
  };
  if (!data.name) { toast('Item name is required', 'error'); return; }

  await window.api.saveInventory(data);
  closeModal();
  toast('Inventory item saved', 'success');
  refreshInventory();
}

async function deleteInventoryItem(id) {
  if (!confirm('Delete this inventory item?')) return;
  await window.api.deleteInventory(id);
  toast('Item deleted', 'success');
  refreshInventory();
}

function addStockModal(id, name, unit) {
  openModal(`Add Stock — ${name}`, `
    <div style="background:var(--accent-glow);border:1px solid var(--accent);border-radius:var(--radius-sm);padding:12px;margin-bottom:16px;text-align:center;">
      <div style="font-size:13px;color:var(--text-muted);">Adding stock for</div>
      <div style="font-size:18px;font-weight:800;color:var(--accent);">${name}</div>
    </div>
    <div class="form-group">
      <label>Quantity to Add (${unit})</label>
      <input class="form-control" type="number" id="add-stock-qty" value="" placeholder="0" min="0.01" step="0.01" autofocus>
    </div>
    <div class="form-group mt-12">
      <label>Notes (optional)</label>
      <input class="form-control" id="add-stock-notes" placeholder="e.g. Morning delivery, Supplier ABC">
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-success" onclick="confirmAddStock(${id})">✅ Add Stock</button>
    </div>
  `);
}

async function confirmAddStock(id) {
  const qty = parseFloat(document.getElementById('add-stock-qty').value);
  const notes = document.getElementById('add-stock-notes').value;
  if (!qty || qty <= 0) { toast('Please enter a valid quantity', 'error'); return; }

  await window.api.addStock({ id, quantity: qty, notes });
  closeModal();
  toast('Stock added successfully', 'success');
  refreshInventory();
}
