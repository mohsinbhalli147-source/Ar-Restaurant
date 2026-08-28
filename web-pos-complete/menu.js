// Menu Management
async function initMenu() {
  try {
    const menuContainer = document.getElementById('page-menu');
    if (!menuContainer) return;

    menuContainer.innerHTML = `
      <div class="page-header">
        <div class="page-title">Menu Management</div>
        <div class="page-subtitle">Manage categories and menu items</div>
      </div>

      <!-- Categories Section -->
      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="card-title" style="margin: 0;">Categories</div>
          <button class="btn btn-primary" onclick="addCategory()">+ Add Category</button>
        </div>
        <div id="categories-list">
          <div class="loading">Loading categories...</div>
        </div>
      </div>

      <!-- Menu Items Section -->
      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <div class="card-title" style="margin: 0;">Menu Items</div>
          <button class="btn btn-primary" onclick="addMenuItem()">+ Add Item</button>
        </div>
        <div class="flex-row" style="margin-bottom: 16px;">
          <select class="form-control" id="menu-category-filter" onchange="filterMenuItems()" style="width: 150px;">
            <option value="all">All Categories</option>
          </select>
          <input type="text" class="form-control" id="menu-search" placeholder="Search items..." 
                 oninput="searchMenuItems(this.value)" style="width: 200px;">
        </div>
        <div id="menu-items-list">
          <div class="loading">Loading menu items...</div>
        </div>
      </div>
    `;

    loadCategories();
    loadMenuItems();
  } catch (error) {
    console.error('Error initializing menu:', error);
  }
}

let allCategories = [];
let allMenuItems = [];

async function loadCategories() {
  try {
    const categoriesSnapshot = await get(ref(db, 'categories'));
    const categoriesData = categoriesSnapshot.val();
    
    allCategories = categoriesData ? Object.entries(categoriesData).map(([id, v]) => ({ id, ...v })) : [];
    allCategories.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    
    renderCategories();
    updateCategoryFilter();
  } catch (error) {
    console.error('Error loading categories:', error);
    document.getElementById('categories-list').innerHTML = `<div class="error">Error loading categories</div>`;
  }
}

