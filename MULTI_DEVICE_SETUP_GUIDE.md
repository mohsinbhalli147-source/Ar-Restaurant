# Multi-Device Setup Guide
## AR Restaurant POS System - Waiter App & Cashier Sync

This guide explains how to set up the AR Restaurant POS system for multi-device operation, allowing waiters to take orders on tablets and cashiers to process payments on the main POS, with real-time synchronization via Firebase.

---

## Overview

The system now supports three user roles:
- **Admin**: Full access to all features
- **Cashier**: POS, Orders, Delivery, Kitchen Display, Customers
- **Waiter**: Waiter App (simplified order taking), Orders, Delivery, Kitchen Display, Customers

All devices sync via Firebase Realtime Database for:
- POS orders (created by waiters, visible to cashiers)
- Menu items and categories
- Table status
- Online orders (website & Android app)

---

## Prerequisites

1. **Firebase is already configured** in `firebase-config.js`
2. **Node.js and npm** installed on all devices
3. **Electron app** built and ready to install
4. **Internet connection** required for Firebase sync

---

## Step 1: Create User Accounts

### For Cashier:
1. Open the POS app as Admin
2. Go to **Users** (👤)
3. Click **Add User**
4. Fill in:
   - Username: `cashier1`
   - Password: (choose secure password)
   - Name: Cashier Name
   - Role: `cashier`
5. Click Save

### For Waiter:
1. Go to **Users** (👤)
2. Click **Add User**
3. Fill in:
   - Username: `waiter1`
   - Password: (choose secure password)
   - Name: Waiter Name
   - Role: `waiter`
4. Click Save

Repeat for additional staff members.

---

## Step 2: Install on Main POS Device (Cashier)

1. **Install the app**:
   ```bash
   cd "d:\All Don App\AR RESTAURANTSOFTWARE DON"
   npm install
   npm start
   ```

2. **Login as Cashier**:
   - Username: `cashier1`
   - Password: (your chosen password)

3. **Verify access**:
   - Cashier should see: POS, Orders, Web & Android Orders, Delivery, Kitchen Display, Customers
   - Cashier should NOT see: Dashboard, Menu, Inventory, Reports, Users, Settings, Expenses, Audit

---

## Step 3: Install on Waiter Tablet(s)

### Option A: Same Installation (Recommended)
Install the same app on waiter tablets:

1. **Copy the entire project folder** to the tablet
2. **Install dependencies**:
   ```bash
   cd "AR RESTAURANTSOFTWARE DON"
   npm install
   npm start
   ```

3. **Login as Waiter**:
   - Username: `waiter1`
   - Password: (your chosen password)

4. **Waiter will see**:
   - Waiter App (🍽️) - This is the simplified tablet interface
   - Orders, Web & Android Orders, Delivery, Kitchen Display, Customers
   - Waiter will NOT see: POS, Dashboard, Menu, Inventory, Reports, Users, Settings, Expenses, Audit

### Option B: Build Standalone Waiter App
For a lighter installation, you can build a separate Electron app with only the waiter interface:

1. Create a separate project with only:
   - `waiter-app.js`
   - Firebase connection
   - Basic authentication

2. This reduces installation size on tablets

---

## Step 4: Sync Menu to Firebase

**Do this once from the main POS (Admin device):**

1. Login as Admin
2. Go to **Settings** (⚙️)
3. Look for "Sync to Firebase" options (or add manually)
4. Click **Sync Menu Items** and **Sync Categories**

This ensures all waiter tablets have the same menu as the main POS.

---

## Step 5: Workflow

### Waiter Workflow (Tablet):
1. **Select Table** from dropdown
2. **Browse Menu** by category
3. **Tap items** to add to order
4. **Review order** in the right panel
5. **Submit Order** - This syncs to Firebase

### Cashier Workflow (Main POS):
1. Orders submitted by waiters appear automatically in the Orders list
2. Cashier can view, modify, or process payment
3. Payment completion syncs back to Firebase
4. Table status updates automatically

### Real-time Sync:
- When waiter submits order → Cashier sees it instantly
- When cashier completes payment → Waiter sees order as paid
- Menu changes sync to all devices
- Table status syncs across all devices

---

## Step 6: Troubleshooting

### Orders not syncing between devices:
1. Check internet connection
2. Verify Firebase is initialized (check console for errors)
3. Ensure both devices are logged in
4. Restart both apps

### Menu not showing on waiter tablet:
1. From Admin device, sync menu to Firebase
2. On waiter tablet, refresh the page
3. Check Firebase console to verify data exists

### Table status not updating:
1. Check Firebase Realtime Database → `tables` node
2. Verify table locking transactions are working
3. Check console for Firebase errors

### Access denied errors:
1. Verify user role is correct in Users section
2. Logout and login again
3. Check role-based UI restrictions in `app.js`

---

## Step 7: Firebase Console Monitoring

Monitor your Firebase Realtime Database at:
https://console.firebase.google.com/project/ar-restaurant-e9006/database

Key nodes:
- `orders` - Online orders (website & Android)
- `pos_orders` - POS orders from waiters/cashiers
- `tables` - Table status and locks
- `menu_items` - Menu items sync
- `categories` - Categories sync

---

## Step 8: Best Practices

1. **Always sync menu after changes** - When you add/edit menu items, sync to Firebase
2. **Use stable internet** - Firebase requires internet for real-time sync
3. **Train staff** - Show waiters how to use the simplified interface
4. **Monitor Firebase usage** - Check Firebase console for usage patterns
5. **Backup regularly** - Local SQLite database still needs backups

---

## Step 9: Security Considerations

1. **User accounts** - Each staff member should have their own account
2. **Strong passwords** - Enforce password complexity
3. **Role-based access** - Don't give admin access to waiters
4. **Firebase security rules** - Consider adding Firebase security rules for production

---

## Step 10: Offline Support

The system includes offline queue support:
- Orders are queued if internet is down
- Automatically sync when connection restored
- Local SQLite database works offline
- Firebase sync resumes when online

---

## Summary

Your multi-device setup is now ready:
- ✅ Waiters can take orders on tablets using simplified interface
- ✅ Cashiers can process payments on main POS
- ✅ Real-time sync via Firebase
- ✅ Role-based access control
- ✅ Menu sync across all devices
- ✅ Table status synchronization
- ✅ Offline support with queue

For questions or issues, check the console logs and Firebase console for debugging information.
