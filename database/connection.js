/**
 * Database Connection and Setup - Simple Storage Version
 * Replaces SQLite3 with electron-store + Firebase sync
 */
const { 
  initStorage, 
  getStorage, 
  getData, 
  setData, 
  getItemById, 
  addItem, 
  updateItem, 
  deleteItem, 
  queryItems,
  hashPassword, 
  verifyPassword, 
  logAudit,
  cancelOrder,
  checkOnlineStatus,
  setOnlineStatus,
  syncToFirebase,
  syncFromFirebase
} = require('./simple-storage');

let storage = null;

/**
 * Initialize database connection
 */
async function initDatabase(app) {
  try {
    const initialized = await initStorage(app);
    if (initialized) {
      storage = getStorage();
      console.log('Simple storage system initialized successfully');
      return true;
    } else {
      console.error('Failed to initialize storage system');
      return false;
    }
  } catch (err) {
    console.error('Storage init error:', err);
    return false;
  }
}

/**
 * Get database instance (compatibility layer)
 */
function getDB() {
  if (!storage) {
    throw new Error('Storage not initialized. Call initDatabase() first.');
  }
  // Return a compatibility object that mimics SQLite database interface
  return {
    prepare: (query) => {
      return createQueryExecutor(query);
    }
  };
}

/**
 * Create query executor for compatibility with existing SQLite queries
 */
function createQueryExecutor(query) {
  const upperQuery = query.toUpperCase();
  
  // Handle SELECT queries
  if (upperQuery.includes('SELECT')) {
    if (upperQuery.includes('COUNT(*)')) {
      // Handle COUNT queries
      const match = query.match(/FROM\s+(\w+)/);
      if (match) {
        const tableName = match[1];
        const data = getData(tableName);
        return {
          get: () => ({ c: data.length }),
          all: () => [{ c: data.length }]
        };
      }
    } else if (upperQuery.includes('WHERE')) {
      // Handle SELECT with WHERE
      const tableMatch = query.match(/FROM\s+(\w+)/);
      const whereMatch = query.match(/WHERE\s+(.+?)(?:\s+GROUP|\s+ORDER|\s+LIMIT|$)/);
      
      if (tableMatch && whereMatch) {
        const tableName = tableMatch[1];
        const whereClause = whereMatch[1];
        
        return {
          get: (params) => {
            const data = getData(tableName);
            const filtered = filterData(data, whereClause, params);
            return filtered[0] || null;
          },
          all: (params) => {
            const data = getData(tableName);
            return filterData(data, whereClause, params);
          }
        };
      }
    } else {
      // Handle simple SELECT
      const tableMatch = query.match(/FROM\s+(\w+)/);
      if (tableMatch) {
        const tableName = tableMatch[1];
        return {
          all: () => getData(tableName),
          get: () => getData(tableName)[0] || null
        };
      }
    }
  }
  
  // Handle INSERT queries
  if (upperQuery.includes('INSERT')) {
    const tableMatch = query.match(/INTO\s+(\w+)/);
    if (tableMatch) {
      const tableName = tableMatch[1];
      return {
        run: (...params) => {
          const item = {};
          const paramMatch = query.match(/\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/);
          if (paramMatch) {
            const columns = paramMatch[1].split(',').map(c => c.trim());
            columns.forEach((col, i) => {
              item[col] = params[i];
            });
          }
          const added = addItem(tableName, item);
          return { lastInsertRowid: added.id };
        }
      };
    }
  }
  
  // Handle UPDATE queries
  if (upperQuery.includes('UPDATE')) {
    const tableMatch = query.match(/UPDATE\s+(\w+)/);
    const whereMatch = query.match(/WHERE\s+(.+?)(?:\s+GROUP|\s+ORDER|\s+LIMIT|$)/);
    
    if (tableMatch) {
      const tableName = tableMatch[1];
      return {
        run: (...params) => {
          const data = getData(tableName);
          if (whereMatch) {
            const whereClause = whereMatch[1];
            const filtered = filterData(data, whereClause, params);
            if (filtered.length > 0) {
              const id = filtered[0].id;
              const updateMatch = query.match(/SET\s+(.+?)\s+WHERE/);
              if (updateMatch) {
                const setClause = updateMatch[1];
                const updates = parseSetClause(setClause, params);
                updateItem(tableName, id, updates);
              }
            }
          }
          return { changes: 1 };
        }
      };
    }
  }
  
  // Handle DELETE queries
  if (upperQuery.includes('DELETE')) {
    const tableMatch = query.match(/FROM\s+(\w+)/);
    const whereMatch = query.match(/WHERE\s+(.+?)(?:\s+GROUP|\s+ORDER|\s+LIMIT|$)/);
    
    if (tableMatch) {
      const tableName = tableMatch[1];
      return {
        run: (...params) => {
          if (whereMatch) {
            const whereClause = whereMatch[1];
            const data = getData(tableName);
            const filtered = filterData(data, whereClause, params);
            filtered.forEach(item => {
              deleteItem(tableName, item.id);
            });
          }
          return { changes: 1 };
        }
      };
    }
  }
  
  // Default fallback
  return {
    get: () => null,
    all: () => [],
    run: () => ({ changes: 0 })
  };
}

/**
 * Filter data based on WHERE clause
 */
function filterData(data, whereClause, params) {
  try {
    // Simple WHERE clause parsing for common patterns
    // This is a basic implementation - might need enhancement for complex queries
    
    // Handle simple equality: WHERE column = ?
    const simpleMatch = whereClause.match(/(\w+)\s*=\s*\?/);
    if (simpleMatch && params && params.length > 0) {
      const column = simpleMatch[1];
      const value = params[0];
      return data.filter(item => item[column] == value);
    }
    
    // Handle WHERE column = ? AND column2 = ?
    const andMatch = whereClause.match(/(\w+)\s*=\s*\?\s+AND\s+(\w+)\s*=\s*\?/);
    if (andMatch && params && params.length >= 2) {
      const column1 = andMatch[1];
      const column2 = andMatch[2];
      const value1 = params[0];
      const value2 = params[1];
      return data.filter(item => item[column1] == value1 && item[column2] == value2);
    }
    
    // Handle WHERE column = ? AND active = 1
    const activeMatch = whereClause.match(/(\w+)\s*=\s*\?\s+AND\s+active\s*=\s*1/);
    if (activeMatch && params && params.length > 0) {
      const column = activeMatch[1];
      const value = params[0];
      return data.filter(item => item[column] == value && (item.active === 1 || item.active === true));
    }
    
    return data;
  } catch (err) {
    console.error('Filter data error:', err);
    return data;
  }
}

/**
 * Parse SET clause for UPDATE queries
 */
function parseSetClause(setClause, params) {
  const updates = {};
  const assignments = setClause.split(',');
  
  assignments.forEach((assignment, index) => {
    const match = assignment.match(/(\w+)\s*=\s*\?/);
    if (match && params && params.length > index) {
      updates[match[1]] = params[index];
    }
  });
  
  return updates;
}

/**
 * Close database connection
 */
function closeDatabase() {
  if (storage) {
    storage = null;
  }
}

// Export all functions from simple-storage for direct use
module.exports = {
  initDatabase,
  getDB,
  closeDatabase,
  logAudit,
  hashPassword,
  verifyPassword,
  cancelOrder,
  checkOnlineStatus,
  setOnlineStatus,
  syncToFirebase,
  syncFromFirebase,
  // Also export the simple storage functions for direct access
  initStorage,
  getStorage,
  getData,
  setData,
  getItemById,
  addItem,
  updateItem,
  deleteItem,
  queryItems
};