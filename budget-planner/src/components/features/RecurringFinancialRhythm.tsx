
'use client';

import React, { useState, useMemo } from 'react';
import { LedgerEvent } from '@/types/ledger';
import { ChevronDown, Plus, TrendingUp, TrendingDown, RefreshCcw } from 'lucide-react';
import styles from './RecurringFinancialRhythm.module.css';
import clsx from 'clsx';

interface RecurringFinancialRhythmProps {
    events: LedgerEvent[];
    onAddTransaction: () => void;
    onEditTransaction: (event: LedgerEvent) => void;
}

export const RecurringFinancialRhythm: React.FC<RecurringFinancialRhythmProps> = ({
    events,
    onAddTransaction,
    onEditTransaction
}) => {
    const [isExpanded, setIsExpanded] = useState(false);

    // Filter only parent recurring events
    const recurringEvents = useMemo(() => {
        return events.filter(e => e.recurrence_rule);
    }, [events]);

    const incomeStreams = recurringEvents.filter(e => e.type === 'INCOME');
    const expenseStreams = recurringEvents.filter(e => e.type === 'EXPENSE');

    // Helper to normalize amount to monthly
    const getMonthlyAmount = (amount: number, rule: string) => {
        const freqMatch = rule.match(/FREQ=([A-Z]+)/);
        const intervalMatch = rule.match(/INTERVAL=(\d+)/);

        const freq = freqMatch ? freqMatch[1] : 'MONTHLY';
        const interval = intervalMatch ? parseInt(intervalMatch[1]) : 1;

        let multiplier = 1;
        switch (freq) {
            case 'DAILY': multiplier = 30.416; break; // 365 / 12
            case 'WEEKLY': multiplier = 4.333; break; // 52 / 12
            case 'MONTHLY': multiplier = 1; break;
            case 'YEARLY': multiplier = 1 / 12; break;
        }

        return (amount * multiplier) / interval;
    };

    const monthlyIncome = incomeStreams.reduce((sum, e) => sum + getMonthlyAmount(e.amount_cents, e.recurrence_rule || ''), 0);
    const monthlyExpenses = expenseStreams.reduce((sum, e) => sum + getMonthlyAmount(Math.abs(e.amount_cents), e.recurrence_rule || ''), 0);

    const formatCurrency = (cents: number) => {
        return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    };

    const getFrequencyLabel = (rule: string) => {
        const freqMatch = rule.match(/FREQ=([A-Z]+)/);
        const intervalMatch = rule.match(/INTERVAL=(\d+)/);

        const freq = freqMatch ? freqMatch[1] : 'MONTHLY';
        const interval = intervalMatch ? parseInt(intervalMatch[1]) : 1;

        const freqMap: Record<string, string> = {
            'DAILY': 'Day',
            'WEEKLY': 'Week',
            'MONTHLY': 'Month',
            'YEARLY': 'Year'
        };

        const unit = freqMap[freq] || 'Month';

        if (interval === 1) return `Every ${unit}`;
        if (interval === 2 && unit === 'Week') return 'Bi-Weekly';
        if (interval === 3 && unit === 'Month') return 'Quarterly';
        return `Every ${interval} ${unit}s`;
    };

    return (
        <div className={styles.card}>
            {/* Header / Summary */}
            <div className={styles.header} onClick={() => setIsExpanded(!isExpanded)}>
                <div className={styles.headerLeft}>
                    <h2 className={styles.title}>Recurring Financial Rhythm</h2>
                    <p className={styles.subtitle}>Your steady heartbeat of funds</p>
                </div>

                <div className={styles.summaryStats}>
                    <div className={styles.stat}>
                        <span className={styles.statLabel}>Monthly In</span>
                        <span className={clsx(styles.statValue, styles.incomeText)}>
                            +{formatCurrency(monthlyIncome)}
                        </span>
                    </div>
                    <div className={styles.stat}>
                        <span className={styles.statLabel}>Monthly Out</span>
                        <span className={clsx(styles.statValue, styles.expenseText)}>
                            -{formatCurrency(monthlyExpenses)}
                        </span>
                    </div>
                    <ChevronDown size={20} className={clsx(styles.chevron, isExpanded && styles.expanded)} />
                </div>
            </div>

            {/* Expanded Content */}
            {isExpanded && (
                <div className={styles.content}>
                    {/* Income Streams */}
                    <div className={styles.section}>
                        <div className={styles.sectionTitle}>
                            <TrendingUp size={16} /> Income Streams
                        </div>
                        <div className={styles.list}>
                            {incomeStreams.length === 0 && <p className="text-sm text-gray-400 italic">No recurring income yet.</p>}
                            {incomeStreams.map(stream => (
                                <div key={stream.id} className={styles.item} onClick={(e) => { e.stopPropagation(); onEditTransaction(stream); }}>
                                    <div className={styles.itemMeta}>
                                        <span className={styles.itemName}>{stream.description || stream.category}</span>
                                        <span className={styles.itemFreq}>{getFrequencyLabel(stream.recurrence_rule!)}</span>
                                    </div>
                                    <span className={clsx(styles.itemAmount, styles.incomeText)}>
                                        +{formatCurrency(stream.amount_cents)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Expense Streams */}
                    <div className={styles.section}>
                        <div className={styles.sectionTitle}>
                            <TrendingDown size={16} /> Scheduled Expenses
                        </div>
                        <div className={styles.list}>
                            {expenseStreams.length === 0 && <p className="text-sm text-gray-400 italic">No active subscriptions.</p>}
                            {expenseStreams.map(stream => (
                                <div key={stream.id} className={styles.item} onClick={(e) => { e.stopPropagation(); onEditTransaction(stream); }}>
                                    <div className={styles.itemMeta}>
                                        <span className={styles.itemName}>{stream.description || stream.category}</span>
                                        <span className={styles.itemFreq}>{getFrequencyLabel(stream.recurrence_rule!)}</span>
                                    </div>
                                    <span className={clsx(styles.itemAmount, styles.expenseText)}>
                                        {formatCurrency(stream.amount_cents)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Actions (Always visible if expanded, or maybe just in expanded?) */}
            {isExpanded && (
                <div className={styles.actions}>
                    <button className={styles.addButton} onClick={(e) => { e.stopPropagation(); onAddTransaction(); }}>
                        <Plus size={18} />
                        Log New Transaction
                    </button>
                </div>
            )}
        </div>
    );
};
