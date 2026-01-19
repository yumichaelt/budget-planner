
import { v4 as uuidv4 } from 'uuid';
import { LedgerEvent, GoalBundle, GoalItem } from '@/types/ledger';
import { addMonths } from 'date-fns';

/**
 * Validates if a string is a valid YYYY-MM-DD date.
 */
const isValidDate = (d?: string): boolean => {
    return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
};

// --- HELPERS ---

const parseCents = (input: number | string | undefined): number => {
    if (input === undefined || input === null) return 0;

    // If it's already an integer (e.g. 5000), use it.
    // If it's a float (e.g. 50.50), AI likely meant DOLLARS? No, AI usually sends cents if trained well, 
    // BUT common failure mode is sending dollars as float "50.50".
    // SAFEST BET: Treat string decimals as Dollars -> Cents. Treat raw numbers as Cents if Int, Dollars if Float? 
    // ACTUALLY: Let's assume AI follows schema (Cents) primarily, but we handle the "oops string" case.

    // Clean string: "$50.00" -> "50.00"
    const cleanStr = String(input).replace(/[^0-9.-]/g, '');
    const num = parseFloat(cleanStr);

    if (isNaN(num)) return 0;

    // Heuristic: If it has a decimal point in string form "50.50", it's likely dollars.
    if (String(input).includes('.')) {
        return Math.round(num * 100);
    }

    // Otherwise strictly round it (handle 50.00001)
    return Math.round(num);
};

const sanitizeType = (input: string | undefined): LedgerEvent['type'] => {
    const valid = ['INCOME', 'EXPENSE', 'TRANSFER', 'BALANCE_ADJUSTMENT'];
    if (!input) return 'EXPENSE';

    const upper = input.toUpperCase();
    if (valid.includes(upper)) return upper as LedgerEvent['type'];

    // Map common hallucinations
    if (upper.includes('BAL') || upper.includes('ADJUST')) return 'BALANCE_ADJUSTMENT';
    if (upper === 'PAYMENT' || upper === 'BILL' || upper === 'SUBSCRIPTION') return 'EXPENSE';
    if (upper === 'SALARY' || upper === 'DEPOSIT') return 'INCOME';

    return 'EXPENSE';
};

// --- EVENT HYDRATION ---

export const hydrateEventFromAI = (partial: Partial<LedgerEvent> | any): LedgerEvent => {
    const today = new Date().toISOString().split('T')[0];

    return {
        id: partial.id || uuidv4(),
        created_at: Date.now(),

        // Safety: Default to Today if AI misses the date
        date: isValidDate(partial.date) ? partial.date! : today,

        amount_cents: parseCents(partial.amount_cents),
        currency: 'USD',

        type: sanitizeType(partial.type),
        category: partial.category || 'Uncategorized',
        tags: Array.isArray(partial.tags) ? partial.tags : [],
        description: partial.description || 'Unknown AI Item',

        is_projected: partial.is_projected || false,
        recurrence_rule: partial.recurrence_rule,
        status: (partial.status as any) || 'PROPOSED',

        goal_id: partial.goal_id
    };
};

// --- GOAL HYDRATION ---

const hydrateGoalItem = (partial: Partial<GoalItem>): GoalItem => {
    const VALID_GOAL_STATUSES = ['PLANNED', 'ACTIVE', 'PURCHASED', 'PAUSED'];

    // Safety: Coerce invalid AI statuses (e.g. "PROPOSED") to 'PLANNED'
    const safeStatus = (partial.status && VALID_GOAL_STATUSES.includes(partial.status))
        ? partial.status as GoalItem['status']
        : 'PLANNED';

    return {
        id: partial.id || uuidv4(), // Preserve ID if it exists (Context Stability), else new
        name: partial.name || "Untitled Item",
        estimated_cost_cents: Math.round(partial.estimated_cost_cents || 0),
        status: safeStatus,
        date: isValidDate(partial.date) ? partial.date : undefined
    };
};

export const hydrateGoalFromAI = (partial: Partial<GoalBundle>): GoalBundle => {
    // Safety: Default Target is 3 months from now
    const defaultTarget = addMonths(new Date(), 3).toISOString().split('T')[0];

    const items = Array.isArray(partial.items)
        ? partial.items.map(hydrateGoalItem)
        : [];

    return {
        id: partial.id || uuidv4(), // Preserve ID if it exists (Context Stability)
        name: partial.name || "New Project",
        target_date: isValidDate(partial.target_date) ? partial.target_date! : defaultTarget,
        budget_limit_cents: Math.round(partial.budget_limit_cents || 0),
        items: items,
        priority: (['ESSENTIAL', 'IMPORTANT', 'LUXURY'].includes(partial.priority as any)) ? partial.priority as any : undefined
    };
};
