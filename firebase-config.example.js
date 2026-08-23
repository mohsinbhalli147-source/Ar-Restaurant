/**
 * Firebase Configuration Template
 *
 * INSTRUCTIONS:
 * 1. Copy this file and rename the copy to: firebase-config.js
 * 2. Fill in your real Firebase project values (Firebase Console >
 *    Project Settings > Your apps > Web app > Config)
 * 3. Restart the app. Online orders, menu sync and live table sync
 *    will then work automatically.
 *
 * NOTE: firebase-config.js is gitignored so your keys stay private.
 * The app works fully offline without this file.
 */
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

module.exports = { firebaseConfig };
