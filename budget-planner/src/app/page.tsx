"use client";

import React, { useEffect, useMemo } from 'react';
import { useFinancialProjection } from '@/hooks/useFinancialProjection';

import { TransactionWizard } from '@/components/features/TransactionWizard';
import { SettingsModal } from '@/components/features/SettingsModal';
import { Settings } from 'lucide-react';
import { format, parseISO, addMonths, addWeeks, addDays, addYears } from 'date-fns';
import styles from './page.module.css';
import { v4 as uuidv4 } from 'uuid';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
// New Components
import { CopilotBriefing } from '@/components/features/CopilotBriefing';
// Removed HistoryModal (Combined)
import { ActivityHub } from '@/components/features/ActivityHub';
import { useAIConversation } from '@/hooks/useAIConversation';
import { DashboardHero } from '@/components/features/DashboardHero';
import { PriorityStack } from '@/components/features/PriorityStack';
import { ProjectSidePanel } from '@/components/features/ProjectSidePanel';
import { checkBudgetHealth } from '@/logic/BudgetMonitor';

export default function Dashboard() {
  const {
    hasHydrated,
    chartData,
    projectedEvents,
    approvalItems,
    updateEvent,
    addEvent,
    deleteEvent,
    currentBalanceCents,
    setBalance,
    clearAll,
    events,
    goals,
    addGoal,
    updateGoal,
    deleteGoal,
    // Safety Net
    safetyNetCents,
    daysUntilBreach,
    breachDate,
    updateSetting,
    dueDate,
    historicalData,
    setDueDate
  } = useFinancialProjection();

  // AI Hook
  const { briefing, generateBriefing, isProcessing: isAIProcessing } = useAIConversation();

  const [isWizardOpen, setIsWizardOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);

  // Unified Activity Hub State
  const [isActivityOpen, setIsActivityOpen] = React.useState(false);
  const [activityTab, setActivityTab] = React.useState<'review' | 'history'>('review');
  const [selectedGoalId, setSelectedGoalId] = React.useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] = React.useState<LedgerEvent | null>(null);

  // Auto-Start Briefing
  useEffect(() => {
    if (hasHydrated) {
      generateBriefing();
    }
  }, [generateBriefing, hasHydrated]);

  // Handle Briefing Actions
  const handleBriefingAction = (actionType: string) => {
    if (actionType === 'APPROVE_QUEUE') {
      setActivityTab('review');
      setIsActivityOpen(true);
    } else if (actionType === 'VIEW_HISTORY') {
      setActivityTab('history');
      setIsActivityOpen(true);
    }
  };

  // --- Handlers (Restored) ---
  const handleApprove = (event: LedgerEvent) => {
    const now = new Date();
    const todayStr = now.toISOString();

    if (event.id.startsWith('goal_buffer_')) {
      const bundleId = event.id.replace('goal_buffer_', '');
      const goal = goals.find(g => g.id === bundleId);
      if (goal) {
        const newItemId = uuidv4();
        const cost = Math.abs(event.amount_cents);
        const newItem = {
          id: newItemId,
          name: 'Unplanned Spending',
          estimated_cost_cents: cost,
          status: 'PURCHASED' as const,
          date: todayStr
        };
        const updatedItems = [...goal.items, newItem];
        updateGoal(bundleId, { items: updatedItems });

        const purchaseEvent: LedgerEvent = {
          ...event,
          id: uuidv4(),
          is_projected: false,
          status: 'PAID',
          description: `Budget Spend: ${goal.name}`,
          tags: [...(event.tags || []), '#purchase'],
          amount_cents: event.amount_cents,
          date: todayStr
        };
        addEvent(purchaseEvent);
      }
      return;
    }

    if (event.id.startsWith('goal_proj_')) {
      const parts = event.id.split('_');
      const bundleId = parts[2];
      const itemId = parts[3];
      const goal = goals.find(g => g.id === bundleId);
      const item = goal?.items.find(i => i.id === itemId);

      if (goal && item) {
        const purchaseEvent: LedgerEvent = {
          ...event,
          id: uuidv4(),
          is_projected: false,
          status: 'PAID',
          description: `Purchased: ${item.name}`,
          tags: [...(event.tags || []), '#purchase'],
          date: todayStr
        };
        addEvent(purchaseEvent);

        const updatedItems = goal.items.map(i => i.id === itemId
          ? { ...i, status: 'PURCHASED' as const, date: todayStr }
          : i
        );
        updateGoal(bundleId, { items: updatedItems });
      }
      return;
    }

    if (event.is_projected) {
      const targetDate = event.date.split('T')[0];
      const realEvent: LedgerEvent = {
        ...event,
        id: uuidv4(),
        is_projected: false,
        status: 'PAID',
        date: todayStr,
        tags: [...(event.tags || []), `satisfied_date:${targetDate}`]
      };
      addEvent(realEvent);
      return;
    }

    if (event.recurrence_rule) {
      addEvent({
        ...event,
        id: uuidv4(),
        date: todayStr,
        status: 'PAID',
        recurrence_rule: undefined,
        is_projected: false,
        tags: [...(event.tags || []), `satisfied_date:${event.date.split('T')[0]}`]
      });

      const rule = event.recurrence_rule;
      let nextDate = parseISO(event.date);
      if (rule.includes('MONTHLY')) nextDate = addMonths(nextDate, 1);
      else if (rule.includes('WEEKLY')) nextDate = addWeeks(nextDate, 1);
      else if (rule.includes('DAILY')) nextDate = addDays(nextDate, 1);
      else if (rule.includes('YEARLY')) nextDate = addYears(nextDate, 1);

      updateEvent(event.id, {
        date: nextDate.toISOString(),
        status: 'PROPOSED'
      });
    } else {
      updateEvent(event.id, {
        status: 'PAID',
        date: todayStr
      });
    }
  };

  const handleReject = (event: LedgerEvent) => {
    if (!window.confirm(`Are you sure you want to reject/delete "${event.description}"?`)) return;

    if (event.id.startsWith('goal_buffer_')) {
      const bundleId = event.id.replace('goal_buffer_', '');
      const goal = goals.find(g => g.id === bundleId);
      if (goal) {
        const totalAllocated = goal.items
          .filter(i => i.status !== 'PAUSED')
          .reduce((sum, i) => sum + i.estimated_cost_cents, 0);
        updateGoal(bundleId, { budget_limit_cents: totalAllocated });
      }
      return;
    }

    if (event.id.startsWith('goal_proj_')) {
      const parts = event.id.split('_');
      const bundleId = parts[2];
      const itemId = parts[3];
      const goal = goals.find(g => g.id === bundleId);
      if (goal) {
        const updatedItems = goal.items.filter(i => i.id !== itemId);
        updateGoal(bundleId, { items: updatedItems });
      }
      return;
    }

    if (event.is_projected) {
      const realEvent: LedgerEvent = {
        ...event,
        id: uuidv4(),
        is_projected: false,
        status: 'REJECTED',
        amount_cents: event.amount_cents
      };
      addEvent(realEvent);
    } else {
      deleteEvent(event.id);
    }
  };

  const handleApproveAlert = (goal: GoalBundle, variance: number) => {
    updateGoal(goal.id, { last_acknowledged_variance: variance });
  };

  const handleEditTransaction = (event: LedgerEvent) => {
    setEditingTransaction(event);
    setIsWizardOpen(true);
  };

  const handleUpdateTransaction = (id: string, updates: Partial<LedgerEvent>) => {
    updateEvent(id, updates);
    setEditingTransaction(null);
  };

  const handleDeleteTransaction = (id: string) => {
    deleteEvent(id);
    setEditingTransaction(null);
  };

  // --- Derived State for Queue ---
  // The 'projectedEvents' usually contains everything. We need to filter for PROPOSED.
  const proposedEvents = useMemo(() => {
    return projectedEvents.filter(e => e.status === 'PROPOSED');
  }, [projectedEvents]);

  const activeAlerts = useMemo(() => {
    return goals.map(g => {
      const health = checkBudgetHealth(g, events);
      if (health.isOverBudget && !health.isSuppressed) {
        return { goal: g, variance: health.varianceCents };
      }
      return null;
    }).filter((i): i is { goal: GoalBundle; variance: number } => i !== null);
  }, [goals, events]);

  if (!hasHydrated) return null;

  return (
    <main className={styles.main}>
      {/* 1. INTELLIGENCE LAYER: Daily Pulse */}
      {/* Replaces Header and Timeline */}
      <CopilotBriefing
        briefing={briefing}
        isLoading={isAIProcessing}
        dueDate={dueDate}
        onAction={handleBriefingAction}
      />

      {/* 2. HERO: Tabbed Chart Area */}
      <section className={styles.chartSection}>
        <DashboardHero
          chartData={chartData}
          safeBufferCents={safetyNetCents}
          events={projectedEvents}
          goals={goals}
          dueDate={dueDate}
          historicalData={historicalData}
          daysUntilBreach={daysUntilBreach}
        />
      </section>

      {/* 3. PRIORITY STACK */}
      <PriorityStack onSelectGoal={setSelectedGoalId} />

      {/* 4. ACTION: Activity Hub (Unified Review + History) */}
      <ActivityHub
        isOpen={isActivityOpen}
        onClose={() => setIsActivityOpen(false)}
        initialTab={activityTab}
        events={projectedEvents}
        allEvents={events}
        alerts={activeAlerts}
        onApprove={handleApprove}
        onReject={handleReject}
        onApproveAlert={handleApproveAlert}
      />

      {/* 4. HISTORY: Hidden behind Modal (Removed from main flow) */}

      <TransactionWizard
        // ... existing ...
        isOpen={isWizardOpen}
        onClose={() => {
          setIsWizardOpen(false);
          setEditingTransaction(null);
        }}
        onAdd={addEvent}
        onUpdate={handleUpdateTransaction}
        onDelete={handleDeleteTransaction}
        goals={goals}
        editingEvent={editingTransaction}
      />

      <ProjectSidePanel
        goalId={selectedGoalId}
        onClose={() => setSelectedGoalId(null)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        currentBalanceCents={currentBalanceCents}
        safetyNetCents={safetyNetCents}
        onSetBalance={setBalance}
        onUpdateSetting={updateSetting}
        onClearAll={clearAll}
        dueDate={dueDate}
        onSetDueDate={setDueDate}
      />
    </main>
  );
}
