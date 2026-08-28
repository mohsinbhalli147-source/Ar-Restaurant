// Table Management
async function initTables() {
  try {
    const tablesContainer = document.getElementById('page-tables');
    if (!tablesContainer) return;

    tablesContainer.innerHTML = `
      <div class="page-header">
        <div class="page-title">Table Management</div>
        <div class="page-subtitle">Manage restaurant tables</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="card-title" style="margin: 0;">Tables Layout</div>
          <button class="btn btn-primary" onclick="addTable()">+ Add Table</button>
        </div>
        <div id="tables-grid">
          <div class="loading">Loading tables...</div>
        </div>
      </div>
    `;

    loadTables();
  } catch (error) {
    console.error('Error initializing tables:', error);
  }
}

let allTables = [];

async function loadTables() {
  try {
    const tablesSnapshot = await get(ref(db, 'tables'));
    const tablesData = tablesSnapshot.val();
    
    allTables = tablesData ? Object.entries(tablesData).map(([id, v]) => ({ id, ...v })) : [];
    allTables.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    
    renderTables();
  } catch (error) {
    console.error('Error loading tables:', error);
    document.getElementById('tables-grid').innerHTML = `<div class="error">Error loading tables</div>`;
  }
}

function renderTables() {
  const container = document.getElementById('tables-grid');
  if (!container) return;

  if (allTables.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🪑</div>
        <div class="empty-state-title">No tables found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="grid-4">
      ${allTables.map(table => `
        <div class="card" style="margin-bottom: 0; cursor: pointer; border: 2px solid ${getTableStatusColor(table.status)};"
             onclick="viewTableDetails('${table.id}')">
          <div class="flex-between" style="margin-bottom: 12px;">
            <strong>${table.name}</strong>
            <span class="badge ${getTableStatusBadge(table.status)}">${table.status || 'available'}</span>
          </div>
          <div style="color: var(--text-secondary); font-size: 12px;">
            Capacity: ${table.capacity || 4} | Order: ${table.display_order || 0}
          </div>
          ${table.status === 'occupied' ? `
            <div style="margin-top: 8px; font-size: 11px; color: var(--accent);">
              Since: ${formatTime(table.occupied_at)}
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

function getTableStatusColor(status) {
  switch(status) {
    case 'available': return 'var(--green)';
    case 'occupied': return 'var(--red)';
    case 'reserved': return 'var(--yellow)';
    default: return 'var(--border)';
  }
}

function getTableStatusBadge(status) {
  switch(status) {
    case 'available': return 'badge-green';
    case 'occupied': return 'badge-red';
    case 'reserved': return 'badge-yellow';
    default: return 'badge-gray';
  }
}

function formatTime(dateStr) {
  if (!dateStr) return 'N/A';
  const date = new Date(dateStr);
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

window.addTable = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 400px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Add Table</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Table Name</label>
        <input type="text" class="form-control" id="new-table-name" placeholder="e.g., Table 1">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Capacity</label>
        <input type="number" class="form-control" id="new-table-capacity" value="4">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Display Order</label>
        <input type="number" class="form-control" id="new-table-order" value="0">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveTable()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveTable = async function() {
  const name = document.getElementById('new-table-name').value;
  const capacity = parseInt(document.getElementById('new-table-capacity').value) || 4;
  const display_order = parseInt(document.getElementById('new-table-order').value) || 0;

  if (!name) {
    alert('Please enter table name');
    return;
  }

  try {
    const tablesRef = ref(db, 'tables');
    const newTableRef = push(tablesRef);
    await set(newTableRef, {
      name,
      capacity,
      display_order,
      status: 'available',
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadTables();
  } catch (error) {
    console.error('Error saving table:', error);
    alert('Error saving table');
  }
};

window.viewTableDetails = async function(tableId) {
  const table = allTables.find(t => t.id == tableId);
  if (!table) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 400px; width: 90%;">
      <h2 style="margin-bottom: 16px;">${table.name}</h2>
      <div style="margin-bottom: 20px;">
        <strong>Status:</strong> <span class="badge ${getTableStatusBadge(table.status)}">${table.status}</span><br>
        <strong>Capacity:</strong> ${table.capacity}<br>
        <strong>Display Order:</strong> ${table.display_order}<br>
        ${table.status === 'occupied' ? `<strong>Occupied Since:</strong> ${formatTime(table.occupied_at)}` : ''}
      </div>
      
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="editTable('${tableId}')">Edit</button>
        ${table.status === 'occupied' ? `<button class="btn btn-success" onclick="freeTable('${tableId}')">Free Table</button>` : ''}
        ${table.status === 'available' ? `<button class="btn btn-primary" onclick="reserveTable('${tableId}')">Reserve</button>` : ''}
        <button class="btn btn-danger" onclick="deleteTable('${tableId}')">Delete</button>
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.editTable = async function(tableId) {
  const table = allTables.find(t => t.id == tableId);
  if (!table) return;

  // Remove current modal
  document.querySelector('[style*="position: fixed"]').remove();

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 400px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Edit Table</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Table Name</label>
        <input type="text" class="form-control" id="edit-table-name" value="${table.name}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Capacity</label>
        <input type="number" class="form-control" id="edit-table-capacity" value="${table.capacity}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Display Order</label>
        <input type="number" class="form-control" id="edit-table-order" value="${table.display_order || 0}">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateTable('${tableId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateTable = async function(tableId) {
  const name = document.getElementById('edit-table-name').value;
  const capacity = parseInt(document.getElementById('edit-table-capacity').value) || 4;
  const display_order = parseInt(document.getElementById('edit-table-order').value) || 0;

  if (!name) {
    alert('Please enter table name');
    return;
  }

  try {
    await update(ref(db, `tables/${tableId}`), {
      name,
      capacity,
      display_order,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadTables();
  } catch (error) {
    console.error('Error updating table:', error);
    alert('Error updating table');
  }
};

window.freeTable = async function(tableId) {
  try {
    await update(ref(db, `tables/${tableId}`), {
      status: 'available',
      occupied_at: null,
      freed_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadTables();
  } catch (error) {
    console.error('Error freeing table:', error);
    alert('Error freeing table');
  }
};

window.reserveTable = async function(tableId) {
  try {
    await update(ref(db, `tables/${tableId}`), {
      status: 'reserved',
      reserved_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadTables();
  } catch (error) {
    console.error('Error reserving table:', error);
    alert('Error reserving table');
  }
};

window.deleteTable = async function(tableId) {
  if (!confirm('Are you sure you want to delete this table?')) return;

  try {
    await set(ref(db, `tables/${tableId}`), null);
    document.querySelector('[style*="position: fixed"]').remove();
    loadTables();
  } catch (error) {
    console.error('Error deleting table:', error);
    alert('Error deleting table');
  }
};

// Export
window.initTables = initTables;
