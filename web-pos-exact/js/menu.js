async function loadMenu() {
  const el = document.getElementById('page-menu');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">🍽️ Menu Management</div>
        <div class="page-subtitle">Configure categories, items, sizes, prices, and inventory recipes</div>
      </div>
    </div>
    
    <div class="dashboard-grid" style="grid-template-columns: 1fr 1.8fr; gap: 20px; align-items: start;">
      <!-- Categories Section -->
      <div class="card">
        <div class="flex-between mb-16">
          <div class="card-title" style="margin:0;"><span class="card-title-icon">📁</span>Categories</div>
          <button class="btn btn-primary btn-sm" onclick="editCategory(null)">+ Add Category</button>
        </div>
        <div id="categories-list">
          <div class="page-loading" style="height:100px;"><div class="loading-spinner"></div></div>
        </div>
      </div>
      
      <!-- Menu Items Section -->
      <div class="card">
        <div class="flex-between mb-16">
          <div class="card-title" style="margin:0;"><span class="card-title-icon">🍔</span>Menu Items</div>
          <button class="btn btn-primary btn-sm" onclick="editMenuItem(null)">+ Add Item</button>
        </div>
        <div class="flex-row mb-12" style="gap:12px;">
          <select class="form-control" id="menu-cat-filter" onchange="loadMenuItems()" style="flex:1;">
            <option value="">All Categories</option>
          </select>
          <div class="search-bar" style="width:200px;">
            <span class="search-icon">🔍</span>
            <input type="text" id="menu-item-search" placeholder="Search items..." oninput="searchMenuItems(this.value)">
          </div>
        </div>
        <div id="menu-items-list">
          <div class="page-loading" style="height:150px;"><div class="loading-spinner"></div></div>
        </div>
      </div>
    </div>
  `;
  
  await Promise.all([loadCategories(), loadMenuItems()]);
}

async function loadCategories() {
  const cats = await window.api.getCategories();
  const el = document.getElementById('categories-list');
  if (!el) return;
  
  // Populate filter dropdown
  const filterSel = document.getElementById('menu-cat-filter');
  if (filterSel) {
    const current = filterSel.value;
    filterSel.innerHTML = '<option value="">All Categories</option>' +
      cats.map(c => `<option value="${c.id}" ${current == c.id ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');
  }
  
  if (cats.length === 0) {
    el.innerHTML = `
      <div class="empty-state" style="padding:20px 0;">
        <div class="empty-state-icon" style="font-size:32px;">📁</div>
        <div class="empty-state-desc">No categories defined yet.</div>
      </div>`;
    return;
  }
  
  el.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">
    ${cats.map(c => `
      <div class="flex-between" style="padding:12px 14px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;transition:all 0.2s;" onmouseenter="this.style.borderColor='var(--accent)'" onmouseleave="this.style.borderColor='var(--border)'">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:24px;width:36px;height:36px;border-radius:8px;background:${c.color}15;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${c.icon}</span>
          <div>
            <div style="font-weight:700;font-size:14px;">${c.name}</div>
            <div style="font-size:11px;margin-top:2px;">
              ${c.active 
                ? '<span class="status-badge paid" style="font-size:9px;padding:1px 6px;">Active</span>' 
                : '<span class="status-badge cancelled" style="font-size:9px;padding:1px 6px;">Inactive</span>'}
            </div>
          </div>
        </div>
        <div class="flex-row" style="gap:6px;">
          <button class="btn btn-secondary btn-sm" onclick="editCategory(${c.id})" style="padding:5px 10px;">✏️</button>
          ${APP.user?.role === 'admin' ? `<button class="btn btn-danger btn-sm" onclick="deleteCategory(${c.id})" style="padding:5px 10px;">🗑️</button>` : ''}
        </div>
      </div>`).join('')}
  </div>`;
}

async function loadMenuItems() {
  const catId = document.getElementById('menu-cat-filter')?.value;
  const items = await window.api.getMenuItems(catId || null);
  const el = document.getElementById('menu-items-list');
  if (!el) return;
  
  window._menuItemsList = items;
  renderMenuItemsTable(items);
}

function renderMenuItemsTable(items) {
  const el = document.getElementById('menu-items-list');
  if (!el) return;

  if (items.length === 0) {
    el.innerHTML = `
      <div class="empty-state" style="padding:30px 0;">
        <div class="empty-state-icon" style="font-size:40px;">🍔</div>
        <div class="empty-state-title">No Menu Items</div>
        <div class="empty-state-desc">No items found matching the filter criteria.</div>
      </div>`;
    return;
  }
  
  el.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Item Details</th>
            <th>Category</th>
            <th>Base Price</th>
            <th>Sizes</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="menu-items-tbody">
          ${items.map(i => {
            const hasRecipe = i.has_recipe ? '🧪' : '';
            return `
            <tr data-name="${i.name.toLowerCase()}">
              <td>
                <div class="flex-row" style="gap:10px;">
                  ${i.image 
                    ? `<img src="${i.image}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid var(--border);" onerror="this.style.display='none'">` 
                    : `<span style="font-size:20px;width:36px;height:36px;background:var(--bg-tertiary);border-radius:50%;display:flex;align-items:center;justify-content:center;">🍽️</span>`}
                  <div>
                    <span style="font-weight:700;font-size:13px;">${i.name}</span>
                    ${i.description ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${i.description}</div>` : ''}
                  </div>
                </div>
              </td>
              <td><span class="badge badge-gray" style="font-weight:700;">${i.category_name || '—'}</span></td>
              <td class="font-mono" style="font-weight:700;color:var(--accent);">${i.has_sizes ? 'Variable' : currency(i.base_price)}</td>
              <td>${i.has_sizes ? `<span class="badge badge-blue">${i.sizes?.length || 0} sizes</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
              <td>
                ${i.active 
                  ? '<span class="status-badge paid" style="font-size:10px;padding:2px 8px;">Active</span>' 
                  : '<span class="status-badge cancelled" style="font-size:10px;padding:2px 8px;">Inactive</span>'}
              </td>
              <td>
                <div class="flex-row" style="gap:4px;">
                  <button class="btn btn-secondary btn-sm" onclick="editMenuItem(${i.id})" title="Edit Item">✏️</button>
                  <button class="btn btn-secondary btn-sm" onclick="editRecipe(${i.id}, '${i.name.replace(/'/g,"\\'")}')" title="Recipe/Ingredients">🧪 Recipe</button>
                  ${APP.user?.role === 'admin' ? `<button class="btn btn-danger btn-sm" onclick="deleteMenuItem(${i.id})" title="Delete Item">🗑️</button>` : ''}
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function searchMenuItems(query) {
  const q = query.toLowerCase();
  const rows = document.querySelectorAll('#menu-items-tbody tr');
  rows.forEach(row => {
    row.style.display = row.dataset.name.includes(q) ? '' : 'none';
  });
}

async function editCategory(id) {
  const cats = await window.api.getCategories();
  const cat = id ? cats.find(c => c.id === id) : null;
  
  openModal(cat ? 'Edit Category' : 'Add Category', `
    <div class="form-group">
      <label>Category Name *</label>
      <input class="form-control" id="cat-name" value="${cat?.name || ''}" placeholder="e.g. Pizzas, Desserts">
    </div>
    <div class="form-row mt-12">
      <div class="form-group">
        <label>Icon (Emoji)</label>
        <input class="form-control" id="cat-icon" value="${cat?.icon || '🍽️'}" placeholder="🍕, 🍔, 🥤">
      </div>
      <div class="form-group">
        <label>Theme Color</label>
        <input class="form-control" type="color" id="cat-color" value="${cat?.color || '#FF6B35'}" style="height:40px;padding:2px;">
      </div>
    </div>
    <div class="form-group mt-12">
      <label>Category Image URL (Optional)</label>
      <input class="form-control" id="cat-image" value="${cat?.image || ''}" placeholder="https://example.com/category.jpg">
    </div>
    <div class="form-group mt-12">
      <label>Status</label>
      <select class="form-control" id="cat-active">
        <option value="1" ${cat?.active !== 0 ? 'selected' : ''}>✅ Active</option>
        <option value="0" ${cat?.active === 0 ? 'selected' : ''}>❌ Inactive</option>
      </select>
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveCategory(${id || 'null'})">💾 Save Category</button>
    </div>
  `);
}

async function saveCategory(id) {
  const data = {
    id: id || null,
    name: document.getElementById('cat-name').value.trim(),
    icon: document.getElementById('cat-icon').value.trim(),
    color: document.getElementById('cat-color').value,
    image: document.getElementById('cat-image').value.trim(),
    active: parseInt(document.getElementById('cat-active').value),
  };
  if (!data.name) { toast('Category name is required', 'error'); return; }
  
  await window.api.saveCategory(data);
  closeModal();
  toast('Category saved successfully', 'success');
  await Promise.all([loadCategories(), loadMenuItems()]);
}

async function deleteCategory(id) {
  if (!confirm('⚠️ Delete Category?\n\nThis will delete all items inside this category too! This cannot be undone.\n\nContinue?')) return;
  try {
    await window.api.deleteCategory(id);
    toast('Category and its items deleted', 'success');
    await Promise.all([loadCategories(), loadMenuItems()]);
  } catch (err) {
    toast(`Error: ${err.message}`, 'error');
  }
}

async function editMenuItem(id) {
  const cats = await window.api.getCategories();
  if (cats.length === 0) {
    toast('Please add a category first!', 'warning');
    return;
  }

  let item = null;
  if (id) {
    const items = await window.api.getMenuItems();
    item = items.find(i => i.id === id);
  }
  
  const catOptions = cats.map(c => `<option value="${c.id}" ${item?.category_id === c.id ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');
  
  const sizesHtml = (item?.sizes || []).map((s, i) => `
    <div class="flex-row size-row mt-4" data-idx="${i}" style="gap:8px;">
      <input class="form-control" placeholder="Size (e.g. Small, Medium)" value="${s.name}" style="flex:1">
      <input class="form-control" placeholder="Price" type="number" value="${s.price}" style="width:100px">
      <button class="btn btn-danger btn-sm btn-icon" onclick="this.closest('.size-row').remove()">✕</button>
    </div>`).join('');
  
  const extrasHtml = (item?.extras || []).map((ex, i) => `
    <div class="flex-row extra-row mt-4" data-idx="${i}" style="gap:8px;">
      <input class="form-control" placeholder="Extra option name (e.g. Extra Cheese)" value="${ex.name}" style="flex:1">
      <input class="form-control" placeholder="Price" type="number" value="${ex.price}" style="width:100px">
      <button class="btn btn-danger btn-sm btn-icon" onclick="this.closest('.extra-row').remove()">✕</button>
    </div>`).join('');
  
  openModal(item ? 'Edit Menu Item' : 'Add Menu Item', `
    <div class="form-row">
      <div class="form-group">
        <label>Item Name *</label>
        <input class="form-control" id="mi-name" value="${item?.name || ''}" placeholder="e.g. Chicken Tikka Pizza">
      </div>
      <div class="form-group">
        <label>Category</label>
        <select class="form-control" id="mi-category">${catOptions}</select>
      </div>
    </div>
    <div class="form-group mt-12">
      <label>Description</label>
      <input class="form-control" id="mi-desc" value="${item?.description || ''}" placeholder="Brief details about ingredients/taste">
    </div>
    <div class="form-group mt-12">
      <label>Item Image URL (Optional)</label>
      <input class="form-control" id="mi-image" value="${item?.image || ''}" placeholder="https://example.com/pizza.jpg">
    </div>
    <div class="form-row mt-12">
      <div class="form-group">
        <label>Price Configuration</label>
        <select class="form-control" id="mi-has-sizes" onchange="toggleSizesSection()">
          <option value="0" ${!item?.has_sizes ? 'selected' : ''}>Single Base Price</option>
          <option value="1" ${item?.has_sizes ? 'selected' : ''}>Multiple Sizes &amp; Prices</option>
        </select>
      </div>
      <div class="form-group" id="base-price-section" ${item?.has_sizes ? 'style="display:none"' : ''}>
        <label>Base Price</label>
        <input class="form-control" type="number" id="mi-price" value="${item?.base_price || 0}" min="0">
      </div>
      <div class="form-group">
        <label>Status</label>
        <select class="form-control" id="mi-active">
          <option value="1" ${item?.active !== 0 ? 'selected' : ''}>✅ Active</option>
          <option value="0" ${item?.active === 0 ? 'selected' : ''}>❌ Inactive</option>
        </select>
      </div>
    </div>
    
    <!-- Sizes Section -->
    <div id="sizes-section" ${!item?.has_sizes ? 'style="display:none"' : ''} style="margin-top:16px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;padding:16px;">
      <div class="flex-between mb-8">
        <label style="font-weight:700;font-size:13px;color:var(--text-secondary);">Sizes &amp; Prices</label>
        <button class="btn btn-secondary btn-sm" onclick="addSizeRow()">+ Add Size</button>
      </div>
      <div id="sizes-list" style="display:flex;flex-direction:column;gap:6px;">${sizesHtml}</div>
    </div>
    
    <!-- Extras Section -->
    <div style="margin-top:16px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:12px;padding:16px;">
      <div class="flex-between mb-8">
        <label style="font-weight:700;font-size:13px;color:var(--text-secondary);">Extra Add-ons / Options</label>
        <button class="btn btn-secondary btn-sm" onclick="addExtraRow()">+ Add Extra</button>
      </div>
      <div id="extras-list-mi" style="display:flex;flex-direction:column;gap:6px;">${extrasHtml}</div>
    </div>
    
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveMenuItem(${id || 'null'})">💾 Save Item</button>
    </div>
  `, 'modal-lg');
}

window.toggleSizesSection = function() {
  const hasSizes = document.getElementById('mi-has-sizes')?.value === '1';
  document.getElementById('sizes-section').style.display = hasSizes ? 'block' : 'none';
  document.getElementById('base-price-section').style.display = hasSizes ? 'none' : 'block';
};

window.addSizeRow = function() {
  const div = document.createElement('div');
  div.className = 'flex-row size-row';
  div.style.gap = '8px';
  div.innerHTML = `
    <input class="form-control" placeholder="Size (e.g. Small)" style="flex:1">
    <input class="form-control" placeholder="Price" type="number" style="width:100px">
    <button class="btn btn-danger btn-sm btn-icon" onclick="this.closest('.size-row').remove()">✕</button>`;
  document.getElementById('sizes-list').appendChild(div);
};

window.addExtraRow = function() {
  const div = document.createElement('div');
  div.className = 'flex-row extra-row';
  div.style.gap = '8px';
  div.innerHTML = `
    <input class="form-control" placeholder="Extra option name (e.g. Extra Cheese)" style="flex:1">
    <input class="form-control" placeholder="Price" type="number" style="width:100px">
    <button class="btn btn-danger btn-sm btn-icon" onclick="this.closest('.extra-row').remove()">✕</button>`;
  document.getElementById('extras-list-mi').appendChild(div);
};

async function saveMenuItem(id) {
  const hasSizes = document.getElementById('mi-has-sizes').value === '1';
  const sizes = [];
  const extras = [];
  
  document.querySelectorAll('.size-row').forEach(row => {
    const inputs = row.querySelectorAll('input');
    if (inputs[0].value && inputs[1].value) {
      sizes.push({ name: inputs[0].value.trim(), price: parseFloat(inputs[1].value) });
    }
  });
  
  document.querySelectorAll('.extra-row').forEach(row => {
    const inputs = row.querySelectorAll('input');
    if (inputs[0].value) {
      extras.push({ name: inputs[0].value.trim(), price: parseFloat(inputs[1].value || 0) });
    }
  });
  
  const data = {
    id: id || null,
    category_id: parseInt(document.getElementById('mi-category').value),
    name: document.getElementById('mi-name').value.trim(),
    description: document.getElementById('mi-desc').value.trim(),
    image: document.getElementById('mi-image').value.trim(),
    base_price: parseFloat(document.getElementById('mi-price')?.value || 0),
    has_sizes: hasSizes ? 1 : 0,
    active: parseInt(document.getElementById('mi-active').value),
    sizes,
    extras,
  };
  
  if (!data.name) { toast('Item name is required', 'error'); return; }
  
  await window.api.saveMenuItem(data);
  closeModal();
  toast('Menu item saved successfully', 'success');
  loadMenuItems();
}

async function deleteMenuItem(id) {
  if (!confirm('Are you sure you want to delete this menu item?')) return;
  await window.api.deleteMenuItem(id);
  toast('Menu item deleted', 'success');
  loadMenuItems();
}

async function editRecipe(itemId, itemName) {
  const [inventory, recipes] = await Promise.all([
    window.api.getInventory(),
    window.api.getRecipes(itemId)
  ]);
  
  const invOptions = inventory.map(i => `<option value="${i.id}">${i.name} (${i.unit})</option>`).join('');
  
  const recipeRows = recipes.map((r, i) => `
    <div class="flex-row recipe-row mt-4" style="gap:8px;">
      <select class="form-control" style="flex:1">${inventory.map(inv => `<option value="${inv.id}" ${inv.id === r.inventory_id ? 'selected' : ''}>${inv.name} (${inv.unit})</option>`).join('')}</select>
      <input class="form-control" type="number" placeholder="Qty" value="${r.quantity}" style="width:100px">
      <button class="btn btn-danger btn-sm btn-icon" onclick="this.closest('.recipe-row').remove()">✕</button>
    </div>`).join('');
  
  openModal(`Recipe Ingredients — ${itemName}`, `
    <p style="color:var(--text-muted);font-size:13px;margin-bottom:16px;line-height:1.5;">
      Define raw ingredients used per portion of this item. Stock quantities will be deducted automatically upon sale.
    </p>
    <div id="recipe-rows" style="display:flex;flex-direction:column;gap:6px;">${recipeRows}</div>
    <button class="btn btn-secondary btn-sm mt-12" onclick="addRecipeRow('${invOptions.replace(/'/g,"\\'")}')">+ Add Ingredient</button>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveRecipe(${itemId})">💾 Save Recipe</button>
    </div>
  `);
}

window.addRecipeRow = function(invOptions) {
  const div = document.createElement('div');
  div.className = 'flex-row recipe-row';
  div.style.gap = '8px';
  div.innerHTML = `
    <select class="form-control" style="flex:1">${invOptions}</select>
    <input class="form-control" type="number" placeholder="Qty" value="1" style="width:100px">
    <button class="btn btn-danger btn-sm btn-icon" onclick="this.closest('.recipe-row').remove()">✕</button>`;
  document.getElementById('recipe-rows').appendChild(div);
};

async function saveRecipe(itemId) {
  const ingredients = [];
  document.querySelectorAll('.recipe-row').forEach(row => {
    const sel = row.querySelector('select');
    const inp = row.querySelector('input');
    if (sel && inp) {
      ingredients.push({ inventory_id: parseInt(sel.value), quantity: parseFloat(inp.value || 1) });
    }
  });
  await window.api.saveRecipe({ item_id: itemId, ingredients });
  closeModal();
  toast('Recipe ingredients saved successfully', 'success');
}
