async function loadUsers() {
  if (APP.user?.role === 'cashier') {
    document.getElementById('page-users').innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🔒</div>
        <div class="empty-state-title">Access Denied</div>
        <div class="empty-state-desc">You don't have permission to manage users.</div>
      </div>`;
    return;
  }

  const el = document.getElementById('page-users');
  el.innerHTML = `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-title">👤 User Management</div>
        <div class="page-subtitle">Manage staff accounts and access levels</div>
      </div>
      <button class="btn btn-primary" onclick="editUser(null)">+ Add User</button>
    </div>
    <div id="users-container">
      <div class="page-loading"><div class="loading-spinner"></div><span>Loading users...</span></div>
    </div>
  `;
  refreshUsers();
}

async function refreshUsers() {
  const users = await window.api.getUsers();
  const el = document.getElementById('users-container');
  if (!el) return;

  const roleColors = { admin: '#8B5CF6', manager: '#3B82F6', cashier: '#10B981' };
  const initials = name => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  el.innerHTML = `
    <div class="card">
      <div class="card-title"><span class="card-title-icon">👥</span>Staff Members (${users.length})</div>
      ${users.length === 0
        ? `<div class="empty-state" style="padding:30px 0;">
            <div class="empty-state-icon">👤</div>
            <div class="empty-state-title">No Users Found</div>
            <button class="btn btn-primary" onclick="editUser(null)">+ Add First User</button>
          </div>`
        : `<div style="display:flex;flex-direction:column;gap:10px;">
            ${users.map(u => `
              <div class="user-card">
                <div class="user-avatar-lg" style="background:${roleColors[u.role] || '#888'};width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;color:white;flex-shrink:0;">
                  ${initials(u.name)}
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:700;font-size:15px;">${u.name}</div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">${u.email || u.username}</div>
                </div>
                <div class="flex-row" style="gap:8px;flex-shrink:0;">
                  <span class="user-role-badge ${u.role}">${u.role}</span>
                  ${u.active
                    ? '<span class="status-badge paid" style="font-size:10px;padding:3px 10px;">Active</span>'
                    : '<span class="status-badge cancelled" style="font-size:10px;padding:3px 10px;">Inactive</span>'}
                  <div class="flex-row" style="gap:6px;">
                    <button class="btn btn-secondary btn-sm" onclick="editUser(${u.id})">✏️ Edit</button>
                    ${u.id !== APP.user?.id
                      ? `<button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id})">🗑️</button>`
                      : '<span class="badge badge-blue" style="font-size:11px;">You</span>'}
                  </div>
                </div>
              </div>`).join('')}
          </div>`
      }
    </div>

    <!-- Permissions Matrix -->
    <div class="card mt-20">
      <div class="card-title"><span class="card-title-icon">🔑</span>Role Permissions Matrix</div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Feature</th>
              <th style="text-align:center;"><span style="color:var(--purple);">Admin</span></th>
              <th style="text-align:center;"><span style="color:var(--blue);">Manager</span></th>
              <th style="text-align:center;"><span style="color:var(--green);">Cashier</span></th>
            </tr>
          </thead>
          <tbody>
            ${[
              ['🛒 POS Orders',          '✅', '✅', '✅'],
              ['📋 View Orders',         '✅', '✅', '✅'],
              ['👨‍🍳 Kitchen Display',     '✅', '✅', '✅'],
              ['📱 Online Orders',        '✅', '✅', '✅'],
              ['🍽️ Menu Management',     '✅', '✅', '❌'],
              ['📦 Inventory',           '✅', '✅', '❌'],
              ['👥 Customers',           '✅', '✅', '❌'],
              ['💸 Expenses',            '✅', '✅', '❌'],
              ['📈 Reports',             '✅', '✅', '❌'],
              ['👤 User Management',     '✅', '❌', '❌'],
              ['⚙️ Settings',            '✅', '❌', '❌'],
            ].map(r => `<tr>
              <td style="font-weight:600;">${r[0]}</td>
              ${r.slice(1).map(v => `<td style="text-align:center;font-size:16px;">${v}</td>`).join('')}
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function editUser(id) {
  const users = await window.api.getUsers();
  const user = id ? users.find(u => u.id === id) : null;

  openModal(user ? 'Edit User' : 'Add Staff User', `
    <div class="form-row">
      <div class="form-group">
        <label>Full Name *</label>
        <input class="form-control" id="usr-name" value="${user?.name || ''}" placeholder="e.g. Ahmed Ali">
      </div>
      <div class="form-group">
        <label>Email *</label>
        <input class="form-control" type="email" id="usr-email" value="${user?.email || ''}" placeholder="e.g. ahmed@example.com">
      </div>
    </div>
    <div class="form-row mt-12">
      <div class="form-group">
        <label>Password ${user ? '(leave blank to keep)' : '*'}</label>
        <input class="form-control" type="password" id="usr-pass" placeholder="${user ? 'Leave blank to keep current' : 'Set password'}">
      </div>
      <div class="form-group">
        <label>Role</label>
        <select class="form-control" id="usr-role">
          <option value="cashier"  ${user?.role === 'cashier'  ? 'selected' : ''}>Cashier</option>
          <option value="manager"  ${user?.role === 'manager'  ? 'selected' : ''}>Manager</option>
          <option value="admin"    ${user?.role === 'admin'    ? 'selected' : ''}>Admin</option>
        </select>
      </div>
    </div>
    <div class="form-group mt-12">
      <label>Account Status</label>
      <select class="form-control" id="usr-active">
        <option value="1" ${user?.active !== 0 ? 'selected' : ''}>✅ Active</option>
        <option value="0" ${user?.active === 0 ? 'selected' : ''}>❌ Inactive</option>
      </select>
    </div>
    <div class="modal-footer" style="padding:16px 0 0;background:transparent;border:none;">
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveUser(${id || 'null'})">💾 Save User</button>
    </div>
  `);
}

async function saveUser(id) {
  const pass = document.getElementById('usr-pass').value;
  const email = document.getElementById('usr-email').value.trim();
  const data = {
    id: id || null,
    name: document.getElementById('usr-name').value.trim(),
    email: email,
    role: document.getElementById('usr-role').value,
    active: parseInt(document.getElementById('usr-active').value),
  };
  
  if (!id && !pass) { toast('Password is required for new users', 'error'); return; }
  if (!data.name || !data.email) { toast('Name and email are required', 'error'); return; }

  try {
    // If Firebase is available, create/update Firebase Auth user
    if (typeof firebase !== 'undefined' && firebase.auth && !id) {
      // Create Firebase user
      const userCredential = await firebase.auth().createUserWithEmailAndPassword(email, pass);
      data.id = userCredential.user.uid;
      
      // Save user data to Firebase Database
      await firebase.database().ref(`users/${data.id}`).set({
        name: data.name,
        email: data.email,
        role: data.role,
        active: data.active,
        created_at: new Date().toISOString()
      });
      
      toast('User created in Firebase successfully', 'success');
    } else if (typeof firebase !== 'undefined' && firebase.auth && id && pass) {
      // Update password for existing user
      const user = firebase.auth().currentUser;
      if (user) {
        await user.updatePassword(pass);
      }
      
      // Update user data in Firebase Database
      await firebase.database().ref(`users/${id}`).update({
        name: data.name,
        email: data.email,
        role: data.role,
        active: data.active
      });
      
      toast('User updated in Firebase successfully', 'success');
    } else {
      // Fallback to local storage
      if (pass) data.password = pass;
      await window.api.saveUser(data);
      toast('User saved locally', 'success');
    }
    
    closeModal();
    refreshUsers();
  } catch (error) {
    toast('Error saving user: ' + error.message, 'error');
  }
}

async function deleteUser(id) {
  if (!confirm('Delete this user? This cannot be undone.')) return;
  
  try {
    // If Firebase is available, delete from Firebase Auth and Database
    if (typeof firebase !== 'undefined' && firebase.auth) {
      await firebase.database().ref(`users/${id}`).remove();
      // Note: Firebase Auth deletion requires admin SDK, so we just remove from database
      toast('User removed from Firebase database', 'success');
    } else {
      await window.api.deleteUser(id);
      toast('User deleted locally', 'success');
    }
    refreshUsers();
  } catch (error) {
    toast('Error deleting user: ' + error.message, 'error');
  }
}
