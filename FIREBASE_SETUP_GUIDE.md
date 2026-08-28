# Firebase Integration Guide

## Overview
Firebase has been successfully integrated into your Electron POS system. The system now supports:
- **Web Orders**: Orders placed from your website
- **Android Orders**: Orders placed from your Android app

Both order types will appear in the Electron admin dashboard where you can view, confirm, and manage them.

## What Was Added

### 1. Firebase Configuration
- **File**: `firebase-config.js`
- Contains your Firebase project credentials (needs to be updated with your actual values)

### 2. Firebase Service Module
- **File**: `firebase-service.js`
- Handles all Firebase database operations:
  - Get all orders
  - Get orders by source (web/android)
  - Update order status
  - Real-time order updates
  - Delete orders

### 3. IPC Handlers
- **File**: `ipc/firebase.handlers.js`
- Bridges the renderer process with Firebase operations
- Added to `main.js` and `preload.js`

### 4. New UI Pages
- **Web Orders Page**: `src/js/web-orders.js`
- **Android Orders Page**: `src/js/android-orders.js`
- Both pages include:
  - Order filtering by status
  - Real-time updates toggle
  - Order status management (Pending → Confirmed → Preparing → Ready → Delivered)
  - WhatsApp integration for customer communication
  - Detailed order view

## Setup Instructions

### Step 1: Create Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project or select existing one
3. Enable **Cloud Firestore** in Database section
4. Choose your preferred location

### Step 2: Get Firebase Credentials
1. In Firebase Console, go to Project Settings
2. Add a Web App to get your configuration
3. Copy the configuration values

### Step 3: Update Firebase Config
Open `firebase-config.js` and replace the placeholder values:

```javascript
const firebaseConfig = {
  apiKey: "YOUR_ACTUAL_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

### Step 4: Set Firestore Rules
In Firebase Console → Firestore → Rules, set appropriate rules. For development:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if true;
    }
  }
}
```

**⚠️ For production, use proper authentication rules!**

## Database Structure

### Orders Collection
Each order document should have this structure:

```javascript
{
  id: "auto-generated",
  source: "web" or "android",
  status: "pending" | "confirmed" | "preparing" | "ready" | "delivered" | "cancelled",
  customerName: "Customer Name",
  customerPhone: "03001234567",
  customerAddress: "Delivery Address (optional)",
  deliveryInstructions: "Instructions (optional)",
  items: [
    {
      name: "Pizza",
      quantity: 2,
      price: 500
    }
  ],
  totalAmount: 1000,
  subtotal: 1000,
  deliveryFee: 100,
  paymentMethod: "cash" | "online" | "card",
  createdAt: "2024-01-01T12:00:00.000Z",
  updatedAt: "2024-01-01T12:00:00.000Z"
}
```

## Integration with Your Web App

### Example: Adding an Order from Web

```javascript
import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc } from "firebase/firestore";

const firebaseConfig = {
  // Same as in firebase-config.js
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function placeOrder(orderData) {
  try {
    const docRef = await addDoc(collection(db, "orders"), {
      ...orderData,
      source: "web",
      status: "pending",
      createdAt: new Date().toISOString()
    });
    console.log("Order placed with ID:", docRef.id);
  } catch (error) {
    console.error("Error placing order:", error);
  }
}
```

## Integration with Your Android App

### Example: Adding an Order from Android

Add Firebase to your Android app following the [official Firebase Android setup guide](https://firebase.google.com/docs/android/setup).

Then use Firestore to add orders:

```kotlin
val db = FirebaseFirestore.getInstance()

val order = hashMapOf(
    "source" to "android",
    "status" to "pending",
    "customerName" to "John Doe",
    "customerPhone" to "03001234567",
    "items" to listOf(
        hashMapOf(
            "name" to "Pizza",
            "quantity" to 2,
            "price" to 500
        )
    ),
    "totalAmount" to 1000,
    "paymentMethod" to "cash",
    "createdAt" to FieldValue.serverTimestamp()
)

db.collection("orders")
    .add(order)
    .addOnSuccessListener { documentReference ->
        Log.d("Order", "Order added with ID: ${documentReference.id}")
    }
    .addOnFailureListener { e ->
        Log.w("Order", "Error adding order", e)
    }
```

## Using the Electron Dashboard

### Web Orders
1. Click "🌐 Web Orders" in the sidebar
2. View all orders from your website
3. Filter by status (Pending, Confirmed, etc.)
4. Click "Confirm" to accept an order
5. Click "Prepare" when cooking starts
6. Click "Ready" when order is ready
7. Click "Deliver" when order is delivered
8. Enable "🔴 Live Updates" for real-time order updates

### Android Orders
1. Click "📱 Android Orders" in the sidebar
2. Same workflow as Web Orders
3. Orders are automatically separated by source

### WhatsApp Integration
- Click "📱 WhatsApp Customer" on any order
- Automatically opens WhatsApp with order status message

## Features

### Real-time Updates
- Enable "Live Updates" button to receive orders instantly
- Orders appear automatically when placed from web or Android
- No need to refresh manually

### Order Status Workflow
1. **Pending** → Order received, awaiting confirmation
2. **Confirmed** → Order accepted, will be prepared
3. **Preparing** → Order is being cooked
4. **Ready** → Order ready for delivery/pickup
5. **Delivered** → Order completed
6. **Cancelled** → Order cancelled

### Status Badges
- Yellow: Pending
- Blue: Confirmed
- Purple: Preparing
- Green: Ready/Delivered
- Red: Cancelled

## Troubleshooting

### Error: "Firebase not initialized"
- Check `firebase-config.js` has correct credentials
- Ensure Firestore is enabled in Firebase Console

### No orders appearing
- Check Firestore rules allow read/write
- Verify web/Android app is using correct Firebase project
- Check browser console for errors

### Real-time updates not working
- Ensure "Live Updates" button is enabled
- Check internet connection
- Verify Firestore is in production mode (not test mode)

## Security Notes

⚠️ **Important for Production:**
- Never commit `firebase-config.js` with real credentials to public repositories
- Use Firebase Authentication to secure your database
- Set proper Firestore rules based on user authentication
- Consider using Firebase Cloud Functions for server-side logic

## Support

For issues with:
- Firebase setup: Check [Firebase Documentation](https://firebase.google.com/docs)
- Electron app: Check the existing POS system documentation
- Integration: Review the code in `firebase-service.js` and `ipc/firebase.handlers.js`
