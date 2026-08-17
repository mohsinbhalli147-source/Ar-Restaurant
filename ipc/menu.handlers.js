/**
 * Menu IPC Handlers
 */
const { 
  getData, 
  getItemById, 
  addItem, 
  updateItem, 
  deleteItem, 
  logAudit 
} = require('../database/connection');
const { validateMenuItem } = require('../utils/validators');

/**
 * Get categories
 */
function handleGetCategories() {
  try {
    const categories = getData('categories');
    // Sort by sort_order
    categories.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    return { success: true, data: categories };

  } catch (err) {
    console.error('Get categories error:', err);
    return { success: false, error: 'Failed to fetch categories' };
  }
}

/**
 * Save category
 */
async function handleSaveCategory(event, data) {
  try {
    if (!data || !data.name) {
      return { success: false, error: 'Category name is required' };
    }

    if (data.id) {
      const existing = getItemById('categories', data.id);
      if (!existing) {
        return { success: false, error: 'Category not found' };
      }

      updateItem('categories', data.id, {
        name: data.name,
        icon: data.icon,
        color: data.color,
        image: data.image,
        active: data.active
      });
      
      logAudit(null, 'update_category', 'categories', data.id, existing, data);
    } else {
      const result = addItem('categories', {
        name: data.name,
        icon: data.icon,
        color: data.color,
        image: data.image,
        sort_order: data.sort_order || 0,
        active: data.active !== undefined ? data.active : 1
      });
      
      logAudit(null, 'create_category', 'categories', result.id, null, data);
    }

    // Sync to Firebase
    try {
      const { syncCategories } = require('../firebase-service');
      const allCategories = getData('categories');
      allCategories.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      await syncCategories(allCategories);
    } catch (err) {
      console.error('Error syncing categories to Firebase:', err);
    }

    return { success: true };

  } catch (err) {
    console.error('Save category error:', err);
    return { success: false, error: 'Failed to save category' };
  }
}

/**
 * Delete category
 */
function handleDeleteCategory(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'Category ID is required' };
    }

    const existing = getItemById('categories', id);
    if (!existing) {
      return { success: false, error: 'Category not found' };
    }

    // Delete related data explicitly to avoid foreign key issues
    const menuItems = getData('menuItems').filter(item => item.category_id === id);
    for (const item of menuItems) {
      // Delete recipes
      const recipes = getData('recipes').filter(r => r.menu_item_id === item.id);
      recipes.forEach(recipe => deleteItem('recipes', recipe.id));
      
      // Delete item extras
      const extras = getData('itemExtras').filter(e => e.item_id === item.id);
      extras.forEach(extra => deleteItem('itemExtras', extra.id));
      
      // Delete item sizes
      const sizes = getData('itemSizes').filter(s => s.item_id === item.id);
      sizes.forEach(size => deleteItem('itemSizes', size.id));
      
      // Don't delete order_items, just set item_id to null to preserve order history
      const orderItems = getData('orderItems').filter(oi => oi.item_id === item.id);
      orderItems.forEach(oi => updateItem('orderItems', oi.id, { item_id: null }));
      
      // Delete menu item
      deleteItem('menuItems', item.id);
    }
    
    deleteItem('categories', id);
    logAudit(null, 'delete_category', 'categories', id, existing, null);

    return { success: true };

  } catch (err) {
    console.error('Delete category error:', err);
    return { success: false, error: 'Failed to delete category: ' + err.message };
  }
}

/**
 * Get menu items
 */
function handleGetMenuItems(event, categoryId) {
  try {
    let items;
    const categories = getData('categories');
    const menuItems = getData('menuItems');
    const itemSizes = getData('itemSizes');
    const itemExtras = getData('itemExtras');
    
    if (categoryId) {
      items = menuItems.filter(item => item.category_id === categoryId);
    } else {
      items = menuItems;
    }
    
    // Add category name and sort
    items = items.map(item => {
      const category = categories.find(c => c.id === item.category_id);
      return {
        ...item,
        category_name: category ? category.name : null
      };
    });
    
    // Sort by category sort_order then by name
    items.sort((a, b) => {
      const catA = categories.find(c => c.id === a.category_id);
      const catB = categories.find(c => c.id === b.category_id);
      const sortOrderA = catA ? (catA.sort_order || 0) : 0;
      const sortOrderB = catB ? (catB.sort_order || 0) : 0;
      
      if (sortOrderA !== sortOrderB) {
        return sortOrderA - sortOrderB;
      }
      return (a.name || '').localeCompare(b.name || '');
    });
    
    // Add sizes and extras
    return { 
      success: true, 
      data: items.map(item => ({
        ...item,
        sizes: itemSizes.filter(size => size.item_id === item.id),
        extras: itemExtras.filter(extra => extra.item_id === item.id)
      }))
    };

  } catch (err) {
    console.error('Get menu items error:', err);
    return { success: false, error: 'Failed to fetch menu items' };
  }
}

