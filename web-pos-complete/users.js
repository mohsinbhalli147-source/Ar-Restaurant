// User Management with Role-Based Access
async function initUsers() {
  try {
    const container = document.getElementById('page-users');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">User Management</div>
        <div class="page-subtitle">Manage staff accounts and permissions</div>
      </div>

      <div class="card">
        <div class="flex-between" style="margin-bottom: 20px;">
          <input type="text" class="form-control" id="user-search" placeholder="Search users..." 
                 oninput="searchUsers(this.value)" style="width: 300px;">
          <button class="btn btn-primary" onclick="addUser()">+ Add User</button>
        </div>

        <div id="users-list">
          <div class="loading">Loading users...</div>
        </div>
      </div>
    `;

    await loadUsers();
  } catch (error) {
    console.error('Error initializing users:', error);
  }
}

let allUsers = [];

async function loadUsers() {
  try {
    const snapshot = await get(ref(db, 'users'));
    const data = snapshot.val();
    
    allUsers = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })) : [];
    allUsers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    
    renderUsers(allUsers);
  } catch (error) {
    console.error('Error loading users:', error);
    document.getElementById('users-list').innerHTML = `<div class="error">Error loading users: ${error.message}</div>`;
  }
}

function renderUsers(users) {
  const container = document.getElementById('users-list');
  if (!container) return;

  if (users.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">👥</div>
        <div class="empty-state-title">No users found</div>
      </div>
    `;
    return;
  }

  const getInitials = (name) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const avatarColors = ['#FF6B35', '#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EF4444'];
  const getColor = (id) => avatarColors[id % avatarColors.length];

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>User</th>
          <th>Email</th>
          <th>Role</th>
          <th>Created</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${users.map(user => `
          <tr>
            <td>
              <div class="flex-row">
                <div style="width: 36px; height: 36px; border-radius: 50%; background: ${getColor(user.id)}; display: flex; align-items: center; justify-content: center; font-weight: 800; color: white; font-size: 13px; flex-shrink: 0;">
                  ${getInitials(user.name || 'User')}
                </div>
                <div style="margin-left: 12px;">
                  <div style="font-weight: 700;">${user.name || 'Unknown'}</div>
                </div>
              </div>
            </td>
            <td>${user.email || '—'}</td>
            <td><span class="badge ${getRoleBadge(user.role)}">${user.role || 'staff'}</span></td>
            <td>${formatDate(user.created_at)}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="editUser('${user.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteUser('${user.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function getRoleBadge(role) {
  switch(role) {
    case 'admin': return 'badge-red';
    case 'manager': return 'badge-purple';
    case 'staff': return 'badge-blue';
    default: return 'badge-gray';
  }
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

window.searchUsers = function(query) {
  const searchLower = query.toLowerCase();
  let filtered = allUsers.filter(user => 
    (user.name || '').toLowerCase().includes(searchLower) ||
    (user.email || '').toLowerCase().includes(searchLower)
  );
  renderUsers(filtered);
};

window.addUser = function() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Add User</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Full Name</label>
        <input type="text" class="form-control" id="user-name" placeholder="Enter name">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Email</label>
        <input type="email" class="form-control" id="user-email" placeholder="Enter email">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Password</label>
        <input type="password" class="form-control" id="user-password" placeholder="Create password (min 6 characters)">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Role</label>
        <select class="form-control" id="user-role">
          <option value="staff">Staff</option>
          <option value="manager">Manager</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="saveUser()">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.saveUser = async function() {
  const name = document.getElementById('user-name').value;
  const email = document.getElementById('user-email').value;
  const password = document.getElementById('user-password').value;
  const role = document.getElementById('user-role').value;

  if (!name || !email || !password) {
    alert('Please fill all fields');
    return;
  }

  if (password.length < 6) {
    alert('Password must be at least 6 characters');
    return;
  }

  try {
    // Create Firebase Auth user
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const uid = userCredential.user.uid;

    // Save user data to Firebase
    await set(ref(db, `users/${uid}`), {
      name,
      email,
      role,
      created_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadUsers();
  } catch (error) {
    console.error('Error saving user:', error);
    alert('Error saving user: ' + error.message);
  }
};

window.editUser = async function(userId) {
  const user = allUsers.find(u => u.id == userId);
  if (!user) return;

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.8); display: flex; justify-content: center; align-items: center;
    z-index: 10000;
  `;
  modal.innerHTML = `
    <div style="background: var(--bg-card); padding: 24px; border-radius: var(--radius); max-width: 500px; width: 90%;">
      <h2 style="margin-bottom: 16px;">Edit User</h2>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Full Name</label>
        <input type="text" class="form-control" id="edit-user-name" value="${user.name || ''}">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Email</label>
        <input type="email" class="form-control" id="edit-user-email" value="${user.email || ''}" readonly style="background: var(--bg-tertiary);">
      </div>
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Role</label>
        <select class="form-control" id="edit-user-role">
          <option value="staff" ${user.role === 'staff' ? 'selected' : ''}>Staff</option>
          <option value="manager" ${user.role === 'manager' ? 'selected' : ''}>Manager</option>
          <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </div>
      <div class="flex-row" style="justify-content: flex-end; gap: 12px;">
        <button class="btn btn-secondary" onclick="this.closest('[style*=\"position: fixed\"]').remove()">Cancel</button>
        <button class="btn btn-primary" onclick="updateUser('${userId}')">Update</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
};

window.updateUser = async function(userId) {
  const name = document.getElementById('edit-user-name').value;
  const role = document.getElementById('edit-user-role').value;

  if (!name) {
    alert('Please enter name');
    return;
  }

  try {
    await update(ref(db, `users/${userId}`), {
      name,
      role,
      updated_at: new Date().toISOString()
    });

    document.querySelector('[style*="position: fixed"]').remove();
    loadUsers();
  } catch (error) {
    console.error('Error updating user:', error);
    alert('Error updating user');
  }
};

window.deleteUser = async function(userId) {
  if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) return;

  try {
    await set(ref(db, `users/${userId}`), null);
    loadUsers();
  } catch (error) {
    console.error('Error deleting user:', error);
    alert('Error deleting user');
  }
};

// Export
window.initUsers = initUsers;
