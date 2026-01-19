-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ENUMS
CREATE TYPE event_status AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED', 'PAID');
CREATE TYPE event_type AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER', 'BALANCE_ADJUSTMENT');
CREATE TYPE goal_status AS ENUM ('PLANNED', 'ACTIVE', 'PURCHASED', 'PAUSED');

-- 2. TABLES

-- Goal Bundles (Projects)
CREATE TABLE goal_bundles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    name TEXT NOT NULL,
    target_date DATE NOT NULL,
    budget_limit_cents BIGINT, -- Optional cap
    last_acknowledged_variance BIGINT,
    priority TEXT DEFAULT 'ESSENTIAL' -- 'ESSENTIAL', 'IMPORTANT', 'LUXURY'
);

-- Goal Items (Items within a project)
CREATE TABLE goal_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    bundle_id UUID REFERENCES goal_bundles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    estimated_cost_cents BIGINT NOT NULL,
    status goal_status NOT NULL DEFAULT 'PLANNED',
    date DATE -- Optional specific date
);

-- Ledger Events (Transactions & Forecasts)
CREATE TABLE ledger_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    date DATE NOT NULL,
    
    -- Core Financials
    amount_cents BIGINT NOT NULL, -- Positive for inflow, Negative for outflow
    currency TEXT DEFAULT 'USD',
    
    -- Classification
    type event_type NOT NULL,
    category TEXT,
    tags TEXT[], -- Postgres Array for tags
    
    -- Time Machine Logic
    is_projected BOOLEAN DEFAULT false,
    recurrence_rule TEXT, -- RRule string
    
    -- Workflow State
    status event_status NOT NULL DEFAULT 'PROPOSED',
    
    -- Metadata
    goal_id TEXT, -- Can link to a bundle UUID or be loose. Keeping generic for flexibility.
    
    description TEXT
);

-- 3. RLS POLICIES (Row Level Security)
-- For now, we allow public access since we are just starting with the anon key.
-- ideally strictly controlled by auth.users, but here we assume single user app.

ALTER TABLE goal_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE goal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_events ENABLE ROW LEVEL SECURITY;

-- Allow generic access with Anon Key (Service Role bypasses RLS anyway, but Anon needs policy)
CREATE POLICY "Enable all access for all users" ON goal_bundles FOR ALL USING (true);
CREATE POLICY "Enable all access for all users" ON goal_items FOR ALL USING (true);
CREATE POLICY "Enable all access for all users" ON ledger_events FOR ALL USING (true);

-- 4. SETTINGS (Key-Value Store)
-- Decoupled from financial data to ensure safety.
CREATE TABLE app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL
);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable all access for all users" ON app_settings FOR ALL USING (true);

-- Initial Seed (Safety Net Defaults)
INSERT INTO app_settings (key, value) VALUES ('safety_net_cents', '0') ON CONFLICT DO NOTHING;