function renderCategories() {
  const container = document.getElementById('categories-list');
  if (!container) return;

  if (allCategories.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📂</div>
        <div class="empty-state-title">No categories found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="grid-4">
      ${allCategories.map(cat => `
        <div class="card" style="margin-bottom: 0;">
          <div class="flex-between" style="margin-bottom: 12px;">
            <strong>${cat.name}</strong>
            <div class="flex-row">
              <button class="btn btn-secondary btn-sm" onclick="editCategory('${cat.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteCategory('${cat.id}')">🗑️</button>
            </div>
          </div>
          <div style="color: var(--text-secondary); font-size: 12px;">
            Order: ${cat.display_order || 0} | Active: ${cat.is_active ? 'Yes' : 'No'}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function updateCategoryFilter() {
  const filter = document.getElementById('menu-category-filter');
  if (!filter) return;

  allCategories.forEach(cat => {
    const option = document.createElement('option');
    option.value = cat.id;
    option.textContent = cat.name;
    filter.appendChild(option);
  });
}

async function loadMenuItems() {
  try {
    const menuSnapshot = await get(ref(db, 'menu_items'));
    const menuData = menuSnapshot.val();
    
    allMenuItems = menuData ? Object.entries(menuData).map(([id, v]) => ({ id, ...v })) : [];
    allMenuItems.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    
    renderMenuItems(allMenuItems);
  } catch (error) {
    console.error('Error loading menu items:', error);
    document.getElementById('menu-items-list').innerHTML = `<div class="error">Error loading menu items</div>`;
  }
}

function renderMenuItems(items) {
  const container = document.getElementById('menu-items-list');
  if (!container) return;

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🍔</div>
        <div class="empty-state-title">No menu items found</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Item Name</th>
          <th>Category</th>
          <th>Price</th>
          <th>Active</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td><strong>${item.name}</strong></td>
            <td>${getCategoryName(item.category_id)}</td>
            <td>Rs. ${parseFloat(item.price || 0).toFixed(2)}</td>
            <td><span class="badge ${item.is_active ? 'badge-green' : 'badge-red'}">${item.is_active ? 'Active' : 'Inactive'}</span></td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="editMenuItem('${item.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteMenuItem('${item.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function getCategoryName(categoryId) {
  const cat = allCategories.find(c => c.id == categoryId);
  return cat ? cat.name : 'N/A';
}

window.filterMenuItems = function() {
  const filter = document.getElementById('menu-category-filter').value;
  let filtered = allMenuItems;
  
  if (filter !== 'all') {
    filtered = allMenuItems.filter(item => item.category_id == filter);
  }
  
  renderMenuItems(filtered);
};

window.searchMenuItems = function(query) {
  const searchLower = query.toLowerCase();
  let filtered = allMenuItems.filter(item => 
    item.name?.toLowerCase().includes(searchLower)
  );
  
  renderMenuItems(filtered);
};

window.addCategory = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 400px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Add Category</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Category Name</label>
        <input type="text" class="form-control" id="new-cat-name" placeholder="Enter name">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Display Order</label>
        <input type="number" class="form-control" id="new-cat-order" value="0">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Icon (emoji)</label>
        <input type="text" class="form-control" id="new-cat-icon" value="🍕">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveCategory()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveCategory = async function() {
  const name = document.getElementById('new-cat-name').value;
  const display_order = parseInt(document.getElementById('new-cat-order').value) || 0;
  const icon = document.getElementById('new-cat-icon').value || '🍕';

  if (!name) {
    alert('Please enter category name');
    return;
  }

  try {
    const categoriesRef = ref(db, 'categories');
    const newCatRef = push(categoriesRef);
    await set(newCatRef, {
      name,
      display_order,
      icon,
      is_active: true,
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadCategories();
  } catch (error) {
    console.error('Error saving category:', error);
    alert('Error saving category');
  }
};

window.editCategory = async function(categoryId) {
  const cat = allCategories.find(c => c.id == categoryId);
  if (!cat) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 400px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Edit Category</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Category Name</label>
        <input type="text" class="form-control" id="edit-cat-name" value="${cat.name}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Display Order</label>
        <input type="number" class="form-control" id="edit-cat-order" value="${cat.display_order || 0}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Icon (emoji)</label>
        <input type="text" class="form-control" id="edit-cat-icon" value="${cat.icon || '🍕'}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>
          <input type="checkbox" id="edit-cat-active" ${cat.is_active ? 'checked' : ''}> Active
        </label>
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateCategory('${categoryId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateCategory = async function(categoryId) {
  const name = document.getElementById('edit-cat-name').value;
  const display_order = parseInt(document.getElementById('edit-cat-order').value) || 0;
  const icon = document.getElementById('edit-cat-icon').value || '🍕';
  const is_active = document.getElementById('edit-cat-active').checked;

  if (!name) {
    alert('Please enter category name');
    return;
  }

  try {
    await update(ref(db, `categories/${categoryId}`), {
      name,
      display_order,
      icon,
      is_active,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadCategories();
  } catch (error) {
    console.error('Error updating category:', error);
    alert('Error updating category');
  }
};

window.deleteCategory = async function(categoryId) {
  if (!confirm('Are you sure you want to delete this category?')) return;

  try {
    await set(ref(db, `categories/${categoryId}`), null);
    loadCategories();
  } catch (error) {
    console.error('Error deleting category:', error);
    alert('Error deleting category');
  }
};

window.addMenuItem = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
      <h2 style="margin-bottom: 16px;">Add Menu Item</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Item Name</label>
        <input type="text" class="form-control" id="new-item-name" placeholder="Enter name">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Category</label>
        <select class="form-control" id="new-item-category">
          ${allCategories.map(cat => `<option value="${cat.id}">${cat.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Price</label>
        <input type="number" class="form-control" id="new-item-price" placeholder="0.00" step="0.01">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Description</label>
        <textarea class="form-control" id="new-item-desc" rows="3" placeholder="Item description"></textarea>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Display Order</label>
        <input type="number" class="form-control" id="new-item-order" value="0">
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveMenuItem()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveMenuItem = async function() {
  const name = document.getElementById('new-item-name').value;
  const category_id = document.getElementById('new-item-category').value;
  const price = parseFloat(document.getElementById('new-item-price').value) || 0;
  const description = document.getElementById('new-item-desc').value;
  const display_order = parseInt(document.getElementById('new-item-order').value) || 0;

  if (!name) {
    alert('Please enter item name');
    return;
  }

  try {
    const menuRef = ref(db, 'menu_items');
    const newItemRef = push(menuRef);
    await set(newItemRef, {
      name,
      category_id,
      price,
      description,
      display_order,
      is_active: true,
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadMenuItems();
  } catch (error) {
    console.error('Error saving menu item:', error);
    alert('Error saving menu item');
  }
};

window.editMenuItem = async function(itemId) {
  const item = allMenuItems.find(i => i.id == itemId);
  if (!item) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
      <h2 style="margin-bottom: 16px;">Edit Menu Item</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Item Name</label>
        <input type="text" class="form-control" id="edit-item-name" value="${item.name}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Category</label>
        <select class="form-control" id="edit-item-category">
          ${allCategories.map(cat => `<option value="${cat.id}" ${cat.id == item.category_id ? 'selected' : ''}>${cat.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Price</label>
        <input type="number" class="form-control" id="edit-item-price" value="${item.price}" step="0.01">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Description</label>
        <textarea class="form-control" id="edit-item-desc" rows="3">${item.description || ''}</textarea>
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Display Order</label>
        <input type="number" class="form-control" id="edit-item-order" value="${item.display_order || 0}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>
          <input type="checkbox" id="edit-item-active" ${item.is_active ? 'checked' : ''}> Active
        </label>
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateMenuItem('${itemId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateMenuItem = async function(itemId) {
  const name = document.getElementById('edit-item-name').value;
  const category_id = document.getElementById('edit-item-category').value;
  const price = parseFloat(document.getElementById('edit-item-price').value) || 0;
  const description = document.getElementById('edit-item-desc').value;
  const display_order = parseInt(document.getElementById('edit-item-order').value) || 0;
  const is_active = document.getElementById('edit-item-active').checked;

  if (!name) {
    alert('Please enter item name');
    return;
  }

  try {
    await update(ref(db, `menu_items/${itemId}`), {
      name,
      category_id,
      price,
      description,
      display_order,
      is_active,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadMenuItems();
  } catch (error) {
    console.error('Error updating menu item:', error);
    alert('Error updating menu item');
  }
};

window.deleteMenuItem = async function(itemId) {
  if (!confirm('Are you sure you want to delete this menu item?')) return;

  try {
    await set(ref(db, `menu_items/${itemId}`), null);
    loadMenuItems();
  } catch (error) {
    console.error('Error deleting menu item:', error);
    alert('Error deleting menu item');
  }
};

// Export
window.initMenu = initMenu;
