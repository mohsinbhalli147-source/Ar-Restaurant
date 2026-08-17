/**
 * Inventory IPC Handlers
 */
const { getDB, logAudit } = require('../database/connection');
const { validateInventory } = require('../utils/validators');

/**
 * Get all inventory items
 */
function handleGetInventory() {
  try {
    const db = getDB();
    const inventory = db.prepare('SELECT * FROM inventory ORDER BY name').all();
    return { success: true, data: inventory };

  } catch (err) {
    console.error('Get inventory error:', err);
    return { success: false, error: 'Failed to fetch inventory' };
  }
}

/**
 * Save inventory item
 */
function handleSaveInventory(event, data) {
  try {
    const validation = validateInventory(data);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const db = getDB();

    if (data.id) {
      const existing = db.prepare('SELECT * FROM inventory WHERE id = ?').get(data.id);
      if (!existing) {
        return { success: false, error: 'Inventory item not found' };
      }

      db.prepare('UPDATE inventory SET name=?, unit=?, quantity=?, min_quantity=?, cost_per_unit=? WHERE id=?')
        .run(data.name, data.unit, data.quantity, data.min_quantity, data.cost_per_unit, data.id);
      
      logAudit(null, 'update_inventory', 'inventory', data.id, existing, data);
    } else {
      const result = db.prepare('INSERT INTO inventory (name, unit, quantity, min_quantity, cost_per_unit) VALUES (?, ?, ?, ?, ?)')
        .run(data.name, data.unit, data.quantity, data.min_quantity, data.cost_per_unit);
      
      logAudit(null, 'create_inventory', 'inventory', result.lastInsertRowid, null, data);
    }

    return { success: true };

  } catch (err) {
    console.error('Save inventory error:', err);
    return { success: false, error: 'Failed to save inventory item' };
  }
}

/**
 * Delete inventory item
 */
function handleDeleteInventory(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'Inventory ID is required' };
    }

    const db = getDB();
    const existing = db.prepare('SELECT * FROM inventory WHERE id = ?').get(id);
    if (!existing) {
      return { success: false, error: 'Inventory item not found' };
    }

    db.prepare('DELETE FROM inventory WHERE id=?').run(id);
    logAudit(null, 'delete_inventory', 'inventory', id, existing, null);

    return { success: true };

  } catch (err) {
    console.error('Delete inventory error:', err);
    return { success: false, error: 'Failed to delete inventory item' };
  }
}

/**
 * Add stock to inventory
 */
function handleAddStock(event, { id, quantity, notes }) {
  try {
    if (!id || quantity === undefined) {
      return { success: false, error: 'Inventory ID and quantity are required' };
    }

    if (quantity <= 0) {
      return { success: false, error: 'Quantity must be positive' };
    }

    const db = getDB();
    db.prepare('UPDATE inventory SET quantity=quantity+? WHERE id=?').run(quantity, id);
    db.prepare("INSERT INTO inventory_log (inventory_id, type, quantity, notes) VALUES (?, 'add', ?, ?)")
      .run(id, quantity, notes || '');
    
    logAudit(null, 'add_stock', 'inventory', id, null, { quantity, notes });

    return { success: true };

  } catch (err) {
    console.error('Add stock error:', err);
    return { success: false, error: 'Failed to add stock' };
  }
}

/**
 * Get recipes for a menu item
 */
function handleGetRecipes(event, itemId) {
  try {
    if (!itemId) {
      return { success: false, error: 'Item ID is required' };
    }

    const db = getDB();
    const recipes = db.prepare('SELECT r.*, i.name as ingredient_name, i.unit FROM recipes r JOIN inventory i ON r.inventory_id=i.id WHERE r.menu_item_id=?')
      .all(itemId);
    
    return { success: true, data: recipes };

  } catch (err) {
    console.error('Get recipes error:', err);
    return { success: false, error: 'Failed to fetch recipes' };
  }
}

/**
 * Save recipe for a menu item
 */
function handleSaveRecipe(event, { item_id, ingredients }) {
  try {
    if (!item_id || !ingredients) {
      return { success: false, error: 'Item ID and ingredients are required' };
    }

    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return { success: false, error: 'At least one ingredient is required' };
    }

    const db = getDB();
    db.prepare('DELETE FROM recipes WHERE menu_item_id=?').run(item_id);
    
    const ins = db.prepare('INSERT INTO recipes (menu_item_id, inventory_id, quantity) VALUES (?, ?, ?)');
    const tx = db.transaction((list) => { 
      for (const i of list) ins.run(item_id, i.inventory_id, i.quantity); 
    });
    tx(ingredients);
    
    logAudit(null, 'save_recipe', 'recipes', item_id, null, { ingredient_count: ingredients.length });

    return { success: true };

  } catch (err) {
    console.error('Save recipe error:', err);
    return { success: false, error: 'Failed to save recipe' };
  }
}

module.exports = {
  handleGetInventory,
  handleSaveInventory,
  handleDeleteInventory,
  handleAddStock,
  handleGetRecipes,
  handleSaveRecipe
};
