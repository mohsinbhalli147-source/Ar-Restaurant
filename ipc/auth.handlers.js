/**
 * Authentication IPC Handlers
 */
const { 
  getData, 
  getItemById, 
  addItem, 
  updateItem, 
  deleteItem, 
  queryItems,
  verifyPassword, 
  hashPassword, 
  logAudit 
} = require('../database/connection');
const { validateUser } = require('../utils/validators');

/**
 * Login handler with proper error handling
 */
async function handleLogin(event, { username, password }) {
  try {
    console.log('Login attempt for username:', username);
    
    if (!username || !password) {
      return { success: false, error: 'Username and password are required' };
    }

    const users = getData('users');
    console.log('Users obtained for login');
    
    const user = users.find(u => u.username === username && (u.active === 1 || u.active === true));
    console.log('User found:', user ? 'Yes' : 'No');

    if (!user) {
      return { success: false, error: 'Invalid username or password' };
    }

    console.log('User password hash type:', typeof user.password);
    
    // Check if password is plain text (for backward compatibility)
    if (user.password === password) {
      console.log('Password is plain text, hashing it now...');
      const hashedPassword = await hashPassword(password);
      updateItem('users', user.id, { password: hashedPassword });
      console.log('Password hashed and updated');
    }
    
    // Verify hashed password
    const isValid = await verifyPassword(password, user.password);
    console.log('Password verification result:', isValid);
    
    if (!isValid) {
      return { success: false, error: 'Invalid username or password' };
    }

    // Log the login
    logAudit(user.id, 'login', 'users', user.id);

    // Return user without password
    const { password: _, ...userWithoutPassword } = user;
    console.log('Login successful for user:', userWithoutPassword.username);
    return { success: true, data: userWithoutPassword };

  } catch (err) {
    console.error('Login error:', err);
    return { success: false, error: 'Login failed. Please try again.' };
  }
}

/**
 * Save/Create user with password hashing
 */
async function handleSaveUser(event, data) {
  try {
    // Validate input
    const validation = validateUser(data);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    if (data.id) {
      // Update existing user
      const existing = getItemById('users', data.id);
      if (!existing) {
        return { success: false, error: 'User not found' };
      }

      const updates = {
        name: data.name,
        username: data.username,
        role: data.role,
        active: data.active
      };

      if (data.password) {
        // Hash new password
        const hashedPassword = await hashPassword(data.password);
        updates.password = hashedPassword;
      }

      updateItem('users', data.id, updates);

      // Log audit
      logAudit(null, 'update_user', 'users', data.id, existing, data);

    } else {
      // Create new user
      const hashedPassword = await hashPassword(data.password);
      const result = addItem('users', {
        name: data.name,
        username: data.username,
        password: hashedPassword,
        role: data.role,
        active: data.active !== undefined ? data.active : 1
      });

      // Log audit
      logAudit(result.id, 'create_user', 'users', result.id, null, data);
    }

    return { success: true };

  } catch (err) {
    console.error('Save user error:', err);
    return { success: false, error: 'Failed to save user' };
  }
}

/**
 * Delete user
 */
function handleDeleteUser(event, id) {
  try {
    if (!id) {
      return { success: false, error: 'User ID is required' };
    }

    const existing = getItemById('users', id);
    if (!existing) {
      return { success: false, error: 'User not found' };
    }

    deleteItem('users', id);
    logAudit(null, 'delete_user', 'users', id, existing, null);

    return { success: true };

  } catch (err) {
    console.error('Delete user error:', err);
    return { success: false, error: 'Failed to delete user' };
  }
}

/**
 * Get all users
 */
function handleGetUsers() {
  try {
    const users = getData('users');
    // Remove password from response
    const usersWithoutPassword = users.map(({ password, ...user }) => user);
    return { success: true, data: usersWithoutPassword };

  } catch (err) {
    console.error('Get users error:', err);
    return { success: false, error: 'Failed to fetch users' };
  }
}

module.exports = {
  handleLogin,
  handleSaveUser,
  handleDeleteUser,
  handleGetUsers
};
