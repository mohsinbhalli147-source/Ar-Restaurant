/**
 * Counter Management Service for FOOD DESK
 * Handles counter open/close, daily cash tracking, and order numbering
 * Storage: electron-store collections (counterSessions, dailyOrderSequence, kotTracking)
 */

const { getData, addItem, updateItem, queryItems, setData } = require('./connection');

function todayStr() {
  const d = new Date();
  return new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
}

/**
 * Initialize counter collections if they don't exist
 */
function initializeCounterTables() {
  try {
    // Ensure collections exist
    const counterSessions = getData('counterSessions');
    if (!Array.isArray(counterSessions)) {
      setData('counterSessions', []);
    }
    
    const dailyOrderSequence = getData('dailyOrderSequence');
    if (!Array.isArray(dailyOrderSequence)) {
      setData('dailyOrderSequence', []);
    }
    
    const kotTracking = getData('kotTracking');
    if (!Array.isArray(kotTracking)) {
      setData('kotTracking', []);
    }
    
    console.log('Counter management storage ready');
    return true;
  } catch (err) {
    console.error('Counter initialization error:', err);
    return false;
  }
}

/**
 * Open counter for the day
 */
function openCounter(openingCash, notes = '') {
  try {
    const today = todayStr();
    
    // Ensure counterSessions is an array
    let counterSessions = getData('counterSessions');
    if (!Array.isArray(counterSessions)) {
      setData('counterSessions', []);
      counterSessions = [];
    }

    const existingSession = counterSessions.find(
      s => s.session_date === today && s.status === 'open'
    );

    if (existingSession) {
      return { success: false, message: 'Counter is already open for today', sessionId: existingSession.id };
    }

    const session = addItem('counterSessions', {
      session_date: today,
      opening_time: new Date().toISOString(),
      closing_time: null,
      opening_cash: Number(openingCash) || 0,
      closing_cash: 0,
      total_sales: 0,
      total_orders: 0,
      status: 'open',
      notes: notes || ''
    });

    // Initialize daily order sequence
    let dailyOrderSequence = getData('dailyOrderSequence');
    if (!Array.isArray(dailyOrderSequence)) {
      setData('dailyOrderSequence', []);
      dailyOrderSequence = [];
    }
    
    if (!dailyOrderSequence.find(s => s.order_date === today)) {
      addItem('dailyOrderSequence', { order_date: today, last_sequence: 0 });
    }

    return { success: true, sessionId: session.id, message: 'Counter opened successfully' };
  } catch (err) {
    console.error('Error opening counter:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Close counter for the day
 */
function closeCounter(closingCash, notes = '') {
  try {
    const today = todayStr();

    const session = queryItems('counterSessions',
      s => s.session_date === today && s.status === 'open')[0];

    if (!session) {
      return { success: false, message: 'No open counter session found for today' };
    }

    const expectedCash = (session.opening_cash || 0) + (session.total_sales || 0);
    const difference = (Number(closingCash) || 0) - expectedCash;

    updateItem('counterSessions', session.id, {
      closing_time: new Date().toISOString(),
      closing_cash: Number(closingCash) || 0,
      notes: notes || session.notes || '',
      status: 'closed'
    });

    return {
      success: true,
      sessionId: session.id,
      expectedCash,
      actualCash: Number(closingCash) || 0,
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
  try {
    const today = todayStr();
    
    let counterSessions = getData('counterSessions');
    console.log('getCurrentSession - counterSessions:', counterSessions);
    
    if (!Array.isArray(counterSessions)) {
      console.log('counterSessions is not an array, initializing it');
      setData('counterSessions', []);
      counterSessions = [];
    }
    
    const session = counterSessions.find(
      s => s.session_date === today && s.status === 'open'
    );

    if (!session) {
      console.log('No open session found for today:', today);
      return { success: true, session: null, message: 'Counter is not open' };
    }

    console.log('Found open session:', session);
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
  try {
    const today = todayStr();
    const session = queryItems('counterSessions',
      s => s.session_date === today && s.status === 'open')[0];

    if (!session) {
      // No open session - not an error, counter feature may be unused
      return { success: true };
    }

    updateItem('counterSessions', session.id, {
      total_sales: (session.total_sales || 0) + (Number(orderAmount) || 0),
      total_orders: (session.total_orders || 0) + 1
    });

    return { success: true };
  } catch (err) {
    console.error('Error updating session sales:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get next daily order number (atomic within single process)
 */
function getNextOrderNumber() {
  try {
    const today = todayStr();

    let seqRow = getData('dailyOrderSequence').find(s => s.order_date === today);
    if (!seqRow) {
      seqRow = addItem('dailyOrderSequence', { order_date: today, last_sequence: 0 });
    }

    const nextSeq = (seqRow.last_sequence || 0) + 1;
    updateItem('dailyOrderSequence', seqRow.id, { last_sequence: nextSeq });

    return { success: true, orderNumber: nextSeq };
  } catch (err) {
    console.error('Error getting next order number:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Create KOT (Kitchen Order Ticket)
 */
function createKOT(orderId, tableNumber, items) {
  try {
    if (orderId === undefined || orderId === null) {
      return { success: false, error: 'Order ID is required' };
    }
    const today = todayStr();

    const existingCount = queryItems('kotTracking',
      k => k.order_id == orderId && k.kot_date === today).length;

    const kotNumber = existingCount + 1;

    const kot = addItem('kotTracking', {
      order_id: orderId,
      kot_number: kotNumber,
      kot_date: today,
      table_number: tableNumber || '',
      items: JSON.stringify(items || []),
      printed: 0
    });

    return { success: true, kotId: kot.id, kotNumber, kotLabel: `KOT #${kotNumber}` };
  } catch (err) {
    console.error('Error creating KOT:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get KOTs for an order
 */
function getOrderKOTs(orderId) {
  try {
    const kots = queryItems('kotTracking', k => k.order_id == orderId)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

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
  try {
    updateItem('kotTracking', kotId, { printed: 1 });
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
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (Number(days) || 30));
    const cutoffStr = cutoff.toISOString().split('T')[0];

    let counterSessions = getData('counterSessions');
    if (!Array.isArray(counterSessions)) {
      return { success: true, sessions: [] };
    }

    const sessions = counterSessions.filter(s => s.session_date >= cutoffStr)
      .sort((a, b) => (b.session_date || '').localeCompare(a.session_date || ''));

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
