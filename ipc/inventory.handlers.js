/**
 * Inventory IPC Handlers
 */
const {
  getData,
  getItemById,
  addItem,
  updateItem,
  deleteItem,
  queryItems,
  logAudit
} = require('../database/connection');
const { validateInventory } = require('../utils/validators');

/**
 * Get all inventory items
 */
function handleGetInventory() {
  try {
    const inventory = [...getData('inventory')]
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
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

    if (data.id) {
      const existing = getItemById('inventory', data.id);
      if (!existing) {
        return { success: false, error: 'Inventory item not found' };
      }

      updateItem('inventory', data.id, {
        name: data.name,
        unit: data.unit,
        quantity: Number(data.quantity) || 0,
        min_quantity: Number(data.min_quantity) || 0,
        cost_per_unit: Number(data.cost_per_unit) || 0
      });

      logAudit(null, 'update_inventory', 'inventory', data.id, existing, data);
    } else {
      const result = addItem('inventory', {
        name: data.name,
        unit: data.unit,
        quantity: Number(data.quantity) || 0,
        min_quantity: Number(data.min_quantity) || 0,
        cost_per_unit: Number(data.cost_per_unit) || 0
      });

      logAudit(null, 'create_inventory', 'inventory', result.id, null, data);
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

    const existing = getItemById('inventory', id);
    if (!existing) {
      return { success: false, error: 'Inventory item not found' };
    }

    deleteItem('inventory', id);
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

    const existing = getItemById('inventory', id);
    if (!existing) {
      return { success: false, error: 'Inventory item not found' };
    }

    updateItem('inventory', id, {
      quantity: (existing.quantity || 0) + Number(quantity)
    });

    addItem('inventoryLog', {
      inventory_id: id,
      type: 'add',
      quantity: Number(quantity),
      notes: notes || ''
    });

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

    const inventory = getData('inventory');
    const inventoryById = new Map(inventory.map(i => [i.id, i]));

    const recipes = queryItems('recipes', r => r.menu_item_id == itemId).map(r => {
      const inv = inventoryById.get(r.inventory_id);
      return {
        ...r,
        ingredient_name: inv ? inv.name : null,
        unit: inv ? inv.unit : null
      };
    });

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

    // Delete existing recipes for this item, then insert the new list
    queryItems('recipes', r => r.menu_item_id == item_id)
      .forEach(r => deleteItem('recipes', r.id));

    for (const i of ingredients) {
      addItem('recipes', {
        menu_item_id: item_id,
        inventory_id: i.inventory_id,
        quantity: Number(i.quantity) || 0
      });
    }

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
