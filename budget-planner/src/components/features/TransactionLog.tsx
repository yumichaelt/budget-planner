
'use client';

import React, { useState, useMemo } from 'react';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { Baby, ShoppingCart, Repeat, Coffee, Home, Wallet, AlertTriangle, Check, X, ArrowRight, Activity } from 'lucide-react';
import clsx from 'clsx';
import { format, isToday, isTomorrow, isYesterday, addDays, isWithinInterval, parseISO, compareAsc, compareDesc } from 'date-fns';
import styles from './Feed.module.css';
import { checkBudgetHealth } from '@/logic/BudgetMonitor';

interface FeedProps {
    events: LedgerEvent[]; // The rolling feed (history + projection)
    allEvents: LedgerEvent[]; // For budget checks
    goals?: GoalBundle[];
    onApprove: (event: LedgerEvent) => void;
    onReject: (event: LedgerEvent) => void;
    onEditGoal: (goal: GoalBundle) => void;
    onApproveAlert: (goal: GoalBundle, variance: number) => void;
    onEditEvent: (event: LedgerEvent) => void;
}

const getIcon = (event: LedgerEvent) => {
    const cat = (event.category || '').toLowerCase();
    const type = event.type;

    if (type === 'INCOME') return <Wallet size={20} color="var(--color-green-primary)" />;
    if (cat.includes('baby') || cat.includes('nursery')) return <Baby size={20} color="#f472b6" />;
    if (cat.includes('food') || cat.includes('dining') || cat.includes('groceries')) return <Coffee size={20} color="#a8a29e" />;
    if (cat.includes('housing') || cat.includes('rent')) return <Home size={20} color="#64748b" />;
    if (event.recurrence_rule) return <Repeat size={20} color="#3b82f6" />;

    return <Activity size={20} color="#94a3b8" />;
};

const formatDateLabel = (dateStr: string) => {
    const date = parseISO(dateStr);
    if (isToday(date)) return 'TODAY';
    if (isTomorrow(date)) return 'TOMORROW';
    if (isYesterday(date)) return 'YESTERDAY';
    return format(date, 'MMM d').toUpperCase();
};

export const TransactionLog: React.FC<FeedProps> = ({
    events,
    allEvents,
    goals = [],
    // onApprove, // No longer needed
    // onReject, // No longer needed
    onEditGoal,
    onApproveAlert, // Still kept for types but unused in Render
    onEditEvent
}) => {
    const [range, setRange] = useState<30 | 90>(30);

    // EVENTS
    const filteredEvents = useMemo(() => {
        const today = new Date();
        const endDate = addDays(today, range);
        const startDate = addDays(today, -7);

        return events
            .filter(e => {
                if (e.status === 'REJECTED' || e.status === 'PROPOSED') return false; // Hide PROPOSED (Moved to Queue)
                const eventDate = parseISO(e.date);
                return isWithinInterval(eventDate, { start: startDate, end: endDate });
            })
            .sort((a, b) => compareAsc(parseISO(a.date), parseISO(b.date)));
    }, [events, range]);

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <h2 className={styles.title}>Transaction Log</h2>
            </div>

            <div className={styles.toggleContainer}>
                <button className={clsx(styles.toggleBtn, range === 30 && styles.active)} onClick={() => setRange(30)}>
                    30 Days
                </button>
                <button className={clsx(styles.toggleBtn, range === 90 && styles.active)} onClick={() => setRange(90)}>
                    90 Days
                </button>
            </div>

            <div className={styles.feed}>
                {filteredEvents.length === 0 && (
                    <div style={{ textAlign: 'center', color: '#94a3b8', padding: '2rem' }}>
                        No recent history.
                    </div>
                )}

                {filteredEvents.map(event => {
                    const isPaid = event.status === 'PAID';

                    return (
                        <div
                            key={event.id}
                            className={styles.entry}
                            onClick={() => onEditEvent(event)}
                            style={{ cursor: 'pointer' }}
                        >
                            <div className={styles.iconWrapper}>
                                {getIcon(event)}
                            </div>

                            <div className={styles.content}>
                                <div className={styles.details}>
                                    <div className={styles.category}>{event.category || 'Transaction'}</div>
                                    <div className={styles.description}>{event.description}</div>
                                </div>

                                <div className={styles.meta}>
                                    <span className={clsx(styles.amount, event.amount_cents > 0 ? styles.income : '')}>
                                        {event.amount_cents > 0 ? '+' : ''}
                                        {Math.abs(event.amount_cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
                                    </span>
                                    <span className={styles.dateLabel}>{formatDateLabel(event.date)}</span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div style={{ marginTop: '2rem', textAlign: 'center' }}>
                <p style={{ fontSize: '0.875rem', color: '#94a3b8', fontStyle: 'italic' }}>
                    End of log.
                </p>
            </div>
        </div>
    );
};
