# Firebase Authentication Setup Instructions

## ⚠️ Important: Enable Firebase Authentication

The errors you're seeing are because **Firebase Authentication is not enabled** in your Firebase Console.

## Steps to Enable Firebase Authentication

### 1. Go to Firebase Console
- Open: https://console.firebase.google.com/
- Select your project: `ar-restaurant-software`

### 2. Enable Authentication
1. Click on **"Authentication"** in the left sidebar
2. Click on **"Get Started"** button
3. Select **"Email/Password"** sign-in method
4. Click **"Enable"** toggle
5. Click **"Save"**

### 3. Test the Application
After enabling Authentication:
1. Refresh the web application (http://127.0.0.1:8081)
2. Try to create a new account
3. Login with the created account

## Common Issues & Solutions

### Issue: "Auth not initialized"
**Solution**: Make sure Authentication is enabled in Firebase Console (step 2 above)

### Issue: "Permission denied" errors
**Solution**: Update Firebase Realtime Database rules to allow access. For development/testing, use open rules:
```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

### Issue: "Email already in use"
**Solution**: Use a different email or delete the existing user in Firebase Console

### Issue: "Invalid email"
**Solution**: Make sure email format is correct (e.g., user@example.com)

### Issue: "Weak password"
**Solution**: Password must be at least 6 characters

## Creating Admin User

After enabling Authentication:

1. **Create Admin Account**:
   - Go to Firebase Console → Authentication → Users
   - Click "Add user"
   - Enter admin email and password
   - Click "Add user"

2. **Assign Admin Role**:
   - Go to Firebase Console → Realtime Database
   - Navigate to `users/{user_id}` (use the user ID from Authentication)
   - Add/update the `role` field to `"admin"`

Example:
```json
{
  "name": "Admin Name",
  "email": "admin@restaurant.com",
  "role": "admin",
  "created_at": "2024-01-01T00:00:00.000Z"
}
```

## Database Rules

**IMPORTANT: Update Firebase Database Rules to allow access**

The "Permission denied" errors are because Firebase Database rules are too restrictive.

### For Development/Testing (Recommended for now):

1. Go to Firebase Console → Realtime Database → Rules
2. Replace with these open rules:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

3. Click "Publish"

### For Production (After testing):

Use these rules with authentication:

```json
{
  "rules": {
    ".read": "auth != null",
    ".write": "auth != null",
    "users": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "categories": {
      ".read": true,
      ".write": "auth.token.admin == true"
    },
    "menu_items": {
      ".read": true,
      ".write": "auth.token.admin == true"
    },
    "tables": {
      ".read": true,
      ".write": "auth != null"
    },
    "pos_orders": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "web_orders": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "android_orders": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "inventory": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "customers": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "expenses": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "reports": {
      ".read": "auth != null",
      ".write": "auth.token.admin == true"
    },
    "realtime_stats": {
      ".read": true,
      ".write": "auth != null"
    },
    "settings": {
      ".read": "auth != null",
      ".write": "auth.token.admin == true"
    }
  }
}
```

3. Click "Publish"

## Verification

After completing these steps:

1. ✅ Authentication enabled in Firebase Console
2. ✅ Email/Password sign-in method enabled
3. ✅ Database rules updated
4. ✅ Test registration and login

## Support

If you still face issues:
1. Check Firebase Console for any error messages
2. Verify the Firebase project ID matches: `ar-restaurant-software`
3. Check browser console for specific error messages
4. Make sure you're using the correct Firebase config in index.html
