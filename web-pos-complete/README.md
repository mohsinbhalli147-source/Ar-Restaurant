# AR Restaurant POS - Web Application

Complete web-based Restaurant Management System built with vanilla JavaScript and Firebase Realtime Database.

## Features Implemented

### ✅ Core Features
- **Dashboard** - Real-time stats and quick actions
- **POS (Point of Sale)** - Complete order creation with:
  - Order type selection (Dine-in, Takeaway, Delivery)
  - Table selection for dine-in
  - Customer information management
  - Menu item search and filtering
  - Cart management
  - Payment processing
- **Orders Management** - View, manage, and process orders
- **Menu Management** - Categories and menu items CRUD
- **Table Management** - Restaurant tables with status tracking
- **Reports & Analytics** - Daily, monthly, and date range reports

### 🔜 Coming Soon
- User Management with role-based access
- Settings & Configuration
- Online Orders integration (Website/Android)
- Kitchen Display System (KDS)
- Inventory Management
- Customer Management
- Delivery Management
- Expense Management

## Technology Stack

- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Backend**: Firebase Realtime Database
- **Authentication**: Firebase Auth
- **Hosting**: Any web hosting (Firebase Hosting, Netlify, Vercel, etc.)

## Firebase Configuration

The application uses your Firebase project:
- **Project ID**: ar-restaurant-software
- **Database**: https://ar-restaurant-software-default-rtdb.asia-southeast1.firebasedatabase.app
- **Hosting**: ar-restaurant-software.firebaseapp.com

## Database Structure

```
ar-restaurant-e9006/
├── categories/          # Menu categories
├── menu_items/          # Menu items
├── tables/              # Restaurant tables
├── pos_orders/          # POS orders
├── reports/             # Reports data
│   ├── daily/          # Daily reports
│   └── monthly/        # Monthly reports
└── realtime_stats/      # Real-time statistics
```

## Installation & Setup

### 1. Local Development

1. Clone or download the `web-pos-complete` folder
2. Navigate to the folder:
   ```bash
   cd "web-pos-complete"
   ```
3. Start a local server:
   ```bash
   # Using Python
   python -m http.server 8080
   
   # Using Node.js
   npx http-server -p 8080
   
   # Using PHP
   php -S localhost:8080
   ```
4. Open browser: `http://localhost:8080`

### 2. Firebase Authentication Setup

The application uses Firebase Authentication with Email/Password:

1. Go to Firebase Console → Authentication
2. Enable Email/Password authentication
3. **For Admin Users**: Create admin accounts manually in Firebase Console
4. **For Staff Users**: Staff can self-register through the app
5. To assign admin role: Update user data in Realtime Database at `users/{uid}/role` to "admin"

**Creating Admin User**:
1. Go to Firebase Console → Authentication → Users
2. Click "Add user"
3. Enter email and password
4. After creation, go to Realtime Database
5. Navigate to `users/{user_id}`
6. Update role to "admin"

### 3. Deploy to Firebase Hosting (Recommended)

Firebase hosting files are already configured. Just deploy:

1. Install Firebase CLI (if not installed):
   ```bash
   npm install -g firebase-tools
   ```

2. Login to Firebase:
   ```bash
   firebase login
   ```

3. Navigate to project folder:
   ```bash
   cd "web-pos-complete"
   ```

4. Deploy:
   ```bash
   firebase deploy
   ```

5. Your app will be available at: `https://ar-restaurant-software.web.app`

**Note**: Firebase hosting configuration files (`firebase.json`, `.firebaserc`) are already included in the project.

### 4. Deploy to Netlify

1. Create a `netlify.toml` file:
   ```toml
   [build]
     publish = "."

   [[redirects]]
     from = "/*"
     to = "/index.html"
     status = 200
   ```

2. Drag and drop the `web-pos-complete` folder to Netlify

### 5. Deploy to Vercel

1. Install Vercel CLI:
   ```bash
   npm install -g vercel
   ```

2. Deploy:
   ```bash
   vercel
   ```

## Usage

### Login
- **Email/Password Authentication** using Firebase Auth
- First time users can create an account
- Admin users need to be created manually in Firebase Console with admin role
- Staff users can self-register (default role: staff)

### Staff Access Control
Currently all users have full access. For role-based access:
- Implement Firebase Authentication with custom claims
- Add role checks in each page's init function
- Create separate user roles: Admin, Manager, Waiter, Kitchen

### Data Sync
The application automatically syncs with Firebase Realtime Database:
- Changes reflect instantly across all devices
- No need for manual refresh
- Real-time updates for orders, tables, and stats

## File Structure

```
web-pos-complete/
├── index.html          # Main application file
├── pos.js             # POS functionality
├── orders.js          # Orders management
├── menu.js            # Menu management
├── tables.js          # Table management
├── reports.js         # Reports & analytics
└── README.md          # This file
```

## Browser Compatibility

- Chrome/Edge (recommended)
- Firefox
- Safari
- Mobile browsers (responsive design)

## Security Notes

⚠️ **Important Security Considerations**:

1. **Firebase Rules**: Set up proper Firebase Realtime Database rules to restrict access
2. **Authentication**: Implement proper Firebase Authentication with role-based access
3. **HTTPS**: Always use HTTPS in production
4. **Input Validation**: Add server-side validation for all inputs
5. **Rate Limiting**: Implement rate limiting for API calls

### Example Firebase Rules

Set these rules in Firebase Console → Realtime Database → Rules:

```json
{
  "rules": {
    ".read": "auth != null",
    ".write": "auth != null",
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
    "reports": {
      ".read": "auth != null",
      ".write": "auth.token.admin == true"
    },
    "realtime_stats": {
      ".read": true,
      ".write": "auth != null"
    }
  }
}
```

## Performance Optimization

1. **Lazy Loading**: Pages load scripts only when needed
2. **Firebase Caching**: Firebase SDK handles caching automatically
3. **Image Optimization**: Compress images before uploading
4. **CDN**: Use CDN for static assets (if deploying to Firebase Hosting)

## Troubleshooting

### Common Issues

1. **Firebase Connection Error**
   - Check Firebase configuration in `index.html`
   - Verify Firebase project is active
   - Check network connectivity

2. **Login Not Working**
   - Verify Firebase Auth is enabled
   - Check user credentials
   - Check browser console for errors

3. **Data Not Saving**
   - Check Firebase Realtime Database rules
   - Verify write permissions
   - Check browser console for errors

## Support & Maintenance

### Regular Maintenance Tasks
1. Monitor Firebase usage and costs
2. Backup Firebase data regularly
3. Update Firebase SDK versions
4. Review and update security rules
5. Monitor application performance

### Scaling Considerations
- Firebase can handle large amounts of data
- Consider implementing pagination for large lists
- Use Firebase indexes for complex queries
- Monitor database size and optimize queries

## License

Proprietary - AR Restaurant Software

## Credits

Built for AR Restaurant Management System
