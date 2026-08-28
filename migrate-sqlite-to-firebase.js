const Database = require('better-sqlite3');
const path = require('path');
const os = require('os');
const { initializeFirebase, syncCategories, syncMenuItems } = require('./firebase-service');

async function migrateData() {
  try {
    console.log('Initializing SQLite database...');
    // Get user data path just like Electron does
    const userDataPath = path.join(os.homedir(), 'AppData', 'Roaming', 'Chef and Choice POS');
    const dbPath = path.join(userDataPath, 'maxro_pos.db');
    console.log('Database path:', dbPath);
    
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');

    console.log('Initializing Firebase...');
    initializeFirebase();
    const { getDatabase, ref, update } = require('firebase/database');
    const firebaseDB = getDatabase();

    // Migrate categories
    console.log('Migrating categories...');
    const categories = db.prepare('SELECT * FROM categories').all();
    console.log(`Found ${categories.length} categories`);
    await syncCategories(categories);

    // Migrate menu items
    console.log('Migrating menu items...');
    const menuItems = db.prepare('SELECT * FROM menu_items').all();
    console.log(`Found ${menuItems.length} menu items`);
    await syncMenuItems(menuItems);

    // Migrate tables
    console.log('Migrating tables...');
    const tables = db.prepare('SELECT * FROM tables').all();
    console.log(`Found ${tables.length} tables`);
    const tablesPayload = {};
    tables.forEach(table => {
      tablesPayload[table.id] = {
        id: table.id,
        name: table.name,
        capacity: table.capacity,
        status: table.status,
        active: table.active
      };
    });
    await update(ref(firebaseDB, 'tables'), tablesPayload);

    // Migrate settings
    console.log('Migrating settings...');
    const settings = db.prepare('SELECT * FROM settings').all();
    console.log(`Found ${settings.length} settings`);
    const settingsPayload = {};
    settings.forEach(setting => {
      settingsPayload[setting.key] = setting.value;
    });
    await update(ref(firebaseDB, 'settings'), settingsPayload);

    console.log('✅ Migration complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

migrateData();