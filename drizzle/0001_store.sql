CREATE TABLE orders (
  request_id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  fulfilment TEXT NOT NULL,
  city TEXT,
  address TEXT,
  note TEXT,
  items_json TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  payment TEXT NOT NULL,
  payment_status TEXT NOT NULL,
  stripe_session TEXT,
  stripe_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE messages (
  request_id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
