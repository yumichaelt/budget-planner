import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { addDays, addMonths, addWeeks, addYears, isAfter, isBefore, parseISO, startOfDay } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';

export const generateRecurringEvents = (
    baseEvents: LedgerEvent[],
    startDate: Date,
    daysToProject: number,
    goals: GoalBundle[] = []
): LedgerEvent[] => {
    const endDate = addDays(startDate, daysToProject);
    const projectedEvents: LedgerEvent[] = [];

    baseEvents.filter(e => e.recurrence_rule).forEach(baseEvent => {
        const rule = baseEvent.recurrence_rule!; // e.g. "FREQ=MONTHLY"
        let currentDate = parseISO(baseEvent.date);

        // Move start date to future if the base event is in the past
        // But we need to respect the cycle.
        // simplified for now: just keep adding interval until we pass endDate

        // We only want events strictly AFTER the base event date (original instance)
        // and within our window [startDate, endDate]

        const intervalDays = rule.includes('FREQ=DAILY') ? 1 : 0;
        const intervalWeeks = rule.includes('FREQ=WEEKLY') ? 1 : 0;
        const intervalMonths = rule.includes('FREQ=MONTHLY') ? 1 : 0;
        const intervalYears = rule.includes('FREQ=YEARLY') ? 1 : 0;

        let pointerDate = currentDate;

        // Safety brake
        let iterations = 0;
        while (iterations < 1000) {
            iterations++;

            // Advance pointer
            if (intervalDays) pointerDate = addDays(pointerDate, intervalDays);
            if (intervalWeeks) pointerDate = addWeeks(pointerDate, intervalWeeks);
            if (intervalMonths) pointerDate = addMonths(pointerDate, intervalMonths);
            if (intervalYears) pointerDate = addYears(pointerDate, intervalYears);

            // If we've gone past the projection window, stop
            if (isAfter(pointerDate, endDate)) break;

            // SMART RECURRENCE:
            // If this event is linked to a goal, and we passed the goal's target date, STOP.
            if (baseEvent.goal_id) {
                const goal = goals.find(g => g.id === baseEvent.goal_id);
                if (goal && goal.target_date) {
                    // If pointerDate is AFTER the goal target date, we stop generating instances.
                    if (isAfter(pointerDate, parseISO(goal.target_date))) break;
                }
            }

            // If the event is within our window, add it
            if (!isBefore(pointerDate, startDate)) {
                // Check if a real event already exists for this date/description/amount
                // This prevents duplicates when a user "Approves" (instantiates) a recurrence
                const isDuplicate = baseEvents.some(e => {
                    if (e.is_projected) return false;

                    // Match Description & Amount
                    const matchesMeta = e.description === baseEvent.description && e.amount_cents === baseEvent.amount_cents;
                    if (!matchesMeta) return false;

                    // Match Date OR Satisfied Tag
                    const eventDate = parseISO(e.date).toISOString().split('T')[0];
                    const targetDate = pointerDate.toISOString().split('T')[0];

                    // 1. Direct Date Match
                    if (eventDate === targetDate) return true;

                    // 2. Bookmark Match (Tag)
                    // Tag Format: "satisfied_date:YYYY-MM-DD"
                    const satisfiedTag = `satisfied_date:${targetDate}`;
                    // Safe access to tags
                    if (e.tags && e.tags.includes(satisfiedTag)) return true;

                    return false;
                });

                if (!isDuplicate) {
                    projectedEvents.push({
                        ...baseEvent,
                        id: `proj_${baseEvent.id}_${pointerDate.toISOString()}`, // volatile ID
                        date: pointerDate.toISOString(),
                        is_projected: true,
                        status: 'PROPOSED',
                        recurrence_rule: undefined, // Expanded instances don't recurse
                    });
                }
            }
        }
    });

    return projectedEvents;
};
