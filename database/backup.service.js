/**
 * Backup Service
 * Handles automatic and manual database backups
 */
const fs = require('fs');
const path = require('path');

/**
 * Perform a database backup
 * @param {Object} app - Electron app instance
 * @param {string} trigger - 'manual', 'daily', or 'on_close'
 */
function performBackup(app, trigger = 'auto') {
  try {
    const dbPath = path.join(app.getPath('userData'), 'maxro_pos.db');
    if (!fs.existsSync(dbPath)) {
      console.warn('Backup failed: Database file not found.');
      return false;
    }

    // Determine backup folder path
    const customBackupDir = 'D:\\MAXRO POS\\Backups';
    const fallbackBackupDir = path.join(app.getPath('documents'), 'MAXRO POS', 'Backups');
    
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
    const backupFileName = `maxro_pos_backup_${trigger}_${dateStr}.db`;
    const destPath = path.join(backupDir, backupFileName);

    fs.copyFileSync(dbPath, destPath);
    console.log(`Database backup successful (${trigger}):`, destPath);
    
    // Clean up old 'auto' or 'on_close' backups if there are more than 30 (retention policy)
    if (trigger !== 'manual') {
      cleanupOldBackups(backupDir);
    }
    
    return true;
  } catch (err) {
    console.error('Database backup error:', err);
    return false;
  }
}

/**
 * Keep only the last 30 backups to save space
 */
function cleanupOldBackups(backupDir) {
  try {
    const files = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('maxro_pos_backup_') && f.endsWith('.db'))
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
 * Schedule daily backups at midnight
 */
function scheduleDailyBackup(app) {
  // Check every hour if a backup is needed today
  setInterval(() => {
    const now = new Date();
    // Run backup at 2 AM
    if (now.getHours() === 2) {
      performBackup(app, 'daily');
    }
  }, 1000 * 60 * 60); 
}

module.exports = {
  performBackup,
  scheduleDailyBackup
};
