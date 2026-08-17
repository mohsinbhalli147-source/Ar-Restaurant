/**
 * Import Updated Menu Script
 * This script will import the updated AR Restaurant menu into the database
 */
const { 
  getData, 
  setData, 
  addItem, 
  updateItem, 
  deleteItem,
  queryItems 
} = require('./simple-storage');
const fs = require('fs');
const path = require('path');

async function importUpdatedMenu() {
  try {
    console.log('Starting menu import process...');
    
    // Read the updated menu JSON
    const menuPath = path.join(__dirname, '../data/ar_restaurant_menu_updated.json');
    const menuData = JSON.parse(fs.readFileSync(menuPath, 'utf8'));
    
    console.log(`Loaded menu with ${menuData.categories.length} categories`);
    
    // Get existing categories and menu items
    const existingCategories = getData('categories');
    const existingMenuItems = getData('menuItems');
    const existingItemSizes = getData('itemSizes');
    const existingItemExtras = getData('itemExtras');
    
    console.log(`Existing categories: ${existingCategories.length}`);
    console.log(`Existing menu items: ${existingMenuItems.length}`);
    
    // Create category name to ID mapping
    const categoryMap = {};
    existingCategories.forEach(cat => {
      categoryMap[cat.name] = cat.id;
    });
    
    let categoriesAdded = 0;
    let categoriesUpdated = 0;
    let itemsAdded = 0;
    let itemsUpdated = 0;
    
    // Process each category
    for (const categoryData of menuData.categories) {
      const categoryName = categoryData.category_name;
      const categoryIcon = categoryData.icon || '🍽️';
      const categoryColor = categoryData.color || '#FF6B35';
      const sortOrder = categoryData.sort_order || 0;
      
      let categoryId;
      
      // Check if category exists
      if (categoryMap[categoryName]) {
        categoryId = categoryMap[categoryName];
        // Update existing category
        updateItem('categories', categoryId, {
          icon: categoryIcon,
          color: categoryColor,
          sort_order: sortOrder
        });
        categoriesUpdated++;
        console.log(`Updated category: ${categoryName}`);
      } else {
        // Create new category
        const newCategory = addItem('categories', {
          name: categoryName,
          icon: categoryIcon,
          color: categoryColor,
          sort_order: sortOrder,
          active: 1
        });
        categoryId = newCategory.id;
        categoryMap[categoryName] = categoryId;
        categoriesAdded++;
        console.log(`Added new category: ${categoryName}`);
      }
      
      // Process items in this category
      for (const itemData of categoryData.items) {
        const itemName = itemData.name;
        const itemPrice = itemData.price;
        const serving = itemData.serving || 'Standard';
        const description = serving;
        const imageUrl = itemData.image_url || null;
        
        // Check if item already exists
        const existingItem = existingMenuItems.find(item => 
          item.name === itemName && item.category_id === categoryId
        );
        
        if (existingItem) {
          // Update existing item
          updateItem('menuItems', existingItem.id, {
            base_price: itemPrice,
            description: description,
            image: imageUrl,
            active: 1
          });
          itemsUpdated++;
          console.log(`Updated item: ${itemName} (Rs. ${itemPrice})`);
        } else {
          // Create new item
          const newItem = addItem('menuItems', {
            category_id: categoryId,
            name: itemName,
            description: description,
            base_price: itemPrice,
            image: imageUrl,
            has_sizes: 0,
            active: 1
          });
          itemsAdded++;
          console.log(`Added new item: ${itemName} (Rs. ${itemPrice})`);
        }
      }
    }
    
    // Clean up old categories that are not in the new menu
    const newCategoryNames = menuData.categories.map(c => c.category_name);
    const categoriesToDelete = existingCategories.filter(cat => 
      !newCategoryNames.includes(cat.name)
    );
    
    for (const categoryToDelete of categoriesToDelete) {
      // Soft delete category (set active to 0)
      updateItem('categories', categoryToDelete.id, { active: 0 });
      console.log(`Soft deleted category: ${categoryToDelete.name}`);
    }
    
    // Update settings to mark menu as updated
    const settings = getData('settings');
    settings['menu_updated'] = new Date().toISOString();
    settings['menu_version'] = 'AR_RESTAURANT_PASRUR_V2';
    setData('settings', settings);
    
    console.log('\n=== Menu Import Summary ===');
    console.log(`Categories added: ${categoriesAdded}`);
    console.log(`Categories updated: ${categoriesUpdated}`);
    console.log(`Categories soft deleted: ${categoriesToDelete.length}`);
    console.log(`Menu items added: ${itemsAdded}`);
    console.log(`Menu items updated: ${itemsUpdated}`);
    console.log(`Total categories: ${menuData.categories.length}`);
    
    // Count total items
    let totalItems = 0;
    menuData.categories.forEach(cat => {
      totalItems += cat.items.length;
    });
    console.log(`Total menu items: ${totalItems}`);
    
    console.log('\nMenu import completed successfully!');
    
    return {
      success: true,
      categoriesAdded,
      categoriesUpdated,
      categoriesDeleted: categoriesToDelete.length,
      itemsAdded,
      itemsUpdated,
      totalCategories: menuData.categories.length,
      totalItems
    };
    
  } catch (err) {
    console.error('Menu import error:', err);
    return {
      success: false,
      error: err.message
    };
  }
}

// Run the import
if (require.main === module) {
  importUpdatedMenu()
    .then(result => {
      if (result.success) {
        console.log('✅ Menu import completed successfully');
        process.exit(0);
      } else {
        console.error('❌ Menu import failed:', result.error);
        process.exit(1);
      }
    })
    .catch(err => {
      console.error('Fatal error:', err);
      process.exit(1);
    });
}

module.exports = { importUpdatedMenu };