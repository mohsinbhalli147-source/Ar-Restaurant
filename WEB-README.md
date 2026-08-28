# AR Restaurant POS - Web Version

This is the web-based version of the AR Restaurant POS system. It works as a Progressive Web App (PWA) with offline support.

## Features

- **Offline-First**: Works without internet connection using localStorage
- **PWA Support**: Installable on desktop and mobile devices
- **Firebase Sync**: Automatically syncs data when online
- **Responsive Design**: Works on all screen sizes
- **Print Support**: Browser-based printing for receipts and reports

## Development

### Start Web Server

```bash
npm run web
```

The app will be available at `http://localhost:3000`

### Start Electron Version (Desktop App)

```bash
npm start
```

### Build Electron App

```bash
npm run build
```

## Deployment

### Static Hosting

The app can be deployed to any static hosting service:

- **Netlify**: Drag and drop the `src` folder
- **Vercel**: Connect your repository
- **GitHub Pages**: Use `src` folder as publishing source
- **AWS S3**: Upload `src` folder contents
- **Apache/Nginx**: Serve `src` folder

### Required Files for Deployment

Make sure these files are in your web root:
- `src/index.html` (main entry point)
- `src/css/` (all CSS files)
- `src/js/` (all JavaScript files)
- `public/manifest.json` (PWA manifest)
- `public/sw.js` (service worker)
- `src/js/web-api.js` (web API layer)
- `database/web-storage.js` (localStorage storage layer)

### Firebase Configuration

For Firebase sync to work, you need to configure Firebase:

1. Create a Firebase project at https://console.firebase.google.com
2. Get your Firebase config
3. Update `firebase-config.js` with your credentials
4. Include Firebase SDK in `src/index.html`:

```html
<script src="https://www.gstatic.com/firebasejs/9.0.0/firebase-app.js"></script>
<script src="https://www.gstatic.com/firebasejs/9.0.0/firebase-database.js"></script>
<script src="firebase-config.js"></script>
```

## Offline Functionality

The app works offline using:
- **localStorage**: Stores all data locally
- **Service Worker**: Caches static assets
- **Offline Queue**: Queues changes when offline, syncs when online

## Browser Compatibility

- Chrome/Edge: Full support
- Firefox: Full support
- Safari: Full support (iOS and macOS)
- Mobile browsers: Full support

## Differences from Electron Version

### Removed in Web Version:
- Electron window controls (minimize, maximize, close)
- Native file system access
- Native notifications (use web notifications instead)
- Electron-specific IPC communication

### Added in Web Version:
- PWA installation support
- Service worker for offline caching
- Browser print API
- Network status detection
- Background sync support

## Security Notes

- Passwords are stored using Base64 encoding (demo only)
- For production, use proper encryption (Web Crypto API)
- Firebase security rules should be configured
- HTTPS is required for PWA installation

## Troubleshooting

### Service Worker Not Registering
- Check browser console for errors
- Ensure HTTPS is used (required for service workers)
- Clear browser cache and retry

### Firebase Sync Not Working
- Check Firebase configuration
- Verify network connectivity
- Check browser console for Firebase errors

### Data Not Persisting
- Check localStorage is enabled in browser
- Clear browser cache and reload
- Check browser console for storage errors

## Performance Tips

- The app uses debounced localStorage writes (300ms)
- In-memory cache reduces disk I/O
- Service worker caching improves load times
- Firebase sync is debounced (2 seconds)

## Support

For issues or questions:
- Check browser console for errors
- Review Firebase console for sync issues
- Ensure all required files are deployed
