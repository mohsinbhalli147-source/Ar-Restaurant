# AR Restaurant — Agent Notes

Electron POS app. Main process: `main.js` + `ipc/*.handlers.js`. Renderer: `src/` (vanilla JS, no build step). Storage: `database/simple-storage.js` (electron-store JSON, in-memory cache + debounced writes, `flushSync()` on quit). NO native modules — do not add better-sqlite3/node-gyp deps (user builds .exe without C++ build tools).

## Key architecture
- `database/connection.js` — compatibility shim re-exporting simple-storage; handlers import from here.
- `preload.js` — contextBridge API; `unwrapResponse` converts `{success,data}` envelopes (throws on `success:false`). Handlers return either `{success,data}` or flat `{success,id,...}` — both OK.
- `firebase-service.js` — optional. Works without `firebase-config.js` (offline mode). Config template: `firebase-config.example.js`. Read handlers return empty data offline; write handlers fail gracefully; listeners no-op with `{success:true,offline:true}`.
- Firebase order events deduped via `processedFirebaseEvents` + `firebase_order_id` unique check in order.handlers.
- Offline queue: `offline-queue.service.js` (flushes pending sync writes on reconnect).

## Conventions
- Renderer globals live in `window.POS`; page-specific globals must NOT shadow POS functions (this was the table-selection bug: waiter-app.js `selectTable` overwrote POS's).
- `index.html` shell only loads: state, utils, app, menu, pos, orders, tables, kds, delivery, customers, expenses, reports, settings, dashboard, online-orders, waiter-app.
- Dark theme is default; light via `light-theme` body class.

## Build
- `npm install` (no native builds needed), `npm start`, `npm run build` (electron-builder → Windows .exe).
- Default login: admin / admin123 (auto-hashed to bcrypt on first login).

## Testing
- No test infra in repo. Self-test pattern: stub `electron-store` via require.cache with a FakeStore class, `process.chdir` to repo root, call `simple-storage.initStorage({getPath:()=>'/tmp'})`, then invoke ipc handlers directly.
- Comprehensive 170-test suite exists at /tmp/megatest.js (discuss with user before recreating in repo). Covers auth, menu, tables, POS flow, KOT, customers, inventory/recipes, expenses, delivery, all 4 report types, settings, day close, counter sessions, Firebase offline, duplicate-order protection, edge cases, stress.

## Handler contract gotchas (verified by tests)
- `counter.handlers`: openCounter({openingCash}), closeCounter({closingCash}), getCurrentSession→{success,session}, getNextOrderNumber→{success,orderNumber}, getSessionHistory→{success,sessions}, createKOT({orderId,…})→{success,kotId,kotLabel}, getOrderKOTs→{success,kots}. KOT validates orderId presence.
- `getOrders` filters: status/type/date/source/search (no payment_status filter key).
- Reports: byPaymentMethod is array w/ {payment_method,total,count}; topItems fields {item_name,qty,revenue}; profit computed client-side (sales.total - expenses.total); sales_detail returns raw order items.
- Expense handler rejects non-finite amounts and negatives; order handler rejects dine-in on non-existent table (validated before creation).
- handleUpdateOrderItemQty takes {id, quantity}.

## Linux build notes
- NSIS installer build on Linux needs wine (wine64 + wine32:i386) and `XDG_RUNTIME_DIR` set; run `XDG_RUNTIME_DIR=/tmp/xdg npm run build`. Portable target works without wine.
- Verified outputs: `dist_new/FOOD DESK Setup 1.0.0.exe` (87MB installer) + `FOOD DESK 1.0.0.exe` (71MB portable).
