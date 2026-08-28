# Firebase Hosting Deployment Guide

## Prerequisites

1. Install Firebase CLI:
```bash
npm install -g firebase-tools
```

2. Login to Firebase:
```bash
firebase login
```

## Deployment Steps

### 1. Initialize Firebase Project

If you don't have a Firebase project yet:

```bash
firebase init
```

Follow the prompts:
- Select **Hosting**
- Select **Create a new project** or use existing
- Use `src` as your public directory
- Configure as single-page app (Yes)
- Do not overwrite index.html (No)

### 2. Build/Prepare Files

The app is already configured for web deployment. The `firebase.json` file is set up to:
- Serve files from `src/` directory
- Handle SPA routing with rewrites
- Set appropriate cache headers

### 3. Deploy to Firebase

```bash
firebase deploy
```

This will deploy your app to Firebase Hosting with a URL like:
`https://your-project-name.web.app`

## Post-Deployment Configuration

### Firebase Realtime Database (Optional)

If you want to enable online sync:

1. Go to Firebase Console → Realtime Database
2. Create database
3. Set security rules (for development):
```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

4. Copy your Firebase config from Project Settings
5. Create `firebase-config.js` in the root directory:
```javascript
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
if (typeof firebase !== 'undefined') {
  firebase.initializeApp(firebaseConfig);
  window.firebaseService = {
    initializeFirebase: () => true,
    syncMenuItems: async (data) => { /* sync logic */ },
    syncCategories: async (data) => { /* sync logic */ },
    getMenuItems: async () => { /* fetch logic */ },
    getCategories: async () => { /* fetch logic */ },
    getFirebaseTables: async () => { /* fetch logic */ },
    updateFirebaseTable: async (id, data) => { /* update logic */ }
  };
}
```

### Custom Domain (Optional)

1. Go to Firebase Console → Hosting → Custom Domains
2. Add your custom domain
3. Update DNS records as instructed

## Continuous Deployment

### GitHub Actions

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Firebase

on:
  push:
    branches: [ main ]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: w9jds/firebase-action@master
        with:
          args: deploy --only hosting
        env:
          FIREBASE_TOKEN: ${{ secrets.FIREBASE_TOKEN }}
```

### Manual Deploy Command

```bash
firebase deploy --only hosting
```

## Troubleshooting

### Build Errors
- Ensure `src/` directory exists
- Check `firebase.json` configuration
- Verify Firebase CLI is installed

### Runtime Errors
- Check browser console for errors
- Verify service worker is registered
- Check CSP headers in `index.html`

### Firebase Sync Issues
- Verify Firebase config is correct
- Check database security rules
- Ensure network connectivity

## Performance Tips

- The app uses service worker caching
- Static assets are cached for 30 minutes
- Service worker is never cached (always fresh)
- Use Firebase CDN for global distribution

## Security Notes

- Enable Firebase Authentication for production
- Set proper database security rules
- Use HTTPS (Firebase provides this automatically)
- Keep `firebase-config.js` in `.gitignore`

## Support

For Firebase-specific issues:
- Firebase Console: https://console.firebase.google.com
- Firebase Documentation: https://firebase.google.com/docs
- Firebase CLI: `firebase --help`
