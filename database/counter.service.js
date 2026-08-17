/**
 * Counter Management Service for FOOD DESK
 * Handles counter open/close, daily cash tracking, and order numbering
 */

const { getDB } = require('./connection');

/**
 * Initialize counter management tables
 */
function initializeCounterTables() {
  try {
    const db = getDB();
    
    // Counter sessions table
    db.prepare(`
      CREATE TABLE IF NOT EXISTS counter_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_date DATE NOT NULL,
        opening_time DATETIME NOT NULL,
        closing_time DATETIME,
        opening_cash REAL DEFAULT 0,
        closing_cash REAL DEFAULT 0,
        total_sales REAL DEFAULT 0,
        total_orders INTEGER DEFAULT 0,
        status TEXT DEFAULT 'open',
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    
    // Daily order sequence
    db.prepare(`
      CREATE TABLE IF NOT EXISTS daily_order_sequence (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_date DATE NOT NULL UNIQUE,
        last_sequence INTEGER DEFAULT 0,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    
    // KOT (Kitchen Order Ticket) tracking
    db.prepare(`
      CREATE TABLE IF NOT EXISTS kot_tracking (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        kot_number INTEGER NOT NULL,
        kot_date DATE NOT NULL,
        table_number TEXT,
        items TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        printed BOOLEAN DEFAULT 0,
        UNIQUE(order_id, kot_number)
      )
    `).run();
    
    console.log('Counter management tables initialized');
  } catch (err) {
    console.error('Counter tables initialization failed:', err);
    // Don't throw - this is not critical for app startup
  }
}

/**
 * Open counter for the day
 */
function openCounter(openingCash, notes = '') {
  const db = getDB();
  const today = new Date().toISOString().split('T')[0];
  
  try {
    // Check if there's already an open session for today
    const existingSession = db.prepare(`
      SELECT id FROM counter_sessions 
      WHERE session_date = ? AND status = 'open'
    `).get(today);
    
    if (existingSession) {
      return { success: false, message: 'Counter is already open for today', sessionId: existingSession.id };
    }
    
    const result = db.prepare(`
      INSERT INTO counter_sessions (session_date, opening_time, opening_cash, notes, status)
      VALUES (?, CURRENT_TIMESTAMP, ?, 'open')
    `).run(today, openingCash, notes);
    
    // Initialize daily order sequence
    db.prepare(`
      INSERT OR IGNORE INTO daily_order_sequence (order_date, last_sequence)
      VALUES (?, 0)
    `).run(today);
    
    return { success: true, sessionId: result.lastInsertRowid, message: 'Counter opened successfully' };
  } catch (err) {
    console.error('Error opening counter:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Close counter for the day
 */
function closeCounter(closingCash, notes = '') {
  const db = getDB();
  const today = new Date().toISOString().split('T')[0];
  
  try {
    const session = db.prepare(`
      SELECT id, opening_cash, total_sales FROM counter_sessions 
      WHERE session_date = ? AND status = 'open'
    `).get(today);
    
    if (!session) {
      return { success: false, message: 'No open counter session found for today' };
    }
    
    const expectedCash = session.opening_cash + session.total_sales;
    const difference = closingCash - expectedCash;
    
    db.prepare(`
      UPDATE counter_sessions 
      SET closing_time = CURRENT_TIMESTAMP,
          closing_cash = ?,
          notes = ?,
          status = 'closed'
      WHERE id = ?
    `).run(closingCash, notes, session.id);
    
    return { 
      success: true, 
      sessionId: session.id,
      expectedCash,
      actualCash: closingCash,
      difference,
      message: 'Counter closed successfully'
    };
  } catch (err) {
    console.error('Error closing counter:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get current counter session
 */
function getCurrentSession() {
  const db = getDB();
  const today = new Date().toISOString().split('T')[0];
  
  try {
    const session = db.prepare(`
      SELECT * FROM counter_sessions 
      WHERE session_date = ? AND status = 'open'
    `).get(today);
    
    if (!session) {
      return { success: false, message: 'Counter is not open' };
    }
    
    return { success: true, session };
  } catch (err) {
    console.error('Error getting current session:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Update session sales when order is completed
 */
function updateSessionSales(orderAmount) {
  const db = getDB();
  const today = new Date().toISOString().split('T')[0];
  
  try {
    const result = db.prepare(`
      UPDATE counter_sessions 
      SET total_sales = total_sales + ?,
          total_orders = total_orders + 1
      WHERE session_date = ? AND status = 'open'
    `).run(orderAmount, today);
    
    if (result.changes === 0) {
      console.warn('No open session found to update sales');
    }
    
    return { success: true };
  } catch (err) {
    console.error('Error updating session sales:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get next daily order number
 */
function getNextOrderNumber() {
  const db = getDB();
  const today = new Date().toISOString().split('T')[0];
  
  try {
    // Initialize sequence if not exists
    db.prepare(`
      INSERT OR IGNORE INTO daily_order_sequence (order_date, last_sequence)
      VALUES (?, 0)
    `).run(today);
    
    // Increment and get next number
    const result = db.prepare(`
      UPDATE daily_order_sequence 
      SET last_sequence = last_sequence + 1,
          updated_at = CURRENT_TIMESTAMP
      WHERE order_date = ?
    `).run(today);
    
    const sequence = db.prepare(`
      SELECT last_sequence FROM daily_order_sequence WHERE order_date = ?
    `).get(today);
    
    return { success: true, orderNumber: sequence.last_sequence };
  } catch (err) {
    console.error('Error getting next order number:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Create KOT (Kitchen Order Ticket)
 */
function createKOT(orderId, tableNumber, items) {
  const db = getDB();
  const today = new Date().toISOString().split('T')[0];
  
  try {
    // Get next KOT number for this order
    const existingKOTs = db.prepare(`
      SELECT COUNT(*) as count FROM kot_tracking 
      WHERE order_id = ? AND kot_date = ?
    `).get(orderId, today);
    
    const kotNumber = existingKOTs.count + 1;
    
    const result = db.prepare(`
      INSERT INTO kot_tracking (order_id, kot_number, kot_date, table_number, items)
      VALUES (?, ?, ?, ?, ?)
    `).run(orderId, kotNumber, today, tableNumber, JSON.stringify(items));
    
    return { success: true, kotId: result.lastInsertRowid, kotNumber, kotLabel: `KOT #${kotNumber}` };
  } catch (err) {
    console.error('Error creating KOT:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get KOTs for an order
 */
function getOrderKOTs(orderId) {
  const db = getDB();
  
  try {
    const kots = db.prepare(`
      SELECT * FROM kot_tracking WHERE order_id = ? ORDER BY created_at ASC
    `).all(orderId);
    
    return { success: true, kots };
  } catch (err) {
    console.error('Error getting order KOTs:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Mark KOT as printed
 */
function markKOTPrinted(kotId) {
  const db = getDB();
  
  try {
    db.prepare(`
      UPDATE kot_tracking SET printed = 1 WHERE id = ?
    `).run(kotId);
    
    return { success: true };
  } catch (err) {
    console.error('Error marking KOT as printed:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get counter session history
 */
function getSessionHistory(days = 30) {
  const db = getDB();
  
  try {
    const sessions = db.prepare(`
      SELECT * FROM counter_sessions 
      WHERE session_date >= date('now', '-' || ? || ' days')
      ORDER BY session_date DESC
    `).all(days);
    
    return { success: true, sessions };
  } catch (err) {
    console.error('Error getting session history:', err);
    return { success: false, error: err.message };
  }
}

module.exports = {
  initializeCounterTables,
  openCounter,
  closeCounter,
  getCurrentSession,
  updateSessionSales,
  getNextOrderNumber,
  createKOT,
  getOrderKOTs,
  markKOTPrinted,
  getSessionHistory
};