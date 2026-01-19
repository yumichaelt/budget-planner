import { GoalBundle, LedgerEvent } from '@/types/ledger';

export interface BudgetHealth {
    isOverBudget: boolean;
    varianceCents: number; // positive = under budget, negative = over budget
    totalSpendCents: number;
    budgetLimitCents: number;
    isSuppressed: boolean; // True if user has acknowledged this specific variance amount
}

export const checkBudgetHealth = (
    goal: GoalBundle,
    allEvents: LedgerEvent[] // Should include history + the potential new event
): BudgetHealth => {
    if (!goal.budget_limit_cents) {
        return {
            isOverBudget: false,
            varianceCents: 0,
            totalSpendCents: 0,
            budgetLimitCents: 0,
            isSuppressed: true
        };
    }

    // 1. Sum up Goal Items (that are NOT purchased yet)
    // We assume purchased items will have corresponding LedgerEvents with link, 
    // OR we just sum everything and rely on the user to link correctly.
    // To avoid double counting:
    // - If an item is PURCHASED, we expect a real transaction to exist for it.
    // - If it is PLANNED/ACTIVE, it is future spend.
    // However, the prompt implies we are checking "Current Project Spend".
    // Let's stick to the definition: Spend = Real Transactions + Remaining Planned Items.

    // Actually, for simplicity and robustness in this "Check-In" phase, 
    // let's look at TOTAL projected cost vs Limit.
    // Total Cost = (Sum of all Linked Transactions) + (Sum of Unpurchased Goal Items)

    const linkedTransactions = allEvents.filter(e =>
        e.goal_id === goal.id &&
        e.type === 'EXPENSE' &&
        e.status !== 'REJECTED'
    );

    const transactionSum = linkedTransactions.reduce((sum, e) => sum + Math.abs(e.amount_cents), 0);

    const unpurchasedItemsSum = goal.items
        .filter(i => i.status !== 'PURCHASED')
        .reduce((sum, i) => sum + i.estimated_cost_cents, 0);

    const totalProjectCost = transactionSum + unpurchasedItemsSum;
    const variance = goal.budget_limit_cents - totalProjectCost;

    return {
        isOverBudget: variance < 0,
        varianceCents: variance,
        totalSpendCents: totalProjectCost,
        budgetLimitCents: goal.budget_limit_cents,
        isSuppressed: (goal.last_acknowledged_variance === variance)
    };
};
