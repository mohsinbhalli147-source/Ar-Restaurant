const EXPENSE_CATEGORIES = [
  { name: 'Electricity', icon: '⚡' },
  { name: 'Gas',         icon: '🔥' },
  { name: 'Water',       icon: '💧' },
  { name: 'Rent',        icon: '🏠' },
  { name: 'Staff Salary',icon: '👷' },
  { name: 'Ingredients', icon: '🛒' },
  { name: 'Packaging',   icon: '📦' },
  { name: 'Maintenance', icon: '🔧' },
  { name: 'Marketing',   icon: '📣' },
  { name: 'Equipment',   icon: '🖥️' },
  { name: 'Transport',   icon: '🚗' },
  { name: 'Other',       icon: '📌' },
];

async function loadExpenses() {
  const el = document.getElementById('page-expenses');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">💸 Expenses</div>
        <div class="page-subtitle">Track and manage all restaurant expenditures</div>
      </div>
      <button class="btn btn-primary" onclick="editExpense(null)">+ Add Expense</button>
    </div>

    <!-- Filters -->
    <div class="card" style="margin-bottom:16px;padding:14px 20px;">
      <div class="flex-row" style="gap:12px;flex-wrap:wrap;">
        <div class="filter-bar" style="flex:1;">
          <button class="filter-btn active" onclick="setExpenseFilter('today', this)">Today</button>
          <button class="filter-btn" onclick="setExpenseFilter('month', this)">This Month</button>
          <button class="filter-btn" onclick="setExpenseFilter('all', this)">All Time</button>
        </div>
        <input class="form-control" type="date" id="exp-filter-date" value="${today()}" onchange="filterExpenses()" style="width:160px;padding:8px 12px;">
      </div>
    </div>

    <div id="exp-stats" style="margin-bottom:16px;"></div>
    <div id="exp-list-container">
      <div class="page-loading"><div class="loading-spinner"></div><span>Loading expenses...</span></div>
    </div>
  `;

  window._expenseFilterType = 'today';
  filterExpenses();
}

function setExpenseFilter(type, btn) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  window._expenseFilterType = type;
  filterExpenses();
}

async function filterExpenses() {
  const type = window._expenseFilterType || 'today';
  const date = document.getElementById('exp-filter-date')?.value;

  let filters = {};
  if (type === 'today') filters.date = date || today();
  else if (type === 'month') filters.month = (date || today()).substring(0, 7);

  const expenses = await window.api.getExpenses(filters);
  renderExpenses(expenses);
}

function renderExpenses(expenses) {
  const statsEl = document.getElementById('exp-stats');
  const listEl  = document.getElementById('exp-list-container');
  if (!listEl) return;

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byCategory = {};
  expenses.forEach(e => {
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
  });

  const topCat = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

  if (statsEl) {
    statsEl.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent">
          <span class="stat-icon">💸</span>
          <span class="stat-label">Total Expenses</span>
          <span class="stat-value" style="color:var(--red);">${currency(total)}</span>
          <span class="stat-sub">${expenses.length} transactions</span>
        </div>
        <div class="stat-card blue">
          <span class="stat-icon">📊</span>
          <span class="stat-label">Categories</span>
          <span class="stat-value">${Object.keys(byCategory).length}</span>
          <span class="stat-sub">Unique categories</span>
        </div>
        ${topCat ? `
        <div class="stat-card purple">
          <span class="stat-icon">🏆</span>
          <span class="stat-label">Top Category</span>
          <span class="stat-value" style="font-size:18px;">${topCat[0]}</span>
          <span class="stat-sub">${currency(topCat[1])}</span>
        </div>` : ''}
        <div class="stat-card green">
          <span class="stat-icon">📈</span>
          <span class="stat-label">Avg per Record</span>
          <span class="stat-value" style="font-size:20px;">${expenses.length ? currency(total / expenses.length) : currency(0)}</span>
          <span class="stat-sub">Average amount</span>
        </div>
      </div>`;
  }

  if (expenses.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">💸</div>
        <div class="empty-state-title">No Expenses Found</div>
        <div class="empty-state-desc">No expenses recorded for this period.</div>
        <button class="btn btn-primary" onclick="editExpense(null)">+ Record Expense</button>
      </div>`;
    return;
  }

  const catIconMap = Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c.name, c.icon]));

  listEl.innerHTML = `
    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Description</th>
              <th style="text-align:right;">Amount</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${expenses.map(e => `
              <tr>
                <td style="color:var(--text-muted);font-size:12px;white-space:nowrap;">${formatDate(e.date)}</td>
                <td>
                  <span style="display:inline-flex;align-items:center;gap:5px;background:rgba(255,107,53,0.1);color:var(--accent);padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">
                    ${catIconMap[e.category] || '📌'} ${e.category}
                  </span>
                </td>
                <td style="font-size:13px;">${e.description || '<span style="color:var(--text-muted);">—</span>'}</td>
                <td class="font-mono fw-700" style="text-align:right;color:var(--red);font-size:14px;">${currency(e.amount)}</td>
                <td>
                  <div class="flex-row" style="gap:6px;">
                    <button class="btn btn-secondary btn-sm" onclick="editExpense(${e.id})">✏️</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteExpenseItem(${e.id})">🗑️</button>
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

async function editExpense(id) {
  let exp = null;
  if (id) {
    const all = await window.api.getExpenses({});
    exp = all.find(e => e.id === id);
  }

  const catOptions = EXPENSE_CATEGORIES.map(c =>
    `<option value="${c.name}" ${exp?.category === c.name ? 'selected' : ''}>${c.icon} ${c.name}</option>`
  ).join('');

  openModal(exp ? 'Edit Expense' : 'Add Expense', `
    <div class="form-row">
      <div class="form-group">
        <label>Category *</label>
        <select class="form-control" id="exp-cat">${catOptions}</select>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input class="form-control" type="date" id="exp-date" value="${exp?.date || today()}">
      </div>
    </div>
    <div class="form-group mt-12">
      <label>Description</label>
      <input class="form-control" id="exp-desc" value="${exp?.description || ''}" placeholder="What was this expense for?">
    </div>
    <div class="form-group mt-12">
      <label>Amount *</label>
      <input class="form-control" type="number" id="exp-amount" value="${exp?.amount || ''}" min="0" step="1" placeholder="0.00">
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveExpense(${id || 'null'})">💾 Save Expense</button>
    </div>
  `);
}

async function saveExpense(id) {
  const data = {
    id: id || null,
    category: document.getElementById('exp-cat').value,
    description: document.getElementById('exp-desc').value.trim(),
    amount: parseFloat(document.getElementById('exp-amount').value),
    date: document.getElementById('exp-date').value,
  };
  if (!data.amount || data.amount <= 0) { toast('Please enter a valid amount', 'error'); return; }

  await window.api.saveExpense(data);
  closeModal();
  toast('Expense saved', 'success');
  filterExpenses();
}

async function deleteExpenseItem(id) {
  if (!confirm('Delete this expense record?')) return;
  await window.api.deleteExpense(id);
  toast('Expense deleted', 'success');
  filterExpenses();
}
