import { useMemo, useState, useEffect } from 'react';
import { useLedgerStore } from '@/store/ledgerStore';
import { calculateProjection, calculateHistory, DailyBalance } from '@/logic/CashFlowEngine';
import { generateRecurringEvents } from '@/logic/RecurrenceEngine';
import { projectGoalsAsEvents } from '@/logic/GoalProjector';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { differenceInCalendarDays, startOfDay, parseISO } from 'date-fns';

export const useFinancialProjection = () => {
    const {
        currentBalanceCents,
        events,
        goals,
        addEvent,
        addGoal,
        updateGoal,
        deleteGoal,
        setBalance,
        updateEvent,
        deleteEvent,
        fetchInitialData,
        settings, // Get full settings
        setDueDate // <--- Add this
    } = useLedgerStore();

    const dueDate = settings.dueDate || null;

    const [hasHydrated, setHasHydrated] = useState(false);

    useEffect(() => {
        fetchInitialData().then(() => {
            setHasHydrated(true);
        });
    }, [fetchInitialData]);

    // 1. Generate Unified Event Stream (History + Recurring + Goals)
    const projectedEvents = useMemo(() => {
        if (!hasHydrated) return [];

        // A. Recurring Expansions (Next 365 days)
        const recurrenceProjections = generateRecurringEvents(events, new Date(), 365, goals);

        // B. Goal Projections
        const goalProjections = projectGoalsAsEvents(goals);

        // C. Combine with actual ledger events
        // Note: We include everything here, filtering happens in display/calculation if needed
        return [...events, ...recurrenceProjections, ...goalProjections];
    }, [events, goals, hasHydrated]);

    // 2. Calculate Time Machine Data (Daily Balances)
    const chartData: DailyBalance[] = useMemo(() => {
        if (!hasHydrated) return [];
        return calculateProjection(currentBalanceCents, projectedEvents, 365);
    }, [currentBalanceCents, projectedEvents, hasHydrated]);

    const historicalData: DailyBalance[] = useMemo(() => {
        if (!hasHydrated) return [];
        return calculateHistory(currentBalanceCents, events, 365); // Backcast 1 year
    }, [currentBalanceCents, events, hasHydrated]);

    // 3. Approval Queue (Items needing attention)
    const approvalItems = useMemo(() => {
        return events.filter(e => e.status === 'PROPOSED');
    }, [events]);

    // 4. Safety Net Calculations
    const safetyNetCents = useLedgerStore(s => s.settings.safetyNetCents);

    const { breachDate, daysUntilBreach, lowestBalanceCents } = useMemo(() => {
        if (!hasHydrated || chartData.length === 0) return { breachDate: null, daysUntilBreach: null, lowestBalanceCents: 0 };

        let firstBreach: Date | null = null;
        let minBalance = Infinity;

        for (const day of chartData) {
            if (day.balanceCents < minBalance) {
                minBalance = day.balanceCents;
            }
            if (day.balanceCents < safetyNetCents && !firstBreach) {
                firstBreach = parseISO(day.date);
            }
        }

        let days = null;
        if (firstBreach) {
            const today = startOfDay(new Date());
            days = differenceInCalendarDays(firstBreach, today);
        }

        return {
            breachDate: firstBreach,
            daysUntilBreach: days,
            lowestBalanceCents: minBalance === Infinity ? currentBalanceCents : minBalance
        };
    }, [chartData, safetyNetCents, hasHydrated, currentBalanceCents]);

    return {
        // State
        hasHydrated,
        currentBalanceCents,
        safetyNetCents,

        // Derived Data
        projectedEvents,
        chartData,
        approvalItems,
        breachDate,
        daysUntilBreach,
        lowestBalanceCents,

        // New Props for Financial Doula
        dueDate,
        historicalData,

        // Raw Actions (passthrough)
        addEvent,
        addGoal,
        updateGoal,
        deleteGoal,
        setBalance,
        updateEvent,
        deleteEvent,
        setDueDate, // <--- Add this
        updateSetting: useLedgerStore(s => s.updateSetting),
        clearAll: useLedgerStore(s => s.clearAll),

        // Raw Data (if needed)
        events,
        goals
    };
};