/**
 * Save menu item
 */
async function handleSaveMenuItem(event, data) {
  try {
    const validation = validateMenuItem(data);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    let itemId = data.id;

    if (itemId) {
      const existing = getItemById('menuItems', itemId);
      if (!existing) {
        return { success: false, error: 'Menu item not found' };
      }

      updateItem('menuItems', itemId, {
        category_id: data.category_id,
        name: data.name,
        description: data.description,
        base_price: data.base_price,
        image: data.image,
        has_sizes: data.has_sizes,
        active: data.active
      });
      
      // Delete existing sizes and extras
      const itemSizes = getData('itemSizes').filter(s => s.item_id === itemId);
      itemSizes.forEach(size => deleteItem('itemSizes', size.id));
      
      const itemExtras = getData('itemExtras').filter(e => e.item_id === itemId);
      itemExtras.forEach(extra => deleteItem('itemExtras', extra.id));
      
      logAudit(null, 'update_menu_item', 'menu_items', itemId, existing, data);
    } else {
      const result = addItem('menuItems', {
        category_id: data.category_id,
        name: data.name,
        description: data.description,
        base_price: data.base_price,
        image: data.image,
        has_sizes: data.has_sizes,
        active: data.active !== undefined ? data.active : 1
      });
      itemId = result.id;
      
      logAudit(null, 'create_menu_item', 'menu_items', itemId, null, data);
    }

    if (data.sizes && data.sizes.length > 0) {
      data.sizes.forEach(s => {
        addItem('itemSizes', {
          item_id: itemId,
          name: s.name,
          price: s.price
        });
      });
    }

    if (data.extras && data.extras.length > 0) {
      data.extras.forEach(ex => {
        addItem('itemExtras', {
          item_id: itemId,
          name: ex.name,
          price: ex.price
        });
      });
    }

    // Sync to Firebase
    try {
      const { syncMenuItems } = require('../firebase-service');
      const allMenuItems = getData('menuItems');
      const categories = getData('categories');
      const itemSizes = getData('itemSizes');
      const itemExtras = getData('itemExtras');
      
      const menuItemsWithDetails = allMenuItems.map(item => {
        const category = categories.find(c => c.id === item.category_id);
        return {
          ...item,
          category_name: category ? category.name : null,
          sizes: itemSizes.filter(s => s.item_id === item.id),
          extras: itemExtras.filter(e => e.item_id === item.id)
        };
      });
      
      // Sort by category sort_order then by name
      menuItemsWithDetails.sort((a, b) => {
        const catA = categories.find(c => c.id === a.category_id);
        const catB = categories.find(c => c.id === b.category_id);
        const sortOrderA = catA ? (catA.sort_order || 0) : 0;
        const sortOrderB = catB ? (catB.sort_order || 0) : 0;
        
        if (sortOrderA !== sortOrderB) {
          return sortOrderA - sortOrderB;
        }
        return (a.name || '').localeCompare(b.name || '');
      });
      
      await syncMenuItems(menuItemsWithDetails);
    } catch (err) {
      console.error('Error syncing menu items to Firebase:', err);
    }

    return { success: true, id: itemId };

  } catch (err) {
    console.error('Save menu item error:', err);
    return { success: false, error: 'Failed to save menu item' };
  }
}

/**
 * Delete menu item
 */
function handleDeleteMenuItem(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'Menu item ID is required' };
    }

    const existing = getItemById('menuItems', id);
    if (!existing) {
      return { success: false, error: 'Menu item not found' };
    }

    // Delete related data
    const itemSizes = getData('itemSizes').filter(s => s.item_id === id);
    itemSizes.forEach(size => deleteItem('itemSizes', size.id));
    
    const itemExtras = getData('itemExtras').filter(e => e.item_id === id);
    itemExtras.forEach(extra => deleteItem('itemExtras', extra.id));
    
    const recipes = getData('recipes').filter(r => r.menu_item_id === id);
    recipes.forEach(recipe => deleteItem('recipes', recipe.id));

    deleteItem('menuItems', id);
    logAudit(null, 'delete_menu_item', 'menu_items', id, existing, null);

    return { success: true };

  } catch (err) {
    console.error('Delete menu item error:', err);
    return { success: false, error: 'Failed to delete menu item' };
  }
}

module.exports = {
  handleGetCategories,
  handleSaveCategory,
  handleDeleteCategory,
  handleGetMenuItems,
  handleSaveMenuItem,
  handleDeleteMenuItem
};
