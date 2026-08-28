// Inventory Management
async function initInventory() {
  try {
    const container = document.getElementById('page-inventory');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Inventory Management</div>
        <div class="page-subtitle">Track raw materials and stock levels</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="flex-row">
            <select class="form-control" id="inventory-filter" onchange="filterInventory()" style="width: 150px;">
              <option value="all">All Items</option>
              <option value="low">Low Stock</option>
              <option value="ok">In Stock</option>
              <option value="out">Out of Stock</option>
            </select>
            <input type="text" class="form-control" id="inventory-search" placeholder="Search items..." 
                   oninput="searchInventory(this.value)" style="width: 200px;">
          </div>
          <button class="btn btn-primary" onclick="addInventoryItem()">+ Add Item</button>
        </div>

        <div id="inventory-stats" class="stats-grid" style="margin-bottom: 20px;">
          <div class="stat-card">
            <div class="icon">📦</div>
            <div class="label">Total Items</div>
            <div class="value" id="inv-total">0</div>
          </div>
          <div class="stat-card">
            <div class="icon">✅</div>
            <div class="label">In Stock</div>
            <div class="value" id="inv-ok">0</div>
          </div>
          <div class="stat-card">
            <div class="icon">⚠️</div>
            <div class="label">Low Stock</div>
            <div class="value" id="inv-low">0</div>
          </div>
          <div class="stat-card">
            <div class="icon">🚫</div>
            <div class="label">Out of Stock</div>
            <div class="value" id="inv-out">0</div>
          </div>
        </div>

        <div id="inventory-list">
          <div class="loading">Loading inventory...</div>
        </div>
      </div>
    `;

    await filterInventory();
  } catch (error) {
    console.error('Error initializing inventory:', error);
  }
}

let allInventory = [];

async function filterInventory() {
  const filter = document.getElementById('inventory-filter')?.value || 'all';

  try {
    const snapshot = await get(ref(db, 'inventory'));
    const data = snapshot.val();
    
    allInventory = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })) : [];
    
    // Update stats
    const lowCount = allInventory.filter(i => i.quantity <= i.min_quantity && i.quantity > 0).length;
    const outCount = allInventory.filter(i => i.quantity === 0).length;
    const okCount = allInventory.length - lowCount - outCount;
    
    document.getElementById('inv-total').textContent = allInventory.length;
    document.getElementById('inv-ok').textContent = okCount;
    document.getElementById('inv-low').textContent = lowCount;
    document.getElementById('inv-out').textContent = outCount;

    // Apply filter
    let filtered = allInventory;
    if (filter === 'low') {
      filtered = allInventory.filter(i => i.quantity <= i.min_quantity && i.quantity > 0);
    } else if (filter === 'ok') {
      filtered = allInventory.filter(i => i.quantity > i.min_quantity);
    } else if (filter === 'out') {
      filtered = allInventory.filter(i => i.quantity === 0);
    }

    renderInventory(filtered);
  } catch (error) {
    console.error('Error filtering inventory:', error);
    document.getElementById('inventory-list').innerHTML = `<div class="error">Error loading inventory: ${error.message}</div>`;
  }
}

function renderInventory(items) {
  const container = document.getElementById('inventory-list');
  if (!container) return;

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📦</div>
        <div class="empty-state-title">No inventory items found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Item Name</th>
          <th>Unit</th>
          <th>In Stock</th>
          <th>Min Level</th>
          <th>Status</th>
          <th>Cost/Unit</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td><strong>${item.name}</strong></td>
            <td>${item.unit || 'pcs'}</td>
            <td><span class="badge ${getStockBadge(item)}">${item.quantity}</span></td>
            <td>${item.min_quantity || 0}</td>
            <td><span class="badge ${getStockBadge(item)}">${getStockStatus(item)}</span></td>
            <td>Rs. ${parseFloat(item.cost_per_unit || 0).toFixed(2)}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="editInventoryItem('${item.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteInventoryItem('${item.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function getStockBadge(item) {
  if (item.quantity === 0) return 'badge-red';
  if (item.quantity <= item.min_quantity) return 'badge-yellow';
  return 'badge-green';
}

function getStockStatus(item) {
  if (item.quantity === 0) return 'Out of Stock';
  if (item.quantity <= item.min_quantity) return 'Low Stock';
  return 'In Stock';
}

window.searchInventory = function(query) {
  const searchLower = query.toLowerCase();
  let filtered = allInventory.filter(item => 
    item.name?.toLowerCase().includes(searchLower)
  );
  renderInventory(filtered);
};

window.addInventoryItem = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
      <h2 style="margin-bottom: 16px;">Add Inventory Item</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Item Name</label>
        <input type="text" class="form-control" id="inv-name" placeholder="Enter item name">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Unit</label>
        <select class="form-control" id="inv-unit">
          <option value="pcs">Pieces (pcs)</option>
          <option value="kg">Kilograms (kg)</option>
          <option value="g">Grams (g)</option>
          <option value="L">Liters (L)</option>
          <option value="ml">Milliliters (ml)</option>
          <option value="box">Box</option>
          <option value="pack">Pack</option>
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Quantity</label>
        <input type="number" class="form-control" id="inv-quantity" value="0">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Minimum Quantity</label>
        <input type="number" class="form-control" id="inv-min" value="10">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Cost per Unit</label>
        <input type="number" class="form-control" id="inv-cost" value="0" step="0.01">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveInventoryItem()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveInventoryItem = async function() {
  const name = document.getElementById('inv-name').value;
  const unit = document.getElementById('inv-unit').value;
  const quantity = parseInt(document.getElementById('inv-quantity').value) || 0;
  const min_quantity = parseInt(document.getElementById('inv-min').value) || 10;
  const cost_per_unit = parseFloat(document.getElementById('inv-cost').value) || 0;

  if (!name) {
    alert('Please enter item name');
    return;
  }

  try {
    const invRef = ref(db, 'inventory');
    const newInvRef = push(invRef);
    await set(newInvRef, {
      name,
      unit,
      quantity,
      min_quantity,
      cost_per_unit,
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    filterInventory();
  } catch (error) {
    console.error('Error saving inventory item:', error);
    alert('Error saving inventory item');
  }
};

window.editInventoryItem = async function(itemId) {
  const item = allInventory.find(i => i.id == itemId);
  if (!item) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
      <h2 style="margin-bottom: 16px;">Edit Inventory Item</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Item Name</label>
        <input type="text" class="form-control" id="edit-inv-name" value="${item.name}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Unit</label>
        <select class="form-control" id="edit-inv-unit">
          <option value="pcs" ${item.unit === 'pcs' ? 'selected' : ''}>Pieces (pcs)</option>
          <option value="kg" ${item.unit === 'kg' ? 'selected' : ''}>Kilograms (kg)</option>
          <option value="g" ${item.unit === 'g' ? 'selected' : ''}>Grams (g)</option>
          <option value="L" ${item.unit === 'L' ? 'selected' : ''}>Liters (L)</option>
          <option value="ml" ${item.unit === 'ml' ? 'selected' : ''}>Milliliters (ml)</option>
          <option value="box" ${item.unit === 'box' ? 'selected' : ''}>Box</option>
          <option value="pack" ${item.unit === 'pack' ? 'selected' : ''}>Pack</option>
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Quantity</label>
        <input type="number" class="form-control" id="edit-inv-quantity" value="${item.quantity}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Minimum Quantity</label>
        <input type="number" class="form-control" id="edit-inv-min" value="${item.min_quantity}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Cost per Unit</label>
        <input type="number" class="form-control" id="edit-inv-cost" value="${item.cost_per_unit}" step="0.01">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateInventoryItem('${itemId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateInventoryItem = async function(itemId) {
  const name = document.getElementById('edit-inv-name').value;
  const unit = document.getElementById('edit-inv-unit').value;
  const quantity = parseInt(document.getElementById('edit-inv-quantity').value) || 0;
  const min_quantity = parseInt(document.getElementById('edit-inv-min').value) || 10;
  const cost_per_unit = parseFloat(document.getElementById('edit-inv-cost').value) || 0;

  if (!name) {
    alert('Please enter item name');
    return;
  }

  try {
    await update(ref(db, `inventory/${itemId}`), {
      name,
      unit,
      quantity,
      min_quantity,
      cost_per_unit,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    filterInventory();
  } catch (error) {
    console.error('Error updating inventory item:', error);
    alert('Error updating inventory item');
  }
};

window.deleteInventoryItem = async function(itemId) {
  if (!confirm('Are you sure you want to delete this inventory item?')) return;

  try {
    await set(ref(db, `inventory/${itemId}`), null);
    filterInventory();
  } catch (error) {
    console.error('Error deleting inventory item:', error);
    alert('Error deleting inventory item');
  }
};

// Export
window.initInventory = initInventory;
