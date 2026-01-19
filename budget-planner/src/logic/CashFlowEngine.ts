import { LedgerEvent } from '@/types/ledger';
import { addDays, format, isBefore, isSameDay, parseISO, startOfDay, subDays } from 'date-fns';

export interface DailyBalance {
    date: string;
    balanceCents: number;
    events: LedgerEvent[];
    lowestConfiguredBuffer?: number;
}

export const calculateProjection = (
    currentBalanceCents: number,
    events: LedgerEvent[],
    daysToProject: number = 30
): DailyBalance[] => {
    const today = startOfDay(new Date());
    const projection: DailyBalance[] = [];
    let runningBalance = currentBalanceCents;

    // 1. Filter relevant events (today onwards)
    // We sort them by date for easier processing, though we process day-by-day
    const activeEvents = events.filter(e =>
        e.status !== 'REJECTED' &&
        e.status !== 'PAID' &&
        !isBefore(parseISO(e.date), today)
    );

    for (let i = 0; i < daysToProject; i++) {
        const currentDate = addDays(today, i);
        const dateStr = format(currentDate, 'yyyy-MM-dd');

        // Find events for this day
        const daysEvents = activeEvents.filter(e => isSameDay(parseISO(e.date), currentDate));

        // Apply net change
        const dailyNet = daysEvents.reduce((sum, e) => sum + e.amount_cents, 0);
        runningBalance += dailyNet;

        projection.push({
            date: dateStr,
            balanceCents: runningBalance,
            events: daysEvents
        });
    }

    return projection;
};

// The Backcast: Reconstruct historical balances from today's truth
export const calculateHistory = (
    currentBalanceCents: number,
    events: LedgerEvent[],
    daysBack: number = 30
): DailyBalance[] => {
    const today = startOfDay(new Date());
    const history: DailyBalance[] = [];
    let runningBalance = currentBalanceCents;

    // 1. Filter only PAID events that happened BEFORE today (exclusive)
    const paidEvents = events.filter(e =>
        e.status === 'PAID' &&
        isBefore(parseISO(e.date), today)
    );

    for (let i = 1; i <= daysBack; i++) {
        // "Target Day" is getting further in the past (Today - i days)
        const targetDate = subDays(today, i);
        const dateStr = format(targetDate, 'yyyy-MM-dd');

        // Find events that happened ON this historical day
        const daysEvents = paidEvents.filter(e => isSameDay(parseISO(e.date), targetDate));

        // BalanceYesterday = BalanceToday - NetChangeYesterday
        const dailyNet = daysEvents.reduce((sum, e) => sum + e.amount_cents, 0);

        // Critical: Reverse the flow
        // If Today I have $100. Yesterday I spent $50.
        // BalanceToday ($100) = BalanceYesterday ($150) + (-$50).
        // So BalanceYesterday ($150) = BalanceToday ($100) - (-$50) = $150.
        const balanceAtEndOfTargetDay = runningBalance - dailyNet;

        // Update running balance for the next iteration (older days)
        runningBalance = balanceAtEndOfTargetDay;

        history.push({
            date: dateStr,
            balanceCents: balanceAtEndOfTargetDay,
            events: daysEvents
        });
    }

    // Return chronological order (Oldest -> Newest) to match projection format
    // This allows seamless concatenation: [...history, ...projection]
    return history.reverse();
};
