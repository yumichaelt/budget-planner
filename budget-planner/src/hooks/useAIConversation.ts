
import { useState, useCallback } from 'react';
import { useLedgerStore } from '@/store/ledgerStore';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { hydrateEventFromAI, hydrateGoalFromAI } from '@/logic/EnrichmentFactory';
import { addWeeks, format, parseISO, subDays } from 'date-fns';

export interface ChatMessage {
    role: 'user' | 'ai';
    content: string;
}

interface AIResponse {
    type: 'ACTION' | 'GOAL_ACTION' | 'ANSWER' | 'CLARIFY' | 'BRIEFING';
    event?: LedgerEvent;
    goal?: GoalBundle;
    message?: string;
    suggested_action?: any;
    error?: string;
    // New Briefing Fields
    greeting?: string;
    summary?: string;
    time_scope?: 'URGENT' | 'DAILY' | 'MONTHLY' | 'LONG_TERM';
    actions?: { id?: string; label: string; type: string }[];
    sentiment?: 'positive' | 'neutral' | 'warning';
}

export interface BriefingData {
    greeting: string;
    summary: string;
    time_scope: 'URGENT' | 'DAILY' | 'MONTHLY' | 'LONG_TERM';
    actions: { id?: string; label: string; type: string }[];
    sentiment: 'positive' | 'neutral' | 'warning';
}

