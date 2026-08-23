/**
 * Backup Service
 * Handles automatic and manual backups of the electron-store data file
 */
const fs = require('fs');
const path = require('path');
const { getStorePath, flushSync } = require('./simple-storage');

/**
 * Perform a data backup
 * @param {Object} app - Electron app instance
 * @param {string} trigger - 'manual', 'daily', or 'on_close'
 */
function performBackup(app, trigger = 'auto') {
  try {
    // Flush pending in-memory writes so the backup is current
    try { flushSync(); } catch (e) { /* non-fatal */ }

    const dataPath = getStorePath();
    if (!dataPath || !fs.existsSync(dataPath)) {
      console.warn('Backup skipped: data file not found at', dataPath);
      return false;
    }

    // Determine backup folder path
    const customBackupDir = 'D:\\FOOD DESK\\Backups';
    const fallbackBackupDir = path.join(app.getPath('documents'), 'FOOD DESK', 'Backups');

    let backupDir = customBackupDir;
    try {
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }
    } catch (e) {
      // Fallback to Documents folder if D: drive is unavailable or permission denied
      backupDir = fallbackBackupDir;
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }
    }

    const dateStr = new Date().toISOString().replace(/:/g, '-').split('.')[0];
    const backupFileName = `food_desk_backup_${trigger}_${dateStr}.json`;
    const destPath = path.join(backupDir, backupFileName);

    fs.copyFileSync(dataPath, destPath);
    console.log(`Data backup successful (${trigger}):`, destPath);

    // Clean up old 'auto' or 'on_close' backups if there are more than 30 (retention policy)
    if (trigger !== 'manual') {
      cleanupOldBackups(backupDir);
    }

    return true;
  } catch (err) {
    console.error('Data backup error:', err);
    return false;
  }
}

/**
 * Keep only the last 30 backups to save space
 */
function cleanupOldBackups(backupDir) {
  try {
    const files = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('food_desk_backup_') && f.endsWith('.json'))
      .map(f => ({ name: f, time: fs.statSync(path.join(backupDir, f)).mtime.getTime() }))
      .sort((a, b) => b.time - a.time); // newest first

    if (files.length > 30) {
      const toDelete = files.slice(30);
      toDelete.forEach(file => {
        fs.unlinkSync(path.join(backupDir, file.name));
      });
      console.log(`Cleaned up ${toDelete.length} old backups.`);
    }
  } catch (err) {
    console.error('Error cleaning up backups:', err);
  }
}

/**
 * Schedule daily backups - checks every hour, runs once per day at 2 AM
 */
function scheduleDailyBackup(app) {
  let lastBackupDate = null;
  setInterval(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    // Run backup once per day at 2 AM
    if (now.getHours() === 2 && lastBackupDate !== todayStr) {
      lastBackupDate = todayStr;
      performBackup(app, 'daily');
    }
  }, 1000 * 60 * 60);
}

module.exports = {
  performBackup,
  scheduleDailyBackup
};
