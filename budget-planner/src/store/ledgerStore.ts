import { create } from 'zustand';

import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { supabase } from '@/lib/supabase';

interface LedgerState {
    currentBalanceCents: number;
    events: LedgerEvent[];
    goals: GoalBundle[];
    settings: {
        safetyNetCents: number;
        dueDate: string | null;
    };

    // Actions
    setDueDate: (date: string | null) => void;
    setBalance: (cents: number) => void;
    addEvent: (event: LedgerEvent) => void;
    updateEvent: (id: string, updates: Partial<LedgerEvent>) => void;
    deleteEvent: (id: string) => void;

    addGoal: (goal: GoalBundle) => void;
    updateGoal: (id: string, updates: Partial<GoalBundle>) => void;
    deleteGoal: (id: string) => void;

    // Atomic Item Actions (Fixes Race Conditions)
    addGoalItem: (bundleId: string, item: GoalItem) => void;
    updateGoalItem: (bundleId: string, itemId: string, updates: Partial<GoalItem>) => void;
    deleteGoalItem: (bundleId: string, itemId: string) => void;

    clearAll: () => void;

    updateSetting: (key: string, value: any) => void;

    markEventAsPaid: (id: string) => void;
    markEventAsUnpaid: (id: string) => void;
    recordGoalPurchase: (goalId: string, itemId: string, costCents: number, itemName: string, goalName: string) => void;
    fetchInitialData: () => Promise<void>;
}

// Helper to calculate cleared balance
const calculateBalance = (events: LedgerEvent[]) => {
    return events
        .filter(e => e.status === 'PAID')
        .reduce((sum, e) => sum + e.amount_cents, 0);
};

