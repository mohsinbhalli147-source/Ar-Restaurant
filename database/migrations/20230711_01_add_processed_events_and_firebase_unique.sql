-- Migration to add processed_events table and unique constraint on firebase_order_id
-- Idempotent: only create if not exists
CREATE TABLE IF NOT EXISTS processed_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT UNIQUE,
  processed_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Ensure firebase_order_id is unique across orders
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_firebase_order_id ON orders(firebase_order_id);
