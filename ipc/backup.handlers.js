/**
 * Backup/Restore IPC Handlers
 */
const { getDB, closeDatabase, initDatabase } = require('../database/connection');
const path = require('path');
const fs = require('fs');

/**
 * Backup database
 */
async function handleBackupDb(event, mainWindow) {
  try {
    if (!mainWindow) {
      return { success: false, error: 'Main window is required' };
    }
    const { dialog } = require('electron');
    
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `maxro_backup_${Date.now()}.db`,
      filters: [{ name: 'Database', extensions: ['db'] }]
    });
    
    if (result.canceled) {
      return { success: false, error: 'Backup cancelled' };
    }

    const dbPath = path.join(require('electron').app.getPath('userData'), 'maxro_pos.db');
    
    if (!fs.existsSync(dbPath)) {
      return { success: false, error: 'Database file not found' };
    }

    fs.copyFileSync(dbPath, result.filePath);
    return { success: true, path: result.filePath };

  } catch (err) {
    console.error('Backup database error:', err);
    return { success: false, error: 'Failed to backup database' };
  }
}

/**
 * Restore database
 */
async function handleRestoreDb(event, mainWindow, app) {
  try {
    if (!mainWindow || !app) {
      return { success: false, error: 'Main window and app are required' };
    }
    const { dialog } = require('electron');
    
    const result = await dialog.showOpenDialog(mainWindow, {
      filters: [{ name: 'Database', extensions: ['db'] }]
    });
    
    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, error: 'Restore cancelled' };
    }

    const dbPath = path.join(app.getPath('userData'), 'maxro_pos.db');
    
    // Close existing connection
    closeDatabase();
    
    // Copy the backup file
    fs.copyFileSync(result.filePaths[0], dbPath);
    
    // Reinitialize database
    const success = initDatabase(app);
    
    if (!success) {
      return { success: false, error: 'Failed to reinitialize database after restore' };
    }

    return { success: true, path: result.filePaths[0] };

  } catch (err) {
    console.error('Restore database error:', err);
    return { success: false, error: 'Failed to restore database' };
  }
}

module.exports = {
  handleBackupDb,
  handleRestoreDb
};
