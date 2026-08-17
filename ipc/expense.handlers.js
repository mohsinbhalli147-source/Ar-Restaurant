/**
 * Expense IPC Handlers
 */
const { getDB, logAudit } = require('../database/connection');

/**
 * Get expenses with filters
 */
function handleGetExpenses(event, filters) {
  try {
    const db = getDB();
    let q = 'SELECT * FROM expenses';
    const params = [];
    
    if (filters && filters.date) { 
      q += ' WHERE date = ?'; 
      params.push(filters.date); 
    } else if (filters && filters.month) { 
      q += " WHERE strftime('%Y-%m', date) = ?"; 
      params.push(filters.month); 
    }
    
    q += ' ORDER BY date DESC, id DESC';
    const expenses = db.prepare(q).all(...params);
    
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

    if (data.amount < 0) {
      return { success: false, error: 'Amount must be positive' };
    }

    const db = getDB();

    if (data.id) {
      const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(data.id);
      if (!existing) {
        return { success: false, error: 'Expense not found' };
      }

      db.prepare('UPDATE expenses SET category=?, description=?, amount=?, date=? WHERE id=?')
        .run(data.category, data.description, data.amount, data.date, data.id);
      
      logAudit(null, 'update_expense', 'expenses', data.id, existing, data);
    } else {
      const result = db.prepare('INSERT INTO expenses (category, description, amount, date) VALUES (?, ?, ?, ?)')
        .run(data.category, data.description, data.amount, data.date || new Date().toISOString().split('T')[0]);
      
      logAudit(null, 'create_expense', 'expenses', result.lastInsertRowid, null, data);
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

    const db = getDB();
    const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    if (!existing) {
      return { success: false, error: 'Expense not found' };
    }

    db.prepare('DELETE FROM expenses WHERE id=?').run(id);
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
