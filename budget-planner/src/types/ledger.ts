export type EventStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'PAID';
export type EventType = 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'BALANCE_ADJUSTMENT';

export interface LedgerEvent {
  id: string;
  created_at: number; // timestamp
  date: string; // YYYY-MM-DD

  // Core Financials
  amount_cents: number; // Positive for inflow, Negative for outflow
  currency: string; // default 'USD'

  // Classification
  type: EventType;
  category: string; // 'Groceries', 'Rent', etc.
  tags: string[]; // ['#nursery', '#crib']

  // The "Time Machine" Logic
  is_projected: boolean; // True if this is a future forecast
  recurrence_rule?: string; // RRule string (e.g., "FREQ=MONTHLY;BYMONTHDAY=1")

  // Workflow State
  status: EventStatus;

  // Metadata for "Float" vs "Projects"
  goal_id?: string; // If true, this money is "locked" in a bundle

  description: string;
}

export interface GoalItem {
  id: string;
  name: string;
  estimated_cost_cents: number;
  status: 'PLANNED' | 'ACTIVE' | 'PURCHASED' | 'PAUSED';
  date?: string; // Optional specific date for this item (YYYY-MM-DD)
}

export interface GoalBundle {
  id: string;
  name: string;
  target_date: string; // YYYY-MM-DD
  budget_limit_cents?: number; // Optional cap for warning
  last_acknowledged_variance?: number; // Last variance amount the user dismissed
  items: GoalItem[];
  priority?: 'ESSENTIAL' | 'IMPORTANT' | 'LUXURY';
}