export const useLedgerStore = create<LedgerState>((set, get) => ({
    currentBalanceCents: 0,
    events: [],
    goals: [],
    settings: {
        safetyNetCents: 0,
        dueDate: null
    },

    setDueDate: async (date) => {
        set((state) => ({ settings: { ...state.settings, dueDate: date } }));
        const { error } = await supabase.from('app_settings')
            .upsert({ key: 'due_date', value: { date } });
        if (error) console.error('Supabase setDueDate error:', error);
    },

    updateSetting: async (key, value) => {
        set((state) => {
            // Basic mapping for known keys
            if (key === 'safety_net_cents') {
                return { settings: { ...state.settings, safetyNetCents: Number(value) } };
            }
            return {};
        });

        // Persist
        const { error } = await supabase.from('app_settings')
            .upsert({ key, value });

        if (error) console.error('Supabase updateSetting error:', error);
    },

    // Actions
    setBalance: async (targetCents) => {
        const state = get();
        // Calculate what we currently have (PAID only)
        const currentSum = calculateBalance(state.events);
        const adjustment = targetCents - currentSum;

        if (adjustment === 0) return;

        const adjustmentEvent: LedgerEvent = {
            id: crypto.randomUUID(),
            created_at: Date.now(),
            date: new Date().toISOString(),
            amount_cents: adjustment,
            currency: 'USD',
            type: 'BALANCE_ADJUSTMENT',
            category: 'Manual Adjustment',
            tags: ['#adjustment'],
            is_projected: false,
            status: 'PAID',
            description: 'Manual Balance Adjustment'
        };

        // We call addEvent to reuse the logic
        await get().addEvent(adjustmentEvent);
    },

    addEvent: async (event) => {
        // Optimistic Update
        set((state) => {
            const newEvents = [...state.events, event];
            return {
                events: newEvents,
                currentBalanceCents: calculateBalance(newEvents)
            };
        });

        // Supabase Insert
        const { error } = await supabase.from('ledger_events').insert({
            id: event.id,
            date: event.date,
            amount_cents: event.amount_cents,
            currency: event.currency,
            type: event.type,
            category: event.category,
            tags: event.tags,
            is_projected: event.is_projected,
            recurrence_rule: event.recurrence_rule,
            status: event.status,
            goal_id: event.goal_id,
            description: event.description
        });

        if (error) console.error('Supabase addEvent error:', error);
    },

    updateEvent: async (id, updates) => {
        set((state) => {
            const newEvents = state.events.map((e) => e.id === id ? { ...e, ...updates } : e);
            return {
                events: newEvents,
                currentBalanceCents: calculateBalance(newEvents)
            };
        });

        const { error } = await supabase.from('ledger_events').update(updates).eq('id', id);
        if (error) console.error('Supabase updateEvent error:', error);
    },

    deleteEvent: async (id) => {
        set((state) => {
            const newEvents = state.events.filter((e) => e.id !== id);
            return {
                events: newEvents,
                currentBalanceCents: calculateBalance(newEvents)
            };
        });

        const { error } = await supabase.from('ledger_events').delete().eq('id', id);
        if (error) console.error('Supabase deleteEvent error:', error);
    },

    addGoal: async (goal) => {
        set((state) => ({ goals: [...state.goals, goal] }));

        // Insert Bundle
        const { error: bundleError } = await supabase.from('goal_bundles').insert({
            id: goal.id,
            name: goal.name,
            target_date: goal.target_date,
            budget_limit_cents: goal.budget_limit_cents,
            last_acknowledged_variance: goal.last_acknowledged_variance,
            priority: goal.priority || 'ESSENTIAL'
        });
        if (bundleError) console.error('Supabase addGoal bundle error:', bundleError);

        // Insert Items
        if (goal.items.length > 0) {
            const items = goal.items.map(item => ({
                id: item.id,
                bundle_id: goal.id,
                name: item.name,
                estimated_cost_cents: item.estimated_cost_cents,
                status: item.status,
                date: item.date
            }));
            const { error: itemsError } = await supabase.from('goal_items').insert(items);
            if (itemsError) console.error('Supabase addGoal items error:', itemsError);
        }
    },

    updateGoal: async (id, updates) => {
        set((state) => ({
            goals: state.goals.map((g) => g.id === id ? { ...g, ...updates } : g)
        }));

        const { items, ...bundleFields } = updates;
        if (Object.keys(bundleFields).length > 0) {
            const { error } = await supabase.from('goal_bundles').update(bundleFields).eq('id', id);
            if (error) console.error('Supabase updateGoal error:', error);
        }

        // If items are included in the update, sync them.
        // Strategy: Delete all items for this bundle, then insert (simplest "Set" logic)
        if (items) {
            const { error: deleteError } = await supabase.from('goal_items').delete().eq('bundle_id', id);
            if (deleteError) {
                console.error('Supabase updateGoal deleteItems error:', deleteError);
                return;
            }

            if (items.length > 0) {
                const itemsToInsert = items.map(item => ({
                    id: item.id,
                    bundle_id: id,
                    name: item.name,
                    estimated_cost_cents: isNaN(item.estimated_cost_cents) ? 0 : item.estimated_cost_cents,
                    status: item.status,
                    date: item.date
                }));

                const { error: insertError } = await supabase.from('goal_items').insert(itemsToInsert);
                if (insertError) console.error('Supabase updateGoal insertItems error:', insertError);
            }
        }
    },

    deleteGoal: async (id) => {
        set((state) => ({
            goals: state.goals.filter((g) => g.id !== id)
        }));
        const { error } = await supabase.from('goal_bundles').delete().eq('id', id);
        if (error) console.error('Supabase deleteGoal error:', error);
    },

    // --- Atomic Item Actions ---

    addGoalItem: async (bundleId, item) => {
        // Optimistic
        set((state) => ({
            goals: state.goals.map(g => g.id === bundleId
                ? { ...g, items: [...g.items, item] }
                : g)
        }));

        // DB
        const { error } = await supabase.from('goal_items').insert({
            id: item.id,
            bundle_id: bundleId,
            name: item.name,
            estimated_cost_cents: item.estimated_cost_cents,
            status: item.status,
            date: item.date
        });
        if (error) console.error('Supabase addGoalItem error:', error);
    },

    updateGoalItem: async (bundleId, itemId, updates) => {
        // Optimistic
        set((state) => ({
            goals: state.goals.map(g => g.id === bundleId ? {
                ...g,
                items: g.items.map(i => i.id === itemId ? { ...i, ...updates } : i)
            } : g)
        }));

        // DB (Surgical Update)
        const { error } = await supabase.from('goal_items').update(updates).eq('id', itemId);
        if (error) console.error('Supabase updateGoalItem error:', error);
    },

    deleteGoalItem: async (bundleId, itemId) => {
        // Optimistic
        set((state) => ({
            goals: state.goals.map(g => g.id === bundleId ? {
                ...g,
                items: g.items.filter(i => i.id !== itemId)
            } : g)
        }));

        // DB
        const { error } = await supabase.from('goal_items').delete().eq('id', itemId);
        if (error) console.error('Supabase deleteGoalItem error:', error);
    },

    clearAll: () => set({ events: [], goals: [], currentBalanceCents: 0 }), // Local clear only

    markEventAsPaid: async (id) => {
        const state = get();
        const event = state.events.find(e => e.id === id);
        if (!event || event.status === 'PAID') return;

        const updatedEvents: LedgerEvent[] = state.events.map(e => e.id === id ? { ...e, status: 'PAID' as const } : e);

        set({
            events: updatedEvents,
            currentBalanceCents: calculateBalance(updatedEvents)
        });

        const { error } = await supabase.from('ledger_events').update({ status: 'PAID' }).eq('id', id);
        if (error) console.error('Supabase markEventAsPaid error:', error);
    },

    markEventAsUnpaid: async (id) => {
        const state = get();
        const updatedEvents: LedgerEvent[] = state.events.map(e => e.id === id ? { ...e, status: 'APPROVED' as const } : e);

        set({
            events: updatedEvents,
            currentBalanceCents: calculateBalance(updatedEvents)
        });

        const { error } = await supabase.from('ledger_events').update({ status: 'APPROVED' }).eq('id', id);
        if (error) console.error('Supabase markEventAsUnpaid error:', error);
    },

    recordGoalPurchase: async (goalId, itemId, costCents, itemName, goalName) => {
        const purchaseEvent: LedgerEvent = {
            id: crypto.randomUUID(),
            created_at: Date.now(),
            date: new Date().toISOString(),
            amount_cents: -costCents,
            currency: 'USD',
            type: 'EXPENSE',
            category: 'Goal Purchase',
            tags: ['#purchase', `#${goalName}`, `#${itemName}`],
            is_projected: false,
            status: 'PAID',
            description: `Purchased: ${itemName}`,
            goal_id: goalId
        };

        get().addEvent(purchaseEvent);
    },

    fetchInitialData: async () => {
        // 1. Fetch Events
        const { data: eventsData, error: eventError } = await supabase.from('ledger_events').select('*');
        if (eventError) {
            console.error('Initial Fetch Event Error', eventError);
            return;
        }

        // 2. Fetch Bundles
        const { data: bundlesData, error: bundleError } = await supabase.from('goal_bundles').select('*');
        if (bundleError) {
            console.error('Initial Fetch Bundle Error', bundleError);
            return;
        }

        // 3. Fetch Items
        const { data: itemsData, error: itemError } = await supabase.from('goal_items').select('*');
        if (itemError) {
            console.error('Initial Fetch Item Error', itemError);
            return;
        }

        // 4. Fetch Settings
        const { data: settingsData, error: settingsError } = await supabase.from('app_settings').select('*');
        if (settingsError) {
            console.error('Initial Fetch Settings Error', settingsError);
            // Non-critical
        }

        const safetyNetCents = settingsData?.find((s: any) => s.key === 'safety_net_cents')?.value || 0;
        const dueDateJson = settingsData?.find((s: any) => s.key === 'due_date')?.value;
        const dueDate = dueDateJson?.date || null;

        const goals: GoalBundle[] = (bundlesData || []).map((b: any) => ({
            id: b.id,
            name: b.name,
            target_date: b.target_date,
            budget_limit_cents: b.budget_limit_cents,
            last_acknowledged_variance: b.last_acknowledged_variance,
            priority: b.priority || 'ESSENTIAL',
            items: itemsData?.filter((i: any) => i.bundle_id === b.id).map((i: any) => ({
                id: i.id,
                name: i.name,
                estimated_cost_cents: i.estimated_cost_cents,
                status: i.status,
                date: i.date
            })) || []
        }));

        const events = eventsData || [];
        set({
            events,
            goals,
            currentBalanceCents: calculateBalance(events),
            settings: {
                safetyNetCents: Number(safetyNetCents),
                dueDate: dueDate
            }
        });
    }

}));
