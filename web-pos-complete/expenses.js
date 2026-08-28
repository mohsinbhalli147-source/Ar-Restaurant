// Expense Management
const EXPENSE_CATEGORIES = [
  { name: 'Electricity', icon: '⚡' },
  { name: 'Gas', icon: '🔥' },
  { name: 'Water', icon: '💧' },
  { name: 'Rent', icon: '🏠' },
  { name: 'Staff Salary', icon: '👷' },
  { name: 'Ingredients', icon: '🛒' },
  { name: 'Packaging', icon: '📦' },
  { name: 'Maintenance', icon: '🔧' },
  { name: 'Marketing', icon: '📣' },
  { name: 'Equipment', icon: '🖥️' },
  { name: 'Transport', icon: '🚗' },
  { name: 'Other', icon: '📌' },
];

async function initExpenses() {
  try {
    const container = document.getElementById('page-expenses');
    if (!container) return;

    const today = new Date().toISOString().split('T')[0];

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Expense Management</div>
        <div class="page-subtitle">Track and manage all restaurant expenditures</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="flex-row">
            <select class="form-control" id="expense-filter" onchange="filterExpenses()" style="width: 150px;">
              <option value="today">Today</option>
              <option value="month">This Month</option>
              <option value="all">All Time</option>
            </select>
            <input type="date" class="form-control" id="expense-date" value="${today}" onchange="filterExpenses()" style="width: 150px;">
          </div>
          <button class="btn btn-primary" onclick="addExpense()">+ Add Expense</button>
        </div>

        <div id="expense-stats" class="stats-grid" style="margin-bottom: 20px;">
          <div class="stat-card">
            <div class="icon">💸</div>
            <div class="label">Total Expenses</div>
            <div class="value" id="exp-total">Rs. 0</div>
          </div>
          <div class="stat-card">
            <div class="icon">📊</div>
            <div class="label">Categories</div>
            <div class="value" id="exp-categories">0</div>
          </div>
          <div class="stat-card">
            <div class="icon">🏆</div>
            <div class="label">Top Category</div>
            <div class="value" id="exp-top">-</div>
          </div>
        </div>

        <div id="expense-list">
          <div class="loading">Loading expenses...</div>
        </div>
      </div>
    `;

    await filterExpenses();
  } catch (error) {
    console.error('Error initializing expenses:', error);
  }
}

let allExpenses = [];

async function filterExpenses() {
  const filter = document.getElementById('expense-filter')?.value || 'today';
  const date = document.getElementById('expense-date')?.value;

  try {
    const snapshot = await get(ref(db, 'expenses'));
    const data = snapshot.val();
    
    allExpenses = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })) : [];
    
    // Apply date filter
    let filtered = allExpenses;
    if (filter === 'today') {
      const today = date || new Date().toISOString().split('T')[0];
      filtered = allExpenses.filter(e => e.date === today);
    } else if (filter === 'month') {
      const month = (date || new Date().toISOString()).substring(0, 7);
      filtered = allExpenses.filter(e => e.date?.startsWith(month));
    }

    // Sort by date (newest first)
    filtered.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Update stats
    const total = filtered.reduce((sum, e) => sum + (e.amount || 0), 0);
    const byCategory = {};
    filtered.forEach(e => {
      byCategory[e.category] = (byCategory[e.category] || 0) + (e.amount || 0);
    });
    const topCat = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

    document.getElementById('exp-total').textContent = `Rs. ${total.toLocaleString()}`;
    document.getElementById('exp-categories').textContent = Object.keys(byCategory).length;
    document.getElementById('exp-top').textContent = topCat ? topCat[0] : '-';

    renderExpenses(filtered);
  } catch (error) {
    console.error('Error filtering expenses:', error);
    document.getElementById('expense-list').innerHTML = `<div class="error">Error loading expenses: ${error.message}</div>`;
  }
}

function renderExpenses(expenses) {
  const container = document.getElementById('expense-list');
  if (!container) return;

  if (expenses.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">💸</div>
        <div class="empty-state-title">No expenses found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Category</th>
          <th>Description</th>
          <th>Amount</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${expenses.map(expense => {
          const category = EXPENSE_CATEGORIES.find(c => c.name === expense.category) || { icon: '📌' };
          return `
            <tr>
              <td>${expense.date || 'N/A'}</td>
              <td>${category.icon} ${expense.category}</td>
              <td>${expense.description || '-'}</td>
              <td style="font-weight: 700; color: var(--red);">Rs. ${(expense.amount || 0).toLocaleString()}</td>
              <td>
                <button class="btn btn-secondary btn-sm" onclick="editExpense('${expense.id}')">✏️</button>
                <button class="btn btn-danger btn-sm" onclick="deleteExpense('${expense.id}')">🗑️</button>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

window.addExpense = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Add Expense</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Date</label>
        <input type="date" class="form-control" id="exp-date" value="${new Date().toISOString().split('T')[0]}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Category</label>
        <select class="form-control" id="exp-category">
          ${EXPENSE_CATEGORIES.map(cat => `<option value="${cat.name}">${cat.icon} ${cat.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Description</label>
        <input type="text" class="form-control" id="exp-description" placeholder="Enter description">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Amount (Rs.)</label>
        <input type="number" class="form-control" id="exp-amount" value="0" step="0.01">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveExpense()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveExpense = async function() {
  const date = document.getElementById('exp-date').value;
  const category = document.getElementById('exp-category').value;
  const description = document.getElementById('exp-description').value;
  const amount = parseFloat(document.getElementById('exp-amount').value) || 0;

  if (!date || amount <= 0) {
    alert('Please enter valid date and amount');
    return;
  }

  try {
    const expRef = ref(db, 'expenses');
    const newExpRef = push(expRef);
    await set(newExpRef, {
      date,
      category,
      description,
      amount,
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    filterExpenses();
  } catch (error) {
    console.error('Error saving expense:', error);
    alert('Error saving expense');
  }
};

window.editExpense = async function(expenseId) {
  const expense = allExpenses.find(e => e.id == expenseId);
  if (!expense) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Edit Expense</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Date</label>
        <input type="date" class="form-control" id="edit-exp-date" value="${expense.date}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Category</label>
        <select class="form-control" id="edit-exp-category">
          ${EXPENSE_CATEGORIES.map(cat => `<option value="${cat.name}" ${cat.name === expense.category ? 'selected' : ''}>${cat.icon} ${cat.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Description</label>
        <input type="text" class="form-control" id="edit-exp-description" value="${expense.description || ''}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Amount (Rs.)</label>
        <input type="number" class="form-control" id="edit-exp-amount" value="${expense.amount}" step="0.01">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateExpense('${expenseId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateExpense = async function(expenseId) {
  const date = document.getElementById('edit-exp-date').value;
  const category = document.getElementById('edit-exp-category').value;
  const description = document.getElementById('edit-exp-description').value;
  const amount = parseFloat(document.getElementById('edit-exp-amount').value) || 0;

  if (!date || amount <= 0) {
    alert('Please enter valid date and amount');
    return;
  }

  try {
    await update(ref(db, `expenses/${expenseId}`), {
      date,
      category,
      description,
      amount,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    filterExpenses();
  } catch (error) {
    console.error('Error updating expense:', error);
    alert('Error updating expense');
  }
};

window.deleteExpense = async function(expenseId) {
  if (!confirm('Are you sure you want to delete this expense?')) return;

  try {
    await set(ref(db, `expenses/${expenseId}`), null);
    filterExpenses();
  } catch (error) {
    console.error('Error deleting expense:', error);
    alert('Error deleting expense');
  }
};

// Export
window.initExpenses = initExpenses;
