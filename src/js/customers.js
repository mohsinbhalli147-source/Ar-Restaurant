async function loadCustomers() {
  const el = document.getElementById('page-customers');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">👥 Customers</div>
        <div class="page-subtitle">Customer database and loyalty tracking</div>
      </div>
      <button class="btn btn-primary" onclick="editCustomer(null)">+ Add Customer</button>
    </div>
    <div class="card" style="margin-bottom:16px;padding:14px 20px;">
      <div class="search-bar">
        <span class="search-icon">🔍</span>
        <input type="text" id="cust-search" placeholder="Search by name or phone..." oninput="searchCustomers(this.value)">
      </div>
    </div>
    <div id="customers-container">
      <div class="page-loading"><div class="loading-spinner"></div><span>Loading customers...</span></div>
    </div>
  `;
  await refreshCustomers();
}

async function refreshCustomers(search) {
  const customers = await window.api.getCustomers(search);
  const el = document.getElementById('customers-container');
  if (!el) return;

  if (customers.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">👥</div>
        <div class="empty-state-title">${search ? 'No Results' : 'No Customers Yet'}</div>
        <div class="empty-state-desc">${search ? 'No customers match your search.' : 'Add your first customer to start tracking loyalty and order history.'}</div>
        ${!search ? '<button class="btn btn-primary" onclick="editCustomer(null)">+ Add Customer</button>' : ''}
      </div>`;
    return;
  }

  // Sort by total_spent descending
  const sorted = [...customers].sort((a, b) => (b.total_spent || 0) - (a.total_spent || 0));

  // Get initials for avatar
  const initials = name => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const avatarColors = ['#FF6B35','#8B5CF6','#3B82F6','#10B981','#F59E0B','#EF4444'];
  const colorFor = id => avatarColors[id % avatarColors.length];

  el.innerHTML = `
    <div class="card">
      <div class="flex-between mb-16">
        <div style="font-size:13px;color:var(--text-muted);">${customers.length} customer${customers.length !== 1 ? 's' : ''} found</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th>Address</th>
              <th style="text-align:center;">Orders</th>
              <th style="text-align:right;">Total Spent</th>
              <th>Since</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map(c => `
              <tr>
                <td>
                  <div class="flex-row">
                    <div class="customer-avatar" style="width:36px;height:36px;font-size:13px;background:${colorFor(c.id)};border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;color:white;flex-shrink:0;">${initials(c.name)}</div>
                    <div>
                      <div style="font-weight:700;font-size:13px;">${c.name}</div>
                      ${c.notes ? `<div style="font-size:11px;color:var(--text-muted);">${c.notes}</div>` : ''}
                    </div>
                  </div>
                </td>
                <td class="font-mono" style="font-size:13px;">${c.phone || '<span style="color:var(--text-muted);">—</span>'}</td>
                <td style="max-width:180px;" class="truncate text-sm text-secondary">${c.address || '—'}</td>
                <td style="text-align:center;"><span class="badge badge-blue" style="font-size:13px;font-weight:800;">${c.total_orders || 0}</span></td>
                <td class="font-mono text-accent" style="text-align:right;font-weight:800;">${currency(c.total_spent || 0)}</td>
                <td style="color:var(--text-muted);font-size:12px;">${formatDate(c.created_at)}</td>
                <td>
                  <div class="flex-row" style="gap:6px;">
                    <button class="btn btn-secondary btn-sm" onclick="editCustomer(${c.id})">✏️ Edit</button>
                    ${c.phone ? `<button class="btn btn-success btn-sm" onclick="whatsappCustomer('${c.phone}')" title="WhatsApp">📱</button>` : ''}
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

let searchTimeout;
function searchCustomers(val) {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => refreshCustomers(val), 300);
}

async function editCustomer(id) {
  const customers = await window.api.getCustomers();
  const customer = id ? customers.find(c => c.id === id) : null;

  openModal(customer ? 'Edit Customer' : 'Add Customer', `
    <div class="form-group">
      <label>Full Name *</label>
      <input class="form-control" id="cust-name" value="${customer?.name || ''}" placeholder="Customer full name">
    </div>
    <div class="form-group mt-12">
      <label>Phone Number</label>
      <input class="form-control" id="cust-phone" type="tel" value="${customer?.phone || ''}" placeholder="+92 300 0000000">
    </div>
    <div class="form-group mt-12">
      <label>Delivery Address</label>
      <textarea class="form-control" id="cust-address" rows="2" placeholder="Full address for delivery">${customer?.address || ''}</textarea>
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveCustomer(${id || 'null'})">💾 Save Customer</button>
    </div>
  `);
}

async function saveCustomer(id) {
  const data = {
    id: id || null,
    name: document.getElementById('cust-name').value.trim(),
    phone: document.getElementById('cust-phone').value.trim(),
    address: document.getElementById('cust-address').value.trim(),
  };
  if (!data.name) { toast('Customer name is required', 'error'); return; }

  await window.api.saveCustomer(data);
  closeModal();
  toast('Customer saved successfully', 'success');
  refreshCustomers();
}

function whatsappCustomer(phone) {
  const msg = `Hello! This is ${APP.settings.restaurant_name || 'MAXRO POS'}. How can we help you?`;
  window.api.openWhatsapp({ phone, message: msg });
}
