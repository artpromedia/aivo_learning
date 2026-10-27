-- Run once against the dedicated commerce PostgreSQL database.
CREATE TABLE IF NOT EXISTS shop_variants (
 id text PRIMARY KEY, name text NOT NULL, price_cents integer NOT NULL CHECK(price_cents>0),
 stripe_price_id text UNIQUE, stock integer NOT NULL DEFAULT 0 CHECK(stock>=0),
 enabled boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS shop_orders (
 id uuid PRIMARY KEY, status text NOT NULL CHECK(status IN ('pending','paid','expired')),
 subtotal_cents integer NOT NULL CHECK(subtotal_cents>0), total_cents integer,
 currency text NOT NULL CHECK(currency='usd'), stripe_session_id text UNIQUE, stripe_payment_intent text,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS shop_order_items (
 order_id uuid REFERENCES shop_orders(id), variant_id text REFERENCES shop_variants(id),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10), unit_price_cents integer NOT NULL,
 name text NOT NULL, PRIMARY KEY(order_id,variant_id)
);
CREATE TABLE IF NOT EXISTS shop_payment_events (id text PRIMARY KEY,type text NOT NULL,received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS shop_checkout_limits (key text PRIMARY KEY,window_start timestamptz NOT NULL,attempts integer NOT NULL);
CREATE TABLE IF NOT EXISTS shop_fulfillment_outbox (
 order_id uuid PRIMARY KEY REFERENCES shop_orders(id),stripe_session_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS shop_pending_orders ON shop_orders(created_at) WHERE status='pending';
CREATE INDEX IF NOT EXISTS shop_unprocessed_fulfillment ON shop_fulfillment_outbox(created_at) WHERE processed_at IS NULL;
