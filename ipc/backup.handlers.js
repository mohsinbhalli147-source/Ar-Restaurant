/**
 * Backup IPC Handlers
 * Backs up / restores the electron-store data file (JSON)
 */
const { dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { initDatabase, closeDatabase, getStorePath, flushSync } = require('../database/connection');

/**
 * Backup data to a user-chosen JSON file
 */
async function handleBackupData(event) {
  try {
    const { filePath } = await dialog.showSaveDialog({
      title: 'Backup Data',
      defaultPath: `food_desk_backup_${new Date().toISOString().split('T')[0]}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    });

    if (!filePath) {
      return { success: false, error: 'Backup cancelled' };
    }

    // Flush any pending in-memory writes first
    try { flushSync(); } catch (e) { /* non-fatal */ }

    const dataPath = getStorePath();
    if (!dataPath || !fs.existsSync(dataPath)) {
      return { success: false, error: 'Data file not found' };
    }

    fs.copyFileSync(dataPath, filePath);
    return { success: true };

  } catch (err) {
    console.error('Backup data error:', err);
    return { success: false, error: 'Failed to backup data' };
  }
}

/**
 * Restore data from a backup file, then restart the app
 */
async function handleRestoreData(event) {
  try {
    const { filePaths } = await dialog.showOpenDialog({
      title: 'Restore Data',
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
      properties: ['openFile']
    });

    if (!filePaths || filePaths.length === 0) {
      return { success: false, error: 'Restore cancelled' };
    }

    // Validate the backup file is parseable JSON
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
    } catch (e) {
      return { success: false, error: 'Invalid backup file (not valid JSON)' };
    }
    if (!parsed || typeof parsed !== 'object' || (!parsed.orders && !parsed.settings)) {
      return { success: false, error: 'Invalid backup file (missing data collections)' };
    }

    const dataPath = getStorePath();

    // Keep a safety copy of the current data before overwriting
    if (fs.existsSync(dataPath)) {
      const safetyCopy = `${dataPath}.pre-restore-${Date.now()}.bak`;
      try { flushSync(); } catch (e) { /* non-fatal */ }
      fs.copyFileSync(dataPath, safetyCopy);
    }

    // Close storage, replace the data file, then restart so everything reloads
    closeDatabase();
    fs.copyFileSync(filePaths[0], dataPath);

    const { app } = require('electron');
    app.relaunch();
    app.exit(0);

    return { success: true };

  } catch (err) {
    console.error('Restore data error:', err);
    // Best-effort recovery: reinitialize so the app keeps working
    try { const { app } = require('electron'); await initDatabase(app); } catch (e) { /* ignore */ }
    return { success: false, error: 'Failed to restore data' };
  }
}

module.exports = {
  handleBackupData,
  handleRestoreData,
  handleBackupDb: handleBackupData,
  handleRestoreDb: handleRestoreData
};
