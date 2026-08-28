// Customer Management
async function initCustomers() {
  try {
    const container = document.getElementById('page-customers');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Customer Management</div>
        <div class="page-subtitle">Customer database and loyalty tracking</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <input type="text" class="form-control" id="customer-search" placeholder="Search by name or phone..." 
                 oninput="searchCustomers(this.value)" style="width: 300px;">
          <button class="btn btn-primary" onclick="addCustomer()">+ Add Customer</button>
        </div>

        <div id="customers-list">
          <div class="loading">Loading customers...</div>
        </div>
      </div>
    `;

    await loadCustomers();
  } catch (error) {
    console.error('Error initializing customers:', error);
  }
}

let allCustomers = [];

async function loadCustomers() {
  try {
    const snapshot = await get(ref(db, 'customers'));
    const data = snapshot.val();
    
    allCustomers = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })) : [];
    allCustomers.sort((a, b) => (b.total_spent || 0) - (a.total_spent || 0));
    
    renderCustomers(allCustomers);
  } catch (error) {
    console.error('Error loading customers:', error);
    document.getElementById('customers-list').innerHTML = `<div class="error">Error loading customers: ${error.message}</div>`;
  }
}

function renderCustomers(customers) {
  const container = document.getElementById('customers-list');
  if (!container) return;

  if (customers.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">👥</div>
        <div class="empty-state-title">No customers found</div>
      </div>
    `;
    return;
  }

  const getInitials = (name) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const avatarColors = ['#FF6B35', '#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EF4444'];
  const getColor = (id) => avatarColors[id % avatarColors.length];

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Customer</th>
          <th>Phone</th>
          <th>Address</th>
          <th>Orders</th>
          <th>Total Spent</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${customers.map(customer => `
          <tr>
            <td>
              <div class="flex-row">
                <div style="width: 36px; height: 36px; border-radius: 50%; background: ${getColor(customer.id)}; display: flex; align-items: center; justify-content: center; font-weight: 800; color: white; font-size: 13px; flex-shrink: 0;">
                  ${getInitials(customer.name)}
                </div>
                <div style="margin-left: 12px;">
                  <div style="font-weight: 700;">${customer.name}</div>
                  ${customer.notes ? `<div style="font-size: 12px; color: var(--text-secondary);">${customer.notes}</div>` : ''}
                </div>
              </div>
            </td>
            <td>${customer.phone || '—'}</td>
            <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${customer.address || '—'}</td>
            <td><span class="badge badge-blue">${customer.total_orders || 0}</span></td>
            <td style="font-weight: 700; color: var(--accent);">Rs. ${(customer.total_spent || 0).toLocaleString()}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="editCustomer('${customer.id}')">✏️</button>
              ${customer.phone ? `<button class="btn btn-success btn-sm" onclick="whatsappCustomer('${customer.phone}')" title="WhatsApp">📱</button>` : ''}
              <button class="btn btn-danger btn-sm" onclick="deleteCustomer('${customer.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

window.searchCustomers = function(query) {
  const searchLower = query.toLowerCase();
  let filtered = allCustomers.filter(customer => 
    customer.name?.toLowerCase().includes(searchLower) ||
    customer.phone?.includes(searchLower)
  );
  renderCustomers(filtered);
};

window.addCustomer = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
      <h2 style="margin-bottom: 16px;">Add Customer</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Customer Name</label>
        <input type="text" class="form-control" id="cust-name" placeholder="Enter name">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Phone Number</label>
        <input type="text" class="form-control" id="cust-phone" placeholder="Enter phone">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Address</label>
        <textarea class="form-control" id="cust-address" placeholder="Enter address" rows="2"></textarea>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Notes</label>
        <textarea class="form-control" id="cust-notes" placeholder="Any notes" rows="2"></textarea>
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveCustomer()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveCustomer = async function() {
  const name = document.getElementById('cust-name').value;
  const phone = document.getElementById('cust-phone').value;
  const address = document.getElementById('cust-address').value;
  const notes = document.getElementById('cust-notes').value;

  if (!name) {
    alert('Please enter customer name');
    return;
  }

  try {
    const custRef = ref(db, 'customers');
    const newCustRef = push(custRef);
    await set(newCustRef, {
      name,
      phone,
      address,
      notes,
      total_orders: 0,
      total_spent: 0,
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadCustomers();
  } catch (error) {
    console.error('Error saving customer:', error);
    alert('Error saving customer');
  }
};

window.editCustomer = async function(customerId) {
  const customer = allCustomers.find(c => c.id == customerId);
  if (!customer) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
      <h2 style="margin-bottom: 16px;">Edit Customer</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Customer Name</label>
        <input type="text" class="form-control" id="edit-cust-name" value="${customer.name}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Phone Number</label>
        <input type="text" class="form-control" id="edit-cust-phone" value="${customer.phone || ''}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Address</label>
        <textarea class="form-control" id="edit-cust-address" rows="2">${customer.address || ''}</textarea>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Notes</label>
        <textarea class="form-control" id="edit-cust-notes" rows="2">${customer.notes || ''}</textarea>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Total Orders</label>
        <input type="number" class="form-control" id="edit-cust-orders" value="${customer.total_orders || 0}" readonly>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Total Spent</label>
        <input type="number" class="form-control" id="edit-cust-spent" value="${customer.total_spent || 0}" readonly>
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateCustomer('${customerId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateCustomer = async function(customerId) {
  const name = document.getElementById('edit-cust-name').value;
  const phone = document.getElementById('edit-cust-phone').value;
  const address = document.getElementById('edit-cust-address').value;
  const notes = document.getElementById('edit-cust-notes').value;

  if (!name) {
    alert('Please enter customer name');
    return;
  }

  try {
    await update(ref(db, `customers/${customerId}`), {
      name,
      phone,
      address,
      notes,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadCustomers();
  } catch (error) {
    console.error('Error updating customer:', error);
    alert('Error updating customer');
  }
};

window.deleteCustomer = async function(customerId) {
  if (!confirm('Are you sure you want to delete this customer?')) return;

  try {
    await set(ref(db, `customers/${customerId}`), null);
    loadCustomers();
  } catch (error) {
    console.error('Error deleting customer:', error);
    alert('Error deleting customer');
  }
};

window.whatsappCustomer = function(phone) {
  const url = `https://wa.me/${phone}`;
  window.open(url, '_blank');
};

// Export
window.initCustomers = initCustomers;