export const useAIConversation = () => {
    const { addEvent, updateEvent, deleteEvent, addGoal, updateGoal, settings, currentBalanceCents, goals, events } = useLedgerStore();

    // UI State
    const [history, setHistory] = useState<ChatMessage[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [briefing, setBriefing] = useState<BriefingData | null>(null);

    // "Draft Mode" State
    const [draftGoal, setDraftGoal] = useState<GoalBundle | null>(null);

    const callAI = useCallback(async (promptOverride?: string) => {
        setIsProcessing(true);
        const prompt = promptOverride || ""; // Careful with history here

        try {
            // Calculate Biosync Context (Trimesters)
            let biosyncContext = null;
            if (settings.dueDate) {
                const due = parseISO(settings.dueDate);
                const conception = subDays(due, 280);
                const t1End = addWeeks(conception, 12);
                const t2End = addWeeks(conception, 26);

                biosyncContext = {
                    dueDate: settings.dueDate,
                    trimesters: {
                        T1: `${format(conception, 'MMM d, yyyy')} to ${format(t1End, 'MMM d, yyyy')}`,
                        T2: `${format(addWeeks(t1End, 0), 'MMM d, yyyy')} to ${format(t2End, 'MMM d, yyyy')}`,
                        T3: `${format(addWeeks(t2End, 0), 'MMM d, yyyy')} to ${format(due, 'MMM d, yyyy')}`
                    }
                };
            }

            const res = await fetch('/api/ai/parse', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt,
                    history: promptOverride === "GENERATE_BRIEFING" ? [] : history, // Don't send history for briefing
                    currentDraft: draftGoal,
                    activeProjects: goals,
                    recurringEvents: events.filter(e => e.recurrence_rule),
                    currentBalanceCents,
                    safetyNetCents: settings.safetyNetCents,
                    biosyncContext,
                    localTime: new Date().toString() // <-- Time Sync
                })
            });

            const data: AIResponse = await res.json();
            return data;
        } catch (err) {
            console.error(err);
            return { type: 'CLARIFY', message: 'Error' } as AIResponse;
        } finally {
            setIsProcessing(false);
        }
    }, [history, draftGoal, goals, events, currentBalanceCents, settings]);

    const generateBriefing = useCallback(async () => {
        const data = await callAI("GENERATE_BRIEFING");
        if (data.type === 'BRIEFING' && data.summary) {
            setBriefing({
                greeting: data.greeting!,
                summary: data.summary!,
                time_scope: data.time_scope!,
                actions: data.actions || [],
                sentiment: data.sentiment!
            });
        }
    }, [callAI]); // Dependency on stable callAI

    const sendMessage = useCallback(async (prompt: string) => {
        if (!prompt.trim()) return;

        setHistory(prev => [...prev, { role: 'user', content: prompt } as ChatMessage]);

        // We need to re-implement the fetch here because 'callAI' is inside and tricky with history state
        // To avoid code duplication properly, we'd refactor. For now, let's keep the existing flow but patch it.
        // Actually, let's just copy the logic or use a ref. 
        // Simplest update: Paste the fetch logic back or use the new helper if designed well.

        // RE-INLINING the fetch for sendMessage to preserve the 'newHistory' logic correctly
        setIsProcessing(true);
        const newHistory = [...history, { role: 'user', content: prompt } as ChatMessage];

        try {
            // ... (Biosync logic same as above) ...
            let biosyncContext = null;
            if (settings.dueDate) {
                const due = parseISO(settings.dueDate);
                const conception = subDays(due, 280);
                const t1End = addWeeks(conception, 12);
                const t2End = addWeeks(conception, 26);
                biosyncContext = {
                    dueDate: settings.dueDate,
                    trimesters: {
                        T1: `${format(conception, 'MMM d, yyyy')} to ${format(t1End, 'MMM d, yyyy')}`,
                        T2: `${format(addWeeks(t1End, 0), 'MMM d, yyyy')} to ${format(t2End, 'MMM d, yyyy')}`,
                        T3: `${format(addWeeks(t2End, 0), 'MMM d, yyyy')} to ${format(due, 'MMM d, yyyy')}`
                    }
                };
            }

            const res = await fetch('/api/ai/parse', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt,
                    history: newHistory,
                    currentDraft: draftGoal,
                    activeProjects: goals,
                    recurringEvents: events.filter(e => e.recurrence_rule),
                    currentBalanceCents,
                    safetyNetCents: settings.safetyNetCents,
                    biosyncContext,
                    localTime: new Date().toString()
                })
            });

            const data: AIResponse = await res.json();

            // 1. Update History
            const aiContent = data.message || (data.goal ? `Drafted plan: ${data.goal.name}` : `Processed action`);
            setHistory(prev => [...prev, { role: 'ai', content: aiContent }]);

            // 2. Handle Actions (Existing logic)
            if (data.type === 'ACTION' && data.event) {
                const rawEvent = data.event;
                if ((rawEvent.status as any) === 'DELETED' && rawEvent.id) {
                    deleteEvent(rawEvent.id);
                } else if (rawEvent.id && events.some(e => e.id === rawEvent.id)) {
                    updateEvent(rawEvent.id, hydrateEventFromAI(rawEvent));
                } else {
                    addEvent(hydrateEventFromAI(rawEvent));
                }
                setDraftGoal(null);
            } else if (data.type === 'GOAL_ACTION' && data.goal) {
                const hydrated = hydrateGoalFromAI(data.goal);
                // Preserve Logic: If AI missed priority, and it's an update, keep existing.
                if (hydrated.id) {
                    const existing = goals.find(g => g.id === hydrated.id);
                    if (existing && !hydrated.priority) {
                        hydrated.priority = existing.priority;
                    }
                }
                // Default to ESSENTIAL only if truly new and missing
                if (!hydrated.priority) hydrated.priority = 'ESSENTIAL';

                setDraftGoal(hydrated);
            } else if (data.type === 'ANSWER' && data.suggested_action) {
                if ('items' in data.suggested_action) {
                    setDraftGoal(hydrateGoalFromAI(data.suggested_action));
                }
            }

        } catch (err) {
            console.error("AI Error", err);
            setHistory(prev => [...prev, { role: 'ai', content: "Something went wrong. Please try again." }]);
        } finally {
            setIsProcessing(false);
        }
    }, [history, draftGoal, currentBalanceCents, settings, goals, events]); // Added events dependency

    // ... (Existing commit/discard logic) ...
    const isDraftUpdate = draftGoal ? goals.some(g => g.id === draftGoal.id) : false;

    const commitDraft = useCallback(() => {
        if (!draftGoal) return;
        if (isDraftUpdate) {
            updateGoal(draftGoal.id, draftGoal);
            setHistory(prev => [...prev, { role: 'ai', content: `✨ Project Updated: ${draftGoal.name}` }]);
        } else {
            addGoal(draftGoal);
            setHistory(prev => [...prev, { role: 'ai', content: `✨ Project Created: ${draftGoal.name}` }]);
        }
        setDraftGoal(null);
    }, [draftGoal, addGoal, updateGoal, isDraftUpdate]);

    const discardDraft = useCallback(() => {
        setDraftGoal(null);
        setHistory(prev => [...prev, { role: 'ai', content: "Draft discarded." }]);
    }, []);

    const clearHistory = useCallback(() => {
        setHistory([]);
        setDraftGoal(null);
    }, []);

    return {
        history,
        isProcessing,
        draftGoal,
        briefing, // Export briefing
        generateBriefing, // Export trigger
        isDraftUpdate,
        sendMessage,
        commitDraft,
        discardDraft,
        clearHistory
    };
};
