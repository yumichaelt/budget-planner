import { GoalBundle, LedgerEvent } from '@/types/ledger';
import { isAfter, parseISO } from 'date-fns';

export const projectGoalsAsEvents = (goals: GoalBundle[]): LedgerEvent[] => {
    return goals.flatMap(goal => {
        if (!goal.target_date) return [];

        // 1. Calculate Total Allocated (Budget Used)
        // Rule: PAUSED items are ignored. PURCHASED items count towards usage.
        const relevantItems = goal.items.filter(i => i.status !== 'PAUSED');

        const totalAllocated = relevantItems.reduce((sum, i) => sum + i.estimated_cost_cents, 0);

        // 2. Map items to events
        const itemEvents = relevantItems.map(item => {
            // Skip purchased items (already paid, so no future event needed)
            if (item.status === 'PURCHASED') return null;

            // Determine date: Item Date -> Bundle Date
            const eventDate = item.date || goal.target_date;

            // Simple check: Don't project if we don't have a valid date string
            if (!eventDate) return null;

            return {
                id: `goal_proj_${goal.id}_${item.id}`,
                created_at: Date.now(),
                date: eventDate,
                amount_cents: -item.estimated_cost_cents, // Outflow
                currency: 'USD',
                type: 'EXPENSE',
                category: 'Savings Goal',
                tags: ['#goal', `#${goal.name}`, `#${item.name}`],
                is_projected: true,
                status: 'PROPOSED',
                description: `Goal: ${item.name} (${goal.name})`,
                goal_id: goal.id
            } as LedgerEvent;
        }).filter((e): e is LedgerEvent => e !== null);

        // 3. Project Remaining Buffer
        // Rule: Liability = Max(Budget, Allocated)
        // Buffer = Budget - Allocated. If > 0, project it.
        let bufferEvents: LedgerEvent[] = [];
        if (goal.budget_limit_cents && goal.budget_limit_cents > totalAllocated) {
            const remainingBuffer = goal.budget_limit_cents - totalAllocated;
            bufferEvents.push({
                id: `goal_buffer_${goal.id}`,
                created_at: Date.now(),
                date: goal.target_date, // Buffer is assumed to be spent by the deadline
                amount_cents: -remainingBuffer,
                currency: 'USD',
                type: 'EXPENSE',
                category: 'Savings Goal',
                tags: ['#goal', `#${goal.name}`, '#buffer'],
                is_projected: true,
                status: 'PROPOSED',
                description: `Remaining Budget (${goal.name})`,
                goal_id: goal.id
            } as LedgerEvent);
        }

        return [...itemEvents, ...bufferEvents];
    });
};
