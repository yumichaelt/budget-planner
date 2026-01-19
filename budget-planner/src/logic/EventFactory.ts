
import { v4 as uuidv4 } from 'uuid';
import { LedgerEvent } from '@/types/ledger';

/**
 * Validates if a string is a valid YYYY-MM-DD date.
 */
const isValidDate = (d?: string): boolean => {
    return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
};

/**
 * Takes a potentially incomplete event from AI (which might miss dates, IDs, or defaults)
 * and ensures it meets the strict schema requirements for the CashFlowEngine.
 * 
 * @param partial The rough object returned by the AI (via Zod)
 * @returns A strictly valid LedgerEvent safe for the store
 */
export const hydrateEventFromAI = (partial: Partial<LedgerEvent>): LedgerEvent => {
    const today = new Date().toISOString().split('T')[0];

    return {
        // 1. Mandatory Identity Fields (AI cannot legitimately generate these)
        id: uuidv4(),
        created_at: Date.now(),

        // 2. The Danger Zone: Dates
        // If the AI omits date (common for "I just spent X"), we default to TODAY.
        date: isValidDate(partial.date) ? partial.date! : today,

        // 3. Core Financials (Strict Carry-Over)
        // Zod should catch types, but we double-ensure constraints here
        amount_cents: Math.round(partial.amount_cents || 0), // Ensure integer
        currency: 'USD',

        // 4. Classification
        type: partial.type || 'EXPENSE',
        category: partial.category || 'Uncategorized',
        tags: Array.isArray(partial.tags) ? partial.tags : [],
        description: partial.description || 'Unknown AI Item',

        // 5. Logic Defaults
        is_projected: partial.is_projected || false,
        recurrence_rule: partial.recurrence_rule,

        // 6. Safety Overrides
        // AI events are always PROPOSED until user confirms (though CommandBar auto-confirms currently, 
        // the status field should be valid).
        status: 'PROPOSED',

        goal_id: partial.goal_id
    };
};
