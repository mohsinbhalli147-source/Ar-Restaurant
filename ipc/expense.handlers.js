/**
 * Expense IPC Handlers
 */
const {
  getData,
  getItemById,
  addItem,
  updateItem,
  deleteItem,
  logAudit
} = require('../database/connection');

function expenseDate(e) {
  // Expense dates may be 'YYYY-MM-DD' or full ISO strings
  return (e.date || '').substring(0, 10);
}

/**
 * Get expenses with filters
 */
function handleGetExpenses(event, filters) {
  try {
    let expenses = getData('expenses');

    if (filters && filters.date) {
      expenses = expenses.filter(e => expenseDate(e) === filters.date);
    } else if (filters && filters.month) {
      expenses = expenses.filter(e => expenseDate(e).startsWith(filters.month));
    }

    expenses = [...expenses].sort((a, b) => {
      const d = expenseDate(b).localeCompare(expenseDate(a));
      return d !== 0 ? d : (b.id || 0) - (a.id || 0);
    });

    return { success: true, data: expenses };

  } catch (err) {
    console.error('Get expenses error:', err);
    return { success: false, error: 'Failed to fetch expenses' };
  }
}

/**
 * Save expense
 */
function handleSaveExpense(event, data) {
  try {
    if (!data || !data.category || data.amount === undefined) {
      return { success: false, error: 'Category and amount are required' };
    }

    const amountNum = Number(data.amount);
    if (!isFinite(amountNum)) {
      return { success: false, error: 'Amount must be a valid number' };
    }

    if (amountNum < 0) {
      return { success: false, error: 'Amount must be positive' };
    }

    if (data.id) {
      const existing = getItemById('expenses', data.id);
      if (!existing) {
        return { success: false, error: 'Expense not found' };
      }

      updateItem('expenses', data.id, {
        category: data.category,
        description: data.description,
        amount: Number(data.amount),
        date: data.date
      });

      logAudit(null, 'update_expense', 'expenses', data.id, existing, data);
    } else {
      const result = addItem('expenses', {
        category: data.category,
        description: data.description,
        amount: Number(data.amount),
        date: data.date || new Date().toISOString().split('T')[0],
        is_day_closed: 0
      });

      logAudit(null, 'create_expense', 'expenses', result.id, null, data);
    }

    return { success: true };

  } catch (err) {
    console.error('Save expense error:', err);
    return { success: false, error: 'Failed to save expense' };
  }
}

/**
 * Delete expense
 */
function handleDeleteExpense(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'Expense ID is required' };
    }

    const existing = getItemById('expenses', id);
    if (!existing) {
      return { success: false, error: 'Expense not found' };
    }

    deleteItem('expenses', id);
    logAudit(null, 'delete_expense', 'expenses', id, existing, null);

    return { success: true };

  } catch (err) {
    console.error('Delete expense error:', err);
    return { success: false, error: 'Failed to delete expense' };
  }
}

module.exports = {
  handleGetExpenses,
  handleSaveExpense,
  handleDeleteExpense
};
