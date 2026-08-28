# AR Restaurant - New Web-Based Architecture

## Current Problem
- Electron POS app (desktop only)
- Single Firebase project for everything
- Admin dashboard mixed with ordering system

## New Architecture

### 1. Ordering System (Existing - Separate Firebase)
**Firebase Project**: `ar-restaurant-orders` (existing)
**Purpose**: Website + Android app orders
**Database Structure**:
```
orders/
  - web_orders/        # Website orders
  - android_orders/    # Android app orders
  - delivery_orders/   # Delivery orders
```

### 2. Web-Based POS System (New - Separate Firebase)
**Firebase Project**: `ar-restaurant-pos` (NEW)
**Purpose**: Complete restaurant management (POS, Menu, Tables, Staff)
**Database Structure**:
```
pos/
  - orders/            # POS orders (dine-in, takeaway)
  - menu_items/        # Menu management
  - categories/        # Categories
  - tables/            # Table management
  - staff/             # Staff/users
  - inventory/         # Inventory
  - expenses/          # Expenses
  - reports/           # Reports data
  - realtime_stats/    # Live stats
```

### 3. Admin Dashboard (New - Separate Firebase)
**Firebase Project**: `ar-restaurant-admin` (NEW)
**Purpose**: Admin/Manager reporting dashboard only
**Database Structure**:
```
admin/
  - reports/
    - daily/
    - monthly/
    - yearly/
  - analytics/
    - sales_trends/
    - performance/
  - alerts/
    - low_stock/
    - issues/
```

## Data Flow

```
Website/Android Orders → ar-restaurant-orders
                                    ↓
                            (Sync Service)
                                    ↓
Web-Based POS → ar-restaurant-pos → (Auto-sync) → ar-restaurant-admin
```

## Implementation Plan

### Phase 1: Create New Firebase Projects
1. Create `ar-restaurant-pos` Firebase project
2. Create `ar-restaurant-admin` Firebase project
3. Get config for both projects

### Phase 2: Build Web-Based POS
1. Create React/Vue web application
2. Implement all POS features:
   - Order management
   - Menu management
   - Table management
   - Staff management
   - Inventory
   - Expenses
   - Reports
3. Connect to `ar-restaurant-pos` Firebase

### Phase 3: Build Admin Dashboard
1. Create separate web dashboard
2. Connect to `ar-restaurant-admin` Firebase
3. Add authentication (Admin/Manager only)
4. Real-time reports and analytics

### Phase 4: Data Sync Service
1. Create sync service between:
   - `ar-restaurant-orders` → `ar-restaurant-pos` (for consolidated reporting)
   - `ar-restaurant-pos` → `ar-restaurant-admin` (for admin dashboard)
2. Real-time sync using Firebase Cloud Functions

### Phase 5: Migration
1. Export existing POS data from SQLite
2. Import to `ar-restaurant-pos` Firebase
3. Test web-based POS
4. Phase out Electron app

## Benefits
- ✅ Completely web-based (accessible from anywhere)
- ✅ Separate databases (better security and organization)
- ✅ Admin dashboard isolated (for managers only)
- ✅ Scalable (can add more locations)
- ✅ Real-time sync across all systems
- ✅ No desktop installation needed

## Next Steps
1. Create new Firebase projects
2. Start building web-based POS
3. Build admin dashboard
4. Set up sync services
