# AR RESTAURANT PASRUR - POS System

A complete Restaurant Point of Sale (POS) system with online/offline capability, Firebase sync, and optimized performance.

## 🎯 Features

- **Complete Menu**: 103 items across 19 categories
- **Multi-Order Types**: Dine-in, Takeaway, Delivery
- **Table Management**: Real-time table status and occupancy
- **Inventory Management**: Stock tracking and recipes
- **Customer Management**: Customer database and order history
- **Reports**: Daily, monthly, and custom sales reports
- **Online/Offline Sync**: Firebase integration for multi-device support
- **Receipt Printing**: Kitchen tickets and customer receipts
- **Performance Optimized**: Caching system for fast data access

## 📋 Menu Categories

1. **Starter** - AR Special Russians Salad
2. **AR Signatures** - Chicken Pulao, Chicken Shami, Beef Shami
3. **AR Special Karahi** - Chicken, Beef, Mutton variants
4. **AR Special Mandi** - Mutton Mandi, Chicken Mandi
5. **AR Pasta** - Alfredo Pasta
6. **AR Special Qeema** - Chicken Qeema Half/Full
7. **AR Special Naan & Roti** - Various bread options
8. **AR BBQ Platters** - 2, 4, 6 person platters
9. **BBQ Portion** - Individual BBQ items
10. **Daal & Sabzi** - Traditional dishes
11. **Fast Food** - Burgers, wings, fries, wraps
12. **Chinese Cousin** - Hot pot, chowmein, manchurian
13. **Noodles** - Chicken noodles and soup
14. **Raita & Salaad** - Sides and accompaniments
15. **Sweets** - Shahi Tukry, Kheer
16. **AR Stuffed Cutlets** - Chicken creamy cutlets
17. **AR Shakes** - Various shakes and juices
18. **Drinks** - Soft drinks, water, special drinks
19. **Steaks** - Chicken and beef steaks

## 🚀 Technology Stack

- **Frontend**: Electron, HTML, CSS, JavaScript
- **Storage**: electron-store (JSON-based local storage)
- **Backend**: Firebase Realtime Database (online sync)
- **Authentication**: bcryptjs for password hashing
- **Build**: electron-builder for Windows installer

## 📦 Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd "AR RESTAURANTSOFTWARE DON"
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Run the application**
   ```bash
   npm start
   ```

4. **Build installer**
   ```bash
   npm run build
   ```

## 🔐 Default Login

- **Username**: `admin`
- **Password**: `admin123`

## 🎮 Usage

### Creating Orders

1. **Dine-in Orders**:
   - Select "Dine In" order type
   - Choose a table
   - Select category and add items
   - Complete payment

2. **Takeaway Orders**:
   - Select "Takeaway" order type
   - Add customer details (optional)
   - Select category and add items
   - Complete payment

3. **Delivery Orders**:
   - Select "Delivery" order type
   - Add customer details and address
   - Select category and add items
   - Complete payment

### Menu Management

- Navigate to "Menu" section
- Add/edit categories
- Add/edit menu items with pricing
- Set item sizes and extras
- Upload item images

### Table Management

- View table status (available/occupied)
- Assign tables to orders
- Auto-release tables on payment

### Reports

- View daily sales reports
- View monthly reports
- Export sales data
- Track popular items

## 🔧 Configuration

### Firebase Setup

1. Create a Firebase project
2. Add Realtime Database
3. Update `firebase-config.js` with your credentials
4. Configure security rules

### Menu Import

The complete menu is pre-loaded with 103 items. To update the menu:

1. Edit `data/ar_restaurant_menu_updated.json`
2. Run the import script:
   ```bash
   node database/import-updated-menu.js
   ```

## 📊 Performance

- **Startup Time**: ~3 seconds
- **Memory Usage**: ~90MB
- **Menu Load**: ~0.5 seconds
- **Data Access**: Cached for instant access

## 🔄 Online/Offline Sync

- **Online Mode**: Real-time sync with Firebase
- **Offline Mode**: Local storage with queuing
- **Auto Sync**: Background sync when internet available
- **Data Integrity**: Conflict resolution for multi-device

## 🐛 Troubleshooting

### Categories not showing
- Ensure an order is created first
- Check console for errors
- Verify menu data is loaded

### Table selection not working
- Check if table is already occupied
- Verify table status in system
- Ensure dine-in order type is selected

### Firebase sync issues
- Check internet connection
- Verify Firebase credentials
- Check console for sync errors

## 📝 Development

### Project Structure

```
AR RESTAURANTSOFTWARE DON/
├── src/                    # Frontend code
│   ├── css/              # Stylesheets
│   ├── js/               # JavaScript modules
│   └── index.html        # Main HTML
├── database/              # Storage system
│   ├── simple-storage.js  # Local storage with Firebase sync
│   └── import-updated-menu.js
├── ipc/                   # IPC handlers
├── data/                  # Menu data
└── main.js               # Electron main process
```

### Adding New Features

1. Create IPC handler in `ipc/`
2. Add frontend logic in `src/js/`
3. Update `main.js` to register handler
4. Test and build

## 📄 License

Proprietary - AR Restaurant Pasrur

## 👨‍💻 Support

For support and updates, contact the development team.

---

**Version**: 2.0 (AR Restaurant Pasrur Complete Menu)  
**Last Updated**: August 2026