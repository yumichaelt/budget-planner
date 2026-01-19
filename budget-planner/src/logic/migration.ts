
import { supabase } from '@/lib/supabase';
import { useLedgerStore } from '@/store/ledgerStore';
import { LedgerEvent, GoalBundle, GoalItem } from '@/types/ledger';

export async function migrateDataToSupabase() {
    const store = useLedgerStore.getState();
    const { events, goals, currentBalanceCents } = store;

    console.log('Starting migration...');
    console.log(`Found ${goals.length} bundles and ${events.length} events.`);

    const bundleIdMap = new Map<string, string>();

    // 1. Migrate Goal Bundles
    for (const bundle of goals) {
        const { data, error } = await supabase
            .from('goal_bundles')
            .insert({
                name: bundle.name,
                target_date: bundle.target_date,
                budget_limit_cents: bundle.budget_limit_cents,
                last_acknowledged_variance: bundle.last_acknowledged_variance,
            })
            .select('id')
            .single();

        if (error) {
            console.error('Error migrating bundle:', bundle.name, error);
            throw error;
        }

        bundleIdMap.set(bundle.id, data.id); // Map Old String ID to New UUID

        // 2. Migrate Items for this Bundle
        if (bundle.items && bundle.items.length > 0) {
            const itemsToInsert = bundle.items.map(item => ({
                bundle_id: data.id, // Use new UUID
                name: item.name,
                estimated_cost_cents: item.estimated_cost_cents,
                status: item.status,
                date: item.date
            }));

            const { error: itemsError } = await supabase
                .from('goal_items')
                .insert(itemsToInsert);

            if (itemsError) {
                console.error('Error migrating items for bundle:', bundle.name, itemsError);
                throw itemsError;
            }
        }
    }

    // 3. Migrate Ledger Events
    // Need to handle 'goal_id' mapping if it refers to a bundle
    // Also need to handle 'BALANCE_ADJUSTMENT' for the initial balance if it's not in events.
    // The store has `currentBalanceCents`, which is the result of all events.
    // If we migrate events, we should assume the sum is correct, OR we might need an adjustment event if the history doesn't sum up (legacy issues).
    // For now, let's just migrate the events.

    const eventsToInsert = events.map(e => {
        let newGoalId = e.goal_id;
        if (e.goal_id && bundleIdMap.has(e.goal_id)) {
            newGoalId = bundleIdMap.get(e.goal_id);
        }

        return {
            date: e.date,
            amount_cents: e.amount_cents,
            currency: e.currency || 'USD',
            type: e.type,
            category: e.category,
            tags: e.tags,
            is_projected: e.is_projected,
            recurrence_rule: e.recurrence_rule,
            status: e.status,
            goal_id: newGoalId,
            description: e.description
        };
    });

    // Batch insert events (chunking might be needed for thousands, but assuming small local data)
    if (eventsToInsert.length > 0) {
        const { error: eventsError } = await supabase
            .from('ledger_events')
            .insert(eventsToInsert);

        if (eventsError) {
            console.error('Error migrating events:', eventsError);
            throw eventsError;
        }
    }

    return { success: true, bundles: goals.length, events: events.length };
}
